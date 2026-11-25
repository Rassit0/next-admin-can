"use client";

import React, {
  useEffect,
  useMemo,
  useRef,
  useImperativeHandle,
  useCallback,
} from "react";
import { EditorContent, useEditor } from "@tiptap/react";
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
  type DocumentJSON,
  type BlockNode,
} from "./types/document-schema";
import { resolveDocumentProfile } from "./config/profiles";
import { createDocumentExtensions } from "./extensions";
import { DocumentTopRibbon } from "./DocumentTopRibbon";
import { computeContentHash } from "./utils/hash";

function sanitizeBlockForPersistence(block: unknown): unknown {
  if (!block || typeof block !== "object") return block;
  const candidate = block as { type?: string; attrs?: Record<string, unknown> };
  if (candidate.type === "documentImage" && candidate.attrs) {
    const attrs = { ...candidate.attrs };
    delete attrs.displaySrc;
    const isPersistent = isValidPersistentImageSrc(attrs.src);
    return {
      ...candidate,
      attrs: {
        ...attrs,
        src: isPersistent ? attrs.src : "",
      },
    };
  }
  return block;
}

function sanitizeDocForPersistence(docNode: unknown): DocumentJSON["doc"] {
  const raw = docNode as DocumentJSON["doc"];
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.content)) {
    return raw;
  }
  return {
    ...raw,
    content: raw.content.map(sanitizeBlockForPersistence) as BlockNode[],
  };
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

  // Manejo de transacciones en ProseMirror
  useEffect(() => {
    if (!editor) return;

    const handleUpdate = ({ transaction }: { transaction: unknown }) => {
      // Solo transacciones que realmente alteran el documento incrementan localRevision
      const tr = transaction as { docChanged?: boolean };
      if (!tr.docChanged) return;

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
  }, [editor, currentEntityId, currentServerVersion, isControlled, value, defaultValue]);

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
    }),
    [editor, defaultValue, processAcknowledgement],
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
