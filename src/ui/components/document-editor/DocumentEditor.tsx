"use client";

import React, {
  useEffect,
  useMemo,
  useRef,
  useImperativeHandle,
  useCallback,
} from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import type { Editor } from "@tiptap/core";
import { isHistoryTransaction } from "@tiptap/pm/history";
import type { Transaction } from "@tiptap/pm/state";
import type { Node as PMNode } from "@tiptap/pm/model";
import type {
  DocumentEditorProps,
  DocumentEditorRef,
} from "./types/editor-api";
import type {
  DocumentChangeEvent,
  DocumentConflictEvent,
  DocumentSaveAcknowledgement,
} from "./types/sync";
import {
  isDocumentJSON,
  isValidPersistentImageSrc,
  validateImageFile,
  type DocumentJSON,
  type DocumentImageAttrs,
} from "./types/document-schema";
import type {
  DocumentImageUploadContext,
  DocumentImageUploadRecord,
  DocumentImageUploadResult,
} from "./types/editor-api";
import { resolveDocumentProfile } from "./config/profiles";
import { createDocumentExtensions } from "./extensions";
import { DocumentTopRibbon } from "./DocumentTopRibbon";
import { computeContentHash } from "./utils/hash";

/**
 * Fase 3B.1: Sanitizador recursivo en profundidad (Tree Traversal).
 * Recorre cualquier contenedor descendiente con array `content` y purga
 * atributos transitorios de ejecución (displaySrc, uploadId) de cualquier nodo `documentImage`,
 * garantizando que solo URLs estrictamente persistentes ingresen al contenido canónico.
 */
export function sanitizeNodeRecursive(node: unknown): unknown {
  if (!node || typeof node !== "object") return node;
  const candidate = node as {
    type?: string;
    attrs?: Record<string, unknown>;
    content?: unknown[];
  };

  let nextAttrs = candidate.attrs;
  if (candidate.type === "documentImage" && candidate.attrs) {
    const cleanAttrs = { ...candidate.attrs };
    delete cleanAttrs.displaySrc;
    delete cleanAttrs.uploadId;
    const isPersistent = isValidPersistentImageSrc(cleanAttrs.src);
    nextAttrs = {
      ...cleanAttrs,
      src: isPersistent ? cleanAttrs.src : "",
    };
  }

  let nextContent = candidate.content;
  if (Array.isArray(candidate.content)) {
    nextContent = candidate.content.map(sanitizeNodeRecursive);
  }

  return {
    ...candidate,
    ...(nextAttrs !== undefined ? { attrs: nextAttrs } : {}),
    ...(nextContent !== undefined ? { content: nextContent } : {}),
  };
}

export function sanitizeDocForPersistence(docNode: unknown): DocumentJSON["doc"] {
  if (!docNode || typeof docNode !== "object") {
    return docNode as DocumentJSON["doc"];
  }
  return sanitizeNodeRecursive(docNode) as DocumentJSON["doc"];
}

function toDocumentJSON(docNode: unknown): DocumentJSON {
  return {
    schemaVersion: 1,
    schemaType: "gestion360/document",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    doc: sanitizeDocForPersistence(docNode),
  };
}

function parseInitialContent(content: string | DocumentJSON | undefined) {
  if (!content) return "";
  if (isDocumentJSON(content)) {
    return content.doc;
  }
  return content;
}

function getPlainTextFromHTML(html: string): string {
  if (typeof window === "undefined") {
    return html.replace(/<[^>]+>/g, " ");
  }
  const temp = document.createElement("div");
  temp.innerHTML = html;
  return temp.textContent || temp.innerText || "";
}

function checkDocumentIsEmpty(
  editorInstance: import("@tiptap/react").Editor | null,
  jsonDoc?: DocumentJSON["doc"],
): boolean {
  if (!editorInstance) return true;
  const html = editorInstance.getHTML();
  const plainText = getPlainTextFromHTML(html).trim();
  if (plainText.length > 0) return false;

  const doc = jsonDoc ?? (editorInstance.getJSON() as DocumentJSON["doc"]);
  if (!doc || !doc.content || doc.content.length === 0) return true;
  if (
    doc.content.length === 1 &&
    doc.content[0].type === "paragraph" &&
    (!doc.content[0].content || doc.content[0].content.length === 0)
  ) {
    return true;
  }
  return false;
}

/**
 * Fase 3B.1.1: Inspecciona el árbol de ProseMirror en busca de nodos de imagen documental,
 * retornando los uploadIds actualmente presentes en el lienzo y comprobando si existen
 * imágenes no persistidas (carentes de URL persistente canónica o en estado transitorio).
 */
function getDocumentImageNodesInfo(editor: Editor | null) {
  if (!editor) {
    return { uploadIds: new Set<string>(), hasUnpersistedImages: false };
  }
  const uploadIds = new Set<string>();
  let hasUnpersistedImages = false;

  editor.state.doc.descendants((node) => {
    if (node.type.name === "documentImage") {
      const attrs = node.attrs as DocumentImageAttrs;
      if (attrs.uploadId) {
        uploadIds.add(attrs.uploadId);
      }
      if (!attrs.src || !isValidPersistentImageSrc(attrs.src)) {
        hasUnpersistedImages = true;
      }
    }
  });

  return { uploadIds, hasUnpersistedImages };
}

export function DocumentEditor({
  value,
  defaultValue,
  onChange,
  profile: profileInput = "document",
  editable = true,
  placeholder,
  features: featuresOverride,
  toolbar = { sticky: true, showRibbon: true },
  keyboard = { tabKeyBehavior: "navigate-form" },
  sync,
  entityId: propEntityId,
  serverVersion: propServerVersion,
  acknowledgement: propAcknowledgement,
  acknowledgedLocalRevision: propAckRevision,
  onConflictDetected: propOnConflict,
  id,
  name,
  minHeight = "240px",
  className = "",
  editorClassName = "",
  onImageUpload,
  onImageUploadError,
  imageUploadOptions,
  editorRef,
}: DocumentEditorProps) {
  const currentEntityId = propEntityId ?? sync?.entityId;
  const currentServerVersion = propServerVersion ?? sync?.serverVersion ?? 0;
  const currentAckProp = propAcknowledgement ?? sync?.acknowledgement;
  const conflictHandler = propOnConflict ?? sync?.onConflictDetected;

  const resolvedFeatures = useMemo(
    () => resolveDocumentProfile(profileInput, featuresOverride),
    [profileInput, featuresOverride],
  );

  const isControlled = value !== undefined;
  const initialContent = useMemo(
    () => parseInitialContent(isControlled ? value : defaultValue),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const uniqueInstanceId = React.useId();

  // Sincronización monotónica y de sesión
  const sessionIdRef = useRef(
    `session-${currentEntityId || "default"}-${uniqueInstanceId}`,
  );
  const processedSaveRequestsRef = useRef<Set<string>>(new Set());

  const localRevisionRef = useRef(0);
  const acknowledgedRevisionRef = useRef(0);
  const serverVersionRef = useRef(currentServerVersion);
  const entityIdRef = useRef(currentEntityId);
  const lastEmittedHashRef = useRef("");
  const isComposingRef = useRef(false);
  const pendingUpdateAfterCompositionRef = useRef(false);
  const pendingExternalUpdateRef = useRef<{
    value: string | DocumentJSON;
    serverVersion: number;
  } | null>(null);

  const extensions = useMemo(
    () =>
      createDocumentExtensions({
        features: resolvedFeatures,
        tabKeyBehavior: keyboard?.tabKeyBehavior,
      }),
    [resolvedFeatures, keyboard?.tabKeyBehavior],
  );

  // Instancia de TipTap
  const editor = useEditor({
    extensions,
    content: initialContent,
    editable,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-multiline": "true",
        ...(placeholder
          ? { "data-placeholder": placeholder, "aria-placeholder": placeholder }
          : {}),
        ...(id ? { id } : {}),
        class: `focus:outline-none min-h-[inherit] p-4 text-foreground ${editorClassName}`,
      },
    },
  });

  // Gestor del Ciclo de Vida de Cargas de Imágenes (Fase 3B.1)
  const uploadRecordsRef = useRef<Map<string, DocumentImageUploadRecord>>(new Map());
  const objectUrlsRef = useRef<Set<string>>(new Set());

  const safeRevokeUrl = useCallback((url: string | null | undefined) => {
    if (!url || typeof url !== "string") return;
    if (url.startsWith("blob:") && typeof window !== "undefined" && window.URL?.revokeObjectURL) {
      try {
        window.URL.revokeObjectURL(url);
      } catch {
        // ignore
      }
      objectUrlsRef.current.delete(url);
    }
  }, []);

  const cancelImageUpload = useCallback(
    (uploadId: string): boolean => {
      const record = uploadRecordsRef.current.get(uploadId);
      if (!record) return false;

      if (record.state === "uploading" || record.state === "error") {
        const wasUploading = record.state === "uploading";
        record.state = "cancelled";
        record.updatedAt = Date.now();
        if (wasUploading) {
          try {
            record.abortController.abort();
          } catch {
            // ignore
          }
        }
        safeRevokeUrl(record.displaySrc);
        if (editor) {
          editor.commands.cancelDocumentImageUploadNode(uploadId);
        }
        return true;
      }

      if (editor) {
        editor.commands.cancelDocumentImageUploadNode(uploadId);
      }
      return true;
    },
    [editor, safeRevokeUrl],
  );

  const cancelAllImageUploads = useCallback(
    (targetSessionId?: string) => {
      const sess = targetSessionId ?? sessionIdRef.current;
      for (const [uploadId, record] of uploadRecordsRef.current.entries()) {
        if (
          record.sessionId === sess &&
          (record.state === "uploading" || record.state === "error")
        ) {
          const wasUploading = record.state === "uploading";
          record.state = "cancelled";
          record.updatedAt = Date.now();
          if (wasUploading) {
            try {
              record.abortController.abort();
            } catch {
              // ignore
            }
          }
          safeRevokeUrl(record.displaySrc);
          if (editor) {
            editor.commands.cancelDocumentImageUploadNode(uploadId);
          }
        }
      }
    },
    [editor, safeRevokeUrl],
  );

  const executeUploadFlow = useCallback(
    async (
      file: File,
      uploadId: string,
      displaySrc: string,
      abortController: AbortController,
      targetSessionId: string,
    ): Promise<DocumentImageUploadResult | null> => {
      if (!onImageUpload) return null;

      const uploadContext: DocumentImageUploadContext = {
        uploadId,
        sessionId: targetSessionId,
        entityId: entityIdRef.current,
        signal: abortController.signal,
        onProgress: (percent: number) => {
          const currentRec = uploadRecordsRef.current.get(uploadId);
          if (currentRec && currentRec.state === "uploading") {
            currentRec.progress = Math.min(100, Math.max(0, percent));
            currentRec.updatedAt = Date.now();
          }
        },
      };

      try {
        const result = await onImageUpload(file, uploadContext);

        // Comprobar si la operación fue cancelada o si cambió de sesión
        const latestRec = uploadRecordsRef.current.get(uploadId);
        if (
          !latestRec ||
          latestRec.state === "cancelled" ||
          sessionIdRef.current !== targetSessionId
        ) {
          safeRevokeUrl(displaySrc);
          return null;
        }

        // Validar que la URL devuelta satisfaga el contrato canónico persistente
        if (!result || !isValidPersistentImageSrc(result.src)) {
          throw new Error(
            "El adaptador devolvió una URL persistente no autorizada o malformada.",
          );
        }

        // Validar dimensiones numéricas si fueron provistas
        if (
          result.width !== undefined &&
          result.width !== null &&
          (typeof result.width !== "number" || isNaN(result.width) || result.width <= 0)
        ) {
          throw new Error("El adaptador devolvió un ancho (width) numérico no válido.");
        }
        if (
          result.height !== undefined &&
          result.height !== null &&
          (typeof result.height !== "number" || isNaN(result.height) || result.height <= 0)
        ) {
          throw new Error("El adaptador devolvió un alto (height) numérico no válido.");
        }

        // Actualizar el nodo en ProseMirror reemplazando la previsualización temporal
        if (editor) {
          editor.commands.resolveDocumentImageUpload(uploadId, {
            src: result.src,
            assetId: result.assetId,
            width: result.width,
            height: result.height,
            alt: result.alt,
            caption: result.caption,
          });
        }

        safeRevokeUrl(displaySrc);

        latestRec.state = "persisted";
        latestRec.result = result;
        latestRec.progress = 100;
        latestRec.updatedAt = Date.now();

        return result;
      } catch (err: unknown) {
        const errorObj = err instanceof Error ? err : new Error(String(err));
        const currentRec = uploadRecordsRef.current.get(uploadId);
        if (currentRec && currentRec.state !== "cancelled") {
          currentRec.state = "error";
          currentRec.error = errorObj;
          currentRec.updatedAt = Date.now();
        }
        safeRevokeUrl(displaySrc);

        // No confundir cancelación con error: solo notificar error si no fue cancelado
        if (!abortController.signal.aborted && currentRec?.state !== "cancelled") {
          onImageUploadError?.(errorObj, file, uploadId);
        }
        return null;
      }
    },
    [editor, onImageUpload, onImageUploadError, safeRevokeUrl],
  );

  const uploadImage = useCallback(
    async (file: File): Promise<DocumentImageUploadResult | null> => {
      if (!editor) return null;

      if (!onImageUpload) {
        const err = new Error(
          "No se ha configurado un adaptador de subida de imágenes (onImageUpload).",
        );
        onImageUploadError?.(err, file, "");
        return null;
      }

      // 1. Validación de cliente de tamaño y formato
      const validation = validateImageFile(file, imageUploadOptions);
      if (!validation.valid) {
        const err = new Error(validation.message || "Archivo de imagen no válido");
        onImageUploadError?.(err, file, "");
        return null;
      }

      // 2. Generación de uploadId y URL de previsualización temporal
      const uploadId = `upload-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
      let displaySrc = "";
      if (typeof window !== "undefined" && window.URL?.createObjectURL) {
        try {
          displaySrc = window.URL.createObjectURL(file);
          objectUrlsRef.current.add(displaySrc);
        } catch {
          displaySrc = "";
        }
      }

      const abortController = new AbortController();
      const currentSessionId = sessionIdRef.current;
      const record: DocumentImageUploadRecord = {
        uploadId,
        sessionId: currentSessionId,
        entityId: entityIdRef.current,
        file,
        state: "uploading",
        progress: 0,
        error: null,
        abortController,
        result: null,
        displaySrc,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };

      uploadRecordsRef.current.set(uploadId, record);

      // 3. Inserción del nodo transitorio en el editor
      editor.commands.insertTransientDocumentImage({
        uploadId,
        displaySrc,
      });

      return executeUploadFlow(file, uploadId, displaySrc, abortController, currentSessionId);
    },
    [editor, onImageUpload, onImageUploadError, imageUploadOptions, executeUploadFlow],
  );

  const retryImageUpload = useCallback(
    async (uploadId: string): Promise<DocumentImageUploadResult | null> => {
      if (!editor || !onImageUpload) return null;

      const oldRecord = uploadRecordsRef.current.get(uploadId);
      if (!oldRecord || oldRecord.sessionId !== sessionIdRef.current) {
        return null;
      }

      const file = oldRecord.file;

      // Buscar si el nodo transitorio o fallido sigue en el documento
      let foundPos: number | null = null;
      let targetNode: PMNode | null = null;

      editor.state.doc.descendants((node, pos) => {
        if (foundPos !== null) return false;
        if (node.type.name === "documentImage" && node.attrs.uploadId === uploadId) {
          foundPos = pos;
          targetNode = node;
          return false;
        }
        return true;
      });

      const newUploadId = `upload-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
      let displaySrc = "";
      if (typeof window !== "undefined" && window.URL?.createObjectURL) {
        try {
          displaySrc = window.URL.createObjectURL(file);
          objectUrlsRef.current.add(displaySrc);
        } catch {
          displaySrc = "";
        }
      }

      const abortController = new AbortController();
      const currentSessionId = sessionIdRef.current;
      const newRecord: DocumentImageUploadRecord = {
        uploadId: newUploadId,
        sessionId: currentSessionId,
        entityId: entityIdRef.current,
        file,
        state: "uploading",
        progress: 0,
        error: null,
        abortController,
        result: null,
        displaySrc,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };

      // Marcar el registro anterior como cancelado/superado para que no bloquee guardados
      oldRecord.state = "cancelled";
      oldRecord.updatedAt = Date.now();

      uploadRecordsRef.current.set(newUploadId, newRecord);

      if (foundPos !== null && targetNode) {
        // Actualizar el nodo in-situ con el nuevo uploadId y nueva previsualización
        editor.commands.command(({ tr }) => {
          tr.setNodeMarkup(foundPos!, undefined, {
            ...(targetNode as PMNode).attrs,
            uploadId: newUploadId,
            displaySrc: displaySrc || (targetNode as PMNode).attrs.displaySrc,
          });
          tr.setMeta("addToHistory", false);
          return true;
        });
      } else {
        // Si el nodo anterior ya no existe en el documento, insertar uno nuevo en la selección actual
        editor.commands.insertTransientDocumentImage({
          uploadId: newUploadId,
          displaySrc,
        });
      }

      return executeUploadFlow(file, newUploadId, displaySrc, abortController, currentSessionId);
    },
    [editor, onImageUpload, executeUploadFlow],
  );

  // Limpieza al desmontar
  useEffect(() => {
    const urls = objectUrlsRef.current;
    const records = uploadRecordsRef.current;
    return () => {
      for (const record of records.values()) {
        if (record.state === "uploading") {
          try {
            record.abortController.abort();
          } catch {
            // ignore
          }
        }
      }
      if (typeof window !== "undefined" && window.URL?.revokeObjectURL) {
        for (const url of urls) {
          try {
            window.URL.revokeObjectURL(url);
          } catch {
            // ignore
          }
        }
      }
      urls.clear();
      records.clear();
    };
  }, []);

  // Emisor de cambios documentales
  const emitChange = useCallback(() => {
    if (!editor) return;

    const html = editor.getHTML();
    const json = toDocumentJSON(editor.getJSON());
    const hash = computeContentHash(html);
    lastEmittedHashRef.current = hash;

    const plainText = getPlainTextFromHTML(html).trim();
    const isBlank = checkDocumentIsEmpty(editor, json.doc);

    const characterCount = plainText.length;
    const wordCount = plainText.length === 0 ? 0 : plainText.split(/\s+/).filter(Boolean).length;

    const event: DocumentChangeEvent = {
      entityId: entityIdRef.current,
      sessionId: sessionIdRef.current,
      localRevision: localRevisionRef.current,
      html,
      json,
      contentHash: hash,
      isBlank,
      characterCount,
      wordCount,
    };

    onChange?.(event);
  }, [editor, onChange]);

  // Detección de eliminación de nodos transitorios en ProseMirror (Fase 3B.1.1)
  useEffect(() => {
    if (!editor) return;

    const handleTransaction = ({ transaction }: { transaction: unknown }) => {
      const tr = transaction as Transaction;
      if (!tr.docChanged) return;

      const isHistory = isHistoryTransaction(tr);

      const oldUploadIds = new Set<string>();
      const newUploadIds = new Set<string>();

      if (tr.before) {
        tr.before.descendants((node) => {
          if (node.type.name === "documentImage" && node.attrs.uploadId) {
            oldUploadIds.add(node.attrs.uploadId);
          }
        });
      }

      if (tr.doc) {
        tr.doc.descendants((node) => {
          if (node.type.name === "documentImage" && node.attrs.uploadId) {
            newUploadIds.add(node.attrs.uploadId);
          }
        });
      }

      for (const uploadId of oldUploadIds) {
        if (!newUploadIds.has(uploadId)) {
          const resolvedMeta = tr.getMeta("documentImageResolved");
          const cancelledMeta = tr.getMeta("documentImageCancelled");

          // Si no fue una resolución técnica ni una cancelación explícita previa
          if (resolvedMeta !== uploadId && cancelledMeta !== uploadId) {
            const record = uploadRecordsRef.current.get(uploadId);
            if (record && record.state === "uploading") {
              // Si el usuario eliminó el nodo deliberadamente (Backspace, Delete, Cut, Reemplazo), abortar transporte
              if (!isHistory) {
                record.state = "cancelled";
                record.updatedAt = Date.now();
                try {
                  record.abortController.abort();
                } catch {
                  // ignore
                }
                safeRevokeUrl(record.displaySrc);
              }
            }
          }
        }
      }
    };

    editor.on("transaction", handleTransaction);
    return () => {
      editor.off("transaction", handleTransaction);
    };
  }, [editor, safeRevokeUrl]);

  // Manejo de actualizaciones en ProseMirror y consistencia Undo/Redo (Fase 3B.1.1)
  useEffect(() => {
    if (!editor) return;

    const handleUpdate = ({ transaction }: { transaction: unknown }) => {
      const tr = transaction as Transaction;
      if (!tr.docChanged) return;

      // Re-resolver nodos que reaparecieron en el documento (por ejemplo tras Redo)
      // cuya carga ya había concluido satisfactoriamente como "persisted"
      editor.state.doc.descendants((node) => {
        if (node.type.name === "documentImage" && node.attrs.uploadId) {
          const record = uploadRecordsRef.current.get(node.attrs.uploadId);
          if (record && record.state === "persisted" && record.result) {
            editor.commands.resolveDocumentImageUpload(node.attrs.uploadId, record.result);
          }
        }
      });

      if (isComposingRef.current) {
        pendingUpdateAfterCompositionRef.current = true;
        return;
      }

      localRevisionRef.current += 1;
      emitChange();
    };

    editor.on("update", handleUpdate);
    return () => {
      editor.off("update", handleUpdate);
    };
  }, [editor, emitChange]);

  // Procesador unificado de confirmaciones de guardado
  const processAcknowledgement = useCallback(
    (ack: DocumentSaveAcknowledgement): boolean => {
      // 1. Validar que la confirmación pertenezca a la entidad activa
      if (ack.entityId && currentEntityId !== undefined && ack.entityId !== currentEntityId) {
        return false;
      }

      // 2. Si la confirmación especifica sessionId, validar que coincida con la sesión actual
      if (ack.sessionId && ack.sessionId !== sessionIdRef.current) {
        return false;
      }

      // 3. Si tiene saveRequestId, registrarlo y prevenir duplicados
      if (ack.saveRequestId) {
        if (processedSaveRequestsRef.current.has(ack.saveRequestId)) {
          return false;
        }
        processedSaveRequestsRef.current.add(ack.saveRequestId);
      }

      let accepted = false;

      // 4. Regla monotónica de revisión reconocida: nunca retroceder
      if (ack.acknowledgedLocalRevision > acknowledgedRevisionRef.current) {
        acknowledgedRevisionRef.current = ack.acknowledgedLocalRevision;
        accepted = true;
      }

      // 5. Regla monotónica de versión de servidor: nunca retroceder
      if (ack.serverVersion !== undefined && ack.serverVersion > serverVersionRef.current) {
        serverVersionRef.current = ack.serverVersion;
        accepted = true;
      }

      return accepted;
    },
    [currentEntityId],
  );

  // Aplicador de actualizaciones externas con reglas de concurrencia y detección de conflictos
  const applyExternalUpdate = useCallback(
    (incomingValue: string | DocumentJSON, incomingServerVersion: number) => {
      if (!editor) return;

      const rawIncoming = isDocumentJSON(incomingValue)
        ? JSON.stringify(incomingValue.doc)
        : (incomingValue ?? "");
      const incomingHash = computeContentHash(rawIncoming);

      // 1. Detección y supresión de eco
      if (incomingHash === lastEmittedHashRef.current) {
        return;
      }

      // 2. Comparación de versiones de servidor
      if (incomingServerVersion < serverVersionRef.current) {
        // Versión de servidor inferior / respuesta obsoleta: ignorar
        return;
      }

      const hasUnsavedLocalWork =
        localRevisionRef.current > acknowledgedRevisionRef.current;

      if (incomingServerVersion === serverVersionRef.current && incomingServerVersion > 0) {
        // Misma versión de servidor pero contenido diferente: inconsistencia / conflicto
        if (conflictHandler) {
          const conflict: DocumentConflictEvent = {
            entityId: entityIdRef.current ?? "",
            sessionId: sessionIdRef.current,
            serverVersion: incomingServerVersion,
            localRevision: localRevisionRef.current,
            acknowledgedLocalRevision: acknowledgedRevisionRef.current,
            uncommittedLocalChanges: hasUnsavedLocalWork,
            serverContent: incomingValue,
            localContent: toDocumentJSON(editor.getJSON()),
            reason: "same_version_content_mismatch",
          };
          conflictHandler(conflict);
        }
        return;
      }

      // Si la versión del servidor es superior
      if (incomingServerVersion > serverVersionRef.current) {
        if (hasUnsavedLocalWork) {
          // Conflicto: el redactor tiene cambios locales pendientes y llegó una versión superior
          // PRESERVAR EL CONTENIDO LOCAL Y NOTIFICAR
          if (conflictHandler) {
            const conflict: DocumentConflictEvent = {
              entityId: entityIdRef.current ?? "",
              sessionId: sessionIdRef.current,
              serverVersion: incomingServerVersion,
              localRevision: localRevisionRef.current,
              acknowledgedLocalRevision: acknowledgedRevisionRef.current,
              uncommittedLocalChanges: true,
              serverContent: incomingValue,
              localContent: toDocumentJSON(editor.getJSON()),
              reason: "concurrent_modification",
            };
            conflictHandler(conflict);
          }
          return;
        }

        // No hay cambios locales pendientes: actualización externa limpia segura
        serverVersionRef.current = incomingServerVersion;
        localRevisionRef.current = 0;
        acknowledgedRevisionRef.current = 0;
        const parsed = parseInitialContent(incomingValue);
        editor.commands.setContent(parsed, { emitUpdate: false });
        lastEmittedHashRef.current = computeContentHash(editor.getHTML());
        return;
      }

      // Si no se especificó serverVersion (control simple de formulario)
      if (!editor.isFocused && !hasUnsavedLocalWork) {
        const parsed = parseInitialContent(incomingValue);
        editor.commands.setContent(parsed, { emitUpdate: false });
        lastEmittedHashRef.current = computeContentHash(editor.getHTML());
      }
    },
    [editor, conflictHandler],
  );

  // Escuchadores de composición IME (tildes, acentos) con protección de actualizaciones externas
  useEffect(() => {
    if (!editor) return;

    const dom = editor.view.dom;
    const handleCompositionStart = () => {
      isComposingRef.current = true;
    };
    const handleCompositionEnd = () => {
      isComposingRef.current = false;

      // 1. Consolidar mutaciones locales si hubo cambios durante la composición
      if (pendingUpdateAfterCompositionRef.current) {
        pendingUpdateAfterCompositionRef.current = false;
        localRevisionRef.current += 1;
        emitChange();
      }

      // 2. Procesar actualización externa pendiente si llegó durante la composición
      if (pendingExternalUpdateRef.current) {
        const pending = pendingExternalUpdateRef.current;
        pendingExternalUpdateRef.current = null;
        applyExternalUpdate(pending.value, pending.serverVersion);
      }
    };

    dom.addEventListener("compositionstart", handleCompositionStart);
    dom.addEventListener("compositionend", handleCompositionEnd);
    return () => {
      dom.removeEventListener("compositionstart", handleCompositionStart);
      dom.removeEventListener("compositionend", handleCompositionEnd);
    };
  }, [editor, emitChange, applyExternalUpdate]);

  // Sincronización del estado editable
  useEffect(() => {
    if (editor && editor.isEditable !== editable) {
      editor.setEditable(editable);
    }
  }, [editor, editable]);

  // Sincronización de confirmaciones de guardado estructuradas o escalares
  useEffect(() => {
    if (currentAckProp) {
      processAcknowledgement(currentAckProp);
    }
  }, [currentAckProp, processAcknowledgement]);

  useEffect(() => {
    if (propAckRevision !== undefined) {
      if (propAckRevision > acknowledgedRevisionRef.current) {
        acknowledgedRevisionRef.current = propAckRevision;
      }
    }
  }, [propAckRevision]);

  // Sincronización de cambio de entidad (entityId)
  useEffect(() => {
    if (!editor) return;

    if (currentEntityId !== undefined && currentEntityId !== entityIdRef.current) {
      // Cancelar cargas en curso de la sesión previa
      cancelAllImageUploads(sessionIdRef.current);
      // Podar registros de la sesión previa para liberar memoria
      for (const [id, r] of uploadRecordsRef.current.entries()) {
        if (r.sessionId === sessionIdRef.current && r.state !== "uploading") {
          uploadRecordsRef.current.delete(id);
        }
      }

      // Hard reset de entidad: cambio de noticia o documento inicia una nueva sesión
      entityIdRef.current = currentEntityId;
      const nextSessionId = `session-${currentEntityId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      sessionIdRef.current = nextSessionId;

      localRevisionRef.current = 0;
      acknowledgedRevisionRef.current = 0;
      serverVersionRef.current = currentServerVersion;
      processedSaveRequestsRef.current.clear();
      pendingExternalUpdateRef.current = null;
      pendingUpdateAfterCompositionRef.current = false;

      const newContent = parseInitialContent(isControlled ? value : defaultValue);
      editor.commands.setContent(newContent, { emitUpdate: false });
      lastEmittedHashRef.current = computeContentHash(editor.getHTML());
    }
  }, [editor, currentEntityId, currentServerVersion, isControlled, value, defaultValue, cancelAllImageUploads]);

  // Sincronización de valor externo en modo controlado con guarda de composición IME
  useEffect(() => {
    if (!editor || !isControlled) return;

    // Si el usuario está componiendo caracteres mediante IME, proteger la composición
    if (isComposingRef.current) {
      pendingExternalUpdateRef.current = {
        value,
        serverVersion: currentServerVersion,
      };
      return;
    }

    applyExternalUpdate(value, currentServerVersion);
  }, [editor, isControlled, value, currentServerVersion, applyExternalUpdate]);

  // API Imperativa mediante editorRef
  useImperativeHandle(
    editorRef,
    (): DocumentEditorRef => ({
      focus: () => {
        editor?.commands.focus();
      },
      getHTML: () => {
        return editor?.getHTML() ?? "";
      },
      getJSON: () => {
        return toDocumentJSON(editor?.getJSON() ?? { type: "doc", content: [] });
      },
      isEmpty: () => {
        return checkDocumentIsEmpty(editor);
      },
      reset: (newContent, newServerVersion) => {
        if (!editor) return;
        cancelAllImageUploads(sessionIdRef.current);
        // Podar registros de la sesión previa
        for (const [id, r] of uploadRecordsRef.current.entries()) {
          if (r.sessionId === sessionIdRef.current && r.state !== "uploading") {
            uploadRecordsRef.current.delete(id);
          }
        }
        const target = parseInitialContent(newContent ?? defaultValue ?? "");
        editor.commands.setContent(target, { emitUpdate: false });
        localRevisionRef.current = 0;
        acknowledgedRevisionRef.current = 0;
        if (newServerVersion !== undefined) {
          serverVersionRef.current = newServerVersion;
        }
        lastEmittedHashRef.current = computeContentHash(editor.getHTML());
        pendingExternalUpdateRef.current = null;
        pendingUpdateAfterCompositionRef.current = false;
      },
      acknowledgeSave: (ack) => {
        return processAcknowledgement(ack);
      },
      isDirty: () => {
        return localRevisionRef.current > acknowledgedRevisionRef.current;
      },
      isEditable: () => {
        return Boolean(editor?.isEditable);
      },
      setEditable: (isEdit) => {
        editor?.setEditable(isEdit);
      },
      getLocalRevision: () => {
        return localRevisionRef.current;
      },
      getAcknowledgedRevision: () => {
        return acknowledgedRevisionRef.current;
      },
      getSessionId: () => {
        return sessionIdRef.current;
      },
      hasPendingUploads: () => {
        return Array.from(uploadRecordsRef.current.values()).some(
          (r) => r.sessionId === sessionIdRef.current && r.state === "uploading",
        );
      },
      getPendingUploadsCount: () => {
        return Array.from(uploadRecordsRef.current.values()).filter(
          (r) => r.sessionId === sessionIdRef.current && r.state === "uploading",
        ).length;
      },
      hasUploadErrors: () => {
        if (!editor) return false;
        const { uploadIds } = getDocumentImageNodesInfo(editor);
        const records = Array.from(uploadRecordsRef.current.values()).filter(
          (r) => r.sessionId === sessionIdRef.current,
        );
        // Un error es ACTIVO únicamente si el uploadId fallido continúa presente en el lienzo documental
        return records.some((r) => r.state === "error" && uploadIds.has(r.uploadId));
      },
      isDocumentReadyForSave: () => {
        if (!editor) return true;
        const records = Array.from(uploadRecordsRef.current.values()).filter(
          (r) => r.sessionId === sessionIdRef.current,
        );
        // 1. Bloqueado si existen operaciones de red aún en tránsito
        if (records.some((r) => r.state === "uploading")) {
          return false;
        }
        // 2. Bloqueado si existen imágenes no persistidas presentes en el documento
        const { hasUnpersistedImages } = getDocumentImageNodesInfo(editor);
        if (hasUnpersistedImages) {
          return false;
        }
        return true;
      },
      uploadImage,
      retryImageUpload,
      cancelImageUpload,
      cancelAllImageUploads: () => {
        cancelAllImageUploads(sessionIdRef.current);
      },
      getUploadRecords: () => {
        return Array.from(uploadRecordsRef.current.values()).filter(
          (r) => r.sessionId === sessionIdRef.current,
        );
      },
    }),
    [
      editor,
      defaultValue,
      processAcknowledgement,
      uploadImage,
      retryImageUpload,
      cancelImageUpload,
      cancelAllImageUploads,
    ],
  );

  return (
    <div
      className={`flex flex-col border border-border rounded-xl overflow-hidden bg-background shadow-xs transition-colors focus-within:ring-2 focus-within:ring-ring/30 focus-within:border-ring ${className}`}
      style={{ minHeight }}
    >
      {toolbar.showRibbon && (
        <DocumentTopRibbon
          editor={editor}
          features={resolvedFeatures}
          readOnly={!editable}
        />
      )}

      <div className="flex-1 overflow-auto cursor-text relative">
        <EditorContent editor={editor} className="h-full" />
      </div>

      {name && (
        <input
          type="hidden"
          name={name}
          value={editor?.getHTML() ?? ""}
        />
      )}
    </div>
  );
}
