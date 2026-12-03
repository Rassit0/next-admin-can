import { Node, mergeAttributes } from "@tiptap/core";
import { Selection, TextSelection, NodeSelection, AllSelection, Plugin } from "@tiptap/pm/state";
import type { Node as PMNode } from "@tiptap/pm/model";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { EditorialColumnsView } from "../views/EditorialColumnsView";
import {
  type EditorialColumnsAttrs,
  type EditorialColumnsRatio,
  type EditorialColumnsGap,
  EDITORIAL_COLUMNS_RATIOS,
  EDITORIAL_COLUMNS_GAPS,
} from "../types/document-schema";

const VALID_RATIO_SET = new Set<string>(EDITORIAL_COLUMNS_RATIOS);
const VALID_GAP_SET = new Set<string>(EDITORIAL_COLUMNS_GAPS);

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    editorialColumns: {
      /**
       * Inserta una estructura editorial de dos o tres columnas en la posición actual del cursor.
       * Ubica automáticamente el cursor en la primera columna para comenzar a redactar.
       */
      setEditorialColumns: (options?: {
        columns?: 2 | 3;
        ratio?: EditorialColumnsRatio;
        gap?: EditorialColumnsGap;
      }) => ReturnType;
      /**
       * Actualiza los atributos de la composición editorial activa (ratio, gap o número de columnas).
       * Si se cambia el número de columnas (2 <-> 3), preserva íntegramente todo el contenido preexistente.
       */
      updateEditorialColumns: (
        attrs: Partial<EditorialColumnsAttrs>,
      ) => ReturnType;
      /**
       * Elimina la estructura de columnas envolvente conservando todo el contenido interno
       * (párrafos, encabezados, citas, listas, imágenes) como bloques secuenciales en el documento.
       */
      unsetEditorialColumns: () => ReturnType;
      /**
       * Intercambia el contenido completo de dos columnas de la composición editorial activa
       * (por defecto columna 0 y 1) en una sola transacción atómica compatible con Undo/Redo.
       */
      swapEditorialColumns: (
        indexA?: number,
        indexB?: number,
        targetPos?: number,
      ) => ReturnType;
      /**
       * Desplaza una columna hacia la izquierda o derecha dentro de una composición de 2 o 3 columnas.
       */
      moveEditorialColumn: (
        fromIndex: number,
        direction: "left" | "right",
        targetPos?: number,
      ) => ReturnType;
    };
  }
}

/**
 * Nodo contenedor de la composición editorial multi-columna.
 */
export const EditorialColumnsExtension = Node.create({
  name: "editorialColumns",

  group: "block",
  content: "editorialColumn+",
  defining: true,
  isolating: true,
  selectable: true,
  draggable: false,

  addAttributes() {
    return {
      columns: {
        default: 2,
        parseHTML: (element: HTMLElement) => {
          const attr = element.getAttribute("data-columns");
          if (attr === "3") return 3;
          if (attr === "2") return 2;
          const className = element.className || "";
          if (className.includes("editorial-grid--3cols")) return 3;
          return 2;
        },
      },
      ratio: {
        default: "50-50",
        parseHTML: (element: HTMLElement) => {
          const attr = element.getAttribute("data-ratio") as EditorialColumnsRatio | null;
          if (attr && VALID_RATIO_SET.has(attr)) return attr;
          const className = element.className || "";
          if (className.includes("editorial-grid--60-40")) return "60-40";
          if (className.includes("editorial-grid--40-60")) return "40-60";
          if (className.includes("editorial-grid--33-33-33")) return "33-33-33";
          return "50-50";
        },
      },
      gap: {
        default: "medium",
        parseHTML: (element: HTMLElement) => {
          const attr = element.getAttribute("data-gap") as EditorialColumnsGap | null;
          if (attr && VALID_GAP_SET.has(attr)) return attr;
          const className = element.className || "";
          if (className.includes("editorial-grid--gap-compact")) return "compact";
          if (className.includes("editorial-grid--gap-wide")) return "wide";
          return "medium";
        },
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'div[data-node="editorialColumns"]',
      },
      {
        tag: "div.editorial-grid",
      },
    ];
  },

  renderHTML({ node, HTMLAttributes }) {
    const { columns = 2, ratio = "50-50", gap = "medium" } = node.attrs as EditorialColumnsAttrs;
    const resolvedColumns = columns === 3 ? 3 : 2;
    const resolvedRatio = ratio && VALID_RATIO_SET.has(ratio) ? ratio : (resolvedColumns === 3 ? "33-33-33" : "50-50");
    const resolvedGap = gap && VALID_GAP_SET.has(gap) ? gap : "medium";

    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        class: `editorial-grid editorial-grid--${resolvedColumns}cols editorial-grid--${resolvedRatio} editorial-grid--gap-${resolvedGap}`,
        "data-node": "editorialColumns",
        "data-columns": String(resolvedColumns),
        "data-ratio": resolvedRatio,
        "data-gap": resolvedGap,
      }),
      0,
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(EditorialColumnsView);
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          handleClickOn(view, pos, node, _nodePos, _event, direct) {
            // Asegurar que clics directos sobre el contenedor de columna ubiquen el cursor en el texto editable
            if (node.type.name === "editorialColumn" && direct) {
              const targetPos = Math.min(pos, view.state.doc.content.size);
              const $pos = view.state.doc.resolve(targetPos);
              const insideSelection = Selection.near($pos);
              view.dispatch(view.state.tr.setSelection(insideSelection).scrollIntoView());
              view.focus();
              return true;
            }

            // Si el clic ocurrió sobre el contenedor grid (ej. en el gap o padding), resolver a la columna más cercana
            if (node.type.name === "editorialColumns" && direct) {
              const targetPos = Math.min(pos, view.state.doc.content.size);
              const $pos = view.state.doc.resolve(targetPos);
              const insideSelection = Selection.near($pos);
              view.dispatch(view.state.tr.setSelection(insideSelection).scrollIntoView());
              view.focus();
              return true;
            }

            return false;
          },
        },
      }),
    ];
  },

  addCommands() {
    return {
      setEditorialColumns:
        (options = {}) =>
        ({ tr, state, dispatch }) => {
          const columnsCount = options.columns === 3 ? 3 : 2;
          const ratio =
            options.ratio && VALID_RATIO_SET.has(options.ratio)
              ? options.ratio
              : columnsCount === 3
              ? "33-33-33"
              : "50-50";
          const gap =
            options.gap && VALID_GAP_SET.has(options.gap)
              ? options.gap
              : "medium";

          const { schema, selection } = state;
          const colsType = schema.nodes.editorialColumns;
          const colType = schema.nodes.editorialColumn;
          const pType = schema.nodes.paragraph;

          if (!colsType || !colType || !pType) return false;

          // Detección defensiva de selección completa (AllSelection o todo el documento seleccionado)
          const isAllSelection = selection instanceof AllSelection;
          const isEntireDocSelected =
            !(selection instanceof NodeSelection) &&
            !selection.empty &&
            selection.from === 0 &&
            selection.to === state.doc.content.size;

          const docHasContent =
            state.doc.textContent.length > 0 ||
            state.doc.childCount > 1 ||
            (state.doc.childCount === 1 && state.doc.firstChild && state.doc.firstChild.content.size > 0);

          if ((isAllSelection || isEntireDocSelected) && docHasContent) {
            // Rechazo seguro: AllSelection en un documento con contenido no es un contexto
            // de inserción válido y destruiría todo el documento si se permitiera el reemplazo.
            return false;
          }

          const columnNodes: PMNode[] = [];
          for (let i = 0; i < columnsCount; i++) {
            columnNodes.push(colType.create(null, [pType.create()]));
          }

          const columnsNode = colsType.create(
            { columns: columnsCount, ratio, gap },
            columnNodes,
          );

          if (dispatch) {
            const { $from } = selection;
            const currentPos = $from.depth > 0 ? $from.before($from.depth) : 0;
            const isTopLevel = $from.depth === 1;
            const isRootLevel = $from.depth === 0;
            const isNested = $from.depth > 1;
            const isEmptyPara =
              isTopLevel &&
              $from.parent.type === pType &&
              $from.parent.content.size === 0;

            let insertTr = tr;
            let insertedPos = currentPos;

            const shouldReplaceSingle =
              isEmptyPara ||
              (state.doc.childCount === 1 && $from.parent.type === pType);

            if (isRootLevel) {
              // Selección a nivel raíz (depth === 0, ej. NodeSelection sobre un bloque de nivel superior):
              // Insertar después del bloque seleccionado (selection.to) para no destruir el bloque existente.
              insertedPos = selection.to;
              insertTr = insertTr.insert(insertedPos, columnsNode);
            } else if (isNested) {
              // Cursor anidado: insertar fuera del contenedor en el nivel superior inmediatamente posterior
              insertedPos = $from.after(1);
              insertTr = insertTr.insert(insertedPos, columnsNode);
            } else if (shouldReplaceSingle) {
              // Reemplazar párrafo vacío o único párrafo inicial en el nivel superior
              insertTr = insertTr.replaceWith(
                currentPos,
                currentPos + $from.parent.nodeSize,
                columnsNode,
              );
              insertedPos = currentPos;
            } else {
              // Cursor dentro de un párrafo con texto en documento con múltiples bloques:
              // insertar inmediatamente después del párrafo para conservar todo el texto sin eliminar ni truncar contenido
              insertedPos = $from.after(1);
              insertTr = insertTr.insert(insertedPos, columnsNode);
            }

            try {
              let firstParaPos = -1;
              insertTr.doc.nodesBetween(
                insertedPos,
                Math.min(insertedPos + columnsNode.nodeSize, insertTr.doc.content.size),
                (node, pos) => {
                  if (firstParaPos === -1 && node.type === pType) {
                    firstParaPos = pos + 1;
                    return false;
                  }
                },
              );
              const targetPos = firstParaPos > 0 ? firstParaPos : Math.min(insertedPos + 3, insertTr.doc.content.size);
              const resolved = insertTr.doc.resolve(targetPos);
              insertTr = insertTr.setSelection(TextSelection.near(resolved));
            } catch {
              // Mantener selección por defecto si la resolución falla
            }

            dispatch(insertTr.scrollIntoView());
          }

          return true;
        },

      updateEditorialColumns:
        (attrs: Partial<EditorialColumnsAttrs>) =>
        ({ tr, state, dispatch }) => {
          const { schema, selection } = state;
          const colsType = schema.nodes.editorialColumns;
          const colType = schema.nodes.editorialColumn;
          const pType = schema.nodes.paragraph;

          if (!colsType || !colType || !pType) return false;

          let colsPos = -1;
          let colsNode: PMNode | null = null;

          if (selection instanceof NodeSelection && selection.node.type === colsType) {
            colsPos = selection.from;
            colsNode = selection.node;
          } else {
            for (let d = selection.$from.depth; d > 0; d--) {
              const node = selection.$from.node(d);
              if (node.type === colsType) {
                colsPos = selection.$from.before(d);
                colsNode = node;
                break;
              }
            }
          }

          if (colsPos === -1 || !colsNode) return false;

          // Verificar si la composición contiene imágenes para evitar asignar 40-60 (no persistible en TextImage/ImageText)
          let hasImages = false;
          colsNode.descendants((child) => {
            if (child.type.name === "documentImage") {
              hasImages = true;
              return false;
            }
            return true;
          });

          if (hasImages && attrs.ratio === "40-60") {
            return false;
          }

          if (dispatch) {
            const currentAttrs = colsNode.attrs as EditorialColumnsAttrs;
            const targetColumns =
              attrs.columns !== undefined
                ? attrs.columns === 3
                  ? 3
                  : 2
                : currentAttrs.columns;

            let targetRatio = attrs.ratio || currentAttrs.ratio;
            const targetGap = attrs.gap || currentAttrs.gap;

            if (targetColumns === 3) {
              targetRatio = "33-33-33";
            } else if (targetRatio === "33-33-33") {
              targetRatio = "50-50";
            }

            let newColNodes: PMNode[] = [];
            for (let i = 0; i < colsNode.childCount; i++) {
              newColNodes.push(colsNode.child(i));
            }

            // Transición segura de columnas:
            // 2 -> 3: Agrega 3ª columna con párrafo vacío
            if (targetColumns === 3 && newColNodes.length === 2) {
              newColNodes.push(colType.create(null, [pType.create()]));
            }
            // 3 -> 2: Mueve el contenido de la 3ª columna al final de la 2ª (sin pérdida de contenido)
            else if (targetColumns === 2 && newColNodes.length >= 3) {
              const col2 = newColNodes[1];
              const col3 = newColNodes[2];
              const mergedContent: PMNode[] = [];
              for (let i = 0; i < col2.childCount; i++) {
                mergedContent.push(col2.child(i));
              }
              for (let i = 0; i < col3.childCount; i++) {
                mergedContent.push(col3.child(i));
              }
              newColNodes[1] = colType.create(null, mergedContent);
              newColNodes = newColNodes.slice(0, 2);
            }

            const updatedCols = colsType.create(
              {
                columns: targetColumns,
                ratio: targetRatio,
                gap: targetGap,
              },
              newColNodes,
            );

            tr.replaceWith(colsPos, colsPos + colsNode.nodeSize, updatedCols);

            try {
              const targetSelPos = Math.min(colsPos + 2, tr.doc.content.size);
              tr.setSelection(TextSelection.near(tr.doc.resolve(targetSelPos)));
            } catch {
              // fallback seguro
            }

            dispatch(tr);
          }

          return true;
        },

      unsetEditorialColumns:
        () =>
        ({ tr, state, dispatch }) => {
          const { schema, selection } = state;
          const colsType = schema.nodes.editorialColumns;
          if (!colsType) return false;

          let colsPos = -1;
          let colsNode: PMNode | null = null;

          if (selection instanceof NodeSelection && selection.node.type === colsType) {
            colsPos = selection.from;
            colsNode = selection.node;
          } else {
            for (let d = selection.$from.depth; d > 0; d--) {
              const node = selection.$from.node(d);
              if (node.type === colsType) {
                colsPos = selection.$from.before(d);
                colsNode = node;
                break;
              }
            }
          }

          if (colsPos === -1 || !colsNode) return false;

          if (dispatch) {
            const extractedBlocks: PMNode[] = [];

            for (let i = 0; i < colsNode.childCount; i++) {
              const col = colsNode.child(i);
              for (let j = 0; j < col.childCount; j++) {
                extractedBlocks.push(col.child(j));
              }
            }

            if (extractedBlocks.length === 0) {
              const pType = schema.nodes.paragraph;
              if (pType) {
                extractedBlocks.push(pType.create());
              }
            }

            tr.replaceWith(
              colsPos,
              colsPos + colsNode.nodeSize,
              extractedBlocks,
            );

            try {
              const resolved = tr.doc.resolve(colsPos + 1);
              tr.setSelection(TextSelection.near(resolved));
            } catch {
              // Mantener posición segura
            }

            dispatch(tr.scrollIntoView());
          }

          return true;
        },

      swapEditorialColumns:
        (indexA = 0, indexB = 1, targetPos?: number) =>
        ({ tr, state, dispatch }) => {
          const { schema, selection } = state;
          const colsType = schema.nodes.editorialColumns;
          if (!colsType) return false;

          let colsPos = -1;
          let colsNode: PMNode | null = null;

          if (
            typeof targetPos === "number" &&
            targetPos >= 0 &&
            targetPos < state.doc.content.size
          ) {
            const candidate = state.doc.nodeAt(targetPos);
            if (candidate && candidate.type === colsType) {
              colsPos = targetPos;
              colsNode = candidate;
            }
          }

          if (colsPos === -1) {
            if (selection instanceof NodeSelection && selection.node.type === colsType) {
              colsPos = selection.from;
              colsNode = selection.node;
            } else {
              for (let d = selection.$from.depth; d > 0; d--) {
                const node = selection.$from.node(d);
                if (node.type === colsType) {
                  colsPos = selection.$from.before(d);
                  colsNode = node;
                  break;
                }
              }
            }
          }

          if (colsPos === -1 || !colsNode) return false;
          if (
            indexA < 0 ||
            indexB < 0 ||
            indexA >= colsNode.childCount ||
            indexB >= colsNode.childCount ||
            indexA === indexB
          ) {
            return false;
          }

          if (dispatch) {
            const reordered: PMNode[] = [];
            for (let i = 0; i < colsNode.childCount; i++) {
              reordered.push(colsNode.child(i));
            }
            const temp = reordered[indexA];
            reordered[indexA] = reordered[indexB];
            reordered[indexB] = temp;

            const updatedCols = colsType.create(colsNode.attrs, reordered);
            tr.replaceWith(colsPos, colsPos + colsNode.nodeSize, updatedCols);

            // Ubicar cursor al inicio de la columna destino (indexB)
            try {
              let offsetInCols = 1;
              for (let i = 0; i < indexB; i++) {
                offsetInCols += reordered[i].nodeSize;
              }
              const targetSelPos = Math.min(
                colsPos + offsetInCols + 1,
                tr.doc.content.size,
              );
              tr.setSelection(TextSelection.near(tr.doc.resolve(targetSelPos)));
            } catch {
              // fallback seguro
            }

            dispatch(tr.scrollIntoView());
          }

          return true;
        },

      moveEditorialColumn:
        (fromIndex: number, direction: "left" | "right", targetPos?: number) =>
        ({ commands }) => {
          const toIndex = direction === "left" ? fromIndex - 1 : fromIndex + 1;
          if (toIndex < 0) return false;
          return commands.swapEditorialColumns(fromIndex, toIndex, targetPos);
        },
    };
  },
});

/**
 * Nodo de columna individual dentro de una estructura editorialColumns.
 */
export const EditorialColumnExtension = Node.create({
  name: "editorialColumn",

  content: "block+",
  defining: true,
  isolating: true,
  selectable: false,

  parseHTML() {
    return [
      {
        tag: 'div[data-node="editorialColumn"]',
      },
      {
        tag: "div.editorial-column",
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        class: "editorial-column",
        "data-node": "editorialColumn",
      }),
      0,
    ];
  },
});
