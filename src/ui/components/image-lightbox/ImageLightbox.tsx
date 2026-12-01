"use client";

import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
} from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import {
  X,
  ChevronLeft,
  ChevronRight,
  Loader2,
  ImageOff,
  RotateCcw,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { ImageLightboxProps } from "./types";
import {
  normalizeLightboxImages,
  resolveInitialLightboxIndex,
  getNextLightboxIndex,
  shouldUseUnoptimizedImage,
} from "./useImageLightbox";

const SWIPE_MIN_DISTANCE_PX = 45;
const DEFAULT_LIGHTBOX_SIZES = "(max-width: 640px) 86vw, (max-width: 1280px) 82vw, 1024px";

/**
 * Visualizador ampliado de imágenes reutilizable (Lightbox) para Gestión360.
 *
 * Independiente de cualquier dominio (CMS, DocumentEditor, Puck, etc.).
 * Soporta imagen individual o colecciones ordenadas, navegación por teclado/botones/gestos,
 * estados de carga y error, bloqueo de scroll, trampa y restauración de foco y `prefers-reduced-motion`.
 */
export function ImageLightbox({
  isOpen,
  onClose,
  image,
  images,
  initialIndex = 0,
  initialImageId,
  activeIndex: controlledIndex,
  onIndexChange,
  loop = true,
  closeOnBackdropClick = true,
  closeOnEscape = true,
  unoptimized,
  sizes = DEFAULT_LIGHTBOX_SIZES,
  ariaLabel = "Visualizador de imágenes",
  closeAriaLabel = "Cerrar visualizador",
  className = "",
}: ImageLightboxProps) {
  const items = useMemo(
    () => normalizeLightboxImages(image, images),
    [image, images],
  );

  const isControlled = typeof controlledIndex === "number";
  const sessionKey = useMemo(
    () =>
      `${isOpen ? "1" : "0"}|${initialIndex}|${initialImageId ?? ""}|${items
        .map((item) => item.id ?? item.src)
        .join("\u0001")}`,
    [isOpen, initialIndex, initialImageId, items],
  );
  const [navState, setNavState] = useState<{
    sessionKey: string;
    index: number;
  } | null>(null);

  // Estado de carga/error indexado por la URL activa + contador de reintentos
  const [loadState, setLoadState] = useState<{
    key: string;
    status: "loading" | "loaded" | "error";
  }>({ key: "", status: "loading" });
  const [retrySeed, setRetrySeed] = useState(0);

  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const defaultIndex = useMemo(
    () => resolveInitialLightboxIndex(items, initialIndex, initialImageId),
    [items, initialIndex, initialImageId],
  );

  const safeIndex = useMemo(() => {
    if (items.length === 0) return 0;
    const raw = isControlled
      ? controlledIndex!
      : navState && navState.sessionKey === sessionKey
        ? navState.index
        : defaultIndex;
    if (!Number.isFinite(raw)) return 0;
    return Math.max(0, Math.min(items.length - 1, Math.trunc(raw)));
  }, [
    items.length,
    isControlled,
    controlledIndex,
    navState,
    sessionKey,
    defaultIndex,
  ]);

  const currentItem = items[safeIndex] ?? null;
  const hasMultiple = items.length > 1;
  const canGoPrev = hasMultiple && (loop || safeIndex > 0);
  const canGoNext = hasMultiple && (loop || safeIndex < items.length - 1);

  const currentLoadKey = currentItem
    ? `${safeIndex}:${currentItem.src}:${retrySeed}`
    : "";

  const effectiveLoadStatus: "loading" | "loaded" | "error" =
    loadState.key === currentLoadKey ? loadState.status : "loading";

  // Si la imagen ya está en caché del navegador al montar/cambiar, marcarla cargada de inmediato
  useEffect(() => {
    if (!isOpen || !currentItem) return;
    const imgEl = imgRef.current;
    if (imgEl && imgEl.complete && imgEl.naturalWidth > 0) {
      setLoadState({ key: currentLoadKey, status: "loaded" });
    }
  }, [isOpen, currentItem, currentLoadKey]);

  const navigateBy = useCallback(
    (delta: -1 | 1) => {
      if (!hasMultiple) return;
      const nextIdx = getNextLightboxIndex(safeIndex, delta, items.length, loop);
      if (nextIdx === safeIndex) return;
      if (!isControlled) {
        setNavState({ sessionKey, index: nextIdx });
      }
      const nextItem = items[nextIdx];
      if (nextItem) {
        onIndexChange?.(nextIdx, nextItem);
      }
    },
    [hasMultiple, safeIndex, items, loop, isControlled, sessionKey, onIndexChange],
  );

  // Bloqueo de scroll del body + gestión y restauración de foco
  useEffect(() => {
    if (!isOpen || items.length === 0) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusTimer = window.setTimeout(() => {
      closeButtonRef.current?.focus({ preventScroll: true });
    }, 0);

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = previousOverflow;
      const prev = previousFocusRef.current;
      previousFocusRef.current = null;
      if (prev && prev.isConnected) {
        try {
          prev.focus({ preventScroll: true });
        } catch {
          // ignore
        }
      }
    };
  }, [isOpen, items.length]);

  // Atajos de teclado en fase de captura (evita conflictos con Escape de modales/previews padres) y focus trap
  useEffect(() => {
    if (!isOpen || items.length === 0) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && closeOnEscape) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        onClose();
        return;
      }

      if (e.key === "ArrowLeft" && canGoPrev) {
        e.preventDefault();
        e.stopPropagation();
        navigateBy(-1);
        return;
      }

      if (e.key === "ArrowRight" && canGoNext) {
        e.preventDefault();
        e.stopPropagation();
        navigateBy(1);
        return;
      }

      if (e.key === "Tab" && dialogRef.current) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
          ),
        );
        if (focusable.length === 0) {
          e.preventDefault();
          return;
        }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const active = document.activeElement as HTMLElement | null;

        if (e.shiftKey) {
          if (!active || active === first || !dialogRef.current.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (!active || active === last || !dialogRef.current.contains(active)) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown, { capture: true });
    return () => {
      window.removeEventListener("keydown", handleKeyDown, { capture: true });
    };
  }, [
    isOpen,
    items.length,
    closeOnEscape,
    canGoPrev,
    canGoNext,
    navigateBy,
    onClose,
  ]);

  // Gestos táctiles horizontales (swipe izquierda/derecha) para dispositivos móviles
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!hasMultiple || e.touches.length !== 1) return;
    const touch = e.touches[0];
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || !hasMultiple || e.changedTouches.length === 0) return;

    const touch = e.changedTouches[0];
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;

    if (
      Math.abs(dx) >= SWIPE_MIN_DISTANCE_PX &&
      Math.abs(dx) > Math.abs(dy) * 1.2
    ) {
      if (dx < 0 && canGoNext) {
        navigateBy(1);
      } else if (dx > 0 && canGoPrev) {
        navigateBy(-1);
      }
    }
  };

  const handleBackdropClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (closeOnBackdropClick && e.target === e.currentTarget) {
      onClose();
    }
  };

  if (!isOpen || !currentItem) {
    return null;
  }

  const content = (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      data-testid="image-lightbox-dialog"
      onClick={handleBackdropClick}
      className={cn(
        "fixed inset-0 z-[200] flex flex-col items-center justify-between bg-black/90 p-3 sm:p-6 backdrop-blur-sm select-none",
        "animate-in fade-in duration-150 motion-reduce:animate-none motion-reduce:transition-none",
        className,
      )}
    >
      {/* Barra superior: Contador (solo en colecciones) y Botón Cerrar */}
      <div
        className="w-full max-w-6xl flex items-center justify-between gap-4 shrink-0 z-20"
        onClick={(e) => {
          if (e.target === e.currentTarget && closeOnBackdropClick) {
            onClose();
          }
        }}
      >
        <div>
          {hasMultiple && (
            <span
              data-testid="image-lightbox-counter"
              aria-live="polite"
              className="inline-flex items-center px-3 py-1 rounded-full bg-white/12 border border-white/15 text-xs sm:text-sm font-semibold tabular-nums text-white backdrop-blur-xs"
            >
              {safeIndex + 1} / {items.length}
            </span>
          )}
        </div>

        <button
          ref={closeButtonRef}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          aria-label={closeAriaLabel}
          title={`${closeAriaLabel} (Esc)`}
          className="inline-flex items-center justify-center rounded-full bg-white/12 hover:bg-white/25 border border-white/15 p-2 text-white transition-colors motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#38bdf8] cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Área central de imagen + botones laterales de navegación */}
      <div
        className="relative flex-1 w-full max-w-6xl min-h-0 flex items-center justify-center my-2 sm:my-4"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onClick={handleBackdropClick}
      >
        {hasMultiple && (
          <button
            type="button"
            disabled={!canGoPrev}
            onClick={(e) => {
              e.stopPropagation();
              navigateBy(-1);
            }}
            aria-label="Imagen anterior"
            title="Imagen anterior (←)"
            className="absolute left-0 sm:left-2 top-1/2 -translate-y-1/2 z-20 inline-flex items-center justify-center rounded-full bg-black/60 hover:bg-black/85 disabled:opacity-30 disabled:cursor-not-allowed border border-white/15 p-2.5 sm:p-3 text-white transition-colors motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#38bdf8] cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5 sm:w-6 sm:h-6" />
          </button>
        )}

        {/* Contenedor de imagen controlado para `next/image` con `fill` y `object-contain` (el clic aquí no cierra el lightbox) */}
        <div
          data-testid="image-lightbox-stage"
          onClick={(e) => e.stopPropagation()}
          className="relative flex items-center justify-center w-[86vw] sm:w-[82vw] max-w-5xl h-[68vh] sm:h-[76vh]"
        >
          {effectiveLoadStatus === "loading" && (
            <div
              data-testid="image-lightbox-loading"
              role="status"
              aria-label="Cargando imagen"
              className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none"
            >
              <div className="inline-flex items-center gap-2 px-3 py-2 rounded-full bg-black/70 border border-white/15 text-white text-xs font-medium">
                <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none text-[#38bdf8]" />
                <span>Cargando...</span>
              </div>
            </div>
          )}

          {effectiveLoadStatus === "error" ? (
            <div
              data-testid="image-lightbox-error"
              role="alert"
              className="flex flex-col items-center justify-center gap-3 rounded-2xl bg-white/10 border border-white/15 px-6 py-8 text-center text-white max-w-sm"
            >
              <ImageOff className="w-8 h-8 text-white/75" />
              <p className="text-sm font-medium">
                No se pudo cargar la imagen.
              </p>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setRetrySeed((s) => s + 1);
                  setLoadState({ key: "", status: "loading" });
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reintentar</span>
              </button>
            </div>
          ) : (
            <Image
              ref={imgRef}
              key={currentLoadKey}
              src={currentItem.src}
              alt={currentItem.alt || ""}
              fill
              priority
              sizes={sizes}
              unoptimized={shouldUseUnoptimizedImage(
                currentItem.src,
                currentItem.unoptimized ?? unoptimized,
              )}
              draggable={false}
              data-testid="image-lightbox-image"
              onLoad={() =>
                setLoadState({ key: currentLoadKey, status: "loaded" })
              }
              onError={() =>
                setLoadState({ key: currentLoadKey, status: "error" })
              }
              className={cn(
                "object-contain select-none transition-opacity duration-200 motion-reduce:transition-none",
                effectiveLoadStatus === "loaded" ? "opacity-100" : "opacity-0",
              )}
            />
          )}
        </div>

        {hasMultiple && (
          <button
            type="button"
            disabled={!canGoNext}
            onClick={(e) => {
              e.stopPropagation();
              navigateBy(1);
            }}
            aria-label="Imagen siguiente"
            title="Imagen siguiente (→)"
            className="absolute right-0 sm:right-2 top-1/2 -translate-y-1/2 z-20 inline-flex items-center justify-center rounded-full bg-black/60 hover:bg-black/85 disabled:opacity-30 disabled:cursor-not-allowed border border-white/15 p-2.5 sm:p-3 text-white transition-colors motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#38bdf8] cursor-pointer"
          >
            <ChevronRight className="w-5 h-5 sm:w-6 sm:h-6" />
          </button>
        )}
      </div>

      {/* Barra inferior: Pie de foto (Caption) */}
      <div
        className="w-full max-w-3xl min-h-[28px] flex items-center justify-center shrink-0 z-20"
        onClick={(e) => {
          if (e.target === e.currentTarget && closeOnBackdropClick) {
            onClose();
          }
        }}
      >
        {currentItem.caption && (
          <p
            data-testid="image-lightbox-caption"
            onClick={(e) => e.stopPropagation()}
            className="rounded-lg bg-black/65 border border-white/10 px-4 py-1.5 text-center text-xs sm:text-sm text-white/95 leading-snug max-w-full break-words backdrop-blur-xs"
          >
            {currentItem.caption}
          </p>
        )}
      </div>
    </div>
  );

  if (typeof document !== "undefined" && document.body) {
    return createPortal(content, document.body);
  }
  return content;
}
