import type { Editor } from "@tiptap/core";

export interface ImageDropTargetResult {
  targetPos: number;
  indicatorTop: number;
  isValid: boolean;
  slotTop: number;
  insertSide: "before" | "after";
  targetBlockType?: string;
  targetBlockRect?: {
    top: number;
    bottom: number;
    left: number;
    right: number;
    width: number;
    height: number;
  };
  canvasWidth?: number;
}

/**
 * Determina el punto de inserción válido para una imagen arrastrada dentro del documento
 * basándose en las coordenadas del puntero respecto a los bloques reales en el lienzo.
 */
export function findImageDropTarget(
  editor: Editor,
  clientX: number,
  clientY: number,
  sourcePos: number,
  canvasSheetEl: HTMLElement,
): ImageDropTargetResult | null {
  if (!editor || !editor.view || !editor.state || !canvasSheetEl) return null;

  const canvasRect = canvasSheetEl.getBoundingClientRect();
  // Si el puntero se encuentra significativamente fuera del ancho de la hoja
  if (clientX < canvasRect.left - 50 || clientX > canvasRect.right + 50) {
    return {
      targetPos: -1,
      indicatorTop: -1,
      isValid: false,
      slotTop: -1,
      insertSide: "before",
      canvasWidth: canvasRect.width || 800,
    };
  }

  const doc = editor.state.doc;
  const sourceNode = doc.nodeAt(sourcePos);
  const sourceNodeSize = sourceNode ? sourceNode.nodeSize : 1;

  // Recopilar bloques de nivel superior (depth 1) en el documento
  const blocks: Array<{ pos: number; size: number; dom: HTMLElement | null; type: string }> = [];
  doc.forEach((child, offset) => {
    let domNode: HTMLElement | null = null;
    try {
      const pmDom = editor.view.nodeDOM(offset);
      if (pmDom instanceof HTMLElement) {
        domNode = pmDom;
      } else if (
        pmDom &&
        (pmDom as unknown as { parentElement?: HTMLElement }).parentElement instanceof HTMLElement
      ) {
        domNode = (pmDom as unknown as { parentElement: HTMLElement }).parentElement;
      }
    } catch {
      domNode = null;
    }
    blocks.push({ pos: offset, size: child.nodeSize, dom: domNode, type: child.type.name });
  });

  if (blocks.length === 0) {
    return {
      targetPos: 0,
      indicatorTop: 16,
      isValid: true,
      slotTop: 16,
      insertSide: "before",
      canvasWidth: canvasRect.width || 800,
    };
  }

  let bestPos = -1;
  let bestTop = -1;
  let minDistance = Infinity;
  let insertSide: "before" | "after" = "before";
  let targetBlockType: string | undefined = undefined;
  let targetBlockRect:
    | {
        top: number;
        bottom: number;
        left: number;
        right: number;
        width: number;
        height: number;
      }
    | undefined = undefined;

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    const dom = block.dom;
    if (!dom) continue;

    const rect = dom.getBoundingClientRect();
    if (rect.height === 0 && rect.width === 0) continue;

    const relTop = rect.top - canvasRect.top;
    const relBottom = rect.bottom - canvasRect.top;

    // Distancia al borde superior (insertar antes de este bloque)
    const distTop = Math.abs(clientY - rect.top);
    if (distTop < minDistance) {
      minDistance = distTop;
      bestPos = block.pos;
      bestTop = relTop;
      insertSide = "before";
      targetBlockType = block.type;
      targetBlockRect = {
        top: relTop,
        bottom: relBottom,
        left: rect.left - canvasRect.left,
        right: rect.right - canvasRect.left,
        width: rect.width,
        height: rect.height,
      };
    }

    // Distancia al borde inferior (insertar después de este bloque)
    const distBottom = Math.abs(clientY - rect.bottom);
    if (distBottom < minDistance) {
      minDistance = distBottom;
      bestPos = block.pos + block.size;
      bestTop = relBottom;
      insertSide = "after";
      targetBlockType = block.type;
      targetBlockRect = {
        top: relTop,
        bottom: relBottom,
        left: rect.left - canvasRect.left,
        right: rect.right - canvasRect.left,
        width: rect.width,
        height: rect.height,
      };
    }
  }

  // Fallback si los rectángulos DOM no están disponibles (ej. pruebas JSDOM sin layouts sintéticos)
  if (bestPos === -1) {
    try {
      const coordsPos = editor.view.posAtCoords({ left: clientX, top: clientY });
      if (coordsPos && coordsPos.pos !== undefined) {
        const $pos = doc.resolve(coordsPos.pos);
        if ($pos.depth >= 1) {
          bestPos = $pos.after(1);
          bestTop = 60;
        } else {
          bestPos = coordsPos.pos;
          bestTop = 60;
        }
      }
    } catch {
      // Ignorar fallback
    }
  }

  // Si el cursor está decididamente por encima del primer bloque con DOM
  const firstBlock = blocks[0];
  if (firstBlock?.dom) {
    const firstRect = firstBlock.dom.getBoundingClientRect();
    if (firstRect.height > 0 && clientY < firstRect.top) {
      bestPos = 0;
      bestTop = Math.max(8, firstRect.top - canvasRect.top - 4);
      insertSide = "before";
      targetBlockType = firstBlock.type;
      targetBlockRect = {
        top: firstRect.top - canvasRect.top,
        bottom: firstRect.bottom - canvasRect.top,
        left: firstRect.left - canvasRect.left,
        right: firstRect.right - canvasRect.left,
        width: firstRect.width,
        height: firstRect.height,
      };
    }
  }

  // Si el cursor está decididamente por debajo del último bloque con DOM
  const lastBlock = blocks[blocks.length - 1];
  if (lastBlock?.dom) {
    const lastRect = lastBlock.dom.getBoundingClientRect();
    if (lastRect.height > 0 && clientY > lastRect.bottom) {
      bestPos = doc.content.size;
      bestTop = lastRect.bottom - canvasRect.top + 8;
      insertSide = "after";
      targetBlockType = lastBlock.type;
      targetBlockRect = {
        top: lastRect.top - canvasRect.top,
        bottom: lastRect.bottom - canvasRect.top,
        left: lastRect.left - canvasRect.left,
        right: lastRect.right - canvasRect.left,
        width: lastRect.width,
        height: lastRect.height,
      };
    }
  }

  // Posición de inserción final por defecto si aún no se determinó
  if (bestPos === -1) {
    bestPos = doc.content.size;
    bestTop = 100;
  }

  // Comprobar si la posición de destino corresponde al propio nodo que se está moviendo
  const isSamePosition =
    bestPos === sourcePos || bestPos === sourcePos + sourceNodeSize;

  return {
    targetPos: bestPos,
    indicatorTop: Math.max(4, bestTop),
    isValid: !isSamePosition,
    slotTop: Math.max(4, bestTop),
    insertSide,
    targetBlockType,
    targetBlockRect,
    canvasWidth: canvasRect.width || 800,
  };
}

/**
 * Calcula la velocidad de auto-scroll para el contenedor desplazable (.document-workbench).
 * Retorna un valor en píxeles/frame (negativo para scroll hacia arriba, positivo hacia abajo, 0 en zona neutra).
 */
export function calculateAutoScrollSpeed(
  clientY: number,
  workbenchEl: HTMLElement | null,
): number {
  if (!workbenchEl) return 0;
  const rect = workbenchEl.getBoundingClientRect();
  const edgeThreshold = 60;
  const maxSpeed = 16;

  // Zona superior (acercándose al borde superior)
  if (clientY < rect.top + edgeThreshold && clientY >= rect.top - 40) {
    const intensity = Math.min(1, Math.max(0, (rect.top + edgeThreshold - clientY) / edgeThreshold));
    return -Math.max(2, Math.round(intensity * maxSpeed));
  }

  // Zona inferior (acercándose al borde inferior)
  if (clientY > rect.bottom - edgeThreshold && clientY <= rect.bottom + 40) {
    const intensity = Math.min(1, Math.max(0, (clientY - (rect.bottom - edgeThreshold)) / edgeThreshold));
    return Math.max(2, Math.round(intensity * maxSpeed));
  }

  return 0;
}
