import React, { useState, useEffect, useCallback } from "react";
import { NodeViewWrapper, NodeViewContent } from "@tiptap/react";
import type { NodeViewProps } from "@tiptap/react";
import {
  Columns2,
  Columns3,
  Trash2,
  AlertTriangle,
  ImageIcon,
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  ArrowUp,
  ArrowDown,
} from "lucide-react";
import type {
  EditorialColumnsAttrs,
  EditorialColumnsRatio,
  EditorialColumnsGap,
} from "../types/document-schema";
import { getBlockMoveBounds, moveBlockNodeStep } from "../utils/move-block-node";

export const EditorialColumnsView: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
  editor,
  selected,
  getPos,
}) => {
  const [isHovered, setIsHovered] = useState(false);
  const [selectionInfo, setSelectionInfo] = useState<{
    isInside: boolean;
    activeColumnIndex: number;
  }>({ isInside: false, activeColumnIndex: 0 });

  const attrs = node.attrs as EditorialColumnsAttrs;
  const columns = attrs.columns === 3 ? 3 : 2;
  const ratio = attrs.ratio || (columns === 3 ? "33-33-33" : "50-50");
  const gap = attrs.gap || "medium";

  const computeSelectionInfo = useCallback(() => {
    if (!editor || editor.isDestroyed || typeof getPos !== "function") {
      return { isInside: false, activeColumnIndex: 0 };
    }
    try {
      const pos = getPos();
      if (typeof pos !== "number") {
        return { isInside: false, activeColumnIndex: 0 };
      }
      const { from, to } = editor.state.selection;
      const start = pos;
      const end = pos + node.nodeSize;
      const isInside = from >= start && to <= end;
      if (!isInside) {
        return { isInside: false, activeColumnIndex: 0 };
      }

      // Determinar índice de columna activa donde se encuentra el cursor
      let offset = pos + 1;
      let colIdx = 0;
      for (let i = 0; i < node.childCount; i++) {
        const childSize = node.child(i).nodeSize;
        if (from >= offset && from <= offset + childSize) {
          colIdx = i;
          break;
        }
        offset += childSize;
      }
      return { isInside: true, activeColumnIndex: colIdx };
    } catch {
      return { isInside: false, activeColumnIndex: 0 };
    }
  }, [editor, getPos, node]);

  // Detectar selección interna en columnas (indispensable para touch donde no existe hover)
  useEffect(() => {
    if (!editor || editor.isDestroyed || typeof editor.on !== "function") return;
    const sync = () => {
      const next = computeSelectionInfo();
      setSelectionInfo((prev) =>
        prev.isInside === next.isInside && prev.activeColumnIndex === next.activeColumnIndex
          ? prev
          : next,
      );
    };
    editor.on("selectionUpdate", sync);
    editor.on("transaction", sync);
    return () => {
      editor.off("selectionUpdate", sync);
      editor.off("transaction", sync);
    };
  }, [editor, computeSelectionInfo]);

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
  // Visible al seleccionar el bloque, al editar dentro de cualquier columna (touch-friendly) o en hover
  const showControls =
    isEditable && (selected || selectionInfo.isInside || isHovered);

  const currentPos = typeof getPos === "function" ? getPos() : undefined;
  const moveBounds = getBlockMoveBounds(editor, currentPos);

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

  const handleSwapColumns = () => {
    const pos = typeof getPos === "function" ? getPos() : undefined;
    if (editor.commands.swapEditorialColumns) {
      editor.commands.swapEditorialColumns(0, 1, pos);
    }
  };

  const handleMoveActiveColumn = (direction: "left" | "right") => {
    const pos = typeof getPos === "function" ? getPos() : undefined;
    if (editor.commands.moveEditorialColumn) {
      editor.commands.moveEditorialColumn(selectionInfo.activeColumnIndex, direction, pos);
    }
  };

  const handleMoveBlock = (direction: "up" | "down") => {
    const pos = typeof getPos === "function" ? getPos() : undefined;
    moveBlockNodeStep(editor, pos, direction);
  };

  const handleUnsetColumns = () => {
    if (editor.commands.unsetEditorialColumns) {
      editor.commands.unsetEditorialColumns();
    }
  };

  const pillBtnBase =
    "min-h-[30px] sm:min-h-[24px] px-2 py-1 sm:py-0.5 rounded text-[11px] sm:text-[10px] font-medium transition-colors cursor-pointer";
  const pillBtnActive =
    "bg-[var(--overlay)] text-[var(--foreground)] shadow-xs font-bold border border-[var(--border)]";
  const pillBtnInactive =
    "text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--overlay)]/60";

  return (
    <NodeViewWrapper
      as="div"
      className="editorial-columns-wrapper group relative my-6 transition-all duration-200"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      data-node="editorialColumnsWrapper"
    >
      {/* Alerta visible permanente si hay una estructura no soportada para persistencia */}
      {isEditable &&
        (hasUnsupportedImageInThreeCols || hasMultipleImages || hasUnsupportedRatioWithImage) && (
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

      {/* Barra de herramientas contextual adaptable (visible al enfocar dentro en touch, seleccionar o hover) */}
      {showControls && (
        <div
          contentEditable={false}
          data-testid="editorial-columns-toolbar"
          role="toolbar"
          aria-label="Herramientas de columnas editoriales"
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          className="editorial-columns-toolbar flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 mb-2 rounded-xl bg-[var(--overlay)] text-[var(--overlay-foreground)] border border-neon/45 shadow-md ring-1 ring-black/5 [.dark_&]:ring-white/10 text-xs select-none z-20"
        >
          {/* Grupo 1: Indicador, Selector de Columnas e Intercambio / Reordenación */}
          <div className="flex flex-wrap items-center gap-1.5 font-semibold text-[var(--foreground)]">
            {columns === 3 ? (
              <Columns3 className="w-3.5 h-3.5 text-neon shrink-0" />
            ) : (
              <Columns2 className="w-3.5 h-3.5 text-neon shrink-0" />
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
            <div
              className="flex items-center bg-[var(--surface-secondary)] rounded-lg p-0.5 border border-[var(--border)]"
              role="group"
              aria-label="Número de columnas"
            >
              <button
                type="button"
                onClick={() => handleToggleColumns(2)}
                aria-pressed={columns === 2}
                className={`${pillBtnBase} ${columns === 2 ? pillBtnActive : pillBtnInactive}`}
                title="Cambiar a 2 columnas (conserva el contenido)"
              >
                2 Col
              </button>
              <button
                type="button"
                onClick={() => handleToggleColumns(3)}
                disabled={hasImages}
                aria-pressed={columns === 3}
                className={`${pillBtnBase} ${
                  columns === 3
                    ? pillBtnActive
                    : hasImages
                    ? "opacity-40 cursor-not-allowed text-[var(--muted)]"
                    : pillBtnInactive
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

            {/* Reorganizar columnas (Intercambiar en 2 cols o mover columna activa en 3 cols) */}
            {columns === 2 ? (
              <button
                type="button"
                data-testid="columns-btn-swap"
                onClick={handleSwapColumns}
                className="inline-flex items-center gap-1 min-h-[30px] sm:min-h-[24px] px-2 py-1 sm:py-0.5 rounded-lg bg-[var(--surface-secondary)] hover:bg-[var(--surface-tertiary)] text-[var(--foreground)] border border-[var(--border)] text-[11px] sm:text-[10px] font-semibold transition-colors cursor-pointer"
                title="Intercambiar contenido de columna izquierda y derecha"
                aria-label="Intercambiar columnas izquierda y derecha"
              >
                <ArrowLeftRight className="w-3 h-3 text-primary" />
                <span>Intercambiar</span>
              </button>
            ) : (
              <div
                className="inline-flex items-center gap-0.5 bg-[var(--surface-secondary)] rounded-lg p-0.5 border border-[var(--border)]"
                role="group"
                aria-label="Reordenar columna activa"
              >
                <button
                  type="button"
                  data-testid="columns-btn-move-left"
                  disabled={selectionInfo.activeColumnIndex <= 0}
                  onClick={() => handleMoveActiveColumn("left")}
                  className="inline-flex items-center justify-center min-w-[28px] min-h-[28px] sm:min-w-[22px] sm:min-h-[22px] rounded hover:bg-[var(--overlay)] text-[var(--foreground)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                  title="Mover columna activa hacia la izquierda"
                  aria-label="Mover columna activa a la izquierda"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="px-1 text-[10px] font-semibold text-[var(--muted)] tabular-nums">
                  Col {selectionInfo.activeColumnIndex + 1}
                </span>
                <button
                  type="button"
                  data-testid="columns-btn-move-right"
                  disabled={selectionInfo.activeColumnIndex >= columns - 1}
                  onClick={() => handleMoveActiveColumn("right")}
                  className="inline-flex items-center justify-center min-w-[28px] min-h-[28px] sm:min-w-[22px] sm:min-h-[22px] rounded hover:bg-[var(--overlay)] text-[var(--foreground)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                  title="Mover columna activa hacia la derecha"
                  aria-label="Mover columna activa a la derecha"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Grupo 2: Ratios, Espaciado, Mover bloque y Desarmar */}
          <div className="flex flex-wrap items-center gap-1.5">
            {/* Ratios para 2 columnas */}
            {columns === 2 && (
              <div
                className="flex items-center bg-[var(--surface-secondary)] rounded-lg p-0.5 border border-[var(--border)]"
                role="group"
                aria-label="Proporción de columnas"
              >
                <button
                  type="button"
                  onClick={() => handleRatioChange("50-50")}
                  aria-pressed={ratio === "50-50"}
                  className={`${pillBtnBase} ${ratio === "50-50" ? pillBtnActive : pillBtnInactive}`}
                  title="Distribución equilibrada 50% / 50%"
                >
                  50 / 50
                </button>
                <button
                  type="button"
                  onClick={() => handleRatioChange("60-40")}
                  aria-pressed={ratio === "60-40"}
                  className={`${pillBtnBase} ${ratio === "60-40" ? pillBtnActive : pillBtnInactive}`}
                  title="Distribución principal / lateral 60% / 40%"
                >
                  60 / 40
                </button>
                <button
                  type="button"
                  onClick={() => handleRatioChange("40-60")}
                  disabled={hasImages}
                  aria-disabled={hasImages}
                  aria-pressed={ratio === "40-60"}
                  className={`${pillBtnBase} ${
                    ratio === "40-60"
                      ? hasImages
                        ? "bg-amber-500/20 text-amber-800 dark:text-amber-200 border border-amber-500/40 cursor-not-allowed"
                        : pillBtnActive
                      : hasImages
                      ? "opacity-40 cursor-not-allowed text-[var(--muted)]"
                      : pillBtnInactive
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
            <div
              className="flex items-center bg-[var(--surface-secondary)] rounded-lg p-0.5 border border-[var(--border)]"
              role="group"
              aria-label="Separación entre columnas"
            >
              <button
                type="button"
                onClick={() => handleGapChange("compact")}
                aria-pressed={gap === "compact"}
                className={`${pillBtnBase} ${gap === "compact" ? pillBtnActive : pillBtnInactive}`}
                title="Separación compacta (16px)"
              >
                Compacta
              </button>
              <button
                type="button"
                onClick={() => handleGapChange("medium")}
                aria-pressed={gap === "medium"}
                className={`${pillBtnBase} ${gap === "medium" ? pillBtnActive : pillBtnInactive}`}
                title="Separación media (24px)"
              >
                Media
              </button>
              <button
                type="button"
                onClick={() => handleGapChange("wide")}
                aria-pressed={gap === "wide"}
                className={`${pillBtnBase} ${gap === "wide" ? pillBtnActive : pillBtnInactive}`}
                title="Separación amplia (36px)"
              >
                Amplia
              </button>
            </div>

            {/* Mover bloque de columnas arriba / abajo */}
            <div
              className="flex items-center bg-[var(--surface-secondary)] rounded-lg p-0.5 border border-[var(--border)]"
              role="group"
              aria-label="Mover bloque de columnas"
            >
              <button
                type="button"
                data-testid="columns-btn-move-up"
                disabled={!moveBounds.canMoveUp}
                onClick={() => handleMoveBlock("up")}
                className="inline-flex items-center justify-center min-w-[28px] min-h-[28px] sm:min-w-[22px] sm:min-h-[22px] rounded hover:bg-[var(--overlay)] text-[var(--foreground)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                title="Subir bloque de columnas"
                aria-label="Mover bloque de columnas hacia arriba"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-testid="columns-btn-move-down"
                disabled={!moveBounds.canMoveDown}
                onClick={() => handleMoveBlock("down")}
                className="inline-flex items-center justify-center min-w-[28px] min-h-[28px] sm:min-w-[22px] sm:min-h-[22px] rounded hover:bg-[var(--overlay)] text-[var(--foreground)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                title="Bajar bloque de columnas"
                aria-label="Mover bloque de columnas hacia abajo"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Desarmar estructura conservando contenido */}
            <button
              type="button"
              onClick={handleUnsetColumns}
              className="inline-flex items-center gap-1 min-h-[30px] sm:min-h-[24px] px-2 py-1 sm:py-0.5 text-[11px] sm:text-[10px] font-medium text-[var(--danger)] hover:bg-[var(--danger)]/10 rounded-lg transition-colors border border-[var(--danger)]/30 cursor-pointer"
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
