"use client";

import { useState, useCallback, useMemo } from "react";
import type { LightboxImageItem, UseImageLightboxReturn } from "./types";

const SIGNED_OR_TEMP_TOKEN_PARAM_REGEX =
  /[?&](x-amz-signature|x-amz-credential|x-goog-signature|signature|token|sig)=/i;

/**
 * Determina si una URL debe omitir el optimizador de servidor de `next/image` (`unoptimized`).
 *
 * - Retorna `false` (optimización activa) para rutas relativas (`/…`) y dominios públicos
 *   autorizados en `next.config.ts` (incluyendo Cloudflare R2 `pub-*.r2.dev`, Google avatars y localhost).
 * - Retorna `true` únicamente cuando la optimización estándar no es técnicamente compatible:
 *   1) Override explícito del consumidor (`explicitUnoptimized === true`),
 *   2) URLs locales en memoria (`blob:` o `data:`),
 *   3) URLs firmadas o con tokens temporales en query string.
 */
export function shouldUseUnoptimizedImage(
  src: string,
  explicitUnoptimized?: boolean,
): boolean {
  if (explicitUnoptimized === true) return true;
  if (explicitUnoptimized === false) return false;
  const trimmed = src.trim();
  if (/^(blob:|data:)/i.test(trimmed)) return true;
  if (SIGNED_OR_TEMP_TOKEN_PARAM_REGEX.test(trimmed)) return true;
  return false;
}

/**
 * Normaliza la entrada del Lightbox (imagen individual o colección) filtrando elementos sin `src` válido.
 */
export function normalizeLightboxImages(
  image?: LightboxImageItem | null,
  images?: readonly LightboxImageItem[],
): LightboxImageItem[] {
  if (Array.isArray(images) && images.length > 0) {
    return images
      .filter(
        (item): item is LightboxImageItem =>
          Boolean(item && typeof item.src === "string" && item.src.trim().length > 0),
      )
      .map((item) => ({
        id: item.id,
        src: item.src.trim(),
        alt: item.alt ?? "",
        caption: item.caption?.trim() || undefined,
        ...(typeof item.unoptimized === "boolean"
          ? { unoptimized: item.unoptimized }
          : {}),
      }));
  }

  if (image && typeof image.src === "string" && image.src.trim().length > 0) {
    return [
      {
        id: image.id,
        src: image.src.trim(),
        alt: image.alt ?? "",
        caption: image.caption?.trim() || undefined,
        ...(typeof image.unoptimized === "boolean"
          ? { unoptimized: image.unoptimized }
          : {}),
      },
    ];
  }

  return [];
}

/**
 * Resuelve el índice inicial seguro dentro de la colección, dando prioridad a `initialImageId`
 * cuando coincide con algún elemento.
 */
export function resolveInitialLightboxIndex(
  items: readonly LightboxImageItem[],
  initialIndex = 0,
  initialImageId?: string,
): number {
  if (items.length === 0) return 0;

  if (typeof initialImageId === "string" && initialImageId.trim().length > 0) {
    const foundById = items.findIndex((item) => item.id === initialImageId);
    if (foundById >= 0) return foundById;
  }

  if (!Number.isFinite(initialIndex)) return 0;
  const clamped = Math.trunc(initialIndex);
  if (clamped < 0) return 0;
  if (clamped >= items.length) return items.length - 1;
  return clamped;
}

/**
 * Calcula el siguiente índice de navegación (con soporte circular o acotado).
 */
export function getNextLightboxIndex(
  currentIndex: number,
  delta: -1 | 1,
  total: number,
  loop = true,
): number {
  if (total <= 1) return 0;
  const candidate = currentIndex + delta;
  if (loop) {
    return ((candidate % total) + total) % total;
  }
  return Math.max(0, Math.min(total - 1, candidate));
}

/**
 * Hook reutilizable para gestionar la apertura de imágenes individuales o colecciones
 * en `<ImageLightbox />` desde cualquier módulo de Gestión360.
 */
export function useImageLightbox(): UseImageLightboxReturn {
  const [isOpen, setIsOpen] = useState(false);
  const [images, setImages] = useState<LightboxImageItem[]>([]);
  const [initialIndex, setInitialIndex] = useState(0);

  const openImage = useCallback((image: LightboxImageItem) => {
    const normalized = normalizeLightboxImages(image);
    if (normalized.length === 0) return;
    setImages(normalized);
    setInitialIndex(0);
    setIsOpen(true);
  }, []);

  const openGallery = useCallback(
    (collection: readonly LightboxImageItem[], startAt: number | string = 0) => {
      const normalized = normalizeLightboxImages(null, collection);
      if (normalized.length === 0) return;
      const resolvedIndex =
        typeof startAt === "string"
          ? resolveInitialLightboxIndex(normalized, 0, startAt)
          : resolveInitialLightboxIndex(normalized, startAt);
      setImages(normalized);
      setInitialIndex(resolvedIndex);
      setIsOpen(true);
    },
    [],
  );

  const close = useCallback(() => {
    setIsOpen(false);
  }, []);

  const lightboxProps = useMemo(
    () => ({
      isOpen,
      onClose: close,
      images,
      initialIndex,
    }),
    [isOpen, close, images, initialIndex],
  );

  return {
    isOpen,
    images,
    initialIndex,
    openImage,
    openGallery,
    close,
    lightboxProps,
  };
}
