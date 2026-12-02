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
} from "lucide-react";
import type { DocumentImageLayout, DocumentImageAttrs } from "./types/document-schema";
import type { DocumentImageUploadRecord } from "./types/editor-api";
import {
  findImageDropTarget,
  calculateAutoScrollSpeed,
  type ImageDropTargetResult,
} from "./utils/image-dnd";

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
  } = attrs;

  // Acceso al storage reactivo del editor
  const storage = (editor?.storage as Record<string, unknown>)?.documentImage as
    | {
        getUploadRecord?: (id: string) => DocumentImageUploadRecord | undefined;
        retryUpload?: (id: string) => Promise<unknown>;
        cancelUpload?: (id: string) => boolean;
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

  // Estados de popovers de metadatos (alt y caption)
  const [showAltPopover, setShowAltPopover] = useState(false);
  const [altInput, setAltInput] = useState(alt || "");
  const [isEditingCaption, setIsEditingCaption] = useState(false);
  const [captionInput, setCaptionInput] = useState(caption || "");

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

  // Manejo de cambio de layout
  const handleLayoutChange = (newLayout: DocumentImageLayout) => {
    updateAttributes({ layout: newLayout });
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

    // Solo botón principal
    if (e.button !== 0) return;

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
    // Solo botón principal (izquierdo o toque primario)
    if (e.button !== 0) return;
    if (isResizing || isEditingCaption || showAltPopover) return;

    e.preventDefault();
    e.stopPropagation();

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
    // Solo botón principal
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();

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

  // Clases CSS según layout editorial
  const getLayoutClasses = (currentLayout: DocumentImageLayout) => {
    switch (currentLayout) {
      case "float-left":
        return "float-left mr-6 mb-4 my-2 max-w-full sm:max-w-[50%]";
      case "float-right":
        return "float-right ml-6 mb-4 my-2 max-w-full sm:max-w-[50%]";
      case "full-width":
        return "w-full my-6 clear-both block";
      case "block-center":
      default:
        return "my-6 mx-auto block text-center clear-both max-w-full";
    }
  };

  const buttonBase =
    "p-1.5 rounded-md text-foreground hover:bg-muted transition-colors disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-1 focus-visible:ring-ring text-xs";
  const buttonActive = "bg-primary/15 text-primary font-semibold hover:bg-primary/20";

  const resolvedWidth = previewWidth ? `${previewWidth}px` : width ? (typeof width === "number" ? `${width}px` : width) : undefined;

  return (
    <NodeViewWrapper
      as="figure"
      data-node="documentImage"
      data-layout={layout}
      data-upload-id={uploadId || undefined}
      className={`document-image-node-view relative group transition-all select-none ${getLayoutClasses(
        layout,
      )}`}
      style={{
        width: layout === "full-width" ? "100%" : resolvedWidth,
        maxWidth: "100%",
      }}
    >
      <div
        ref={imageContainerRef}
        data-testid="image-move-zone"
        onPointerDown={handleContainerPointerDown}
        className={`relative inline-block rounded-lg overflow-visible transition-shadow ${
          isDragging ? "opacity-35 ring-2 ring-dashed ring-primary cursor-move" : ""
        } ${
          isResizing
            ? "select-none ring-2 ring-primary/60 cursor-ew-resize"
            : !isDragging && selected && !isUploading && !isError
            ? "ring-2 ring-primary ring-offset-2 shadow-md cursor-default"
            : "cursor-pointer hover:ring-1 hover:ring-primary/40"
        }`}
      >
        {/* 1. Barra contextual flotante cuando la imagen está seleccionada */}
        {selected && !isUploading && !isError && (
          <div
            data-testid="document-image-toolbar"
            role="toolbar"
            aria-label="Herramientas de imagen"
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            className="absolute -top-11 left-1/2 -translate-x-1/2 z-30 flex items-center gap-0.5 p-1 rounded-lg border border-border bg-popover/95 text-popover-foreground shadow-xl backdrop-blur supports-[backdrop-filter]:bg-popover/85 select-none"
          >
            {/* Alineaciones */}
            <button
              type="button"
              data-testid="image-btn-float-left"
              onClick={() => handleLayoutChange("float-left")}
              className={`${buttonBase} ${layout === "float-left" ? buttonActive : ""}`}
              title="Alinear a la izquierda con ajuste de texto"
              aria-label="Alinear a la izquierda"
            >
              <AlignLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              data-testid="image-btn-block-center"
              onClick={() => handleLayoutChange("block-center")}
              className={`${buttonBase} ${layout === "block-center" ? buttonActive : ""}`}
              title="Centrar en bloque"
              aria-label="Centrar"
            >
              <AlignCenter className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              data-testid="image-btn-float-right"
              onClick={() => handleLayoutChange("float-right")}
              className={`${buttonBase} ${layout === "float-right" ? buttonActive : ""}`}
              title="Alinear a la derecha con ajuste de texto"
              aria-label="Alinear a la derecha"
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
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>

            <div className="h-4 w-[1px] bg-border mx-0.5" aria-hidden="true" />

            {/* Presets de tamaño rápido */}
            <div className="flex items-center gap-0.5">
              {(["25%", "50%", "75%", "100%"] as const).map((pct) => (
                <button
                  key={pct}
                  type="button"
                  data-testid={`image-btn-size-${pct}`}
                  onClick={() => handleApplyWidthPreset(pct)}
                  className={`px-1.5 py-0.5 text-[10px] rounded hover:bg-muted font-medium transition-colors ${
                    width === pct ? "bg-primary text-primary-foreground font-semibold" : "text-muted-foreground"
                  }`}
                  title={`Tamaño ${pct}`}
                >
                  {pct}
                </button>
              ))}

              {/* Indicador de tamaño personalizado cuando no coincide con los presets */}
              {width &&
                !(["25%", "50%", "75%", "100%"] as readonly (string | number)[]).includes(width) && (
                  <span
                    data-testid="image-custom-size-indicator"
                    className="px-1.5 py-0.5 text-[10px] rounded bg-muted text-foreground font-semibold border border-border/60"
                    title="Tamaño libre personalizado"
                  >
                    {typeof width === "number" ? `${width}px` : width}
                  </span>
                )}
            </div>

            <div className="h-4 w-[1px] bg-border mx-0.5" aria-hidden="true" />

            {/* Texto alternativo (Alt) */}
            <div className="relative">
              <button
                type="button"
                data-testid="image-btn-alt"
                onClick={() => setShowAltPopover(!showAltPopover)}
                className={`${buttonBase} ${alt ? buttonActive : ""}`}
                title="Texto alternativo accesible"
                aria-label="Editar texto alternativo"
              >
                <FileText className="w-3.5 h-3.5" />
              </button>

              {showAltPopover && (
                <div
                  className="absolute top-full left-1/2 -translate-x-1/2 mt-1.5 p-2.5 bg-popover text-popover-foreground rounded-lg shadow-xl border border-border z-40 w-64"
                  role="dialog"
                  aria-label="Texto alternativo"
                >
                  <form onSubmit={handleSaveAlt} className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-foreground">
                      Texto alternativo (Alt)
                    </div>
                    <input
                      type="text"
                      data-testid="image-alt-input"
                      value={altInput}
                      onChange={(e) => setAltInput(e.target.value)}
                      placeholder="Descripción accesible de la imagen"
                      className="w-full px-2 py-1 text-xs rounded border border-input bg-background focus:outline-none focus:ring-1 focus:ring-ring"
                      autoFocus
                    />
                    <div className="flex justify-end gap-1 pt-1">
                      <button
                        type="button"
                        onClick={() => setShowAltPopover(false)}
                        className="px-2 py-0.5 text-[11px] text-muted-foreground hover:bg-muted rounded"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        data-testid="image-alt-save-btn"
                        className="px-2 py-0.5 text-[11px] bg-primary text-primary-foreground font-medium rounded hover:bg-primary/90"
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

            <div className="h-4 w-[1px] bg-border mx-0.5" aria-hidden="true" />

            {/* Eliminar imagen */}
            <button
              type="button"
              data-testid="image-btn-delete"
              onClick={() => deleteNode()}
              className="p-1.5 rounded-md text-destructive hover:bg-destructive/10 transition-colors"
              title="Eliminar imagen"
              aria-label="Eliminar imagen"
            >
              <Trash2 className="w-3.5 h-3.5" />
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
            <img
              src={src || currentDisplayUrl || ""}
              alt={alt || ""}
              data-testid="document-image-element"
              className="w-full h-auto object-contain rounded-md shadow-xs transition-transform"
              draggable={false}
            />

            {/* Tirador táctil y visual de movimiento en la esquina superior izquierda */}
            <div
              data-testid="image-move-handle"
              onPointerDown={handleMovePointerDown}
              className={`absolute top-2 left-2 p-1.5 rounded-md bg-background/95 hover:bg-background text-foreground/80 hover:text-foreground shadow-md border border-border/80 cursor-move z-20 transition-all select-none ${
                selected ? "opacity-100 ring-1 ring-border" : "opacity-0 group-hover:opacity-100"
              }`}
              title="Arrastrar para mover imagen"
              aria-label="Arrastrar para mover imagen"
              role="button"
              tabIndex={0}
            >
              <Move className="w-3.5 h-3.5" />
            </div>

            {/* Tirador de redimensionamiento visual en esquina inferior derecha */}
            {selected && (
              <>
                <div
                  data-testid="image-resize-handle"
                  onPointerDown={handleResizeStart}
                  className="absolute -bottom-1.5 -right-1.5 w-3.5 h-3.5 bg-primary border-2 border-background rounded-full cursor-se-resize shadow-md hover:scale-125 transition-transform z-20"
                  title="Arrastrar para redimensionar"
                  aria-label="Arrastrar para redimensionar imagen"
                />

                {/* Badge flotante dinámico con el porcentaje en tiempo real durante el resize */}
                {isResizing && resizePreviewPct !== null && (
                  <div
                    data-testid="image-resize-badge"
                    className="pointer-events-none absolute -bottom-8 right-0 z-30 px-2 py-0.5 rounded-md bg-foreground/90 text-background text-[11px] font-bold shadow-lg backdrop-blur-xs select-none tabular-nums animate-in fade-in zoom-in-95 duration-100 flex items-center gap-1 border border-background/20"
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
        <figcaption className="mt-2 text-center text-xs text-muted-foreground italic select-text">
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
                className="px-2 py-0.5 text-xs text-center border-b border-input bg-transparent focus:outline-none focus:border-primary w-full"
                autoFocus
              />
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleSaveCaption();
                }}
                className="p-1 hover:text-foreground text-primary"
                title="Confirmar pie de foto"
              >
                <Check className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <span
              onDoubleClick={() => setIsEditingCaption(true)}
              className="cursor-pointer hover:underline underline-offset-2 decoration-muted-foreground/50"
              title="Doble clic para editar pie de foto"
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
