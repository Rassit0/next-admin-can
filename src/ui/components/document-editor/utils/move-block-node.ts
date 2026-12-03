import type { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";

/**
 * Mueve un nodo de bloque un paso arriba o abajo dentro de su padre inmediato
 * en una única transacción atómica (compatible con Undo/Redo) y conserva
 * la selección sobre el nodo movido.
 *
 * Provee una alternativa táctil y de teclado fiable al arrastre directo.
 */
export function moveBlockNodeStep(
  editor: Editor | null | undefined,
  pos: number | undefined,
  direction: "up" | "down",
): boolean {
  if (!editor || editor.isDestroyed || !editor.state?.doc || typeof pos !== "number") {
    return false;
  }

  const { state, view } = editor;
  if (!view || pos < 0 || pos >= state.doc.content.size) {
    return false;
  }

  const node = state.doc.nodeAt(pos);
  if (!node) return false;

  const $pos = state.doc.resolve(pos);
  const parent = $pos.parent;
  const indexInParent = $pos.index($pos.depth);

  if (direction === "up") {
    if (indexInParent <= 0) return false;
    const prevChild = parent.child(indexInParent - 1);
    const prevPos = pos - prevChild.nodeSize;
    const tr = state.tr;
    tr.delete(pos, pos + node.nodeSize);
    tr.insert(prevPos, node);
    try {
      tr.setSelection(NodeSelection.create(tr.doc, prevPos));
    } catch {
      // Fallback si el nodo no admite NodeSelection
    }
    view.dispatch(tr.scrollIntoView());
    return true;
  }

  // direction === "down"
  if (indexInParent >= parent.childCount - 1) return false;
  const nextChild = parent.child(indexInParent + 1);
  const tr = state.tr;
  tr.delete(pos, pos + node.nodeSize);
  // Tras borrar el nodo actual, el siguiente bloque comienza en `pos` y termina en `pos + nextChild.nodeSize`
  const insertPos = pos + nextChild.nodeSize;
  tr.insert(insertPos, node);
  try {
    tr.setSelection(NodeSelection.create(tr.doc, insertPos));
  } catch {
    // Fallback si el nodo no admite NodeSelection
  }
  view.dispatch(tr.scrollIntoView());
  return true;
}

/**
 * Verifica si un bloque en `pos` puede moverse arriba y/o abajo dentro de su padre.
 */
export function getBlockMoveBounds(
  editor: Editor | null | undefined,
  pos: number | undefined,
): { canMoveUp: boolean; canMoveDown: boolean } {
  if (!editor || editor.isDestroyed || !editor.state?.doc || typeof pos !== "number") {
    return { canMoveUp: false, canMoveDown: false };
  }
  const { doc } = editor.state;
  if (pos < 0 || pos >= doc.content.size) {
    return { canMoveUp: false, canMoveDown: false };
  }
  try {
    const $pos = doc.resolve(pos);
    const parent = $pos.parent;
    const index = $pos.index($pos.depth);
    return {
      canMoveUp: index > 0,
      canMoveDown: index < parent.childCount - 1,
    };
  } catch {
    return { canMoveUp: false, canMoveDown: false };
  }
}
