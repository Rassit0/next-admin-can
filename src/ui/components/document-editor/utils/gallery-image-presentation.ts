import type React from "react";
import type {
  DocumentImageFrameRatio,
  DocumentImageRadius,
  DocumentImageTextWrap,
  EditorialGalleryImageFit,
  EditorialGalleryFocalPreset,
  EditorialGalleryImagePresentation,
} from "../types/document-schema";

export const DEFAULT_GALLERY_IMAGE_PRESENTATION: Readonly<EditorialGalleryImagePresentation> =
  Object.freeze({
    fit: "cover",
    positionX: 50,
    positionY: 50,
  });

export const GALLERY_FOCAL_PRESETS: ReadonlyArray<{
  id: EditorialGalleryFocalPreset;
  label: string;
  positionX: number;
  positionY: number;
}> = [
  { id: "center", label: "Centro", positionX: 50, positionY: 50 },
  { id: "top", label: "Arriba", positionX: 50, positionY: 0 },
  { id: "bottom", label: "Abajo", positionX: 50, positionY: 100 },
  { id: "left", label: "Izquierda", positionX: 0, positionY: 50 },
  { id: "right", label: "Derecha", positionX: 100, positionY: 50 },
] as const;

/**
 * Restringe un porcentaje focal al rango entero seguro [0, 100].
 */
export function clampFocalPercent(value: unknown, fallback = 50): number {
  const num =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number.parseFloat(value.trim().replace(/%$/, ""))
        : Number.NaN;
  if (!Number.isFinite(num)) {
    return fallback;
  }
  return Math.min(100, Math.max(0, Math.round(num)));
}

/**
 * Interpreta el modo de ajuste (`cover` | `contain`) desde un atributo canónico o el campo `size`
 * del bloque Puck `Gallery`. Cualquier valor heredado no reconocido (ej. "100%", "50%") cae de forma
 * segura a `"cover"` preservando 100% de retrocompatibilidad.
 */
export function parseGalleryImageFit(raw: unknown): EditorialGalleryImageFit {
  if (typeof raw === "string") {
    const normalized = raw.trim().toLowerCase();
    if (normalized === "contain") return "contain";
    if (normalized === "cover") return "cover";
  }
  return "cover";
}

/**
 * Interpreta un valor de alineación / posición focal para el eje horizontal (`x`) o vertical (`y`).
 * Soporta números (0..100), porcentajes ("0%".."100%") y palabras clave semánticas
 * ("left"/"center"/"right", "top"/"bottom", "flex-start"/"flex-end").
 */
export function parseFocalAxisValue(
  raw: unknown,
  axis: "x" | "y",
  fallback = 50,
): number {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return clampFocalPercent(raw, fallback);
  }

  if (typeof raw === "string") {
    const trimmed = raw.trim().toLowerCase();
    if (!trimmed) return fallback;

    if (trimmed === "center") return 50;
    if (axis === "x") {
      if (trimmed === "left" || trimmed === "flex-start" || trimmed === "start") {
        return 0;
      }
      if (trimmed === "right" || trimmed === "flex-end" || trimmed === "end") {
        return 100;
      }
    } else {
      if (trimmed === "top" || trimmed === "flex-start" || trimmed === "start") {
        return 0;
      }
      if (trimmed === "bottom" || trimmed === "flex-end" || trimmed === "end") {
        return 100;
      }
    }

    if (/^-?\d+(\.\d+)?%?$/.test(trimmed)) {
      return clampFocalPercent(trimmed, fallback);
    }
  }

  return fallback;
}

export interface GalleryImagePresentationSource {
  fit?: unknown;
  positionX?: unknown;
  positionY?: unknown;
  /** Campo persistido en el contrato backend Gallery.props.images[].size */
  size?: unknown;
  /** Campo persistido en el contrato backend Gallery.props.images[].alignment */
  alignment?: unknown;
  /** Campo persistido en el contrato backend Gallery.props.images[].verticalAlignment */
  verticalAlignment?: unknown;
}

/**
 * Resuelve de forma única y determinista la presentación efectiva de una imagen de galería
 * a partir de sus atributos canónicos o de los campos persistidos del contrato Puck/backend.
 */
export function resolveGalleryImagePresentation(
  source?: GalleryImagePresentationSource | null,
): EditorialGalleryImagePresentation {
  if (!source) {
    return { ...DEFAULT_GALLERY_IMAGE_PRESENTATION };
  }

  const fit =
    source.fit !== undefined && source.fit !== null && source.fit !== ""
      ? parseGalleryImageFit(source.fit)
      : parseGalleryImageFit(source.size);

  const positionX =
    source.positionX !== undefined && source.positionX !== null
      ? parseFocalAxisValue(source.positionX, "x", 50)
      : parseFocalAxisValue(source.alignment, "x", 50);

  const positionY =
    source.positionY !== undefined && source.positionY !== null
      ? parseFocalAxisValue(source.positionY, "y", 50)
      : parseFocalAxisValue(source.verticalAlignment, "y", 50);

  return { fit, positionX, positionY };
}

/**
 * Indica si la presentación coincide exactamente con los valores predeterminados (`cover`, 50%, 50%).
 */
export function isDefaultGalleryImagePresentation(
  presentation?: Partial<EditorialGalleryImagePresentation> | null,
): boolean {
  const resolved = resolveGalleryImagePresentation(presentation);
  return (
    resolved.fit === DEFAULT_GALLERY_IMAGE_PRESENTATION.fit &&
    resolved.positionX === DEFAULT_GALLERY_IMAGE_PRESENTATION.positionX &&
    resolved.positionY === DEFAULT_GALLERY_IMAGE_PRESENTATION.positionY
  );
}

/**
 * Retorna el preset focal coincidente con las coordenadas actuales, o `null` si es un ajuste libre.
 */
export function getActiveFocalPreset(
  positionX: number,
  positionY: number,
): EditorialGalleryFocalPreset | null {
  const x = clampFocalPercent(positionX);
  const y = clampFocalPercent(positionY);
  const match = GALLERY_FOCAL_PRESETS.find(
    (preset) => preset.positionX === x && preset.positionY === y,
  );
  return match ? match.id : null;
}

/**
 * Obtiene las coordenadas (positionX, positionY) para un preset focal nombrado.
 */
export function getFocalPresetCoords(preset: EditorialGalleryFocalPreset): {
  positionX: number;
  positionY: number;
} {
  const found = GALLERY_FOCAL_PRESETS.find((p) => p.id === preset);
  return found
    ? { positionX: found.positionX, positionY: found.positionY }
    : { positionX: 50, positionY: 50 };
}

/**
 * Serializa la presentación individual de imagen hacia los campos semánticos persistidos
 * por el contrato backend actual (`size`, `alignment`, `verticalAlignment`).
 *
 * IMPORTANTE: En `structured-content.validator.ts` el backend valida truthiness (`if (img.alignment)`).
 * Por ello se serializan siempre porcentajes string no vacíos (`"0%"`..`"100%"`), garantizando
 * que incluso los extremos `"0%"` (izquierda/arriba) sobrevivan intactos a la persistencia.
 */
export function serializePresentationToPuckFields(
  source?: GalleryImagePresentationSource | null,
): {
  size?: "cover" | "contain";
  alignment?: string;
  verticalAlignment?: string;
} {
  const resolved = resolveGalleryImagePresentation(source);
  const result: {
    size?: "cover" | "contain";
    alignment?: string;
    verticalAlignment?: string;
  } = {};

  if (resolved.fit === "contain") {
    result.size = "contain";
  }
  if (resolved.positionX !== 50) {
    result.alignment = `${resolved.positionX}%`;
  }
  if (resolved.positionY !== 50) {
    result.verticalAlignment = `${resolved.positionY}%`;
  }

  return result;
}

export interface GalleryImageVisualStyles {
  presentation: EditorialGalleryImagePresentation;
  /** Clases CSS para el elemento `<img>` (sin deformar proporciones) */
  imgClassName: string;
  /** Estilos inline exactos de `objectFit` y `objectPosition` */
  imgStyle: React.CSSProperties;
  /** Fondo coherente del marco de la celda (especialmente útil para `contain` y transparencias) */
  frameClassName: string;
  /** Valor CSS de `object-position` (ej. "50% 0%") */
  objectPosition: string;
}

/**
 * Abstracción única de renderizado visual compartida por DocumentEditor, DocumentRenderer,
 * NewsPreview y el portal público para todas las composiciones (Grid 2/3/4, Mosaic y Strip).
 */
export function getGalleryImageVisualStyles(
  source?: GalleryImagePresentationSource | null,
): GalleryImageVisualStyles {
  const presentation = resolveGalleryImagePresentation(source);
  const objectPosition = `${presentation.positionX}% ${presentation.positionY}%`;
  const isContain = presentation.fit === "contain";

  return {
    presentation,
    objectPosition,
    imgClassName: isContain ? "object-contain" : "object-cover",
    imgStyle: {
      objectFit: presentation.fit,
      objectPosition,
    },
    frameClassName: isContain
      ? "bg-[var(--surface-secondary)]"
      : "bg-black/5",
  };
}

/**
 * Evalúa al reemplazar un archivo si el encuadre previo sigue siendo coherente con las
 * dimensiones de la nueva imagen o si conviene restablecerlo de forma predecible.
 *
 * Regla:
 * - Si la imagen anterior no tenía encuadre personalizado, mantiene valores por defecto.
 * - Si se conocen las proporciones (width/height) anterior y nueva y la relación de aspecto
 *   cambia de forma pronunciada (factor >= 1.6 o cambio de orientación horizontal <-> vertical
 *   en modo `cover` con punto focal desplazado), restablece el punto focal a 50%/50% (y en cambio
 *   extremo vuelve a los valores predeterminados) para evitar recortes desalineados.
 */
export function evaluatePresentationAfterReplace(params: {
  previousPresentation?: GalleryImagePresentationSource | null;
  previousWidth?: number | null;
  previousHeight?: number | null;
  nextWidth?: number | null;
  nextHeight?: number | null;
}): {
  presentation: EditorialGalleryImagePresentation;
  wasReset: boolean;
  reason?: string;
} {
  const prev = resolveGalleryImagePresentation(params.previousPresentation);
  if (isDefaultGalleryImagePresentation(prev)) {
    return { presentation: prev, wasReset: false };
  }

  const hasPrevDims =
    typeof params.previousWidth === "number" &&
    params.previousWidth > 0 &&
    typeof params.previousHeight === "number" &&
    params.previousHeight > 0;
  const hasNextDims =
    typeof params.nextWidth === "number" &&
    params.nextWidth > 0 &&
    typeof params.nextHeight === "number" &&
    params.nextHeight > 0;

  if (!hasPrevDims || !hasNextDims) {
    return { presentation: prev, wasReset: false };
  }

  const prevRatio = params.previousWidth! / params.previousHeight!;
  const nextRatio = params.nextWidth! / params.nextHeight!;
  const ratioDivergence = Math.max(prevRatio / nextRatio, nextRatio / prevRatio);
  const flippedOrientation =
    (prevRatio > 1.15 && nextRatio < 0.85) ||
    (prevRatio < 0.85 && nextRatio > 1.15);

  if (flippedOrientation || ratioDivergence >= 1.6) {
    return {
      presentation: { ...DEFAULT_GALLERY_IMAGE_PRESENTATION },
      wasReset: true,
      reason:
        "La nueva imagen tiene una proporción muy distinta a la anterior; se restableció el encuadre para evitar recortes inesperados.",
    };
  }

  return { presentation: prev, wasReset: false };
}

// ============================================================================
// EXTENSIÓN REUTILIZABLE PARA IMÁGENES INDIVIDUALES Y BLOQUES TextImage/ImageText (FASE 5.2)
// ============================================================================

export const DOCUMENT_IMAGE_RADIUS_PRESETS: ReadonlyArray<{
  value: DocumentImageRadius;
  label: string;
}> = [
  { value: "0px", label: "Recto" },
  { value: "8px", label: "Suave" },
  { value: "16px", label: "Editorial" },
  { value: "24px", label: "Amplio" },
] as const;

export const DOCUMENT_IMAGE_FRAME_RATIO_OPTIONS: ReadonlyArray<{
  value: DocumentImageFrameRatio;
  label: string;
}> = [
  { value: "auto", label: "Original" },
  { value: "16/9", label: "16:9" },
  { value: "4/3", label: "4:3" },
  { value: "1/1", label: "1:1" },
  { value: "3/4", label: "3:4" },
] as const;

const VALID_RADIUS_SET = new Set<string>(["0px", "8px", "16px", "24px"]);
const VALID_FRAME_RATIO_SET = new Set<string>(["auto", "16/9", "4/3", "1/1", "3/4"]);

export function normalizeDocumentImageRadius(raw: unknown): DocumentImageRadius | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === "0") return "0px";
  return VALID_RADIUS_SET.has(trimmed) ? (trimmed as DocumentImageRadius) : null;
}

export function normalizeDocumentImageFrameRatio(raw: unknown): DocumentImageFrameRatio {
  if (typeof raw !== "string") return "auto";
  const trimmed = raw.trim();
  return VALID_FRAME_RATIO_SET.has(trimmed) ? (trimmed as DocumentImageFrameRatio) : "auto";
}

export function normalizeDocumentImageTextWrap(raw: unknown): DocumentImageTextWrap {
  if (typeof raw === "string" && raw.trim().toLowerCase() === "below") {
    return "below";
  }
  return "wrap";
}

export function getDocumentImageFrameAspectClass(frameRatio?: DocumentImageFrameRatio | null): string {
  switch (frameRatio) {
    case "16/9":
      return "aspect-video";
    case "4/3":
      return "aspect-[4/3]";
    case "1/1":
      return "aspect-square";
    case "3/4":
      return "aspect-[3/4]";
    case "auto":
    default:
      return "";
  }
}

export interface DocumentImagePresentationState extends EditorialGalleryImagePresentation {
  frameRatio: DocumentImageFrameRatio;
}

export function isDefaultDocumentImagePresentation(
  state?: Partial<DocumentImagePresentationState> | null,
): boolean {
  const frameRatio = normalizeDocumentImageFrameRatio(state?.frameRatio);
  return frameRatio === "auto" && isDefaultGalleryImagePresentation(state);
}

/**
 * Serializa de forma determinista y retrocompatible el estado de presentación
 * (full-width + ajuste de texto + encuadre) hacia el campo `verticalAlignment` /
 * `imageVerticalAlignment` aceptado por el validador backend actual
 * (`nest-gestion360/src/news/utils/structured-content.validator.ts`).
 *
 * - Imagen normal sin encuadre y con ajuste histórico `"wrap"`: `undefined`
 * - Imagen `full-width` sin encuadre ni `"below"`: `"stretch"` (idéntico a Fase 5.1)
 * - Ajuste `"below"` agrega el token `"wrap:below"` (independiente de alineación y encuadre)
 * - Encuadre personalizado agrega `"frame:<fit>:<x>:<y>:<ratio>"`
 */
export function serializeImagePresentationToVerticalAlignment(params: {
  isFullWidth?: boolean;
  textWrap?: unknown;
  fit?: unknown;
  positionX?: unknown;
  positionY?: unknown;
  frameRatio?: unknown;
}): string | undefined {
  const fit = parseGalleryImageFit(params.fit);
  const positionX = clampFocalPercent(params.positionX, 50);
  const positionY = clampFocalPercent(params.positionY, 50);
  const frameRatio = normalizeDocumentImageFrameRatio(params.frameRatio);
  const textWrap = normalizeDocumentImageTextWrap(params.textWrap);
  const hasCustom = !isDefaultDocumentImagePresentation({
    fit,
    positionX,
    positionY,
    frameRatio,
  });

  const tokens: string[] = [];
  if (params.isFullWidth) {
    tokens.push("stretch");
  }
  if (textWrap === "below") {
    tokens.push("wrap:below");
  }
  if (hasCustom) {
    tokens.push(`frame:${fit}:${positionX}:${positionY}:${frameRatio}`);
  }

  return tokens.length > 0 ? tokens.join("|") : undefined;
}

/**
 * Restaura de forma segura `full-width`, `textWrap` (`"wrap" | "below"`) y presentación
 * de encuadre desde `verticalAlignment` / `imageVerticalAlignment`, preservando
 * compatibilidad total con bloques históricos Puck v1 (`"flex-start"`, `"center"`,
 * `"flex-end"`, `"stretch"`).
 */
export function parseImagePresentationFromVerticalAlignment(raw: unknown): {
  isFullWidth: boolean;
  textWrap: DocumentImageTextWrap;
  baseVerticalAlignment: "flex-start" | "center" | "flex-end" | "stretch" | null;
  fit: EditorialGalleryImageFit;
  positionX: number;
  positionY: number;
  frameRatio: DocumentImageFrameRatio;
  hasCustomPresentation: boolean;
} {
  const fallback = {
    isFullWidth: false,
    textWrap: "wrap" as DocumentImageTextWrap,
    baseVerticalAlignment: null as
      | "flex-start"
      | "center"
      | "flex-end"
      | "stretch"
      | null,
    fit: "cover" as EditorialGalleryImageFit,
    positionX: 50,
    positionY: 50,
    frameRatio: "auto" as DocumentImageFrameRatio,
    hasCustomPresentation: false,
  };

  if (typeof raw !== "string" || !raw.trim()) {
    return fallback;
  }

  const trimmed = raw.trim();
  const segments = trimmed.split("|");
  let isFullWidth = false;
  let textWrap: DocumentImageTextWrap = "wrap";
  let baseVerticalAlignment:
    | "flex-start"
    | "center"
    | "flex-end"
    | "stretch"
    | null = null;
  let fit: EditorialGalleryImageFit = "cover";
  let positionX = 50;
  let positionY = 50;
  let frameRatio: DocumentImageFrameRatio = "auto";
  let hasCustomPresentation = false;

  for (const seg of segments) {
    if (seg === "stretch") {
      isFullWidth = true;
      baseVerticalAlignment = "stretch";
    } else if (seg === "wrap:below") {
      textWrap = "below";
    } else if (seg === "wrap:wrap") {
      textWrap = "wrap";
    } else if (seg === "flex-start" || seg === "center" || seg === "flex-end") {
      baseVerticalAlignment = seg;
    } else if (seg.startsWith("frame:")) {
      const parts = seg.split(":");
      // frame:<fit>:<x>:<y>:<ratio>
      if (parts.length >= 5) {
        fit = parseGalleryImageFit(parts[1]);
        positionX = clampFocalPercent(parts[2], 50);
        positionY = clampFocalPercent(parts[3], 50);
        frameRatio = normalizeDocumentImageFrameRatio(parts.slice(4).join(":"));
        hasCustomPresentation = !isDefaultDocumentImagePresentation({
          fit,
          positionX,
          positionY,
          frameRatio,
        });
      }
    }
  }

  return {
    isFullWidth,
    textWrap,
    baseVerticalAlignment,
    fit,
    positionX,
    positionY,
    frameRatio,
    hasCustomPresentation,
  };
}
