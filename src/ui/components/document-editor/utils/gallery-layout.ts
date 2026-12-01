import type {
  EditorialGalleryLayout,
  EditorialGalleryGap,
  EditorialGalleryColumns,
  EditorialGalleryMosaicVariant,
} from "../types/document-schema";

export const DEFAULT_MOSAIC_VARIANT: EditorialGalleryMosaicVariant =
  "featured-left";

export const MOSAIC_VARIANT_OPTIONS: ReadonlyArray<{
  id: EditorialGalleryMosaicVariant;
  shortLabel: string;
  label: string;
  description: string;
}> = [
  {
    id: "featured-left",
    shortLabel: "Izq",
    label: "Destacada izquierda",
    description: "Imagen principal grande a la izquierda y secundarias a la derecha",
  },
  {
    id: "featured-right",
    shortLabel: "Der",
    label: "Destacada derecha",
    description: "Secundarias apiladas a la izquierda e imagen principal grande a la derecha",
  },
  {
    id: "featured-top",
    shortLabel: "Sup",
    label: "Portada superior",
    description: "Imagen principal panorámica arriba y fila de secundarias debajo",
  },
  {
    id: "editorial-bento",
    shortLabel: "Bento",
    label: "Bento alternado",
    description: "Filas asimétricas alternadas (4+2 y 2+4) estilo revista",
  },
] as const;

const MOSAIC_COLUMNS_MAP: Record<EditorialGalleryMosaicVariant, string> = {
  "featured-left": "mosaic",
  "featured-right": "mosaic-right",
  "featured-top": "mosaic-top",
  "editorial-bento": "mosaic-bento",
};

const COLUMNS_TO_MOSAIC_MAP: Record<string, EditorialGalleryMosaicVariant> = {
  mosaic: "featured-left",
  "mosaic-left": "featured-left",
  "mosaic-right": "featured-right",
  "mosaic-top": "featured-top",
  "mosaic-bento": "editorial-bento",
  "featured-left": "featured-left",
  "featured-right": "featured-right",
  "featured-top": "featured-top",
  "editorial-bento": "editorial-bento",
};

/**
 * Determina si un valor de `columns` del bloque Puck/Backend corresponde a cualquier variante de Mosaic.
 */
export function isMosaicColumnsValue(columns: unknown): boolean {
  return (
    typeof columns === "string" &&
    Object.prototype.hasOwnProperty.call(COLUMNS_TO_MOSAIC_MAP, columns.trim().toLowerCase())
  );
}

/**
 * Resuelve la variante de Mosaico a partir de `mosaicVariant` explícito o del valor persistido en `columns`.
 */
export function resolveMosaicVariant(
  mosaicVariant?: unknown,
  columns?: unknown,
): EditorialGalleryMosaicVariant {
  if (typeof mosaicVariant === "string") {
    const key = mosaicVariant.trim().toLowerCase();
    if (COLUMNS_TO_MOSAIC_MAP[key]) {
      return COLUMNS_TO_MOSAIC_MAP[key];
    }
  }
  if (typeof columns === "string") {
    const key = columns.trim().toLowerCase();
    if (COLUMNS_TO_MOSAIC_MAP[key]) {
      return COLUMNS_TO_MOSAIC_MAP[key];
    }
  }
  return DEFAULT_MOSAIC_VARIANT;
}

/**
 * Serializa la variante de Mosaico al valor de `columns` compatible con el contrato backend READ-ONLY.
 * `"featured-left"` conserva `"mosaic"` para 100% de retrocompatibilidad.
 */
export function serializeMosaicColumns(
  mosaicVariant?: unknown,
): string {
  const resolved = resolveMosaicVariant(mosaicVariant);
  return MOSAIC_COLUMNS_MAP[resolved];
}

/**
 * Obtiene las clases CSS de espaciado (gap) para el contenedor de galería.
 */
export function getGalleryGapClass(gap: EditorialGalleryGap | string = "medium"): string {
  switch (gap) {
    case "compact":
      return "gap-2 sm:gap-2.5";
    case "wide":
      return "gap-5 sm:gap-6";
    case "medium":
    default:
      return "gap-3 sm:gap-4";
  }
}

/**
 * Determina las clases de grilla y flex del contenedor según la composición editorial elegida.
 */
export function getGalleryContainerClasses(
  layout: EditorialGalleryLayout | string = "grid",
  columns: EditorialGalleryColumns | number | string = 2,
  gap: EditorialGalleryGap | string = "medium",
): string {
  const gapClass = getGalleryGapClass(gap);

  if (layout === "strip" || columns === "strip") {
    return `flex overflow-x-auto pb-3 pt-1 scroll-smooth snap-x snap-mandatory ${gapClass} overscroll-x-contain [scrollbar-width:thin]`;
  }

  if (layout === "mosaic" || isMosaicColumnsValue(columns)) {
    return `grid grid-cols-1 sm:grid-cols-6 ${gapClass}`;
  }

  // Grid regular
  const colsNum = Number(columns) === 4 ? 4 : Number(columns) === 3 ? 3 : 2;
  if (colsNum === 4) {
    return `grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 ${gapClass}`;
  }
  if (colsNum === 3) {
    return `grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 ${gapClass}`;
  }
  return `grid grid-cols-1 sm:grid-cols-2 ${gapClass}`;
}

export interface GalleryItemVisualProps {
  wrapperClasses: string;
  aspectClasses: string;
}

/**
 * Calcula filas de cierre armónicas de 3 columnas (sobre grilla de 6) para imágenes complementarias
 * sin dejar huecos al final de la galería.
 */
function getBalancedTrailingRowClasses(
  offsetIndex: number,
  remainingCount: number,
  regularAspect = "aspect-[16/10]",
): GalleryItemVisualProps {
  const fullRowsCount = Math.floor(remainingCount / 3);
  const inFullRow = offsetIndex < fullRowsCount * 3;

  if (inFullRow) {
    return {
      wrapperClasses: "sm:col-span-2 sm:row-span-1",
      aspectClasses: regularAspect,
    };
  }

  const remainingInLastRow = remainingCount - fullRowsCount * 3;
  if (remainingInLastRow === 1) {
    return {
      wrapperClasses: "sm:col-span-6 sm:row-span-1",
      aspectClasses: "aspect-[21/9] sm:aspect-[3/1] max-h-[300px]",
    };
  }
  if (remainingInLastRow === 2) {
    return {
      wrapperClasses: "sm:col-span-3 sm:row-span-1",
      aspectClasses: "aspect-[16/10]",
    };
  }

  return {
    wrapperClasses: "sm:col-span-2 sm:row-span-1",
    aspectClasses: regularAspect,
  };
}

/**
 * Calcula las áreas de grid y proporciones visuales de cada imagen para asegurar
 * composiciones asimétricas balanceadas y sin huecos en Mosaic (4 variantes),
 * proporciones uniformes en Grid y presentación deslizable en Strip.
 */
export function getGalleryItemClasses(
  layout: EditorialGalleryLayout | string = "grid",
  index: number,
  totalImages: number,
  columns: EditorialGalleryColumns | number | string = 2,
  mosaicVariant?: EditorialGalleryMosaicVariant | string,
): GalleryItemVisualProps {
  if (layout === "strip" || columns === "strip") {
    return {
      wrapperClasses: "flex-shrink-0 w-64 sm:w-72 md:w-80 snap-start",
      aspectClasses: "aspect-[4/3]",
    };
  }

  if (layout === "mosaic" || isMosaicColumnsValue(columns)) {
    const variant = resolveMosaicVariant(mosaicVariant, columns);

    if (totalImages === 1) {
      return {
        wrapperClasses: "sm:col-span-6",
        aspectClasses: "aspect-[16/9]",
      };
    }

    // --- Variante 3: Portada superior (Hero panorámico arriba + secundarias debajo) ---
    if (variant === "featured-top") {
      if (index === 0) {
        return {
          wrapperClasses: "sm:col-span-6 sm:row-span-1",
          aspectClasses: "aspect-[16/9] sm:aspect-[21/9]",
        };
      }
      return getBalancedTrailingRowClasses(
        index - 1,
        totalImages - 1,
        "aspect-[4/3]",
      );
    }

    // --- Variante 4: Bento alternado (filas 4+2 y 2+4 tipo revista) ---
    if (variant === "editorial-bento") {
      const pairIndex = Math.floor(index / 2);
      const isLastOddItem =
        totalImages % 2 === 1 && index === totalImages - 1;
      if (isLastOddItem) {
        return {
          wrapperClasses: "sm:col-span-6 sm:row-span-1",
          aspectClasses: "aspect-[21/9] sm:aspect-[3/1] max-h-[300px]",
        };
      }
      const isEvenRow = pairIndex % 2 === 0;
      const isFirstInRow = index % 2 === 0;
      const isWideCell = isEvenRow ? isFirstInRow : !isFirstInRow;

      return {
        wrapperClasses: isWideCell
          ? "sm:col-span-4 sm:row-span-1"
          : "sm:col-span-2 sm:row-span-1",
        aspectClasses: isWideCell
          ? "aspect-[16/10]"
          : "aspect-[16/10] sm:aspect-auto sm:h-full min-h-[160px]",
      };
    }

    // --- Variante 2: Destacada derecha (2 apiladas a la izquierda + hero a la derecha) ---
    if (variant === "featured-right") {
      if (totalImages === 2) {
        if (index === 0) {
          return {
            wrapperClasses: "sm:col-start-3 sm:col-span-4 sm:row-start-1",
            aspectClasses: "aspect-[16/10]",
          };
        }
        return {
          wrapperClasses: "sm:col-start-1 sm:col-span-2 sm:row-start-1",
          aspectClasses: "aspect-[16/10] sm:aspect-auto sm:h-full",
        };
      }

      if (index === 0) {
        return {
          wrapperClasses: "sm:col-start-3 sm:col-span-4 sm:row-start-1 sm:row-span-2",
          aspectClasses: "aspect-[16/10] sm:h-full sm:aspect-auto min-h-[220px]",
        };
      }
      if (index === 1) {
        return {
          wrapperClasses: "sm:col-start-1 sm:col-span-2 sm:row-start-1 sm:row-span-1",
          aspectClasses: "aspect-[16/10]",
        };
      }
      if (index === 2) {
        return {
          wrapperClasses: "sm:col-start-1 sm:col-span-2 sm:row-start-2 sm:row-span-1",
          aspectClasses: "aspect-[16/10]",
        };
      }

      return getBalancedTrailingRowClasses(index - 3, totalImages - 3);
    }

    // --- Variante 1 (Default): Destacada izquierda (hero a la izq + 2 apiladas a la der) ---
    if (totalImages === 2) {
      if (index === 0) {
        return {
          wrapperClasses: "sm:col-span-4",
          aspectClasses: "aspect-[16/10]",
        };
      }
      return {
        wrapperClasses: "sm:col-span-2",
        aspectClasses: "aspect-[16/10] sm:aspect-square md:aspect-[4/3]",
      };
    }

    if (index === 0) {
      return {
        wrapperClasses: "sm:col-span-4 sm:row-span-2",
        aspectClasses: "aspect-[16/10] sm:h-full sm:aspect-auto min-h-[220px]",
      };
    }
    if (index === 1 || index === 2) {
      return {
        wrapperClasses: "sm:col-span-2 sm:row-span-1",
        aspectClasses: "aspect-[16/10]",
      };
    }

    return getBalancedTrailingRowClasses(index - 3, totalImages - 3);
  }

  // Grid regular
  const colsNum = Number(columns) === 4 ? 4 : Number(columns) === 3 ? 3 : 2;
  return {
    wrapperClasses: "w-full",
    aspectClasses: colsNum === 4 ? "aspect-square sm:aspect-[4/3]" : "aspect-[16/10]",
  };
}
