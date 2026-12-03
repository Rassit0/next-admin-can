"use client";

import React, {
  useState,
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
  isValidLinkHref,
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
import { DocumentBubbleToolbar } from "./DocumentBubbleToolbar";
import { computeContentHash } from "./utils/hash";
import {
  resolveEditorialVideoFromAttrs,
  sanitizeEditorialVideoCaption,
} from "./utils/editorial-video";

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
    marks?: Array<{ type?: unknown; attrs?: Record<string, unknown> }>;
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
  } else if (candidate.type === "editorialGallery" && candidate.attrs) {
    const cleanAttrs = { ...candidate.attrs };
    if (Array.isArray(cleanAttrs.images)) {
      cleanAttrs.images = (cleanAttrs.images as Array<Record<string, unknown>>)
        .map((img) => {
          if (!img || typeof img !== "object") return null;
          const cleanImg = { ...img };
          delete cleanImg.displaySrc;
          delete cleanImg.uploadId;
          delete cleanImg.error;
          return cleanImg;
        })
        .filter((img): img is NonNullable<typeof img> => img !== null);
    }
    nextAttrs = cleanAttrs;
  } else if (candidate.type === "editorialVideo" && candidate.attrs) {
    const resolved = resolveEditorialVideoFromAttrs({
      provider: candidate.attrs.provider,
      videoId: candidate.attrs.videoId,
      url: candidate.attrs.url,
      aspectRatio: candidate.attrs.aspectRatio,
    });
    if (resolved) {
      nextAttrs = {
        provider: resolved.provider,
        videoId: resolved.videoId,
        url: resolved.canonicalUrl,
        caption: sanitizeEditorialVideoCaption(candidate.attrs.caption),
        aspectRatio: resolved.aspectRatio,
      };
    } else {
      nextAttrs = {
        provider: "youtube",
        videoId: "",
        url: "",
        caption: null,
        aspectRatio: "16/9",
      };
    }
  }

  // Fase B: Sanitización estricta de marcas en línea (ej. purgar enlaces con protocolos no autorizados)
  let nextMarks = candidate.marks;
  if (Array.isArray(candidate.marks)) {
    nextMarks = candidate.marks
      .map((mark) => {
        if (mark && typeof mark === "object" && mark.type === "link") {
          const href = mark.attrs?.href;
          if (!isValidLinkHref(href)) {
            return null;
          }
        }
        return mark;
      })
      .filter((m): m is NonNullable<typeof m> => m !== null);
  }

  let nextContent = candidate.content;
  if (Array.isArray(candidate.content)) {
    nextContent = candidate.content.map(sanitizeNodeRecursive);
  }

  return {
    ...candidate,
    ...(nextAttrs !== undefined ? { attrs: nextAttrs } : {}),
    ...(nextMarks !== undefined ? { marks: nextMarks } : {}),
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

export function getPlainTextFromHTML(input: unknown): string {
  if (!input) return "";
  if (typeof input === "string") {
    return input
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, " ")
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, " ")
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/\s+/g, " ")
      .trim();
  }
  if (typeof input === "object") {
    const textParts: string[] = [];
    const extract = (n: unknown) => {
      if (!n || typeof n !== "object") return;
      const nodeObj = n as { type?: string; text?: string; content?: unknown[] };
      if (nodeObj.text) {
        textParts.push(nodeObj.text);
      }
      if (Array.isArray(nodeObj.content)) {
        for (const child of nodeObj.content) {
          extract(child);
        }
      }
    };
    extract(input);
    return textParts.join(" ").replace(/\s+/g, " ").trim();
  }
  return "";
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
    } else if (node.type.name === "editorialGallery") {
      const images = Array.isArray(node.attrs.images) ? node.attrs.images : [];
      for (const img of images) {
        if (img?.uploadId) {
          uploadIds.add(img.uploadId);
        }
        if (
          img?.status === "uploading" ||
          img?.status === "error" ||
          !img?.src ||
          !isValidPersistentImageSrc(img.src)
        ) {
          hasUnpersistedImages = true;
        }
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
  toolbar = { sticky: true, showRibbon: true, showStatusBar: true },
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
        class: [
          "focus:outline-none w-full flex-1 min-h-[inherit] text-foreground",
          "px-6 py-8 sm:px-12 sm:py-12 md:px-24 md:py-16",
          "text-base sm:text-[17px] leading-[1.8] text-slate-800 dark:text-zinc-200",
          "[&_p]:mb-5 [&_p]:leading-[1.8] [&_p:last-child]:mb-0",
          "[&_h1]:font-heading [&_h1]:font-bold [&_h1]:uppercase [&_h1]:tracking-tight [&_h1]:text-3xl sm:[&_h1]:text-4xl md:[&_h1]:text-5xl [&_h1]:text-oxford dark:[&_h1]:text-zinc-50 [&_h1]:mt-9 [&_h1]:mb-4 [&_h1]:leading-tight [&_h1]:break-words",
          "[&_h2]:font-heading [&_h2]:font-bold [&_h2]:uppercase [&_h2]:tracking-tight [&_h2]:text-2xl sm:[&_h2]:text-3xl md:[&_h2]:text-4xl [&_h2]:text-oxford dark:[&_h2]:text-zinc-100 [&_h2]:mt-8 [&_h2]:mb-3 [&_h2]:leading-snug [&_h2]:break-words",
          "[&_h3]:font-heading [&_h3]:font-bold [&_h3]:uppercase [&_h3]:tracking-tight [&_h3]:text-xl sm:[&_h3]:text-2xl md:[&_h3]:text-3xl [&_h3]:text-oxford dark:[&_h3]:text-zinc-200 [&_h3]:mt-7 [&_h3]:mb-3 [&_h3]:leading-snug [&_h3]:break-words",
          "[&_h4]:font-heading [&_h4]:font-bold [&_h4]:uppercase [&_h4]:tracking-normal [&_h4]:text-lg sm:[&_h4]:text-xl md:[&_h4]:text-2xl [&_h4]:text-oxford dark:[&_h4]:text-zinc-200 [&_h4]:mt-6 [&_h4]:mb-2 [&_h4]:break-words",
          "[&_h5]:font-heading [&_h5]:font-bold [&_h5]:uppercase [&_h5]:tracking-normal [&_h5]:text-base sm:[&_h5]:text-lg md:[&_h5]:text-xl [&_h5]:text-slate-700 dark:[&_h5]:text-zinc-300 [&_h5]:mt-5 [&_h5]:mb-2 [&_h5]:break-words",
          "[&_h6]:font-heading [&_h6]:font-bold [&_h6]:uppercase [&_h6]:tracking-wider [&_h6]:text-sm sm:[&_h6]:text-base [&_h6]:text-muted-foreground [&_h6]:mt-5 [&_h6]:mb-2 [&_h6]:break-words",
          "[&>*:first-child]:mt-0",
          "[&_ul]:list-disc [&_ul]:pl-6 [&_ul]:my-5 [&_ul_ul]:list-[circle] [&_ul_ul]:my-1.5",
          "[&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:my-5 [&_ol_ol]:list-[lower-alpha] [&_ol_ol]:my-1.5",
          "[&_li]:my-1.5 [&_li>p]:my-0",
          "[&_strong]:font-semibold [&_b]:font-semibold [&_strong]:text-slate-900 dark:[&_strong]:text-zinc-100",
          "[&_em]:italic [&_i]:italic",
          "[&_u]:underline [&_u]:underline-offset-4",
          "[&_s]:line-through [&_s]:opacity-75",
          "[&_a]:text-primary [&_a]:underline [&_a]:underline-offset-4 [&_a]:decoration-primary/40 hover:[&_a]:decoration-primary [&_a]:transition-colors [&_a]:font-medium",
          "[&_blockquote]:border-l-4 [&_blockquote]:border-neon [&_blockquote]:pl-5 sm:[&_blockquote]:pl-6 [&_blockquote]:py-2.5 [&_blockquote]:my-7 [&_blockquote]:italic [&_blockquote]:text-lg sm:[&_blockquote]:text-[19px] [&_blockquote]:leading-relaxed [&_blockquote]:text-oxford dark:[&_blockquote]:text-zinc-200 [&_blockquote]:bg-neon/5 dark:[&_blockquote]:bg-zinc-800/30 [&_blockquote]:rounded-r-xl [&_blockquote_p]:mb-2 [&_blockquote_p:last-child]:mb-0",
          "[&_hr]:my-8 [&_hr]:border-0 [&_hr]:border-t [&_hr]:border-border/80",
          "selection:bg-primary/20 selection:text-foreground",
          "document-editorial-body",
          editorClassName,
        ]
          .filter(Boolean)
          .join(" ")
          .trim(),
      },
    },
  });

  // Gestor del Ciclo de Vida de Cargas de Imágenes (Fase 3B.1)
  const uploadRecordsRef = useRef<Map<string, DocumentImageUploadRecord>>(new Map());
  const objectUrlsRef = useRef<Set<string>>(new Set());
  const uploadListenersRef = useRef<Map<string, Set<(r: DocumentImageUploadRecord) => void>>>(new Map());

  const notifyUploadUpdate = useCallback((uploadId: string, record: DocumentImageUploadRecord) => {
    const set = uploadListenersRef.current.get(uploadId);
    if (set) {
      set.forEach((listener) => {
        try {
          listener(record);
        } catch {
          // ignore
        }
      });
    }
  }, []);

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
        notifyUploadUpdate(uploadId, record);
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
    [editor, notifyUploadUpdate, safeRevokeUrl],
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
            notifyUploadUpdate(uploadId, currentRec);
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
        notifyUploadUpdate(uploadId, latestRec);

        return result;
      } catch (err: unknown) {
        const errorObj = err instanceof Error ? err : new Error(String(err));
        const currentRec = uploadRecordsRef.current.get(uploadId);
        if (currentRec && currentRec.state !== "cancelled") {
          currentRec.state = "error";
          currentRec.error = errorObj;
          currentRec.updatedAt = Date.now();
          notifyUploadUpdate(uploadId, currentRec);
        }
        safeRevokeUrl(displaySrc);

        // No confundir cancelación con error: solo notificar error si no fue cancelado
        if (!abortController.signal.aborted && currentRec?.state !== "cancelled") {
          onImageUploadError?.(errorObj, file, uploadId);
        }
        return null;
      }
    },
    [editor, notifyUploadUpdate, onImageUpload, onImageUploadError, safeRevokeUrl],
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
      notifyUploadUpdate(uploadId, record);

      // 3. Inserción del nodo transitorio en el editor
      editor.commands.insertTransientDocumentImage({
        uploadId,
        displaySrc,
      });

      return executeUploadFlow(file, uploadId, displaySrc, abortController, currentSessionId);
    },
    [editor, notifyUploadUpdate, onImageUpload, onImageUploadError, imageUploadOptions, executeUploadFlow],
  );

  /**
   * Subida pura de archivo de imagen (sin insertar un nodo `documentImage` en el lienzo).
   * Utilizado por galerías editoriales (`EditorialGalleryView`) y reemplazos internos de bloques
   * para alimentar atributos de un nodo contenedor existente sin crear imágenes sueltas.
   */
  const uploadAssetFile = useCallback(
    async (
      file: File,
      options?: {
        signal?: AbortSignal;
        onProgress?: (progress: number) => void;
      },
    ): Promise<DocumentImageUploadResult> => {
      if (!onImageUpload) {
        const err = new Error(
          "No se ha configurado un adaptador de subida de imágenes (onImageUpload).",
        );
        onImageUploadError?.(err, file, "");
        throw err;
      }

      const validation = validateImageFile(file, imageUploadOptions);
      if (!validation.valid) {
        const err = new Error(validation.message || "Archivo de imagen no válido");
        onImageUploadError?.(err, file, "");
        throw err;
      }

      const uploadId = `asset-upload-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
      const abortController = new AbortController();
      const targetSessionId = sessionIdRef.current;

      const handleExternalAbort = () => {
        try {
          abortController.abort();
        } catch {
          // ignore
        }
      };

      if (options?.signal) {
        if (options.signal.aborted) {
          const abortErr = new Error("Subida cancelada por el usuario.");
          abortErr.name = "AbortError";
          throw abortErr;
        }
        options.signal.addEventListener("abort", handleExternalAbort, { once: true });
      }

      const uploadContext: DocumentImageUploadContext = {
        uploadId,
        sessionId: targetSessionId,
        entityId: entityIdRef.current,
        signal: abortController.signal,
        onProgress: (progress: number) => {
          options?.onProgress?.(progress);
        },
      };

      try {
        const result = await onImageUpload(file, uploadContext);

        if (abortController.signal.aborted || options?.signal?.aborted) {
          const abortErr = new Error("Subida cancelada por el usuario.");
          abortErr.name = "AbortError";
          throw abortErr;
        }

        if (sessionIdRef.current !== targetSessionId) {
          throw new Error("La sesión de edición cambió durante la carga de la imagen.");
        }

        if (!result || !isValidPersistentImageSrc(result.src)) {
          const err = new Error(
            "El adaptador devolvió una URL persistente no autorizada o malformada.",
          );
          onImageUploadError?.(err, file, uploadId);
          throw err;
        }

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

        return result;
      } finally {
        options?.signal?.removeEventListener("abort", handleExternalAbort);
      }
    },
    [onImageUpload, onImageUploadError, imageUploadOptions],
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
      notifyUploadUpdate(newUploadId, newRecord);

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
    [editor, notifyUploadUpdate, onImageUpload, executeUploadFlow],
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

  // Estado de estadísticas del documento para la barra de estado
  const [docStats, setDocStats] = useState(() => {
    const initText = getPlainTextFromHTML(initialContent);
    const words = initText.length === 0 ? 0 : initText.split(/\s+/).filter(Boolean).length;
    return {
      wordCount: words,
      characterCount: initText.length,
      readingTimeMinutes: Math.max(1, Math.ceil(words / 200)),
      isDirty: false,
    };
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
    const readingTimeMinutes = Math.max(1, Math.ceil(wordCount / 200));

    setDocStats({
      wordCount,
      characterCount,
      readingTimeMinutes,
      isDirty: localRevisionRef.current > acknowledgedRevisionRef.current,
    });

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

      if (accepted) {
        setDocStats((prev) => ({
          ...prev,
          isDirty: localRevisionRef.current > acknowledgedRevisionRef.current,
        }));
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

  // Sincronización del almacenamiento reactivo de imágenes en editor.storage.documentImage
  // eslint-disable-next-line react-hooks/immutability
  useEffect(() => {
    if (!editor) return;
    const storage = (editor.storage as Record<string, unknown>)?.documentImage as
      | {
          getUploadRecord?: (id: string) => DocumentImageUploadRecord | undefined;
          retryUpload?: (id: string) => Promise<DocumentImageUploadResult | null>;
          cancelUpload?: (id: string) => boolean;
          uploadImage?: (file: File) => Promise<DocumentImageUploadResult | null>;
          uploadAssetFile?: (file: File) => Promise<DocumentImageUploadResult>;
          subscribe?: (id: string, cb: (r: DocumentImageUploadRecord) => void) => () => void;
          notify?: (id: string, r: DocumentImageUploadRecord) => void;
        }
      | undefined;

    if (storage) {
      /* eslint-disable react-hooks/immutability */
      storage.getUploadRecord = (id: string) => uploadRecordsRef.current.get(id);
      storage.retryUpload = retryImageUpload;
      storage.cancelUpload = cancelImageUpload;
      storage.uploadImage = uploadImage;
      storage.uploadAssetFile = uploadAssetFile;
      storage.subscribe = (id: string, cb: (r: DocumentImageUploadRecord) => void) => {
        let set = uploadListenersRef.current.get(id);
        if (!set) {
          set = new Set();
          uploadListenersRef.current.set(id, set);
        }
        set.add(cb);
        return () => {
          set?.delete(cb);
          if (set?.size === 0) {
            uploadListenersRef.current.delete(id);
          }
        };
      };
      storage.notify = notifyUploadUpdate;
      /* eslint-enable react-hooks/immutability */
    }
  }, [editor, retryImageUpload, cancelImageUpload, uploadImage, uploadAssetFile, notifyUploadUpdate]);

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
      getEditorInstance: () => {
        return editor;
      },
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
        setDocStats((prev) => ({
          ...prev,
          isDirty: false,
        }));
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

  const handleWorkbenchClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      // Si el clic ocurrió directamente sobre el fondo del workbench (no en la hoja ni en un control)
      if (e.target === e.currentTarget && editor && !editor.isFocused) {
        editor.commands.focus();
      }
    },
    [editor],
  );

  const handleCanvasClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      // Si el clic fue en el margen interior de la hoja pero fuera del cuerpo editable activo
      if (e.target === e.currentTarget && editor && !editor.isFocused) {
        editor.commands.focus();
      }
    },
    [editor],
  );

  return (
    <div
      className={`document-editor-root flex flex-col border border-border rounded-xl overflow-hidden bg-background shadow-xs transition-colors focus-within:ring-2 focus-within:ring-ring/30 focus-within:border-ring ${className}`}
      style={{ minHeight }}
    >
      {toolbar.showRibbon && (
        <DocumentTopRibbon
          editor={editor}
          features={resolvedFeatures}
          readOnly={!editable}
          onImageUpload={(file) => {
            void uploadImage(file);
          }}
        />
      )}

      {resolvedFeatures.bubbleMenu !== false && (
        <DocumentBubbleToolbar
          editor={editor}
          features={resolvedFeatures}
          readOnly={!editable}
        />
      )}

      {/* Mesa de trabajo exterior con scroll vertical continuo */}
      <div
        className="document-workbench flex-1 min-h-0 overflow-y-auto py-8 sm:py-12 md:py-14 px-3 sm:px-6 md:px-8 cursor-text bg-slate-100/90 dark:bg-zinc-950/80 transition-colors flex flex-col items-center select-text"
        onClick={handleWorkbenchClick}
        data-testid="document-workbench"
      >
        {/* Superficie central de escritura (Canvas Sheet) */}
        <div
          className="document-canvas-sheet relative mx-auto w-full max-w-4xl min-h-[640px] sm:min-h-[720px] h-auto flex flex-col shrink-0 bg-white dark:bg-zinc-900 border border-slate-200/90 dark:border-zinc-800 rounded-xl sm:rounded-2xl shadow-[0_4px_24px_-4px_rgba(0,0,0,0.06),0_2px_8px_-2px_rgba(0,0,0,0.04)] dark:shadow-[0_4px_24px_-4px_rgba(0,0,0,0.4)] focus-within:shadow-[0_8px_32px_-4px_rgba(0,0,0,0.1)] focus-within:border-primary/40 transition-all duration-200 mb-12 sm:mb-16"
          onClick={handleCanvasClick}
          data-testid="document-canvas-sheet"
        >
          <EditorContent
            editor={editor}
            className="document-editor-content w-full flex-1 flex flex-col"
          />
        </div>
      </div>

      {/* Barra de estado inferior editorial (Palabras, Caracteres, Estado de Sincronización) */}
      {toolbar.showStatusBar !== false && (
        <div
          className="document-status-bar flex items-center justify-between px-4 py-2 border-t border-border/80 bg-background/95 text-xs text-muted-foreground select-none z-10 transition-colors"
          data-testid="document-status-bar"
        >
          <div className="flex items-center gap-3" suppressHydrationWarning>
            <span className="font-medium text-foreground/90" suppressHydrationWarning>
              {docStats.wordCount} {docStats.wordCount === 1 ? "palabra" : "palabras"}
            </span>
            <span className="text-border" aria-hidden="true">•</span>
            <span suppressHydrationWarning>{docStats.characterCount} caracteres</span>
            <span className="text-border hidden sm:inline" aria-hidden="true">•</span>
            <span className="hidden sm:inline" suppressHydrationWarning>~{docStats.readingTimeMinutes} min de lectura</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span
                className={`w-2 h-2 rounded-full ${
                  docStats.isDirty
                    ? "bg-amber-500 animate-pulse"
                    : "bg-emerald-500"
                }`}
              />
              <span className="hidden sm:inline">
                {docStats.isDirty
                  ? "Borrador con cambios"
                  : "Guardado sincronizado"}
              </span>
            </span>
            <span className="text-border hidden md:inline" aria-hidden="true">•</span>
            <span className="hidden md:inline font-medium text-foreground/70">
              Lienzo Continuo
            </span>
          </div>
        </div>
      )}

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
