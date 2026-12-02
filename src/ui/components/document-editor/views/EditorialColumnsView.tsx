import React, { useState } from "react";
import { NodeViewWrapper, NodeViewContent } from "@tiptap/react";
import type { NodeViewProps } from "@tiptap/react";
import {
  Columns2,
  Columns3,
  Trash2,
  AlertTriangle,
  ImageIcon,
} from "lucide-react";
import type {
  EditorialColumnsAttrs,
  EditorialColumnsRatio,
  EditorialColumnsGap,
} from "../types/document-schema";

export const EditorialColumnsView: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
  editor,
  selected,
}) => {
  const [isHovered, setIsHovered] = useState(false);
  const attrs = node.attrs as EditorialColumnsAttrs;
  const columns = attrs.columns === 3 ? 3 : 2;
  const ratio = attrs.ratio || (columns === 3 ? "33-33-33" : "50-50");
  const gap = attrs.gap || "medium";

  // Inspección de imágenes dentro de la composición
  let imageCount = 0;
  if (typeof node.descendants === "function") {
    node.descendants((child) => {
      if (child.type?.name === "documentImage") {
        imageCount++;
      }
    });
  }

  const hasImages = imageCount > 0;
  const hasMultipleImages = imageCount > 1;
  const isImageTextComposition = columns === 2 && imageCount === 1;
  const hasUnsupportedImageInThreeCols = columns === 3 && hasImages;
  const hasUnsupportedRatioWithImage = columns === 2 && hasImages && ratio === "40-60";

  const isEditable = editor.isEditable;
  const showControls = isEditable && (selected || isHovered);

  const handleRatioChange = (newRatio: EditorialColumnsRatio) => {
    if (newRatio === "40-60" && hasImages) {
      return; // Contrato backend TextImage/ImageText solo admite 50-50 y 60-40
    }
    updateAttributes({ ratio: newRatio });
  };

  const handleGapChange = (newGap: EditorialColumnsGap) => {
    updateAttributes({ gap: newGap });
  };

  const handleToggleColumns = (targetCols: 2 | 3) => {
    if (targetCols === 3 && hasImages) {
      return; // Restringido: 3 columnas solo admite texto
    }
    if (editor.commands.updateEditorialColumns) {
      editor.commands.updateEditorialColumns({ columns: targetCols });
    }
  };

  const handleUnsetColumns = () => {
    if (editor.commands.unsetEditorialColumns) {
      editor.commands.unsetEditorialColumns();
    }
  };

  return (
    <NodeViewWrapper
      as="div"
      className="editorial-columns-wrapper group relative my-6 transition-all duration-200"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      data-node="editorialColumnsWrapper"
    >
      {/* Alerta visible permanente si hay una estructura no soportada para persistencia */}
      {isEditable && (hasUnsupportedImageInThreeCols || hasMultipleImages || hasUnsupportedRatioWithImage) && (
        <div
          contentEditable={false}
          className="flex items-center gap-2 p-2 mb-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-200 text-xs select-none"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span className="flex-1">
            {hasUnsupportedImageInThreeCols
              ? "Las composiciones de 3 columnas solo admiten texto. Para utilizar imágenes combinadas con texto, cambie a 2 columnas."
              : hasMultipleImages
              ? `Una composición de 2 columnas admite como máximo una imagen combinada con texto (contiene ${imageCount} imágenes).`
              : "Las composiciones de Imagen + Texto admiten únicamente las proporciones 50/50 y 60/40. Cambia la proporción a 50/50 o 60/40 para guardar sin pérdida de diseño."}
          </span>
        </div>
      )}

      {/* Barra de herramientas contextual superior (visible al pasar el puntero o enfocar) */}
      {showControls && (
        <div
          contentEditable={false}
          className="editorial-columns-toolbar flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 mb-2 rounded-lg bg-white/95 dark:bg-zinc-900/95 border border-neon/40 shadow-sm text-xs select-none backdrop-blur-sm z-20"
        >
          {/* Indicador y Selector de Columnas */}
          <div className="flex items-center gap-1.5 font-semibold text-oxford dark:text-zinc-100">
            {columns === 3 ? (
              <Columns3 className="w-3.5 h-3.5 text-neon" />
            ) : (
              <Columns2 className="w-3.5 h-3.5 text-neon" />
            )}
            <span className="uppercase tracking-wider text-[11px]">
              {columns} Col ({ratio})
            </span>

            {isImageTextComposition && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-neon/15 text-neon font-semibold text-[10px] border border-neon/30">
                <ImageIcon className="w-2.5 h-2.5" />
                Imagen + Texto
              </span>
            )}

            {/* Alternador 2 cols / 3 cols */}
            <div className="ml-2 flex items-center bg-muted/60 rounded p-0.5 border border-border">
              <button
                type="button"
                onClick={() => handleToggleColumns(2)}
                className={`px-2 py-0.5 rounded text-[10px] font-bold transition-colors ${
                  columns === 2
                    ? "bg-white text-oxford shadow-xs border border-border/80"
                    : "text-muted-foreground hover:text-foreground"
                }`}
                title="Cambiar a 2 columnas (conserva el contenido)"
              >
                2 Col
              </button>
              <button
                type="button"
                onClick={() => handleToggleColumns(3)}
                disabled={hasImages}
                className={`px-2 py-0.5 rounded text-[10px] font-bold transition-colors ${
                  columns === 3
                    ? "bg-white text-oxford shadow-xs border border-border/80"
                    : hasImages
                    ? "opacity-40 cursor-not-allowed text-muted-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
                title={
                  hasImages
                    ? "Las composiciones de 3 columnas solo admiten texto. Para imágenes use 2 columnas (Imagen + Texto)."
                    : "Cambiar a 3 columnas (conserva el contenido)"
                }
              >
                3 Col
              </button>
            </div>
          </div>

          {/* Ratios y Espaciado */}
          <div className="flex items-center gap-2">
            {/* Ratios para 2 columnas */}
            {columns === 2 && (
              <div className="flex items-center bg-muted/60 rounded p-0.5 border border-border">
                <button
                  type="button"
                  onClick={() => handleRatioChange("50-50")}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors ${
                    ratio === "50-50"
                      ? "bg-white text-oxford shadow-xs font-bold border border-border/80"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                  title="Distribución equilibrada 50% / 50%"
                >
                  50 / 50
                </button>
                <button
                  type="button"
                  onClick={() => handleRatioChange("60-40")}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors ${
                    ratio === "60-40"
                      ? "bg-white text-oxford shadow-xs font-bold border border-border/80"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                  title="Distribución principal / lateral 60% / 40%"
                >
                  60 / 40
                </button>
                <button
                  type="button"
                  onClick={() => handleRatioChange("40-60")}
                  disabled={hasImages}
                  aria-disabled={hasImages}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors ${
                    ratio === "40-60"
                      ? hasImages
                        ? "bg-amber-500/20 text-amber-800 dark:text-amber-200 border border-amber-500/40 cursor-not-allowed"
                        : "bg-white text-oxford shadow-xs font-bold border border-border/80"
                      : hasImages
                      ? "opacity-40 cursor-not-allowed text-muted-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                  title={
                    hasImages
                      ? "Las composiciones de Imagen + Texto solo admiten 50/50 y 60/40. La proporción 40/60 está disponible únicamente para columnas de texto."
                      : "Distribución lateral / principal 40% / 60%"
                  }
                >
                  40 / 60
                </button>
              </div>
            )}

            {/* Separación (Gap) */}
            <div className="flex items-center bg-muted/60 rounded p-0.5 border border-border">
              <button
                type="button"
                onClick={() => handleGapChange("compact")}
                className={`px-1.5 py-0.5 rounded text-[10px] transition-colors ${
                  gap === "compact"
                    ? "bg-white text-oxford shadow-xs font-bold border border-border/80"
                    : "text-muted-foreground hover:text-foreground"
                }`}
                title="Separación compacta (16px)"
              >
                Compacta
              </button>
              <button
                type="button"
                onClick={() => handleGapChange("medium")}
                className={`px-1.5 py-0.5 rounded text-[10px] transition-colors ${
                  gap === "medium"
                    ? "bg-white text-oxford shadow-xs font-bold border border-border/80"
                    : "text-muted-foreground hover:text-foreground"
                }`}
                title="Separación media (24px)"
              >
                Media
              </button>
              <button
                type="button"
                onClick={() => handleGapChange("wide")}
                className={`px-1.5 py-0.5 rounded text-[10px] transition-colors ${
                  gap === "wide"
                    ? "bg-white text-oxford shadow-xs font-bold border border-border/80"
                    : "text-muted-foreground hover:text-foreground"
                }`}
                title="Separación amplia (36px)"
              >
                Amplia
              </button>
            </div>

            {/* Desarmar estructura conservando contenido */}
            <button
              type="button"
              onClick={handleUnsetColumns}
              className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium text-destructive hover:bg-destructive/10 rounded transition-colors border border-destructive/20"
              title="Eliminar estructura de columnas conservando todos los textos e imágenes como bloques secuenciales"
            >
              <Trash2 className="w-3 h-3" />
              <span>Desarmar columnas</span>
            </button>
          </div>
        </div>
      )}

      {/* Contenedor Grid donde ProseMirror monta cada editorialColumn */}
      <NodeViewContent
        as="div"
        className={`editorial-grid editorial-grid--${columns}cols editorial-grid--${ratio} editorial-grid--gap-${gap}`}
        data-columns={columns}
        data-ratio={ratio}
        data-gap={gap}
      />
    </NodeViewWrapper>
  );
};
