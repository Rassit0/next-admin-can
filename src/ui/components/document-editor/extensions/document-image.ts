import { Node, mergeAttributes } from "@tiptap/core";
import { NodeSelection, Selection } from "@tiptap/pm/state";
import type { Node as PMNode } from "@tiptap/pm/model";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { DocumentImageView } from "../DocumentImageView";
import type {
  DocumentImageUploadRecord,
  DocumentImageUploadResult,
} from "../types/editor-api";
import {
  type DocumentImageAttrs,
  type DocumentImageLayout,
  DOCUMENT_IMAGE_LAYOUTS,
  DOCUMENT_IMAGE_TEXT_WRAPS,
  isValidPersistentImageSrc,
  isValidDisplayImageSrc,
} from "../types/document-schema";
import {
  clampFocalPercent,
  normalizeDocumentImageFrameRatio,
  normalizeDocumentImageRadius,
  normalizeDocumentImageTextWrap,
  parseGalleryImageFit,
  isDefaultDocumentImagePresentation,
} from "../utils/gallery-image-presentation";

export interface DocumentImageOptions {
  inline: boolean;
  allowBase64: boolean;
  HTMLAttributes: Record<string, unknown>;
}

const VALID_LAYOUT_SET = new Set<string>(DOCUMENT_IMAGE_LAYOUTS);
const VALID_TEXT_WRAP_SET = new Set<string>(DOCUMENT_IMAGE_TEXT_WRAPS);

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    documentImage: {
      /**
       * Inserta un nodo documental de imagen en la posición actual del cursor o reemplazando la selección.
       * Exige una URL persistente válida (rechaza blob:, data: y esquemas inseguros).
       * - Si el cursor se encuentra en un párrafo vacío, lo reemplaza.
       * - Si se ubica al inicio o final de un párrafo, se inserta antes o después.
       * - Si se ubica en el medio de un párrafo con texto, divide el bloque e inserta la imagen en medio.
       * - Si la imagen queda al final del documento, genera automáticamente un párrafo vacío posterior
       *   para garantizar la continuidad de la redacción.
       */
      insertDocumentImage: (attrs: DocumentImageAttrs) => ReturnType;
      /**
       * Actualiza los atributos de una imagen seleccionada o enfocada.
       * Si se actualiza `src`, exige que la nueva URL sea persistente válida.
       */
      updateDocumentImage: (attrs: Partial<DocumentImageAttrs>) => ReturnType;
      /**
       * Fase 3B.1: Inserta un nodo de imagen en estado transitorio con previsualización temporal
       * y vinculación por `uploadId`.
       */
      insertTransientDocumentImage: (attrs: {
        uploadId: string;
        displaySrc: string;
        alt?: string | null;
        caption?: string | null;
        width?: string | number | null;
        height?: string | number | null;
        layout?: DocumentImageLayout;
      }) => ReturnType;
      /**
       * Fase 3B.1: Resuelve la carga de una imagen asignando su URL persistente canónica y
       * eliminando los atributos transitorios (displaySrc y uploadId) sin generar una entrada
       * independiente en el historial Undo/Redo.
       */
      resolveDocumentImageUpload: (
        uploadId: string,
        result: {
          src: string;
          assetId?: string | null;
          width?: string | number | null;
          height?: string | number | null;
          alt?: string | null;
          caption?: string | null;
        },
      ) => ReturnType;
      /**
       * Fase 3B.1: Cancela o remueve un nodo documental transitorio asociado a un uploadId.
       */
      cancelDocumentImageUploadNode: (uploadId: string) => ReturnType;
      /**
       * Mueve un nodo documental de imagen existente desde una posición a otra dentro del documento,
       * preservando íntegramente todos sus atributos y generando un único paso atómico de Undo/Redo.
       */
      moveDocumentImage: (fromPos: number, toPos: number) => ReturnType;
    };
  }
}

export const DocumentImageExtension = Node.create<DocumentImageOptions>({
  name: "documentImage",

  group: "block",
  atom: true,
  selectable: true,
  draggable: true,

  addOptions() {
    return {
      inline: false,
      allowBase64: true,
      HTMLAttributes: {},
    };
  },

  addStorage() {
    return {
      getUploadRecord: undefined as
        | ((id: string) => DocumentImageUploadRecord | undefined)
        | undefined,
      retryUpload: undefined as
        | ((id: string) => Promise<DocumentImageUploadResult | null>)
        | undefined,
      cancelUpload: undefined as ((id: string) => boolean) | undefined,
      uploadImage: undefined as
        | ((file: File) => Promise<DocumentImageUploadResult | null>)
        | undefined,
      uploadAssetFile: undefined as
        | ((
            file: File,
            options?: {
              signal?: AbortSignal;
              onProgress?: (progress: number) => void;
            },
          ) => Promise<DocumentImageUploadResult>)
        | undefined,
      subscribe: undefined as
        | ((id: string, cb: (r: DocumentImageUploadRecord) => void) => () => void)
        | undefined,
      notify: undefined as
        | ((id: string, r: DocumentImageUploadRecord) => void)
        | undefined,
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(DocumentImageView, {
      stopEvent: ({ event }) => {
        const rawTarget = event.target as
          | (Element & { parentElement?: Element | null })
          | { parentElement?: Element | null }
          | null;
        if (!rawTarget) return false;
        const el =
          rawTarget instanceof Element
            ? rawTarget
            : rawTarget.parentElement ?? null;
        if (!el || typeof el.closest !== "function") return false;
        return Boolean(
          el.closest(
            'button, input, textarea, select, label, figcaption, [role="dialog"], [data-testid="document-image-toolbar"], [data-testid="image-framing-popover"], [data-testid="image-move-handle"], [data-testid="image-resize-handle"]',
          ),
        );
      },
    });
  },

  addAttributes() {
    return {
      src: {
        default: "",
        parseHTML: (element: HTMLElement) => {
          if (element instanceof HTMLImageElement) {
            return element.getAttribute("src") || "";
          }
          const img = element.querySelector("img");
          return img?.getAttribute("src") || element.getAttribute("data-src") || "";
        },
      },
      displaySrc: {
        default: null,
        parseHTML: () => null,
      },
      uploadId: {
        default: null,
        parseHTML: () => null,
      },
      assetId: {
        default: null,
        parseHTML: (element: HTMLElement) => {
          return (
            element.getAttribute("data-asset-id") ||
            element.querySelector("img")?.getAttribute("data-asset-id") ||
            null
          );
        },
      },
      alt: {
        default: null,
        parseHTML: (element: HTMLElement) => {
          if (element instanceof HTMLImageElement) {
            return element.getAttribute("alt") || null;
          }
          const img = element.querySelector("img");
          return img?.getAttribute("alt") || null;
        },
      },
      caption: {
        default: null,
        parseHTML: (element: HTMLElement) => {
          if (element instanceof HTMLImageElement) {
            return null;
          }
          const figcaption = element.querySelector("figcaption");
          if (figcaption) {
            const text = figcaption.textContent?.trim();
            return text || null;
          }
          return element.getAttribute("data-caption") || null;
        },
      },
      width: {
        default: null,
        parseHTML: (element: HTMLElement) => {
          const dataWidth = element.getAttribute("data-width");
          if (dataWidth) return dataWidth;
          const styleWidth = element.style?.width;
          if (styleWidth) return styleWidth;
          const img = element instanceof HTMLImageElement ? element : element.querySelector("img");
          if (img) {
            const attrWidth = img.getAttribute("width");
            if (attrWidth) return attrWidth;
            if (img.style?.width) return img.style.width;
          }
          return null;
        },
      },
      height: {
        default: null,
        parseHTML: (element: HTMLElement) => {
          const dataHeight = element.getAttribute("data-height");
          if (dataHeight) return dataHeight;
          const styleHeight = element.style?.height;
          if (styleHeight) return styleHeight;
          const img = element instanceof HTMLImageElement ? element : element.querySelector("img");
          if (img) {
            const attrHeight = img.getAttribute("height");
            if (attrHeight) return attrHeight;
            if (img.style?.height) return img.style.height;
          }
          return null;
        },
      },
      layout: {
        default: "block-center",
        parseHTML: (element: HTMLElement) => {
          const dataLayout = element.getAttribute("data-layout") as DocumentImageLayout | null;
          if (dataLayout && VALID_LAYOUT_SET.has(dataLayout)) {
            return dataLayout;
          }
          const className = element.className || "";
          if (className.includes("doc-image--float-left") || className.includes("doc-image--align-left")) return "float-left";
          if (className.includes("doc-image--float-right") || className.includes("doc-image--align-right")) return "float-right";
          if (className.includes("doc-image--full-width")) return "full-width";
          if (className.includes("doc-image--block-center")) return "block-center";
          return "block-center";
        },
      },
      textWrap: {
        default: "wrap",
        parseHTML: (element: HTMLElement) => {
          const dataWrap = element.getAttribute("data-text-wrap");
          if (dataWrap) {
            return normalizeDocumentImageTextWrap(dataWrap);
          }
          const className = element.className || "";
          if (className.includes("doc-image--wrap-below")) return "below";
          return "wrap";
        },
      },
      radius: {
        default: null,
        parseHTML: (element: HTMLElement) => {
          const dataRadius = element.getAttribute("data-radius");
          const normalized = normalizeDocumentImageRadius(dataRadius);
          if (normalized) return normalized;
          const img = element instanceof HTMLImageElement ? element : element.querySelector("img");
          return normalizeDocumentImageRadius(img?.style?.borderRadius);
        },
      },
      fit: {
        default: "cover",
        parseHTML: (element: HTMLElement) => {
          const dataFit = element.getAttribute("data-fit");
          if (dataFit) return parseGalleryImageFit(dataFit);
          const img = element instanceof HTMLImageElement ? element : element.querySelector("img");
          return parseGalleryImageFit(img?.style?.objectFit);
        },
      },
      positionX: {
        default: 50,
        parseHTML: (element: HTMLElement) => {
          const raw = element.getAttribute("data-position-x");
          return raw !== null ? clampFocalPercent(raw, 50) : 50;
        },
      },
      positionY: {
        default: 50,
        parseHTML: (element: HTMLElement) => {
          const raw = element.getAttribute("data-position-y");
          return raw !== null ? clampFocalPercent(raw, 50) : 50;
        },
      },
      frameRatio: {
        default: "auto",
        parseHTML: (element: HTMLElement) => {
          return normalizeDocumentImageFrameRatio(element.getAttribute("data-frame-ratio"));
        },
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'figure[data-node="documentImage"]',
        getAttrs: (element) => {
          const el = element as HTMLElement;
          const img = el.querySelector("img");
          const src = img?.getAttribute("src") || el.getAttribute("data-src") || "";
          if (!isValidPersistentImageSrc(src)) {
            return false;
          }
          return null;
        },
      },
      {
        tag: "figure.doc-image",
        getAttrs: (element) => {
          const el = element as HTMLElement;
          const img = el.querySelector("img");
          const src = img?.getAttribute("src") || el.getAttribute("data-src") || "";
          if (!isValidPersistentImageSrc(src)) {
            return false;
          }
          return null;
        },
      },
      {
        tag: "img[src]",
        getAttrs: (element) => {
          const img = element as HTMLImageElement;
          // Si la imagen está contenida en una figura con soporte documental, delegar en la regla de figura
          if (img.closest('figure[data-node="documentImage"], figure.doc-image')) {
            return false;
          }
          const src = img.getAttribute("src") || "";
          if (!isValidPersistentImageSrc(src)) {
            return false;
          }
          return null;
        },
      },
    ];
  },

  renderHTML({ node }) {
    const {
      src = "",
      alt = "",
      caption = null,
      width = null,
      height = null,
      assetId = null,
      layout = "block-center",
      textWrap = "wrap",
      radius = null,
      fit = "cover",
      positionX = 50,
      positionY = 50,
      frameRatio = "auto",
    } = node.attrs as DocumentImageAttrs;

    const resolvedLayout = layout && VALID_LAYOUT_SET.has(layout) ? layout : "block-center";
    const resolvedTextWrap = normalizeDocumentImageTextWrap(textWrap);
    const resolvedRadius = normalizeDocumentImageRadius(radius);
    const resolvedFit = parseGalleryImageFit(fit);
    const resolvedPosX = clampFocalPercent(positionX, 50);
    const resolvedPosY = clampFocalPercent(positionY, 50);
    const resolvedFrameRatio = normalizeDocumentImageFrameRatio(frameRatio);
    const hasCustomPresentation = !isDefaultDocumentImagePresentation({
      fit: resolvedFit,
      positionX: resolvedPosX,
      positionY: resolvedPosY,
      frameRatio: resolvedFrameRatio,
    });

    const layoutClass =
      resolvedTextWrap === "below" && resolvedLayout === "float-left"
        ? "doc-image--align-left doc-image--wrap-below"
        : resolvedTextWrap === "below" && resolvedLayout === "float-right"
          ? "doc-image--align-right doc-image--wrap-below"
          : `doc-image--${resolvedLayout}${resolvedTextWrap === "below" ? " doc-image--wrap-below" : ""}`;

    const figureAttrs: Record<string, string> = {
      class: `doc-image ${layoutClass}`,
      "data-node": "documentImage",
      "data-layout": resolvedLayout,
    };

    if (resolvedTextWrap === "below") {
      figureAttrs["data-text-wrap"] = "below";
    }

    if (assetId) {
      figureAttrs["data-asset-id"] = String(assetId);
    }
    if (width) {
      figureAttrs["data-width"] = String(width);
    }
    if (height) {
      figureAttrs["data-height"] = String(height);
    }
    if (resolvedRadius) {
      figureAttrs["data-radius"] = resolvedRadius;
    }
    if (hasCustomPresentation) {
      figureAttrs["data-fit"] = resolvedFit;
      figureAttrs["data-position-x"] = String(resolvedPosX);
      figureAttrs["data-position-y"] = String(resolvedPosY);
      figureAttrs["data-frame-ratio"] = resolvedFrameRatio;
    }

    const styleParts: string[] = [];
    if (width) {
      const w = typeof width === "number" ? `${width}px` : width;
      styleParts.push(`width: ${w}`);
    }
    if (styleParts.length > 0) {
      figureAttrs.style = styleParts.join("; ");
    }

    const imgAttrs: Record<string, string> = {
      src: src || "",
      alt: alt || "",
    };
    if (width) {
      imgAttrs.width = typeof width === "number" ? String(width) : String(width).replace("px", "");
    }
    if (height) {
      imgAttrs.height = typeof height === "number" ? String(height) : String(height).replace("px", "");
    }

    const content: unknown[] = [
      ["img", imgAttrs],
    ];

    if (caption && typeof caption === "string" && caption.trim()) {
      content.push(["figcaption", { class: "doc-image-caption" }, caption.trim()]);
    }

    return [
      "figure",
      mergeAttributes(this.options.HTMLAttributes, figureAttrs),
      ...content,
    ];
  },

  addCommands() {
    return {
      insertDocumentImage:
        (attrs: DocumentImageAttrs) =>
        ({ tr, state, dispatch }) => {
          // El contrato documental exige una URL persistente válida para entrar al documento canónico
          if (!isValidPersistentImageSrc(attrs.src)) {
            return false;
          }

          const { schema, selection } = state;
          const nodeType = schema.nodes.documentImage;
          if (!nodeType) return false;

          const resolvedLayout =
            attrs.layout && VALID_LAYOUT_SET.has(attrs.layout) ? attrs.layout : "block-center";

          const imageNode = nodeType.create({
            src: attrs.src,
            displaySrc: attrs.displaySrc ?? null,
            assetId: attrs.assetId ?? null,
            alt: attrs.alt ?? null,
            caption: attrs.caption ?? null,
            width: attrs.width ?? null,
            height: attrs.height ?? null,
            layout: resolvedLayout,
            textWrap: normalizeDocumentImageTextWrap(attrs.textWrap),
            radius: normalizeDocumentImageRadius(attrs.radius),
            fit: parseGalleryImageFit(attrs.fit),
            positionX: clampFocalPercent(attrs.positionX, 50),
            positionY: clampFocalPercent(attrs.positionY, 50),
            frameRatio: normalizeDocumentImageFrameRatio(attrs.frameRatio),
          });

          if (!dispatch) return true;

          const { $from } = selection;

          // 1. Si el cursor está en un párrafo vacío, reemplazar el párrafo por la imagen
          const currentBlock = $from.parent;
          const isInsideEmptyParagraph =
            currentBlock.type.name === "paragraph" && currentBlock.content.size === 0;

          if (isInsideEmptyParagraph) {
            const start = $from.before($from.depth);
            const end = $from.after($from.depth);
            tr.replaceWith(start, end, imageNode);

            // Continuidad de redacción: si la imagen queda al final del documento, añadir párrafo
            const newPos = start + imageNode.nodeSize;
            if (newPos >= tr.doc.content.size) {
              const p = schema.nodes.paragraph.create();
              tr.insert(newPos, p);
              tr.setSelection(Selection.near(tr.doc.resolve(newPos + 1)));
            } else {
              tr.setSelection(Selection.near(tr.doc.resolve(newPos)));
            }
            return true;
          }

          // 2. Si existe selección activa con rango, eliminar la selección
          if (!selection.empty) {
            tr.deleteSelection();
          }

          const insertPos = tr.selection.from;
          const $pos = tr.doc.resolve(insertPos);

          if ($pos.parent.isTextblock) {
            const atStart = $pos.parentOffset === 0;
            const atEnd = $pos.parentOffset === $pos.parent.content.size;

            if (atStart) {
              const before = $pos.before($pos.depth);
              tr.insert(before, imageNode);
            } else if (atEnd) {
              const after = $pos.after($pos.depth);
              tr.insert(after, imageNode);
              const afterImage = after + imageNode.nodeSize;
              if (afterImage >= tr.doc.content.size) {
                const p = schema.nodes.paragraph.create();
                tr.insert(afterImage, p);
                tr.setSelection(Selection.near(tr.doc.resolve(afterImage + 1)));
              } else {
                tr.setSelection(Selection.near(tr.doc.resolve(afterImage)));
              }
            } else {
              // Dividir párrafo en la posición actual del cursor
              const splitPos = $pos.pos;
              tr.split(splitPos);
              // Insertar la imagen en el límite entre ambos párrafos
              tr.insert(splitPos + 1, imageNode);
              tr.setSelection(Selection.near(tr.doc.resolve(splitPos + 1 + imageNode.nodeSize)));
            }
          } else {
            tr.replaceSelectionWith(imageNode);
            const afterImage = tr.selection.to;
            if (afterImage >= tr.doc.content.size) {
              const p = schema.nodes.paragraph.create();
              tr.insert(afterImage, p);
              tr.setSelection(Selection.near(tr.doc.resolve(afterImage + 1)));
            }
          }

          return true;
        },

      updateDocumentImage:
        (attrs: Partial<DocumentImageAttrs>) =>
        ({ tr, state, dispatch }) => {
          const { selection } = state;
          let imagePos: number | null = null;
          let currentImageNode: PMNode | null = null;

          if (selection instanceof NodeSelection && selection.node.type.name === "documentImage") {
            imagePos = selection.from;
            currentImageNode = selection.node;
          } else {
            const { $from } = selection;
            for (let depth = $from.depth; depth >= 0; depth--) {
              const n = $from.node(depth);
              if (n.type.name === "documentImage") {
                imagePos = $from.before(depth);
                currentImageNode = n;
                break;
              }
            }
          }

          if (imagePos === null || !currentImageNode) {
            return false;
          }

          if (attrs.src !== undefined && !isValidPersistentImageSrc(attrs.src)) {
            return false;
          }

          if (attrs.layout !== undefined && attrs.layout !== null && !VALID_LAYOUT_SET.has(attrs.layout)) {
            return false;
          }

          if (attrs.textWrap !== undefined && attrs.textWrap !== null && !VALID_TEXT_WRAP_SET.has(attrs.textWrap)) {
            return false;
          }

          if (dispatch) {
            const newAttrs = {
              ...currentImageNode.attrs,
              ...attrs,
            };
            tr.setNodeMarkup(imagePos, undefined, newAttrs);
          }
          return true;
        },

      insertTransientDocumentImage:
        (attrs) =>
        ({ tr, state, dispatch }) => {
          if (!attrs.uploadId || !isValidDisplayImageSrc(attrs.displaySrc)) {
            return false;
          }

          const { schema, selection } = state;
          const nodeType = schema.nodes.documentImage;
          if (!nodeType) return false;

          const resolvedLayout =
            attrs.layout && VALID_LAYOUT_SET.has(attrs.layout) ? attrs.layout : "block-center";

          const imageNode = nodeType.create({
            src: "",
            displaySrc: attrs.displaySrc,
            uploadId: attrs.uploadId,
            assetId: null,
            alt: attrs.alt ?? null,
            caption: attrs.caption ?? null,
            width: attrs.width ?? null,
            height: attrs.height ?? null,
            layout: resolvedLayout,
          });

          if (!dispatch) return true;

          const { $from } = selection;
          const currentBlock = $from.parent;
          const isInsideEmptyParagraph =
            currentBlock.type.name === "paragraph" && currentBlock.content.size === 0;

          if (isInsideEmptyParagraph) {
            const start = $from.before($from.depth);
            const end = $from.after($from.depth);
            tr.replaceWith(start, end, imageNode);

            const newPos = start + imageNode.nodeSize;
            if (newPos >= tr.doc.content.size) {
              const p = schema.nodes.paragraph.create();
              tr.insert(newPos, p);
              tr.setSelection(Selection.near(tr.doc.resolve(newPos + 1)));
            } else {
              tr.setSelection(Selection.near(tr.doc.resolve(newPos)));
            }
            return true;
          }

          if (!selection.empty) {
            tr.deleteSelection();
          }

          const insertPos = tr.selection.from;
          const $pos = tr.doc.resolve(insertPos);

          if ($pos.parent.isTextblock) {
            const atStart = $pos.parentOffset === 0;
            const atEnd = $pos.parentOffset === $pos.parent.content.size;

            if (atStart) {
              const before = $pos.before($pos.depth);
              tr.insert(before, imageNode);
            } else if (atEnd) {
              const after = $pos.after($pos.depth);
              tr.insert(after, imageNode);
              const afterImage = after + imageNode.nodeSize;
              if (afterImage >= tr.doc.content.size) {
                const p = schema.nodes.paragraph.create();
                tr.insert(afterImage, p);
                tr.setSelection(Selection.near(tr.doc.resolve(afterImage + 1)));
              } else {
                tr.setSelection(Selection.near(tr.doc.resolve(afterImage)));
              }
            } else {
              const splitPos = $pos.pos;
              tr.split(splitPos);
              tr.insert(splitPos + 1, imageNode);
              tr.setSelection(Selection.near(tr.doc.resolve(splitPos + 1 + imageNode.nodeSize)));
            }
          } else {
            tr.replaceSelectionWith(imageNode);
            const afterImage = tr.selection.to;
            if (afterImage >= tr.doc.content.size) {
              const p = schema.nodes.paragraph.create();
              tr.insert(afterImage, p);
              tr.setSelection(Selection.near(tr.doc.resolve(afterImage + 1)));
            }
          }

          tr.setMeta("documentImageTransientInserted", attrs.uploadId);
          return true;
        },

      resolveDocumentImageUpload:
        (uploadId, result) =>
        ({ tr, state, dispatch }) => {
          if (!uploadId || !result || !isValidPersistentImageSrc(result.src)) {
            return false;
          }

          let foundPos: number | null = null;
          let targetNode: PMNode | null = null;

          state.doc.descendants((node, pos) => {
            if (foundPos !== null) return false;
            if (node.type.name === "documentImage" && node.attrs.uploadId === uploadId) {
              foundPos = pos;
              targetNode = node;
              return false;
            }
            return true;
          });

          if (foundPos === null || !targetNode) {
            return false;
          }

          if (dispatch) {
            const currentAttrs = (targetNode as PMNode).attrs as DocumentImageAttrs;
            const updatedAttrs: DocumentImageAttrs = {
              ...currentAttrs,
              src: result.src,
              assetId: result.assetId !== undefined ? result.assetId : currentAttrs.assetId,
              width: result.width !== undefined ? result.width : currentAttrs.width,
              height: result.height !== undefined ? result.height : currentAttrs.height,
              alt: result.alt !== undefined ? result.alt : currentAttrs.alt,
              caption: result.caption !== undefined ? result.caption : currentAttrs.caption,
              displaySrc: null,
              uploadId: null,
            };

            tr.setNodeMarkup(foundPos, undefined, updatedAttrs);
            // Evitar que la resolución asíncrona de carga contamine el historial Undo/Redo del usuario
            tr.setMeta("addToHistory", false);
            tr.setMeta("documentImageResolved", uploadId);
          }

          return true;
        },

      cancelDocumentImageUploadNode:
        (uploadId) =>
        ({ tr, state, dispatch }) => {
          if (!uploadId) return false;

          let foundPos: number | null = null;
          let targetNode: PMNode | null = null;

          state.doc.descendants((node, pos) => {
            if (foundPos !== null) return false;
            if (node.type.name === "documentImage" && node.attrs.uploadId === uploadId) {
              foundPos = pos;
              targetNode = node;
              return false;
            }
            return true;
          });

          if (foundPos === null || !targetNode) {
            return false;
          }

          if (dispatch) {
            tr.delete(foundPos, foundPos + (targetNode as PMNode).nodeSize);
            tr.setMeta("addToHistory", false);
            tr.setMeta("documentImageCancelled", uploadId);
          }

          return true;
        },

      moveDocumentImage:
        (fromPos, toPos) =>
        ({ tr, state, dispatch }) => {
          if (fromPos < 0 || toPos < 0) return false;
          const node = state.doc.nodeAt(fromPos);
          if (!node || node.type.name !== "documentImage") {
            return false;
          }
          if (fromPos === toPos || toPos === fromPos + node.nodeSize) {
            return false;
          }

          if (dispatch) {
            tr.delete(fromPos, fromPos + node.nodeSize);
            const mappedToPos = tr.mapping.map(toPos);
            tr.insert(mappedToPos, node);

            // Si la imagen quedó al final del documento, asegurar párrafo para continuidad
            const afterImage = mappedToPos + node.nodeSize;
            if (afterImage >= tr.doc.content.size) {
              const p = state.schema.nodes.paragraph?.create();
              if (p) {
                tr.insert(afterImage, p);
              }
            }

            tr.setSelection(NodeSelection.create(tr.doc, mappedToPos));
            tr.setMeta("documentImageMoved", { from: fromPos, to: mappedToPos });
          }

          return true;
        },
    };
  },
});
