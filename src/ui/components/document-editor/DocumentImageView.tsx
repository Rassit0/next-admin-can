/* eslint-disable @next/next/no-img-element */
"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import type { ReactNodeViewProps } from "@tiptap/react";
import { NodeViewWrapper } from "@tiptap/react";
import {
  AlignLeft,
  AlignCenter,
  AlignRight,
  Maximize2,
  RotateCcw,
  Trash2,
  Loader2,
  AlertTriangle,
  X,
  FileText,
  Type,
  Check,
  Move,
  RefreshCw,
  Crop,
  ArrowUp,
  ArrowDown,
  Minus,
  Plus,
  WrapText,
} from "lucide-react";
import { TextSelection } from "@tiptap/pm/state";
import {
  validateImageFile,
  type DocumentImageLayout,
  type DocumentImageTextWrap,
  type DocumentImageAttrs,
  type DocumentImageFrameRatio,
  type DocumentImageRadius,
  type EditorialGalleryImageFit,
} from "./types/document-schema";
import type {
  DocumentImageUploadRecord,
  DocumentImageUploadResult,
} from "./types/editor-api";
import {
  DEFAULT_GALLERY_IMAGE_PRESENTATION,
  GALLERY_FOCAL_PRESETS,
  DOCUMENT_IMAGE_RADIUS_PRESETS,
  DOCUMENT_IMAGE_FRAME_RATIO_OPTIONS,
  clampFocalPercent,
  getActiveFocalPreset,
  getFocalPresetCoords,
  getGalleryImageVisualStyles,
  normalizeDocumentImageFrameRatio,
  normalizeDocumentImageRadius,
  normalizeDocumentImageTextWrap,
  getDocumentImageFrameAspectClass,
  isDefaultDocumentImagePresentation,
  evaluatePresentationAfterReplace,
} from "./utils/gallery-image-presentation";
import {
  findImageDropTarget,
  calculateAutoScrollSpeed,
  type ImageDropTargetResult,
} from "./utils/image-dnd";
import { useFloatingPosition } from "./utils/use-floating-position";
import { getBlockMoveBounds, moveBlockNodeStep } from "./utils/move-block-node";

/**
 * Calcula los estilos de posicionamiento y tamaño de la previsualización WYSIWYG
 * de composición en el destino exacto dentro de la hoja editorial.
 */
function getDropPreviewStyle(
  dropTarget: ImageDropTargetResult,
  layout: DocumentImageLayout,
  resolvedWidth: string | undefined,
  dragDimensions: { width: number; height: number },
  canvasSheetEl: HTMLElement,
): React.CSSProperties {
  const canvasWidth = canvasSheetEl.clientWidth || 800;
  // Alto estimado proporcional a la imagen
  const previewHeight = Math.max(90, Math.min(480, dragDimensions.height || 240));
  const top = dropTarget.slotTop;

  switch (layout) {
    case "full-width":
      return {
        top: `${top}px`,
        left: "1rem",
        right: "1rem",
        width: "calc(100% - 2rem)",
        height: `${previewHeight}px`,
      };

    case "float-left": {
      const floatWidth = resolvedWidth
        ? (resolvedWidth.endsWith("%") ? resolvedWidth : `${Math.min(dragDimensions.width, canvasWidth * 0.48)}px`)
        : "50%";
      return {
        top: `${top}px`,
        left: "1.5rem",
        width: floatWidth,
        maxWidth: "50%",
        height: `${previewHeight}px`,
      };
    }

    case "float-right": {
      const floatWidth = resolvedWidth
        ? (resolvedWidth.endsWith("%") ? resolvedWidth : `${Math.min(dragDimensions.width, canvasWidth * 0.48)}px`)
        : "50%";
      return {
        top: `${top}px`,
        right: "1.5rem",
        width: floatWidth,
        maxWidth: "50%",
        height: `${previewHeight}px`,
      };
    }

    case "block-center":
    default: {
      const blockWidth = resolvedWidth || "75%";
      return {
        top: `${top}px`,
        left: "50%",
        transform: "translateX(-50%)",
        width: blockWidth,
        maxWidth: "calc(100% - 2rem)",
        height: `${previewHeight}px`,
      };
    }
  }
}

export function DocumentImageView({
  editor,
  node,
  updateAttributes,
  deleteNode,
  selected,
  getPos,
}: ReactNodeViewProps) {
  const attrs = node.attrs as DocumentImageAttrs;
  const {
    uploadId,
    displaySrc,
    src,
    alt,
    caption,
    width,
    layout = "block-center",
    textWrap = "wrap",
    radius = null,
    fit = "cover",
    positionX = 50,
    positionY = 50,
    frameRatio = "auto",
  } = attrs;

  const normalizedTextWrap: DocumentImageTextWrap = normalizeDocumentImageTextWrap(textWrap);
  const normalizedRadius = normalizeDocumentImageRadius(radius);
  const normalizedFrameRatio = normalizeDocumentImageFrameRatio(frameRatio);
  const frameAspectClass = getDocumentImageFrameAspectClass(normalizedFrameRatio);
  const isFramed = normalizedFrameRatio !== "auto";
  const visualStyles = getGalleryImageVisualStyles({ fit, positionX, positionY });
  const hasCustomFraming = !isDefaultDocumentImagePresentation({
    fit: visualStyles.presentation.fit,
    positionX: visualStyles.presentation.positionX,
    positionY: visualStyles.presentation.positionY,
    frameRatio: normalizedFrameRatio,
  });
  const effectiveRadius =
    normalizedRadius ||
    (layout === "float-left" || layout === "float-right" ? "12px" : "16px");

  // Acceso al storage reactivo del editor
  const storage = (editor?.storage as Record<string, unknown>)?.documentImage as
    | {
        getUploadRecord?: (id: string) => DocumentImageUploadRecord | undefined;
        retryUpload?: (id: string) => Promise<unknown>;
        cancelUpload?: (id: string) => boolean;
        uploadAssetFile?: (
          file: File,
          options?: {
            signal?: AbortSignal;
            onProgress?: (progress: number) => void;
          },
        ) => Promise<DocumentImageUploadResult>;
        subscribe?: (id: string, cb: (r: DocumentImageUploadRecord) => void) => () => void;
      }
    | undefined;

  const [uploadRecord, setUploadRecord] = useState<DocumentImageUploadRecord | null>(() => {
    if (!uploadId || !storage?.getUploadRecord) return null;
    return storage.getUploadRecord(uploadId) ?? null;
  });

  // Suscripción reactiva a cambios de estado y progreso de upload
  useEffect(() => {
    if (!uploadId || !storage) return;

    const unsubscribe = storage.subscribe?.(uploadId, (updated) => {
      setUploadRecord({ ...updated });
    });

    return () => {
      unsubscribe?.();
    };
  }, [uploadId, storage]);

  // Estados visuales derivados
  const isUploading = Boolean(
    uploadId &&
      (uploadRecord?.state === "uploading" || (!uploadRecord && displaySrc && !src)),
  );
  const isError = Boolean(uploadId && uploadRecord?.state === "error");
  const currentDisplayUrl = displaySrc || src;

  // Controles de redimensionamiento libre continuo con puntero
  const [isResizing, setIsResizing] = useState(false);
  const [previewWidth, setPreviewWidth] = useState<number | null>(null);
  const [resizePreviewPct, setResizePreviewPct] = useState<number | null>(null);
  const imageContainerRef = useRef<HTMLDivElement>(null);
  const resizeStartRef = useRef<{
    startX: number;
    startWidthPx: number;
    containerWidthPx: number;
    initialWidthAttr: string | number | null | undefined;
  } | null>(null);
  const latestResizePctRef = useRef<number | null>(null);

  // Estados de popovers de metadatos (alt, caption y encuadre/borde)
  const [showAltPopover, setShowAltPopover] = useState(false);
  const [altInput, setAltInput] = useState(alt || "");
  const [isEditingCaption, setIsEditingCaption] = useState(false);
  const [captionInput, setCaptionInput] = useState(caption || "");
  const [showFramingPopover, setShowFramingPopover] = useState(false);
  const [isAdjustingFocal, setIsAdjustingFocal] = useState(false);
  const [isDraggingFocal, setIsDraggingFocal] = useState(false);
  const imageElementRef = useRef<HTMLImageElement | null>(null);
  const frameBoxRef = useRef<HTMLDivElement | null>(null);
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const framingBtnRef = useRef<HTMLButtonElement | null>(null);
  const framingPopoverRef = useRef<HTMLDivElement | null>(null);
  const altBtnRef = useRef<HTMLButtonElement | null>(null);
  const altPopoverRef = useRef<HTMLDivElement | null>(null);

  // Estado no destructivo para reemplazo de imagen (mantiene src/assetId previo hasta éxito)
  const [replaceState, setReplaceState] = useState<{
    status: "idle" | "uploading" | "error";
    progress: number;
    error: string | null;
    previewUrl: string | null;
    file: File | null;
  }>({
    status: "idle",
    progress: 0,
    error: null,
    previewUrl: null,
    file: null,
  });
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const replaceAbortRef = useRef<AbortController | null>(null);
  const replacePreviewUrlRef = useRef<string | null>(null);

  const revokeReplacePreviewUrl = useCallback(() => {
    if (
      replacePreviewUrlRef.current &&
      typeof window !== "undefined" &&
      window.URL?.revokeObjectURL
    ) {
      try {
        window.URL.revokeObjectURL(replacePreviewUrlRef.current);
      } catch {
        // ignore
      }
      replacePreviewUrlRef.current = null;
    }
  }, []);

  // Limpiar cualquier reemplazo en curso u ObjectURL temporal al desmontar
  useEffect(() => {
    return () => {
      if (replaceAbortRef.current) {
        try {
          replaceAbortRef.current.abort();
        } catch {
          // ignore
        }
        replaceAbortRef.current = null;
      }
      revokeReplacePreviewUrl();
    };
  }, [revokeReplacePreviewUrl]);

  // Ajuste focal efectivo (derivado sin setState en efecto)
  const isFocalAdjustActive =
    Boolean(selected) &&
    isFramed &&
    visualStyles.presentation.fit === "cover" &&
    isAdjustingFocal;

  const isToolbarOpen = Boolean(selected && !isUploading && !isError);

  const toolbarFloat = useFloatingPosition({
    open: isToolbarOpen,
    referenceRef: imageContainerRef,
    floatingRef: toolbarRef,
    placement: "top",
    strategy: "fixed",
    offsetPx: 10,
    padding: 8,
    constrainSize: true,
  });
  const updateToolbarPosition = toolbarFloat.update;

  // Recalcular posición de la barra flotante al cambiar alineación, ajuste de texto, ancho o proporción
  useEffect(() => {
    if (!isToolbarOpen) return;
    updateToolbarPosition();
    if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
      const rafId = window.requestAnimationFrame(() => {
        updateToolbarPosition();
      });
      return () => window.cancelAnimationFrame(rafId);
    }
  }, [
    isToolbarOpen,
    layout,
    normalizedTextWrap,
    width,
    normalizedFrameRatio,
    updateToolbarPosition,
  ]);

  const framingPopoverFloat = useFloatingPosition({
    open: isToolbarOpen && showFramingPopover,
    referenceRef: framingBtnRef,
    floatingRef: framingPopoverRef,
    placement: "bottom",
    strategy: "fixed",
    offsetPx: 8,
    padding: 8,
    constrainSize: true,
  });

  const altPopoverFloat = useFloatingPosition({
    open: isToolbarOpen && showAltPopover,
    referenceRef: altBtnRef,
    floatingRef: altPopoverRef,
    placement: "bottom",
    strategy: "fixed",
    offsetPx: 8,
    padding: 8,
    constrainSize: true,
  });

  // Cerrar selección o popovers con Escape cuando la imagen está seleccionada
  useEffect(() => {
    if (!selected) return;
    const handleEsc = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape") return;
      if (showFramingPopover) {
        ev.preventDefault();
        setShowFramingPopover(false);
        return;
      }
      if (showAltPopover) {
        ev.preventDefault();
        setShowAltPopover(false);
        return;
      }
      if (isAdjustingFocal) {
        ev.preventDefault();
        setIsAdjustingFocal(false);
        return;
      }
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [selected, showFramingPopover, showAltPopover, isAdjustingFocal]);

  // Posición y límites accesibles de movimiento arriba/abajo
  const currentPos = typeof getPos === "function" ? getPos() : undefined;
  const moveBounds = getBlockMoveBounds(editor, currentPos);

  const handleStepMove = (direction: "up" | "down") => {
    const pos = typeof getPos === "function" ? getPos() : undefined;
    moveBlockNodeStep(editor, pos, direction);
  };

  const handleDeselectImage = () => {
    setShowFramingPopover(false);
    setShowAltPopover(false);
    setIsAdjustingFocal(false);
    const pos = typeof getPos === "function" ? getPos() : undefined;
    if (editor && !editor.isDestroyed && typeof pos === "number") {
      try {
        const afterPos = Math.min(pos + node.nodeSize, editor.state.doc.content.size);
        const $after = editor.state.doc.resolve(afterPos);
        const tr = editor.state.tr.setSelection(TextSelection.near($after));
        editor.view.dispatch(tr);
      } catch {
        editor.commands.blur();
      }
    }
  };

  const getCurrentWidthPercent = (): number => {
    if (typeof width === "string" && width.endsWith("%")) {
      const parsed = parseFloat(width);
      if (!isNaN(parsed) && parsed > 0) {
        return Math.max(15, Math.min(100, Math.round(parsed)));
      }
    }
    if (layout === "full-width") return 100;
    return 100;
  };

  const handleStepWidth = (deltaPct: number) => {
    const currentPct = getCurrentWidthPercent();
    const nextPct = Math.max(15, Math.min(100, currentPct + deltaPct));
    updateAttributes({ width: `${nextPct}%`, height: null });
  };

  const measureImageNaturalDimensions = (
    previewUrl: string,
  ): Promise<{ width: number; height: number } | null> => {
    if (
      typeof window === "undefined" ||
      typeof window.Image !== "function" ||
      !previewUrl
    ) {
      return Promise.resolve(null);
    }
    return new Promise((resolve) => {
      const probe = new window.Image();
      const timer = window.setTimeout(() => resolve(null), 150);
      probe.onload = () => {
        window.clearTimeout(timer);
        if (probe.naturalWidth > 0 && probe.naturalHeight > 0) {
          resolve({ width: probe.naturalWidth, height: probe.naturalHeight });
        } else {
          resolve(null);
        }
      };
      probe.onerror = () => {
        window.clearTimeout(timer);
        resolve(null);
      };
      probe.src = previewUrl;
    });
  };

  const executeReplaceImage = useCallback(
    async (file: File) => {
      if (!storage?.uploadAssetFile) {
        setReplaceState({
          status: "error",
          progress: 0,
          error: "El editor no dispone de adaptador de subida para reemplazar esta imagen.",
          previewUrl: null,
          file,
        });
        return;
      }

      const validation = validateImageFile(file);
      if (!validation.valid) {
        setReplaceState({
          status: "error",
          progress: 0,
          error: validation.message || "Archivo de imagen no válido.",
          previewUrl: null,
          file,
        });
        return;
      }

      // Cancelar intento anterior si existía
      if (replaceAbortRef.current) {
        try {
          replaceAbortRef.current.abort();
        } catch {
          // ignore
        }
      }
      revokeReplacePreviewUrl();

      const abortController = new AbortController();
      replaceAbortRef.current = abortController;

      let nextPreviewUrl: string | null = null;
      if (typeof window !== "undefined" && window.URL?.createObjectURL) {
        try {
          nextPreviewUrl = window.URL.createObjectURL(file);
          replacePreviewUrlRef.current = nextPreviewUrl;
        } catch {
          nextPreviewUrl = null;
        }
      }

      const prevNaturalWidth = imageElementRef.current?.naturalWidth || null;
      const prevNaturalHeight = imageElementRef.current?.naturalHeight || null;

      setReplaceState({
        status: "uploading",
        progress: 10,
        error: null,
        previewUrl: nextPreviewUrl,
        file,
      });

      try {
        const [result, nextDims] = await Promise.all([
          storage.uploadAssetFile(file, {
            signal: abortController.signal,
            onProgress: (pct) => {
              setReplaceState((prev) =>
                prev.status === "uploading" ? { ...prev, progress: pct } : prev,
              );
            },
          }),
          nextPreviewUrl ? measureImageNaturalDimensions(nextPreviewUrl) : Promise.resolve(null),
        ]);

        if (abortController.signal.aborted) {
          return;
        }

        const evaluated = evaluatePresentationAfterReplace({
          previousPresentation: { fit, positionX, positionY },
          previousWidth: prevNaturalWidth,
          previousHeight: prevNaturalHeight,
          nextWidth: result.width ?? nextDims?.width ?? null,
          nextHeight: result.height ?? nextDims?.height ?? null,
        });

        updateAttributes({
          src: result.src,
          assetId: result.assetId ?? null,
          displaySrc: null,
          uploadId: null,
          fit: evaluated.presentation.fit,
          positionX: evaluated.presentation.positionX,
          positionY: evaluated.presentation.positionY,
        });

        setReplaceState({
          status: "idle",
          progress: 0,
          error: null,
          previewUrl: null,
          file: null,
        });
      } catch (err) {
        if (abortController.signal.aborted || (err instanceof Error && err.name === "AbortError")) {
          setReplaceState({
            status: "idle",
            progress: 0,
            error: null,
            previewUrl: null,
            file: null,
          });
          return;
        }

        const message =
          err instanceof Error && err.message
            ? err.message
            : "No se pudo reemplazar la imagen.";
        setReplaceState({
          status: "error",
          progress: 0,
          error: message,
          previewUrl: null,
          file,
        });
      } finally {
        if (replaceAbortRef.current === abortController) {
          replaceAbortRef.current = null;
        }
        revokeReplacePreviewUrl();
      }
    },
    [storage, revokeReplacePreviewUrl, fit, positionX, positionY, updateAttributes],
  );

  const handleReplaceFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    void executeReplaceImage(file);
  };

  const handleCancelReplace = () => {
    if (replaceAbortRef.current) {
      try {
        replaceAbortRef.current.abort();
      } catch {
        // ignore
      }
      replaceAbortRef.current = null;
    }
    revokeReplacePreviewUrl();
    setReplaceState({
      status: "idle",
      progress: 0,
      error: null,
      previewUrl: null,
      file: null,
    });
  };

  const handleRetryReplace = () => {
    if (replaceState.file) {
      void executeReplaceImage(replaceState.file);
    }
  };

  const handleDismissReplaceError = () => {
    setReplaceState({
      status: "idle",
      progress: 0,
      error: null,
      previewUrl: null,
      file: null,
    });
  };

  const handleRadiusChange = (nextRadius: DocumentImageRadius) => {
    updateAttributes({ radius: nextRadius });
  };

  const handleFrameRatioChange = (nextRatio: DocumentImageFrameRatio) => {
    if (nextRatio === "auto") {
      setIsAdjustingFocal(false);
    }
    updateAttributes({ frameRatio: nextRatio });
  };

  const handleFitChange = (nextFit: EditorialGalleryImageFit) => {
    if (nextFit === "contain") {
      setIsAdjustingFocal(false);
    }
    updateAttributes({ fit: nextFit });
  };

  const handleFocalChange = (nextX: number, nextY: number) => {
    updateAttributes({
      positionX: clampFocalPercent(nextX, 50),
      positionY: clampFocalPercent(nextY, 50),
    });
  };

  const handleResetFraming = () => {
    setIsAdjustingFocal(false);
    updateAttributes({
      fit: DEFAULT_GALLERY_IMAGE_PRESENTATION.fit,
      positionX: DEFAULT_GALLERY_IMAGE_PRESENTATION.positionX,
      positionY: DEFAULT_GALLERY_IMAGE_PRESENTATION.positionY,
      frameRatio: "auto",
    });
  };

  // Ajuste focal directo con puntero sobre la imagen cuando el modo de encuadre focal está activo
  const handleFocalPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isFocalAdjustActive) {
      return;
    }
    if (e.pointerType !== "touch" && e.pointerType !== "pen" && e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (
      target.closest("button") ||
      target.closest('[data-testid="image-move-handle"]') ||
      target.closest('[data-testid="image-resize-handle"]')
    ) {
      return;
    }

    e.preventDefault();
    e.stopPropagation();

    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // ignore en entornos sin pointer capture (ej. JSDOM)
    }

    const box = frameBoxRef.current;
    const rect = box?.getBoundingClientRect();
    const boxW = rect?.width || 300;
    const boxH = rect?.height || 200;
    const startX = e.clientX;
    const startY = e.clientY;
    const initPosX = visualStyles.presentation.positionX;
    const initPosY = visualStyles.presentation.positionY;

    setIsDraggingFocal(true);

    const onMove = (moveEv: PointerEvent) => {
      moveEv.preventDefault();
      const dxPct = ((moveEv.clientX - startX) / Math.max(boxW, 1)) * 100;
      const dyPct = ((moveEv.clientY - startY) / Math.max(boxH, 1)) * 100;
      // Arrastrar hacia la derecha revela más del lado izquierdo (misma ergonomía que EditorialGalleryView)
      const nextX = clampFocalPercent(initPosX - dxPct, initPosX);
      const nextY = clampFocalPercent(initPosY - dyPct, initPosY);
      updateAttributes({ positionX: nextX, positionY: nextY });
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      setIsDraggingFocal(false);
    };

    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  // Sincronizar inputs si los atributos externos cambian
  const prevAltRef = useRef(alt);
  useEffect(() => {
    if (prevAltRef.current !== alt) {
      prevAltRef.current = alt;
      setAltInput(alt || "");
    }
  }, [alt]);

  const prevCaptionRef = useRef(caption);
  useEffect(() => {
    if (prevCaptionRef.current !== caption) {
      prevCaptionRef.current = caption;
      setCaptionInput(caption || "");
    }
  }, [caption]);

  // Manejo de cancelación de subida
  const handleCancelUpload = useCallback(() => {
    if (uploadId && storage?.cancelUpload) {
      storage.cancelUpload(uploadId);
    } else {
      deleteNode();
    }
  }, [uploadId, storage, deleteNode]);

  // Manejo de reintento de subida
  const handleRetryUpload = useCallback(() => {
    if (uploadId && storage?.retryUpload) {
      storage.retryUpload(uploadId);
    }
  }, [uploadId, storage]);

  // Manejo de cambio de layout (independiente de textWrap)
  const handleLayoutChange = (newLayout: DocumentImageLayout) => {
    updateAttributes({ layout: newLayout });
  };

  // Manejo de cambio de ajuste del texto (independiente de layout)
  const handleTextWrapChange = (nextWrap: DocumentImageTextWrap) => {
    updateAttributes({ textWrap: nextWrap });
  };

  // Manejo de guardado de texto alternativo
  const handleSaveAlt = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    updateAttributes({ alt: altInput.trim() || null });
    setShowAltPopover(false);
  };

  // Manejo de guardado de pie de foto (caption)
  const handleSaveCaption = () => {
    updateAttributes({ caption: captionInput.trim() || null });
    setIsEditingCaption(false);
  };

  // Estados de movimiento directo mediante Drag & Drop y Previsualización WYSIWYG
  const [isDragging, setIsDragging] = useState(false);
  const [dropTarget, setDropTarget] = useState<ImageDropTargetResult | null>(null);
  const [dragGhost, setDragGhost] = useState<{ x: number; y: number } | null>(null);
  const [canvasSheetEl, setCanvasSheetEl] = useState<HTMLElement | null>(null);
  const [dragDimensions, setDragDimensions] = useState<{ width: number; height: number }>({
    width: 400,
    height: 240,
  });
  const [grabOffset, setGrabOffset] = useState<{ x: number; y: number }>({ x: 20, y: 20 });

  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const isDragActiveRef = useRef(false);
  const autoScrollRafRef = useRef<number | null>(null);
  const autoScrollSpeedRef = useRef(0);
  const latestCoordsRef = useRef<{ x: number; y: number } | null>(null);

  // Limpieza de auto-scroll en desmontaje
  useEffect(() => {
    return () => {
      if (autoScrollRafRef.current !== null) {
        window.cancelAnimationFrame(autoScrollRafRef.current);
      }
    };
  }, []);

  // Manejo de clic o interacción de puntero sobre la superficie de la imagen:
  // EXCLUSIVAMENTE SELECCIONAR (Flujo de dos pasos: seleccionar primero, mover después desde el handle dedicado)
  const handleContainerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Si la interacción es en botones, formularios, popovers o tiradores, no interferir
    const target = e.target as HTMLElement;
    if (
      target.closest("button") ||
      target.closest("input") ||
      target.closest("form") ||
      target.closest('[data-testid="image-resize-handle"]') ||
      target.closest('[data-testid="image-move-handle"]') ||
      target.closest('[data-testid="document-image-toolbar"]')
    ) {
      return;
    }

    // Solo botón principal en mouse; permitir toque y lápiz
    if (e.pointerType !== "touch" && e.pointerType !== "pen" && e.button !== 0) return;

    // Seleccionar el nodo en ProseMirror sin iniciar ningún movimiento ni mutación
    const sourcePos = typeof getPos === "function" ? getPos() : undefined;
    if (sourcePos !== undefined && editor) {
      try {
        editor.commands.setNodeSelection(sourcePos);
      } catch {
        // Ignorar
      }
    }
  };

  // Iniciar interacción de movimiento con el puntero EXCLUSIVAMENTE desde image-move-handle
  const handleMovePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Solo botón principal en mouse; permitir toque y lápiz
    if (e.pointerType !== "touch" && e.pointerType !== "pen" && e.button !== 0) return;
    if (
      isResizing ||
      isEditingCaption ||
      showAltPopover ||
      showFramingPopover ||
      isAdjustingFocal ||
      replaceState.status === "uploading"
    ) {
      return;
    }

    e.preventDefault();
    e.stopPropagation();

    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // ignore en entornos sin pointer capture
    }

    const sourcePos = typeof getPos === "function" ? getPos() : undefined;
    if (sourcePos === undefined) return;

    // Asegurar que la imagen queda seleccionada al interactuar con el tirador de movimiento
    if (editor) {
      try {
        editor.commands.setNodeSelection(sourcePos);
      } catch {
        // Ignorar
      }
    }

    const canvasSheet =
      (imageContainerRef.current?.closest(".document-canvas-sheet") as HTMLElement | null) ||
      (imageContainerRef.current?.parentElement as HTMLElement | null) ||
      (typeof document !== "undefined" ? document.body : null);
    const workbench = imageContainerRef.current?.closest(".document-workbench") as HTMLElement | null;
    setCanvasSheetEl(canvasSheet);

    // Calcular dimensiones reales renderizadas y offset exacto del punto de agarre
    const containerRect = imageContainerRef.current?.getBoundingClientRect();
    const currentW = containerRect?.width || imageContainerRef.current?.offsetWidth || 400;
    const currentH = containerRect?.height || imageContainerRef.current?.offsetHeight || 240;

    const offsetX = containerRect ? e.clientX - containerRect.left : 20;
    const offsetY = containerRect ? e.clientY - containerRect.top : 20;

    setDragDimensions({ width: Math.round(currentW), height: Math.round(currentH) });
    setGrabOffset({
      x: Math.max(10, Math.min(Math.round(currentW) - 10, Math.round(offsetX))),
      y: Math.max(10, Math.min(Math.round(currentH) - 10, Math.round(offsetY))),
    });

    pointerStartRef.current = { x: e.clientX, y: e.clientY };
    isDragActiveRef.current = false;
    latestCoordsRef.current = { x: e.clientX, y: e.clientY };

    const handlePointerMove = (moveEvent: PointerEvent) => {
      if (!pointerStartRef.current) return;
      latestCoordsRef.current = { x: moveEvent.clientX, y: moveEvent.clientY };

      const dx = moveEvent.clientX - pointerStartRef.current.x;
      const dy = moveEvent.clientY - pointerStartRef.current.y;
      const distance = Math.hypot(dx, dy);

      // Umbral de 4px para distinguir interacción accidental de arrastre intencionado
      if (!isDragActiveRef.current && distance > 4) {
        isDragActiveRef.current = true;
        setIsDragging(true);
        moveEvent.preventDefault();
      }

      if (isDragActiveRef.current) {
        moveEvent.preventDefault();
        setDragGhost({ x: moveEvent.clientX, y: moveEvent.clientY });

        if (editor && canvasSheet) {
          const targetResult = findImageDropTarget(
            editor,
            moveEvent.clientX,
            moveEvent.clientY,
            sourcePos,
            canvasSheet,
          );

          if (targetResult && targetResult.isValid) {
            setDropTarget(targetResult);
          } else {
            setDropTarget(null);
          }
        }

        // Auto-scroll del contenedor desplazable .document-workbench
        if (workbench) {
          const speed = calculateAutoScrollSpeed(moveEvent.clientY, workbench);
          autoScrollSpeedRef.current = speed;

          if (speed !== 0 && autoScrollRafRef.current === null) {
            const runAutoScroll = () => {
              if (autoScrollSpeedRef.current !== 0 && workbench && isDragActiveRef.current) {
                workbench.scrollTop += autoScrollSpeedRef.current;
                if (latestCoordsRef.current && editor && canvasSheet) {
                  const updated = findImageDropTarget(
                    editor,
                    latestCoordsRef.current.x,
                    latestCoordsRef.current.y,
                    sourcePos,
                    canvasSheet,
                  );
                  if (updated && updated.isValid) {
                    setDropTarget(updated);
                  } else {
                    setDropTarget(null);
                  }
                }
                autoScrollRafRef.current = window.requestAnimationFrame(runAutoScroll);
              } else {
                autoScrollRafRef.current = null;
              }
            };
            autoScrollRafRef.current = window.requestAnimationFrame(runAutoScroll);
          }
        }
      }
    };

    const handleScroll = () => {
      if (!isDragActiveRef.current || !latestCoordsRef.current || !editor || !canvasSheet) return;
      const updated = findImageDropTarget(
        editor,
        latestCoordsRef.current.x,
        latestCoordsRef.current.y,
        sourcePos,
        canvasSheet,
      );
      if (updated && updated.isValid) {
        setDropTarget(updated);
      } else {
        setDropTarget(null);
      }
    };

    const cleanup = () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handleCancel);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("blur", handleCancel);
      window.removeEventListener("scroll", handleScroll, { capture: true });

      if (autoScrollRafRef.current !== null) {
        window.cancelAnimationFrame(autoScrollRafRef.current);
        autoScrollRafRef.current = null;
      }
      autoScrollSpeedRef.current = 0;
      pointerStartRef.current = null;
      isDragActiveRef.current = false;
      setIsDragging(false);
      setDropTarget(null);
      setDragGhost(null);
    };

    const handlePointerUp = (upEvent: PointerEvent) => {
      if (isDragActiveRef.current && editor && canvasSheet) {
        const finalTarget = findImageDropTarget(
          editor,
          upEvent.clientX,
          upEvent.clientY,
          sourcePos,
          canvasSheet,
        );

        if (finalTarget && finalTarget.isValid && finalTarget.targetPos >= 0) {
          editor.commands.moveDocumentImage(sourcePos, finalTarget.targetPos);
        }
      }

      cleanup();
    };

    const handleCancel = () => {
      cleanup();
    };

    const handleKeyDown = (keyEvent: KeyboardEvent) => {
      if (keyEvent.key === "Escape") {
        keyEvent.preventDefault();
        cleanup();
      }
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: false });
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handleCancel);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("blur", handleCancel);
    window.addEventListener("scroll", handleScroll, { capture: true, passive: true });
  };

  // Iniciar redimensionamiento libre continuo con el puntero
  const handleResizeStart = (e: React.PointerEvent<HTMLDivElement>) => {
    // Solo botón principal en mouse; permitir toque y lápiz
    if (e.pointerType !== "touch" && e.pointerType !== "pen" && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();

    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // ignore en entornos sin pointer capture
    }

    // Obtener contenedor editorial de referencia (.document-canvas-sheet)
    const canvasSheet =
      (imageContainerRef.current?.closest(".document-canvas-sheet") as HTMLElement | null) ||
      imageContainerRef.current?.parentElement ||
      null;

    const containerWidthPx = canvasSheet?.clientWidth || 800;
    const currentWidthPx = imageContainerRef.current?.offsetWidth || Math.round(containerWidthPx * 0.5);

    // Determinar porcentaje inicial
    let initialPct = Math.round((currentWidthPx / containerWidthPx) * 100);
    if (typeof width === "string" && width.endsWith("%")) {
      const parsed = parseFloat(width);
      if (!isNaN(parsed) && parsed > 0) {
        initialPct = Math.round(parsed);
      }
    }
    initialPct = Math.max(15, Math.min(100, initialPct));

    resizeStartRef.current = {
      startX: e.clientX,
      startWidthPx: currentWidthPx,
      containerWidthPx,
      initialWidthAttr: width,
    };
    latestResizePctRef.current = initialPct;

    setIsResizing(true);
    setPreviewWidth(currentWidthPx);
    setResizePreviewPct(initialPct);

    const handlePointerMove = (moveEvent: PointerEvent) => {
      if (!resizeStartRef.current) return;
      moveEvent.preventDefault();

      const deltaX = moveEvent.clientX - resizeStartRef.current.startX;
      const newWidthPx = resizeStartRef.current.startWidthPx + deltaX;
      const containerW = resizeStartRef.current.containerWidthPx;

      // Cálculo continuo proporcional relativo al ancho del contenedor editorial
      const targetPct = Math.round((newWidthPx / containerW) * 100);
      // Mínimo 15% (legibilidad y espacio de controles), máximo 100% (evita desbordamiento)
      const clampedPct = Math.max(15, Math.min(100, targetPct));

      latestResizePctRef.current = clampedPct;
      setResizePreviewPct(clampedPct);

      // Ancho en píxeles provisional para actualización visual fluida durante arrastre
      const previewPx = Math.round((clampedPct / 100) * containerW);
      setPreviewWidth(previewPx);
    };

    const cleanupResize = () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handleCancelResize);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("blur", handleCancelResize);

      setIsResizing(false);
      setPreviewWidth(null);
      setResizePreviewPct(null);
      resizeStartRef.current = null;
      latestResizePctRef.current = null;
    };

    const handlePointerUp = () => {
      const finalPct = latestResizePctRef.current;
      cleanupResize();

      if (finalPct !== null && !isNaN(finalPct)) {
        // Consolidar el nuevo tamaño como porcentaje canónico en un solo paso atómico de Undo/Redo
        updateAttributes({ width: `${finalPct}%`, height: null });
      }
    };

    const handleCancelResize = () => {
      // Cancelar restaura el tamaño original sin modificar atributos
      cleanupResize();
    };

    const handleKeyDown = (keyEvent: KeyboardEvent) => {
      if (keyEvent.key === "Escape") {
        keyEvent.preventDefault();
        handleCancelResize();
      }
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: false });
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handleCancelResize);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("blur", handleCancelResize);
  };

  // Ajuste de presets de tamaño rápido (25%, 50%, 75%, 100%)
  const handleApplyWidthPreset = (preset: "25%" | "50%" | "75%" | "100%") => {
    updateAttributes({ width: preset, height: null });
  };

  // Clases CSS según alineación (layout) y ajuste de texto independiente (textWrap)
  const getLayoutClasses = (
    currentLayout: DocumentImageLayout,
    currentTextWrap: DocumentImageTextWrap,
  ) => {
    const isBelow = currentTextWrap === "below";
    switch (currentLayout) {
      case "float-left":
        return isBelow
          ? "doc-image--align-left doc-image--wrap-below float-none clear-both block ml-0 mr-auto my-6 max-w-full"
          : "doc-image--float-left float-left mr-6 mb-4 my-2 max-w-full sm:max-w-[50%]";
      case "float-right":
        return isBelow
          ? "doc-image--align-right doc-image--wrap-below float-none clear-both block ml-auto mr-0 my-6 max-w-full"
          : "doc-image--float-right float-right ml-6 mb-4 my-2 max-w-full sm:max-w-[50%]";
      case "full-width":
        return `doc-image--full-width ${isBelow ? "doc-image--wrap-below " : ""}w-full my-6 clear-both block`;
      case "block-center":
      default:
        return `doc-image--block-center ${isBelow ? "doc-image--wrap-below " : ""}my-6 mx-auto block text-center clear-both max-w-full`;
    }
  };

  const buttonBase =
    "inline-flex items-center justify-center min-w-[34px] min-h-[34px] sm:min-w-[28px] sm:min-h-[28px] p-1.5 rounded-md text-[var(--foreground)] hover:bg-[var(--surface-secondary)] transition-colors disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-primary text-xs cursor-pointer";
  const buttonActive = "bg-primary/15 text-primary font-semibold hover:bg-primary/20";

  const resolvedWidth = previewWidth ? `${previewWidth}px` : width ? (typeof width === "number" ? `${width}px` : width) : undefined;
  const isSideBelow =
    (layout === "float-left" || layout === "float-right") &&
    normalizedTextWrap === "below";
  const isSideBelowNoWidth = isSideBelow && !resolvedWidth;

  return (
    <NodeViewWrapper
      as="figure"
      data-node="documentImage"
      data-layout={layout}
      data-text-wrap={normalizedTextWrap}
      data-upload-id={uploadId || undefined}
      className={`document-image-node-view doc-image relative group transition-shadow select-none ${getLayoutClasses(
        layout,
        normalizedTextWrap,
      )}`}
      style={{
        width:
          layout === "full-width"
            ? "100%"
            : resolvedWidth || (isSideBelowNoWidth ? "50%" : isFramed ? "100%" : undefined),
        maxWidth: "100%",
        ...(isSideBelow
          ? {
              float: "none" as const,
              clear: "both" as const,
              display: "block",
              marginLeft: layout === "float-right" ? "auto" : "0px",
              marginRight: layout === "float-left" ? "auto" : "0px",
            }
          : {}),
      }}
    >
      <div
        ref={imageContainerRef}
        data-testid="image-move-zone"
        onPointerDown={handleContainerPointerDown}
        className={`relative ${
          isFramed || layout === "full-width" || Boolean(resolvedWidth) || isSideBelowNoWidth
            ? "block w-full"
            : "inline-block"
        } rounded-lg overflow-visible transition-shadow ${
          isDragging ? "opacity-35 ring-2 ring-dashed ring-primary cursor-move" : ""
        } ${
          isResizing
            ? "select-none ring-2 ring-primary/60 cursor-ew-resize"
            : !isDragging && selected && !isUploading && !isError
            ? "ring-2 ring-primary ring-offset-2 shadow-md cursor-default"
            : "cursor-pointer hover:ring-1 hover:ring-primary/40"
        }`}
      >
        {/* 1. Barra contextual flotante adaptable cuando la imagen está seleccionada */}
        {isToolbarOpen && (
          <div
            ref={toolbarRef}
            data-testid="document-image-toolbar"
            role="toolbar"
            aria-label="Herramientas de imagen"
            draggable={false}
            onDragStart={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onMouseDown={(e) => {
              const target = e.target as HTMLElement;
              const isNativeControl =
                target.tagName === "INPUT" ||
                target.tagName === "TEXTAREA" ||
                target.tagName === "SELECT" ||
                target.tagName === "LABEL";
              if (!isNativeControl) {
                e.preventDefault();
              }
              e.stopPropagation();
            }}
            onPointerDown={(e) => {
              e.stopPropagation();
            }}
            style={
              toolbarFloat.isPositioned
                ? {
                    position: toolbarFloat.strategy,
                    left: `${toolbarFloat.x}px`,
                    top: `${toolbarFloat.y}px`,
                    maxWidth: `${toolbarFloat.maxWidth}px`,
                  }
                : undefined
            }
            className={`${
              toolbarFloat.isPositioned
                ? "z-50"
                : "absolute -top-12 left-1/2 -translate-x-1/2 z-30"
            } flex flex-wrap items-center justify-center gap-0.5 p-1 rounded-xl border border-[var(--border)] bg-[var(--overlay)] text-[var(--overlay-foreground)] shadow-xl ring-1 ring-black/5 [.dark_&]:ring-white/10 max-w-[calc(100vw-16px)] select-none`}
          >
            {/* Grupo 1: Alineación de imagen */}
            <div className="flex items-center gap-0.5" role="group" aria-label="Alineación de imagen">
              <button
                type="button"
                data-testid="image-btn-float-left"
                onClick={() => handleLayoutChange("float-left")}
                className={`${buttonBase} ${layout === "float-left" ? buttonActive : ""}`}
                title="Alinear a la izquierda"
                aria-label="Alinear a la izquierda"
                aria-pressed={layout === "float-left"}
              >
                <AlignLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-testid="image-btn-block-center"
                onClick={() => handleLayoutChange("block-center")}
                className={`${buttonBase} ${layout === "block-center" ? buttonActive : ""}`}
                title="Centrar imagen"
                aria-label="Centrar"
                aria-pressed={layout === "block-center"}
              >
                <AlignCenter className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-testid="image-btn-float-right"
                onClick={() => handleLayoutChange("float-right")}
                className={`${buttonBase} ${layout === "float-right" ? buttonActive : ""}`}
                title="Alinear a la derecha"
                aria-label="Alinear a la derecha"
                aria-pressed={layout === "float-right"}
              >
                <AlignRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-testid="image-btn-full-width"
                onClick={() => handleLayoutChange("full-width")}
                className={`${buttonBase} ${layout === "full-width" ? buttonActive : ""}`}
                title="Ancho completo"
                aria-label="Ancho completo"
                aria-pressed={layout === "full-width"}
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="h-4 w-[1px] bg-[var(--border)] mx-0.5 hidden sm:block" aria-hidden="true" />

            {/* Grupo 1B: Ajuste del texto independiente (Fase 5.4: solo aplica y se muestra en alineación lateral) */}
            {(layout === "float-left" || layout === "float-right") && (
              <>
                <div
                  className="flex items-center gap-0.5 bg-[var(--surface-secondary)] rounded-lg p-0.5 border border-[var(--border)]"
                  role="group"
                  aria-label="Ajuste del texto"
                >
                  <button
                    type="button"
                    data-testid="image-btn-wrap-around"
                    onClick={() => handleTextWrapChange("wrap")}
                    aria-pressed={normalizedTextWrap === "wrap"}
                    aria-label="Rodear imagen"
                    title="Rodear imagen: el texto fluye al costado de la imagen"
                    className={`inline-flex items-center gap-1 min-h-[30px] sm:min-h-[24px] px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors cursor-pointer ${
                      normalizedTextWrap === "wrap"
                        ? "bg-primary text-white font-semibold shadow-xs"
                        : "text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--overlay)]/70"
                    }`}
                  >
                    <WrapText className="w-3 h-3 shrink-0 pointer-events-none" />
                    <span className="pointer-events-none">Rodear</span>
                  </button>
                  <button
                    type="button"
                    data-testid="image-btn-wrap-below"
                    onClick={() => handleTextWrapChange("below")}
                    aria-pressed={normalizedTextWrap === "below"}
                    aria-label="Debajo de imagen"
                    title="Debajo de imagen: conserva la alineación pero el texto siguiente comienza debajo"
                    className={`inline-flex items-center gap-1 min-h-[30px] sm:min-h-[24px] px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors cursor-pointer ${
                      normalizedTextWrap === "below"
                        ? "bg-primary text-white font-semibold shadow-xs"
                        : "text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--overlay)]/70"
                    }`}
                  >
                    <svg
                      className="w-3 h-3 shrink-0 pointer-events-none"
                      viewBox="0 0 16 16"
                      fill="none"
                      aria-hidden="true"
                    >
                      <rect
                        x="2.5"
                        y="2"
                        width="7"
                        height="5.5"
                        rx="1"
                        stroke="currentColor"
                        strokeWidth="1.5"
                      />
                      <path
                        d="M2.5 11H13.5M2.5 14H11"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                      />
                    </svg>
                    <span className="pointer-events-none">Debajo</span>
                  </button>
                </div>

                <div className="h-4 w-[1px] bg-[var(--border)] mx-0.5 hidden sm:block" aria-hidden="true" />
              </>
            )}

            {/* Grupo 2: Presets de tamaño + ajuste fino accesible (-5% / +5%) */}
            <div className="flex items-center gap-0.5" role="group" aria-label="Tamaño de imagen">
              <button
                type="button"
                data-testid="image-btn-size-decrease"
                onClick={() => handleStepWidth(-5)}
                disabled={getCurrentWidthPercent() <= 15}
                className={buttonBase}
                title="Reducir ancho 5%"
                aria-label="Reducir ancho de imagen"
              >
                <Minus className="w-3 h-3" />
              </button>
              {(["25%", "50%", "75%", "100%"] as const).map((pct) => (
                <button
                  key={pct}
                  type="button"
                  data-testid={`image-btn-size-${pct}`}
                  onClick={() => handleApplyWidthPreset(pct)}
                  className={`min-h-[30px] sm:min-h-[26px] px-1.5 py-0.5 text-[10px] rounded font-medium transition-colors cursor-pointer ${
                    width === pct
                      ? "bg-primary text-white font-semibold shadow-xs"
                      : "text-[var(--muted)] hover:bg-[var(--surface-secondary)] hover:text-[var(--foreground)]"
                  }`}
                  title={`Tamaño ${pct}`}
                  aria-pressed={width === pct}
                >
                  {pct}
                </button>
              ))}
              <button
                type="button"
                data-testid="image-btn-size-increase"
                onClick={() => handleStepWidth(5)}
                disabled={getCurrentWidthPercent() >= 100}
                className={buttonBase}
                title="Aumentar ancho 5%"
                aria-label="Aumentar ancho de imagen"
              >
                <Plus className="w-3 h-3" />
              </button>

              {/* Indicador de tamaño personalizado cuando no coincide con los presets */}
              {width &&
                !(["25%", "50%", "75%", "100%"] as readonly (string | number)[]).includes(width) && (
                  <span
                    data-testid="image-custom-size-indicator"
                    className="px-1.5 py-0.5 text-[10px] rounded bg-[var(--surface-secondary)] text-[var(--foreground)] font-semibold border border-[var(--border)] tabular-nums"
                    title="Tamaño libre personalizado"
                  >
                    {typeof width === "number" ? `${width}px` : width}
                  </span>
                )}
            </div>

            <div className="h-4 w-[1px] bg-[var(--border)] mx-0.5 hidden sm:block" aria-hidden="true" />

            {/* Grupo 3: Movimiento accesible arriba / abajo (alternativa táctil al arrastre) */}
            <div className="flex items-center gap-0.5" role="group" aria-label="Reordenar bloque de imagen">
              <button
                type="button"
                data-testid="image-btn-move-up"
                onClick={() => handleStepMove("up")}
                disabled={!moveBounds.canMoveUp}
                className={buttonBase}
                title="Subir imagen un bloque"
                aria-label="Mover imagen hacia arriba"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-testid="image-btn-move-down"
                onClick={() => handleStepMove("down")}
                disabled={!moveBounds.canMoveDown}
                className={buttonBase}
                title="Bajar imagen un bloque"
                aria-label="Mover imagen hacia abajo"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="h-4 w-[1px] bg-[var(--border)] mx-0.5 hidden sm:block" aria-hidden="true" />

            {/* Grupo 4: Metadatos, Encuadre y Reemplazo */}
            {/* Texto alternativo (Alt) */}
            <div className="relative">
              <button
                ref={altBtnRef}
                type="button"
                data-testid="image-btn-alt"
                onClick={() => {
                  setShowAltPopover(!showAltPopover);
                  setShowFramingPopover(false);
                }}
                className={`${buttonBase} ${alt ? buttonActive : ""}`}
                title="Texto alternativo accesible"
                aria-label="Editar texto alternativo"
                aria-expanded={showAltPopover}
              >
                <FileText className="w-3.5 h-3.5" />
              </button>

              {showAltPopover && (
                <div
                  ref={altPopoverRef}
                  style={
                    altPopoverFloat.isPositioned
                      ? {
                          position: altPopoverFloat.strategy,
                          left: `${altPopoverFloat.x}px`,
                          top: `${altPopoverFloat.y}px`,
                          maxWidth: `${altPopoverFloat.maxWidth}px`,
                          maxHeight: `${altPopoverFloat.maxHeight}px`,
                        }
                      : undefined
                  }
                  className={`${
                    altPopoverFloat.isPositioned
                      ? "z-[60]"
                      : "absolute top-full left-1/2 -translate-x-1/2 mt-1.5 z-40"
                  } p-2.5 bg-[var(--overlay)] text-[var(--overlay-foreground)] rounded-xl shadow-2xl border border-[var(--border)] ring-1 ring-black/10 [.dark_&]:ring-white/10 w-64 max-w-[calc(100vw-16px)] overflow-y-auto`}
                  role="dialog"
                  aria-label="Texto alternativo"
                >
                  <form onSubmit={handleSaveAlt} className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-[var(--foreground)]">
                      Texto alternativo (Alt)
                    </div>
                    <input
                      type="text"
                      data-testid="image-alt-input"
                      value={altInput}
                      onChange={(e) => setAltInput(e.target.value)}
                      placeholder="Descripción accesible de la imagen"
                      className="w-full px-2 py-1 text-xs rounded border border-[var(--border)] bg-[var(--surface-secondary)] text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-primary"
                      autoFocus
                    />
                    <div className="flex justify-end gap-1 pt-1">
                      <button
                        type="button"
                        onClick={() => setShowAltPopover(false)}
                        className="px-2 py-0.5 text-[11px] text-[var(--muted)] hover:bg-[var(--surface-secondary)] hover:text-[var(--foreground)] rounded"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        data-testid="image-alt-save-btn"
                        className="px-2 py-0.5 text-[11px] bg-primary text-white font-medium rounded hover:bg-primary/90"
                      >
                        Guardar
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>

            {/* Leyenda / Pie de foto */}
            <button
              type="button"
              data-testid="image-btn-caption"
              onClick={() => setIsEditingCaption(!isEditingCaption)}
              className={`${buttonBase} ${caption ? buttonActive : ""}`}
              title="Añadir o editar pie de foto"
              aria-label="Pie de foto"
            >
              <Type className="w-3.5 h-3.5" />
            </button>

            {/* Encuadre, ajuste y esquinas (Fase 5.2.2 + 5.2.3) */}
            <div className="relative">
              <button
                ref={framingBtnRef}
                type="button"
                data-testid="image-btn-framing"
                onClick={() => {
                  setShowFramingPopover(!showFramingPopover);
                  setShowAltPopover(false);
                }}
                className={`${buttonBase} ${
                  showFramingPopover || hasCustomFraming || Boolean(normalizedRadius)
                    ? buttonActive
                    : ""
                }`}
                title="Encuadre, proporción y esquinas"
                aria-label="Encuadre y bordes"
                aria-expanded={showFramingPopover}
              >
                <Crop className="w-3.5 h-3.5" />
              </button>

              {showFramingPopover && (
                <div
                  ref={framingPopoverRef}
                  data-testid="image-framing-popover"
                  role="dialog"
                  aria-label="Encuadre y bordes de imagen"
                  style={
                    framingPopoverFloat.isPositioned
                      ? {
                          position: framingPopoverFloat.strategy,
                          left: `${framingPopoverFloat.x}px`,
                          top: `${framingPopoverFloat.y}px`,
                          maxWidth: `${framingPopoverFloat.maxWidth}px`,
                          maxHeight: `${framingPopoverFloat.maxHeight}px`,
                        }
                      : undefined
                  }
                  className={`${
                    framingPopoverFloat.isPositioned
                      ? "z-[60]"
                      : "absolute top-full left-1/2 -translate-x-1/2 mt-1.5 z-40"
                  } p-3 bg-[var(--overlay)] text-[var(--overlay-foreground)] rounded-xl shadow-2xl border border-[var(--border)] ring-1 ring-black/10 [.dark_&]:ring-white/10 w-72 max-w-[calc(100vw-16px)] overflow-y-auto space-y-3 text-left`}
                >
                  {/* 1. Esquinas / Radio de borde */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-[var(--foreground)]">
                      Esquinas
                    </div>
                    <div className="grid grid-cols-4 gap-1">
                      {DOCUMENT_IMAGE_RADIUS_PRESETS.map((preset) => {
                        const isActive = effectiveRadius === preset.value;
                        return (
                          <button
                            key={preset.value}
                            type="button"
                            data-testid={`image-radius-${preset.value}`}
                            onClick={() => handleRadiusChange(preset.value)}
                            className={`px-1.5 py-1 text-[10px] rounded-md border font-medium transition-colors cursor-pointer ${
                              isActive
                                ? "bg-primary text-white border-primary font-semibold shadow-xs"
                                : "border-[var(--border)] bg-[var(--surface-secondary)] text-[var(--foreground)] hover:bg-[var(--surface-tertiary)]"
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 2. Proporción del marco */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-[var(--foreground)]">
                      Proporción del marco
                    </div>
                    <div className="grid grid-cols-5 gap-1">
                      {DOCUMENT_IMAGE_FRAME_RATIO_OPTIONS.map((opt) => {
                        const isActive = normalizedFrameRatio === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            data-testid={`image-ratio-${opt.value}`}
                            onClick={() => handleFrameRatioChange(opt.value)}
                            className={`px-1 py-1 text-[10px] rounded-md border font-medium transition-colors cursor-pointer ${
                              isActive
                                ? "bg-primary text-white border-primary font-semibold shadow-xs"
                                : "border-[var(--border)] bg-[var(--surface-secondary)] text-[var(--foreground)] hover:bg-[var(--surface-tertiary)]"
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 3. Ajuste Cover / Contain y Punto Focal */}
                  {isFramed ? (
                    <>
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-semibold text-[var(--foreground)]">
                          Ajuste en el marco
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            data-testid="image-fit-cover"
                            onClick={() => handleFitChange("cover")}
                            className={`px-2 py-1 text-[11px] rounded-md border font-medium transition-colors cursor-pointer ${
                              visualStyles.presentation.fit === "cover"
                                ? "bg-primary text-white border-primary font-semibold shadow-xs"
                                : "border-[var(--border)] bg-[var(--surface-secondary)] text-[var(--foreground)] hover:bg-[var(--surface-tertiary)]"
                            }`}
                          >
                            Cubrir
                          </button>
                          <button
                            type="button"
                            data-testid="image-fit-contain"
                            onClick={() => handleFitChange("contain")}
                            className={`px-2 py-1 text-[11px] rounded-md border font-medium transition-colors cursor-pointer ${
                              visualStyles.presentation.fit === "contain"
                                ? "bg-primary text-white border-primary font-semibold shadow-xs"
                                : "border-[var(--border)] bg-[var(--surface-secondary)] text-[var(--foreground)] hover:bg-[var(--surface-tertiary)]"
                            }`}
                          >
                            Contener
                          </button>
                        </div>
                      </div>

                      {visualStyles.presentation.fit === "cover" && (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-semibold text-[var(--foreground)]">
                              Punto focal
                            </span>
                            <button
                              type="button"
                              data-testid="image-focal-drag-toggle"
                              onClick={() => setIsAdjustingFocal((v) => !v)}
                              className={`px-2 py-0.5 text-[10px] rounded border font-medium transition-colors cursor-pointer ${
                                isFocalAdjustActive
                                  ? "bg-primary text-white border-primary font-semibold shadow-xs"
                                  : "border-[var(--border)] bg-[var(--surface-secondary)] text-[var(--foreground)] hover:bg-[var(--surface-tertiary)]"
                              }`}
                            >
                              {isFocalAdjustActive ? "Listo" : "Arrastrar foto"}
                            </button>
                          </div>

                          <div className="grid grid-cols-5 gap-1">
                            {GALLERY_FOCAL_PRESETS.map((preset) => {
                              const activePreset = getActiveFocalPreset(
                                visualStyles.presentation.positionX,
                                visualStyles.presentation.positionY,
                              );
                              return (
                                <button
                                  key={preset.id}
                                  type="button"
                                  data-testid={`image-focal-preset-${preset.id}`}
                                  onClick={() => {
                                    const coords = getFocalPresetCoords(preset.id);
                                    handleFocalChange(coords.positionX, coords.positionY);
                                  }}
                                  className={`px-1 py-0.5 text-[10px] rounded border transition-colors cursor-pointer ${
                                    activePreset === preset.id
                                      ? "bg-primary text-white border-primary font-semibold shadow-xs"
                                      : "border-[var(--border)] bg-[var(--surface-secondary)] text-[var(--foreground)] hover:bg-[var(--surface-tertiary)]"
                                  }`}
                                >
                                  {preset.label}
                                </button>
                              );
                            })}
                          </div>

                          <div className="space-y-1">
                            <label className="flex items-center justify-between text-[10px] text-[var(--muted)]">
                              <span>Horizontal</span>
                              <span className="tabular-nums font-semibold text-[var(--foreground)]">
                                {visualStyles.presentation.positionX}%
                              </span>
                            </label>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              data-testid="image-focal-x-slider"
                              aria-label="Posición focal horizontal"
                              value={visualStyles.presentation.positionX}
                              onChange={(e) =>
                                handleFocalChange(
                                  Number(e.target.value),
                                  visualStyles.presentation.positionY,
                                )
                              }
                              className="w-full accent-primary h-1.5 cursor-pointer"
                            />
                            <label className="flex items-center justify-between text-[10px] text-[var(--muted)]">
                              <span>Vertical</span>
                              <span className="tabular-nums font-semibold text-[var(--foreground)]">
                                {visualStyles.presentation.positionY}%
                              </span>
                            </label>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              data-testid="image-focal-y-slider"
                              aria-label="Posición focal vertical"
                              value={visualStyles.presentation.positionY}
                              onChange={(e) =>
                                handleFocalChange(
                                  visualStyles.presentation.positionX,
                                  Number(e.target.value),
                                )
                              }
                              className="w-full accent-primary h-1.5 cursor-pointer"
                            />
                          </div>
                        </div>
                      )}
                    </>
                  ) : (
                    <p className="text-[11px] text-[var(--muted)] leading-snug">
                      En proporción <strong className="text-[var(--foreground)]">Original</strong> la imagen conserva sus dimensiones naturales sin recorte. Elige una proporción (16:9, 4:3, 1:1 o 3:4) para ajustar encuadre y punto focal.
                    </p>
                  )}

                  {/* Restablecer encuadre */}
                  <div className="flex items-center justify-between pt-2 border-t border-[var(--border)]">
                    <button
                      type="button"
                      data-testid="image-framing-reset"
                      onClick={handleResetFraming}
                      disabled={!hasCustomFraming}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface-secondary)] rounded disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Restablecer encuadre
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowFramingPopover(false)}
                      className="px-2.5 py-1 text-[11px] bg-primary text-white rounded-md font-medium hover:bg-primary/90 cursor-pointer"
                    >
                      Listo
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Reemplazar imagen (Fase 5.2.1) */}
            <button
              type="button"
              data-testid="image-btn-replace"
              disabled={replaceState.status === "uploading"}
              onClick={() => replaceInputRef.current?.click()}
              className={`${buttonBase} ${
                replaceState.status === "uploading" ? buttonActive : ""
              }`}
              title="Reemplazar imagen conservando su configuración"
              aria-label="Reemplazar imagen"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  replaceState.status === "uploading" ? "animate-spin" : ""
                }`}
              />
            </button>

            <input
              ref={replaceInputRef}
              type="file"
              data-testid="image-replace-input"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleReplaceFileChange}
              className="hidden"
              aria-hidden="true"
            />

            <div className="h-4 w-[1px] bg-[var(--border)] mx-0.5" aria-hidden="true" />

            {/* Eliminar imagen */}
            <button
              type="button"
              data-testid="image-btn-delete"
              onClick={() => deleteNode()}
              className={`${buttonBase} text-[var(--danger)] hover:bg-[var(--danger)]/10`}
              title="Eliminar imagen"
              aria-label="Eliminar imagen"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>

            {/* Salir de la selección (útil en pantallas táctiles) */}
            <button
              type="button"
              data-testid="image-btn-deselect"
              onClick={handleDeselectImage}
              className={buttonBase}
              title="Salir de la selección (Esc)"
              aria-label="Deseleccionar imagen"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* 2. Visualización: Estado de Carga (Uploading) */}
        {isUploading && (
          <div
            data-testid="image-state-uploading"
            className="relative rounded-lg overflow-hidden border border-border/80 bg-muted/40"
          >
            {currentDisplayUrl ? (
              <img
                src={currentDisplayUrl}
                alt={alt || "Subiendo imagen..."}
                className="w-full h-auto object-contain opacity-40 blur-xs transition-opacity"
              />
            ) : (
              <div className="w-64 h-40 flex items-center justify-center bg-muted/50" />
            )}

            {/* Overlay centrado de progreso */}
            <div className="absolute inset-0 flex flex-col items-center justify-center p-4 bg-background/50 backdrop-blur-xs">
              <div className="flex items-center gap-2 mb-2">
                <Loader2 className="w-4 h-4 text-primary animate-spin" />
                <span className="text-xs font-semibold text-foreground">
                  Subiendo imagen... {Math.round(uploadRecord?.progress || 0)}%
                </span>
              </div>

              {/* Barra de progreso */}
              <div className="w-40 h-1.5 bg-muted rounded-full overflow-hidden mb-2">
                <div
                  className="h-full bg-primary transition-all duration-200 ease-out"
                  style={{ width: `${Math.min(100, Math.max(5, uploadRecord?.progress || 0))}%` }}
                />
              </div>

              <button
                type="button"
                data-testid="image-upload-cancel-btn"
                aria-label="Cancelar subida"
                onMouseDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
                onClick={handleCancelUpload}
                className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-destructive px-2 py-0.5 rounded transition-colors"
                title="Cancelar carga"
              >
                <X className="w-3 h-3" />
                Cancelar
              </button>
            </div>
          </div>
        )}

        {/* 3. Visualización: Estado de Error */}
        {isError && (
          <div
            data-testid="image-state-error"
            className="p-4 rounded-xl border-2 border-dashed border-destructive/60 bg-destructive/5 text-destructive flex flex-col items-center justify-center text-center gap-2 min-w-[240px]"
          >
            <div className="flex items-center gap-1.5 font-semibold text-xs">
              <AlertTriangle className="w-4 h-4" />
              <span>Error al subir la imagen</span>
            </div>

            <p className="text-[11px] text-muted-foreground max-w-xs line-clamp-2">
              {uploadRecord?.error?.message || "No se pudo completar la transferencia del archivo."}
            </p>

            <div className="flex items-center gap-2 mt-1">
              <button
                type="button"
                data-testid="image-retry-btn"
                aria-label="Reintentar subida"
                onMouseDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
                onClick={handleRetryUpload}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs bg-primary text-primary-foreground font-medium rounded-md hover:bg-primary/90 shadow-xs"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reintentar
              </button>

              <button
                type="button"
                data-testid="image-error-delete-btn"
                aria-label="Eliminar imagen fallida"
                onMouseDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
                onClick={() => deleteNode()}
                className="inline-flex items-center gap-1 px-2 py-1 text-xs text-muted-foreground hover:text-destructive rounded-md hover:bg-muted"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Eliminar
              </button>
            </div>
          </div>
        )}

        {/* 4. Visualización: Estado Persistido / Normal */}
        {!isUploading && !isError && (
          <div className="relative">
            <div
              ref={frameBoxRef}
              onPointerDown={handleFocalPointerDown}
              data-frame-ratio={normalizedFrameRatio}
              data-fit={visualStyles.presentation.fit}
              className={`relative overflow-hidden ${
                isFramed ? `w-full ${frameAspectClass} ${visualStyles.frameClassName}` : ""
              } ${
                isFocalAdjustActive
                  ? isDraggingFocal
                    ? "cursor-grabbing touch-none ring-2 ring-neon"
                    : "cursor-grab touch-none ring-2 ring-neon/70"
                  : ""
              }`}
              style={{
                borderRadius: effectiveRadius,
                ...(isFramed ? { aspectRatio: normalizedFrameRatio } : {}),
              }}
            >
            <img
              ref={imageElementRef}
              src={src || currentDisplayUrl || ""}
              alt={alt || ""}
              data-testid="document-image-element"
              className={
                isFramed
                  ? `absolute inset-0 w-full h-full shadow-xs transition-transform ${visualStyles.imgClassName}`
                  : "w-full h-auto object-contain shadow-xs transition-transform"
              }
              style={{
                borderRadius: effectiveRadius,
                ...(isFramed ? visualStyles.imgStyle : {}),
              }}
              draggable={false}
            />

            {/* Indicador de modo arrastre focal */}
            {isFocalAdjustActive && (
              <div
                data-testid="image-focal-drag-hint"
                className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 z-20 rounded-md bg-[var(--overlay)] px-2.5 py-1 text-[11px] font-medium text-[var(--overlay-foreground)] border border-[var(--border)] shadow-md whitespace-nowrap"
              >
                Arrastra sobre la foto para ajustar el encuadre ({visualStyles.presentation.positionX}% · {visualStyles.presentation.positionY}%)
              </div>
            )}

            {/* Overlay no destructivo durante reemplazo (conserva la imagen anterior visible debajo) */}
            {replaceState.status === "uploading" && (
              <div
                data-testid="image-replace-uploading"
                className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-2 bg-[var(--overlay)]/90 backdrop-blur-xs p-3"
              >
                <div className="flex items-center gap-2">
                  <Loader2 className="w-4 h-4 text-primary animate-spin" />
                  <span className="text-xs font-semibold text-[var(--foreground)]">
                    Reemplazando imagen... {Math.round(replaceState.progress)}%
                  </span>
                </div>
                <div className="w-36 h-1.5 bg-[var(--surface-tertiary)] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-primary transition-all duration-200"
                    style={{ width: `${Math.min(100, Math.max(10, replaceState.progress))}%` }}
                  />
                </div>
                <button
                  type="button"
                  data-testid="image-replace-cancel-btn"
                  aria-label="Cancelar reemplazo"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                  }}
                  onClick={handleCancelReplace}
                  className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-[var(--muted)] hover:bg-[var(--surface-secondary)] hover:text-[var(--danger)]"
                >
                  <X className="w-3 h-3" />
                  Cancelar
                </button>
              </div>
            )}

            {/* Alerta no destructiva si falla el reemplazo (la imagen anterior se mantiene intacta) */}
            {replaceState.status === "error" && (
              <div
                data-testid="image-replace-error"
                className="absolute inset-x-2 bottom-2 z-30 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--danger)]/50 bg-[var(--overlay)] p-2 text-xs shadow-lg"
              >
                <div className="flex items-center gap-1.5 text-[var(--danger)] min-w-0">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{replaceState.error || "Error al reemplazar"}</span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {replaceState.file && (
                    <button
                      type="button"
                      data-testid="image-replace-retry-btn"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                      }}
                      onClick={handleRetryReplace}
                      className="rounded bg-primary px-2 py-0.5 text-[11px] font-medium text-white hover:bg-primary/90"
                    >
                      Reintentar
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="image-replace-dismiss-btn"
                    aria-label="Cerrar error de reemplazo"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                    }}
                    onClick={handleDismissReplaceError}
                    className="rounded p-0.5 text-[var(--muted)] hover:bg-[var(--surface-secondary)] hover:text-[var(--foreground)]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
            </div>

            {/* Tirador táctil y visual de movimiento en la esquina superior izquierda */}
            <div
              data-testid="image-move-handle"
              onPointerDown={handleMovePointerDown}
              onKeyDown={(e) => {
                if (e.key === "ArrowUp") {
                  e.preventDefault();
                  handleStepMove("up");
                } else if (e.key === "ArrowDown") {
                  e.preventDefault();
                  handleStepMove("down");
                }
              }}
              className={`absolute top-2 left-2 inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-[30px] sm:min-h-[30px] p-1.5 rounded-lg bg-[var(--overlay)] hover:bg-[var(--surface-secondary)] text-[var(--foreground)] shadow-md border border-[var(--border)] cursor-move touch-none z-20 transition-all select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                selected ? "opacity-100 ring-1 ring-primary/40" : "opacity-0 group-hover:opacity-100"
              }`}
              title="Arrastrar para mover imagen (o usar ↑/↓ con teclado)"
              aria-label="Arrastrar para mover imagen"
              role="button"
              tabIndex={0}
            >
              <Move className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            </div>

            {/* Tirador de redimensionamiento táctil y accesible en esquina inferior derecha */}
            {selected && (
              <>
                <div
                  data-testid="image-resize-handle"
                  role="slider"
                  tabIndex={0}
                  aria-label="Arrastrar para redimensionar imagen"
                  aria-valuemin={15}
                  aria-valuemax={100}
                  aria-valuenow={getCurrentWidthPercent()}
                  aria-valuetext={`${getCurrentWidthPercent()}%`}
                  onPointerDown={handleResizeStart}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
                      e.preventDefault();
                      handleStepWidth(-5);
                    } else if (e.key === "ArrowRight" || e.key === "ArrowUp") {
                      e.preventDefault();
                      handleStepWidth(5);
                    }
                  }}
                  className="absolute -bottom-3 -right-3 sm:-bottom-2 sm:-right-2 w-8 h-8 sm:w-6 sm:h-6 flex items-center justify-center cursor-se-resize touch-none z-20 group/resize focus:outline-none"
                  title="Arrastrar para redimensionar (o ←/→ con teclado)"
                >
                  <span className="w-4 h-4 sm:w-3.5 sm:h-3.5 bg-primary border-2 border-[var(--overlay)] rounded-full shadow-md group-hover/resize:scale-125 group-focus-visible/resize:ring-2 group-focus-visible/resize:ring-primary transition-transform" />
                </div>

                {/* Badge flotante dinámico con el porcentaje en tiempo real durante el resize */}
                {isResizing && resizePreviewPct !== null && (
                  <div
                    data-testid="image-resize-badge"
                    className="pointer-events-none absolute -bottom-9 right-0 z-30 px-2 py-0.5 rounded-md bg-[var(--foreground)] text-[var(--overlay)] text-[11px] font-bold shadow-lg select-none tabular-nums flex items-center gap-1 border border-[var(--border)]"
                  >
                    <span>{resizePreviewPct}%</span>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* 5. Pie de foto / Leyenda editorial (<figcaption>) */}
      {(caption || isEditingCaption) && !isError && (
        <figcaption className="mt-2 text-center text-xs text-[var(--muted)] italic select-text">
          {isEditingCaption ? (
            <div className="inline-flex items-center gap-1 max-w-sm mx-auto">
              <input
                type="text"
                data-testid="image-caption-input"
                value={captionInput}
                onChange={(e) => setCaptionInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleSaveCaption();
                  } else if (e.key === "Escape") {
                    setIsEditingCaption(false);
                  }
                }}
                onBlur={handleSaveCaption}
                placeholder="Escribe el pie de foto..."
                className="px-2 py-1 text-xs text-center border-b border-[var(--border)] bg-transparent text-[var(--foreground)] focus:outline-none focus:border-primary w-full"
                autoFocus
              />
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleSaveCaption();
                }}
                className="p-1.5 hover:text-[var(--foreground)] text-primary cursor-pointer"
                title="Confirmar pie de foto"
                aria-label="Confirmar pie de foto"
              >
                <Check className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <span
              onClick={() => {
                if (selected) setIsEditingCaption(true);
              }}
              onDoubleClick={() => setIsEditingCaption(true)}
              className="cursor-pointer hover:underline underline-offset-2 decoration-[var(--muted)]/50"
              title="Toca cuando esté seleccionada o haz doble clic para editar el pie de foto"
            >
              {caption}
            </span>
          )}
        </figcaption>
      )}

      {/* 6. Previsualización WYSIWYG del destino de inserción (Drop Preview) */}
      {isDragging && dropTarget && canvasSheetEl && createPortal(
        <div
          data-testid="document-image-drop-preview"
          data-layout={layout}
          data-insert-side={dropTarget.insertSide}
          className={`pointer-events-none absolute z-40 transition-all duration-75 rounded-lg border-2 border-dashed border-primary/70 bg-primary/5 dark:bg-primary/10 overflow-hidden flex flex-col items-center justify-center shadow-inner ${
            layout === "full-width"
              ? "w-full"
              : layout === "float-left"
              ? "float-left"
              : layout === "float-right"
              ? "float-right"
              : "mx-auto"
          }`}
          style={getDropPreviewStyle(dropTarget, layout, resolvedWidth, dragDimensions, canvasSheetEl)}
        >
          {/* Línea indicadora de inserción en la ranura (retrocompatible con document-image-drop-indicator) */}
          <div
            data-testid="document-image-drop-indicator"
            className="absolute left-0 right-0 h-1 bg-primary rounded-full shadow-[0_0_8px_rgba(59,130,246,0.8)] z-50 flex items-center justify-between"
            style={{
              top: dropTarget.insertSide === "before" ? 0 : undefined,
              bottom: dropTarget.insertSide === "after" ? 0 : undefined,
            }}
          >
            <div className="w-2.5 h-2.5 bg-primary rounded-full -ml-1 border-2 border-background" />
            <div className="w-2.5 h-2.5 bg-primary rounded-full -mr-1 border-2 border-background" />
          </div>

          {/* Silueta/Watermark del contenido de la imagen */}
          {currentDisplayUrl ? (
            <img
              src={currentDisplayUrl}
              alt=""
              className="w-full h-full object-cover opacity-20 filter grayscale blur-[0.5px]"
            />
          ) : (
            <div className="w-full h-full bg-primary/10 flex items-center justify-center opacity-30">
              <Move className="w-8 h-8 text-primary" />
            </div>
          )}

          {/* Badge editorial central informativo con tamaño y layout */}
          <div className="absolute px-3 py-1 rounded-md bg-background/90 text-primary text-xs font-medium border border-primary/30 shadow-sm backdrop-blur-xs flex items-center gap-1.5 pointer-events-none select-none">
            <span className="font-semibold">
              Destino: {layout === "full-width" ? "Ancho completo" : layout === "float-left" ? "Flotante izquierda" : layout === "float-right" ? "Flotante derecha" : "Centrado"}
            </span>
            <span className="text-muted-foreground">·</span>
            <span className="text-muted-foreground">{resolvedWidth || "75%"}</span>
          </div>

          {/* Guías visuales de flujo de texto para layouts flotantes */}
          {(layout === "float-left" || layout === "float-right") && (
            <div
              data-testid="drop-preview-text-wrapping-guide"
              className={`absolute top-2 bottom-2 w-1.5 border-r border-primary/40 flex flex-col justify-around py-1 ${
                layout === "float-left" ? "right-1" : "left-1 border-l border-r-0"
              }`}
              title="El texto fluirá alrededor"
            >
              <div className="w-1 h-1 rounded-full bg-primary/40 mx-auto" />
              <div className="w-1 h-1 rounded-full bg-primary/40 mx-auto" />
              <div className="w-1 h-1 rounded-full bg-primary/40 mx-auto" />
            </div>
          )}
        </div>,
        canvasSheetEl
      )}

      {/* 7. Representación flotante que acompaña al puntero (Drag Ghost WYSIWYG completo) */}
      {isDragging && dragGhost && typeof document !== "undefined" && createPortal(
        <div
          data-testid="document-image-drag-ghost"
          data-layout={layout}
          className="pointer-events-none fixed z-50 rounded-lg border border-primary/50 bg-background/95 shadow-2xl backdrop-blur-sm select-none opacity-90 scale-[1.02] overflow-hidden transition-transform duration-75"
          style={{
            left: `${dragGhost.x - grabOffset.x}px`,
            top: `${dragGhost.y - grabOffset.y}px`,
            width: `${dragDimensions.width}px`,
            maxWidth: "min(88vw, 800px)",
          }}
        >
          {/* Badge flotante editorial con layout */}
          <div className="absolute top-2 left-2 z-10 px-2 py-0.5 rounded bg-background/90 text-[11px] font-medium text-foreground border border-border shadow-xs backdrop-blur-xs flex items-center gap-1.5">
            <Move className="w-3 h-3 text-primary" />
            <span>Mover imagen</span>
            <span className="text-muted-foreground capitalize">· {layout}</span>
          </div>

          {currentDisplayUrl ? (
            <img
              src={currentDisplayUrl}
              alt=""
              className="w-full h-auto object-contain max-h-[60vh] rounded-t-lg block"
            />
          ) : (
            <div
              className="w-full bg-muted flex items-center justify-center"
              style={{ height: `${Math.min(dragDimensions.height, 240)}px` }}
            >
              <Move className="w-8 h-8 text-primary" />
            </div>
          )}

          {caption && (
            <div className="px-2 py-1 text-center text-xs text-muted-foreground bg-muted/40 border-t border-border/50 truncate">
              {caption}
            </div>
          )}
        </div>,
        document.body
      )}
    </NodeViewWrapper>
  );
}
