import { Node, mergeAttributes } from "@tiptap/core";
import { AllSelection, NodeSelection, type EditorState } from "@tiptap/pm/state";
import { closeHistory } from "@tiptap/pm/history";
import type { NodeType, Node as PMNode } from "@tiptap/pm/model";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { EditorialGalleryView } from "../views/EditorialGalleryView";
import {
  type EditorialGalleryAttrs,
  type EditorialGalleryItem,
  type EditorialGalleryLayout,
  type EditorialGalleryMosaicVariant,
  type EditorialGalleryGap,
  type EditorialGalleryColumns,
  EDITORIAL_GALLERY_LAYOUTS,
  EDITORIAL_GALLERY_GAPS,
  EDITORIAL_GALLERY_COLUMNS,
  MAX_EDITORIAL_GALLERY_IMAGES,
} from "../types/document-schema";
import {
  resolveMosaicVariant,
  DEFAULT_MOSAIC_VARIANT,
} from "../utils/gallery-layout";
import {
  resolveGalleryImagePresentation,
  isDefaultGalleryImagePresentation,
} from "../utils/gallery-image-presentation";

const VALID_LAYOUT_SET = new Set<string>(EDITORIAL_GALLERY_LAYOUTS);
const VALID_GAP_SET = new Set<string>(EDITORIAL_GALLERY_GAPS);
const VALID_COLUMN_SET = new Set<number>(EDITORIAL_GALLERY_COLUMNS);

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    editorialGallery: {
      /**
       * Inserta un bloque documental de galería editorial en la posición actual del cursor.
       * Si el cursor está en un párrafo vacío, lo reemplaza.
       * Si el cursor está dentro de una columna editorial, ubica la inserción fuera de las columnas
       * para preservar la integridad arquitectónica.
       */
      insertEditorialGallery: (
        attrs?: Partial<EditorialGalleryAttrs>,
      ) => ReturnType;
      /**
       * Actualiza los atributos de la galería editorial (layout, columns, gap o imágenes).
       */
      updateEditorialGallery: (
        attrs: Partial<EditorialGalleryAttrs>,
        pos?: number,
      ) => ReturnType;
      /**
       * Agrega una o varias imágenes a la galería editorial.
       */
      addGalleryImages: (
        images: EditorialGalleryItem[],
        pos?: number,
      ) => ReturnType;
      /**
       * Elimina una imagen individual de la galería editorial por su índice.
       */
      removeGalleryImage: (index: number, pos?: number) => ReturnType;
      /**
       * Reordena las imágenes dentro de la galería editorial moviendo un elemento.
       */
      reorderGalleryImages: (
        fromIndex: number,
        toIndex: number,
        pos?: number,
      ) => ReturnType;
      /**
       * Actualiza los metadatos (alt, caption, status, etc.) de una imagen en la galería editorial.
       */
      updateGalleryImage: (
        index: number,
        attrs: Partial<EditorialGalleryItem>,
        pos?: number,
      ) => ReturnType;
      /**
       * Agrega una o varias imágenes a una galería específica identificada de forma estable
       * por `galleryId` (o posición), respetando estrictamente el límite máximo de 20 imágenes.
       */
      addGalleryImagesByTarget: (
        images: EditorialGalleryItem[],
        target: { galleryId?: string; pos?: number },
      ) => ReturnType;
      /**
       * Resuelve de manera asíncrona y segura el estado de carga de una imagen dentro de su
       * galería original localizándola en el estado vivo del documento (sin posiciones obsoletas).
       * Si la galería o la imagen fueron eliminadas durante la carga, finaliza sin alterar el documento.
       */
      resolveGalleryImageUpload: (params: {
        galleryId?: string;
        itemId?: string;
        uploadId?: string;
        patch: Partial<EditorialGalleryItem>;
        addToHistory?: boolean;
      }) => ReturnType;
      /**
       * Actualiza los atributos de una imagen específica localizada por su `itemId` estable.
       */
      updateGalleryImageById: (params: {
        galleryId?: string;
        itemId: string;
        patch: Partial<EditorialGalleryItem>;
        pos?: number;
      }) => ReturnType;
      /**
       * Elimina la galería completa en una única operación atómica sin afectar el contenido adyacente.
       */
      deleteEditorialGallery: (pos?: number) => ReturnType;
    };
  }
}

/**
 * Extensión TipTap para la Galería Editorial Nativa de Gestión360 (Fase 4.3).
 * Modela la galería como un bloque atómico seleccionable y reordenable,
 * con controles visuales interactivos mediante NodeView de React.
 */
export const EditorialGalleryExtension = Node.create({
  name: "editorialGallery",

  group: "block",
  atom: true,
  draggable: true,
  selectable: true,
  defining: true,
  isolating: true,

  addAttributes() {
    return {
      galleryId: {
        default: null,
        parseHTML: (element: HTMLElement): string | null => {
          return element.getAttribute("data-gallery-id") || null;
        },
      },
      layout: {
        default: "grid",
        parseHTML: (element: HTMLElement): EditorialGalleryLayout => {
          const attr = element.getAttribute("data-layout");
          if (attr && VALID_LAYOUT_SET.has(attr)) {
            return attr as EditorialGalleryLayout;
          }
          const className = element.className || "";
          if (className.includes("editorial-gallery--mosaic")) return "mosaic";
          if (className.includes("editorial-gallery--strip")) return "strip";
          return "grid";
        },
      },
      columns: {
        default: 2,
        parseHTML: (element: HTMLElement): EditorialGalleryColumns => {
          const attr = Number(element.getAttribute("data-columns"));
          if (VALID_COLUMN_SET.has(attr)) return attr as EditorialGalleryColumns;
          const className = element.className || "";
          if (className.includes("editorial-gallery--cols-4")) return 4;
          if (className.includes("editorial-gallery--cols-3")) return 3;
          return 2;
        },
      },
      mosaicVariant: {
        default: DEFAULT_MOSAIC_VARIANT,
        parseHTML: (element: HTMLElement): EditorialGalleryMosaicVariant => {
          return resolveMosaicVariant(
            element.getAttribute("data-mosaic-variant"),
            element.getAttribute("data-columns"),
          );
        },
      },
      gap: {
        default: "medium",
        parseHTML: (element: HTMLElement): EditorialGalleryGap => {
          const attr = element.getAttribute("data-gap");
          if (attr && VALID_GAP_SET.has(attr)) {
            return attr as EditorialGalleryGap;
          }
          const className = element.className || "";
          if (className.includes("editorial-gallery--gap-compact")) return "compact";
          if (className.includes("editorial-gallery--gap-wide")) return "wide";
          return "medium";
        },
      },
      images: {
        default: [],
        parseHTML: (element: HTMLElement): EditorialGalleryItem[] => {
          const dataImages = element.getAttribute("data-images");
          if (dataImages) {
            try {
              const parsed = JSON.parse(dataImages);
              if (Array.isArray(parsed)) {
                return parsed
                  .slice(0, MAX_EDITORIAL_GALLERY_IMAGES)
                  .map((img: Record<string, unknown>, idx: number) => {
                    const presentation = resolveGalleryImagePresentation({
                      fit: img.fit,
                      positionX: img.positionX,
                      positionY: img.positionY,
                      size: img.size,
                      alignment: img.alignment,
                      verticalAlignment: img.verticalAlignment,
                    });
                    const hasCustomPresentation =
                      !isDefaultGalleryImagePresentation(presentation);
                    return {
                      id: (typeof img.id === "string" ? img.id : "") || `img-${idx}-${Date.now().toString(36)}`,
                      assetId: typeof img.assetId === "string" ? img.assetId : undefined,
                      src: typeof img.src === "string" ? img.src : (typeof img.url === "string" ? img.url : ""),
                      alt: typeof img.alt === "string" ? img.alt : "",
                      caption: typeof img.caption === "string" ? img.caption : undefined,
                      ...(hasCustomPresentation
                        ? {
                            fit: presentation.fit,
                            positionX: presentation.positionX,
                            positionY: presentation.positionY,
                          }
                        : {}),
                      status: (img.status as EditorialGalleryItem["status"]) || "completed",
                    };
                  });
              }
            } catch {
              // Si falla el parseo de JSON, continuar con fallback DOM
            }
          }

          // Fallback DOM: recolectar imágenes a partir de figuras o elementos img hijos
          const figures = Array.from(element.querySelectorAll("figure.editorial-gallery__item, figure"));
          if (figures.length > 0) {
            return figures.slice(0, MAX_EDITORIAL_GALLERY_IMAGES).map((fig, idx) => {
              const img = fig.querySelector("img");
              const figcaption = fig.querySelector("figcaption");
              const presentation = resolveGalleryImagePresentation({
                fit: fig.getAttribute("data-fit") || img?.getAttribute("data-fit"),
                positionX:
                  fig.getAttribute("data-position-x") ||
                  img?.getAttribute("data-position-x"),
                positionY:
                  fig.getAttribute("data-position-y") ||
                  img?.getAttribute("data-position-y"),
              });
              const hasCustomPresentation =
                !isDefaultGalleryImagePresentation(presentation);
              return {
                id: `img-${idx}-${Date.now().toString(36)}`,
                assetId: fig.getAttribute("data-asset-id") || img?.getAttribute("data-asset-id") || undefined,
                src: img?.getAttribute("src") || "",
                alt: img?.getAttribute("alt") || "",
                caption: figcaption?.textContent || undefined,
                ...(hasCustomPresentation
                  ? {
                      fit: presentation.fit,
                      positionX: presentation.positionX,
                      positionY: presentation.positionY,
                    }
                  : {}),
                status: "completed",
              };
            });
          }

          const plainImgs = Array.from(element.querySelectorAll("img"));
          return plainImgs.slice(0, MAX_EDITORIAL_GALLERY_IMAGES).map((img, idx) => ({
            id: `img-${idx}-${Date.now().toString(36)}`,
            assetId: img.getAttribute("data-asset-id") || undefined,
            src: img.getAttribute("src") || "",
            alt: img.getAttribute("alt") || "",
            status: "completed",
          }));
        },
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'div[data-node="editorialGallery"]',
      },
      {
        tag: "div.editorial-gallery",
      },
    ];
  },

  renderHTML({ node, HTMLAttributes }) {
    const {
      galleryId,
      layout = "grid",
      columns = 2,
      mosaicVariant = DEFAULT_MOSAIC_VARIANT,
      gap = "medium",
      images = [],
    } = node.attrs as EditorialGalleryAttrs;

    const resolvedLayout = VALID_LAYOUT_SET.has(layout) ? layout : "grid";
    const resolvedColumns: EditorialGalleryColumns = columns === 4 ? 4 : columns === 3 ? 3 : 2;
    const resolvedMosaicVariant = resolveMosaicVariant(mosaicVariant);
    const resolvedGap = VALID_GAP_SET.has(gap) ? gap : "medium";

    const cleanImages = images.map((img) => {
      const presentation = resolveGalleryImagePresentation(img);
      const hasCustomPresentation = !isDefaultGalleryImagePresentation(presentation);
      return {
        id: img.id,
        assetId: img.assetId,
        src: img.src,
        alt: img.alt,
        caption: img.caption,
        ...(hasCustomPresentation
          ? {
              fit: presentation.fit,
              positionX: presentation.positionX,
              positionY: presentation.positionY,
            }
          : {}),
      };
    });

    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        class: `editorial-gallery editorial-gallery--${resolvedLayout} editorial-gallery--cols-${resolvedColumns} editorial-gallery--gap-${resolvedGap}`,
        "data-node": "editorialGallery",
        ...(galleryId ? { "data-gallery-id": galleryId } : {}),
        "data-layout": resolvedLayout,
        "data-columns": String(resolvedColumns),
        ...(resolvedLayout === "mosaic"
          ? { "data-mosaic-variant": resolvedMosaicVariant }
          : {}),
        "data-gap": resolvedGap,
        "data-images": JSON.stringify(cleanImages),
      }),
      [
        "div",
        { class: "editorial-gallery__items" },
        ...images.map((img) => {
          const presentation = resolveGalleryImagePresentation(img);
          return [
            "figure",
            {
              class: "editorial-gallery__item",
              "data-asset-id": img.assetId || "",
              "data-fit": presentation.fit,
              "data-position-x": String(presentation.positionX),
              "data-position-y": String(presentation.positionY),
            },
            [
              "img",
              {
                src: img.src,
                alt: img.alt || "",
                style: `object-fit: ${presentation.fit}; object-position: ${presentation.positionX}% ${presentation.positionY}%;`,
              },
            ],
            ...(img.caption ? [["figcaption", {}, img.caption]] : []),
          ];
        }),
      ],
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(EditorialGalleryView, {
      stopEvent: ({ event }) => {
        const target = event.target as HTMLElement | null;
        if (!target) return false;
        return Boolean(
          target.closest(
            "input, textarea, select, button, label, [data-gallery-framing-surface], [data-gallery-framing-panel]",
          ),
        );
      },
    });
  },

  addCommands() {
    return {
      insertEditorialGallery:
        (attrs = {}) =>
        ({ tr, state, dispatch }) => {
          const { schema, selection } = state;
          const galleryType = schema.nodes.editorialGallery;
          const pType = schema.nodes.paragraph;
          if (!galleryType) return false;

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

          const rawImages = Array.isArray(attrs.images) ? attrs.images : [];
          const cappedImages = rawImages.slice(0, MAX_EDITORIAL_GALLERY_IMAGES);

          const resolvedGalleryId =
            typeof attrs.galleryId === "string" && attrs.galleryId.trim().length > 0
              ? attrs.galleryId.trim()
              : `gal-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

          const galleryNode = galleryType.create({
            galleryId: resolvedGalleryId,
            layout: attrs.layout || "grid",
            columns: attrs.columns === 4 ? 4 : attrs.columns === 3 ? 3 : 2,
            gap: attrs.gap || "medium",
            images: cappedImages,
          });

          if (dispatch) {
            const { $from } = selection;
            const isNested = $from.depth > 1;
            const isTopLevel = $from.depth === 1;
            const isRootLevel = $from.depth === 0;
            const currentPos = $from.depth > 0 ? $from.before($from.depth) : 0;
            const isEmptyPara =
              isTopLevel &&
              $from.parent.type === pType &&
              $from.parent.content.size === 0;

            let insertTr = tr;
            let targetInsertPos = currentPos;

            if (isRootLevel) {
              // Selección a nivel raíz (depth === 0, ej. NodeSelection sobre un bloque de nivel superior):
              // Insertar después del bloque seleccionado (selection.to) para no destruirlo.
              targetInsertPos = selection.to;
              insertTr = insertTr.insert(targetInsertPos, galleryNode);
            } else if (isNested) {
              // Si está dentro de una columna editorial o contenedor profundo,
              // insertar fuera del contenedor en el nivel superior inmediatamente posterior
              targetInsertPos = $from.after(1);
              insertTr = insertTr.insert(targetInsertPos, galleryNode);
            } else if (isEmptyPara) {
              // Párrafo vacío en el nivel superior: reemplazar el párrafo por la galería
              insertTr = insertTr.replaceWith(
                currentPos,
                currentPos + $from.parent.nodeSize,
                galleryNode,
              );
              targetInsertPos = currentPos;
            } else {
              // Cursor dentro de un párrafo con texto: insertar inmediatamente después
              // del párrafo para conservar todo el texto sin eliminar ni truncar contenido
              targetInsertPos = $from.after(1);
              insertTr = insertTr.insert(targetInsertPos, galleryNode);
            }

            // Seleccionar el nodo de galería insertado
            try {
              const selPos = Math.min(targetInsertPos, Math.max(0, insertTr.doc.content.size - 1));
              insertTr = insertTr.setSelection(NodeSelection.create(insertTr.doc, selPos));
            } catch {
              // Fallback
            }

            dispatch(closeHistory(insertTr).scrollIntoView());
          }

          return true;
        },

      updateEditorialGallery:
        (attrs, pos) =>
        ({ tr, state, dispatch }) => {
          const galleryType = state.schema.nodes.editorialGallery;
          if (!galleryType) return false;

          const target = resolveGalleryTarget(state, galleryType, pos);
          if (!target) return false;

          if (dispatch) {
            let nextImages = target.node.attrs.images;
            if (attrs.images && Array.isArray(attrs.images)) {
              nextImages = attrs.images.slice(0, MAX_EDITORIAL_GALLERY_IMAGES);
            }
            const newAttrs = {
              ...target.node.attrs,
              ...attrs,
              ...(attrs.images ? { images: nextImages } : {}),
            };
            tr.setNodeMarkup(target.pos, undefined, newAttrs);
            dispatch(tr);
          }

          return true;
        },

      addGalleryImages:
        (newImages, pos) =>
        ({ tr, state, dispatch }) => {
          const galleryType = state.schema.nodes.editorialGallery;
          if (!galleryType) return false;

          const target = resolveGalleryTarget(state, galleryType, pos);
          if (!target) return false;

          const currentImages = Array.isArray(target.node.attrs.images)
            ? [...target.node.attrs.images]
            : [];
          const currentCount = currentImages.length;
          const availableSlots = Math.max(0, MAX_EDITORIAL_GALLERY_IMAGES - currentCount);
          if (availableSlots <= 0) {
            return false;
          }

          const imagesToAdd = newImages.slice(0, availableSlots);
          if (imagesToAdd.length === 0) return false;

          if (dispatch) {
            const merged = [...currentImages, ...imagesToAdd];
            tr.setNodeMarkup(target.pos, undefined, {
              ...target.node.attrs,
              images: merged,
            });
            dispatch(closeHistory(tr));
          }

          return true;
        },

      removeGalleryImage:
        (index, pos) =>
        ({ tr, state, dispatch }) => {
          const galleryType = state.schema.nodes.editorialGallery;
          if (!galleryType) return false;

          const target = resolveGalleryTarget(state, galleryType, pos);
          if (!target) return false;

          if (dispatch) {
            const currentImages = Array.isArray(target.node.attrs.images)
              ? [...target.node.attrs.images]
              : [];
            if (index >= 0 && index < currentImages.length) {
              currentImages.splice(index, 1);
              tr.setNodeMarkup(target.pos, undefined, {
                ...target.node.attrs,
                images: currentImages,
              });
              dispatch(closeHistory(tr));
            }
          }

          return true;
        },

      reorderGalleryImages:
        (fromIndex, toIndex, pos) =>
        ({ tr, state, dispatch }) => {
          const galleryType = state.schema.nodes.editorialGallery;
          if (!galleryType) return false;

          const target = resolveGalleryTarget(state, galleryType, pos);
          if (!target) return false;

          if (dispatch) {
            const currentImages = Array.isArray(target.node.attrs.images)
              ? [...target.node.attrs.images]
              : [];
            if (
              fromIndex >= 0 &&
              fromIndex < currentImages.length &&
              toIndex >= 0 &&
              toIndex < currentImages.length
            ) {
              const [moved] = currentImages.splice(fromIndex, 1);
              currentImages.splice(toIndex, 0, moved);
              tr.setNodeMarkup(target.pos, undefined, {
                ...target.node.attrs,
                images: currentImages,
              });
              dispatch(closeHistory(tr));
            }
          }

          return true;
        },

      updateGalleryImage:
        (index, attrs, pos) =>
        ({ tr, state, dispatch }) => {
          const galleryType = state.schema.nodes.editorialGallery;
          if (!galleryType) return false;

          const target = resolveGalleryTarget(state, galleryType, pos);
          if (!target) return false;

          if (dispatch) {
            const currentImages = Array.isArray(target.node.attrs.images)
              ? [...target.node.attrs.images]
              : [];
            if (index >= 0 && index < currentImages.length) {
              currentImages[index] = {
                ...currentImages[index],
                ...attrs,
              };
              tr.setNodeMarkup(target.pos, undefined, {
                ...target.node.attrs,
                images: currentImages,
              });
              dispatch(closeHistory(tr));
            }
          }

          return true;
        },

      addGalleryImagesByTarget:
        (newImages, targetRef) =>
        ({ tr, state, dispatch }) => {
          const galleryType = state.schema.nodes.editorialGallery;
          if (!galleryType || !Array.isArray(newImages) || newImages.length === 0) {
            return false;
          }

          const target = findGalleryByIdentity(state, galleryType, {
            galleryId: targetRef?.galleryId,
            pos: targetRef?.pos,
          });
          if (!target) return false;

          const currentImages = Array.isArray(target.node.attrs.images)
            ? [...(target.node.attrs.images as EditorialGalleryItem[])]
            : [];
          const availableSlots = Math.max(
            0,
            MAX_EDITORIAL_GALLERY_IMAGES - currentImages.length,
          );
          if (availableSlots <= 0) return false;

          const imagesToAdd = newImages.slice(0, availableSlots);
          if (imagesToAdd.length === 0) return false;

          if (dispatch) {
            const merged = [...currentImages, ...imagesToAdd];
            tr.setNodeMarkup(target.pos, undefined, {
              ...target.node.attrs,
              images: merged,
            });
            dispatch(closeHistory(tr));
          }

          return true;
        },

      resolveGalleryImageUpload:
        ({ galleryId, itemId, uploadId, patch, addToHistory = false }) =>
        ({ tr, state, dispatch }) => {
          const galleryType = state.schema.nodes.editorialGallery;
          if (!galleryType || (!uploadId && !itemId)) return false;

          const target = findGalleryByIdentity(state, galleryType, {
            galleryId,
            uploadId,
            itemId,
          });
          if (!target) return false;

          const currentImages = Array.isArray(target.node.attrs.images)
            ? [...(target.node.attrs.images as EditorialGalleryItem[])]
            : [];

          const matchIdx = currentImages.findIndex(
            (img) =>
              (uploadId && img.uploadId === uploadId) ||
              (itemId && img.id === itemId),
          );
          if (matchIdx === -1) return false;

          if (dispatch) {
            currentImages[matchIdx] = {
              ...currentImages[matchIdx],
              ...patch,
            };
            tr.setNodeMarkup(target.pos, undefined, {
              ...target.node.attrs,
              images: currentImages,
            });
            if (!addToHistory) {
              tr.setMeta("addToHistory", false);
            }
            dispatch(tr);
          }

          return true;
        },

      updateGalleryImageById:
        ({ galleryId, itemId, patch, pos }) =>
        ({ tr, state, dispatch }) => {
          const galleryType = state.schema.nodes.editorialGallery;
          if (!galleryType || !itemId) return false;

          const target = findGalleryByIdentity(state, galleryType, {
            galleryId,
            itemId,
            pos,
          });
          if (!target) return false;

          const currentImages = Array.isArray(target.node.attrs.images)
            ? [...(target.node.attrs.images as EditorialGalleryItem[])]
            : [];

          const matchIdx = currentImages.findIndex((img) => img.id === itemId);
          if (matchIdx === -1) return false;

          if (dispatch) {
            currentImages[matchIdx] = {
              ...currentImages[matchIdx],
              ...patch,
            };
            tr.setNodeMarkup(target.pos, undefined, {
              ...target.node.attrs,
              images: currentImages,
            });
            dispatch(closeHistory(tr));
          }

          return true;
        },

      deleteEditorialGallery:
        (pos) =>
        ({ tr, state, dispatch }) => {
          const galleryType = state.schema.nodes.editorialGallery;
          if (!galleryType) return false;

          const target = resolveGalleryTarget(state, galleryType, pos);
          if (!target) return false;

          if (dispatch) {
            tr.delete(target.pos, target.pos + target.node.nodeSize);
            dispatch(closeHistory(tr));
          }

          return true;
        },
    };
  },
});

/**
 * Localiza un nodo `editorialGallery` en el estado vivo del documento de forma segura
 * frente a mutaciones concurrentes o posiciones ProseMirror obsoletas tras un `await`.
 */
function findGalleryByIdentity(
  state: EditorState,
  galleryType: NodeType,
  identity: {
    galleryId?: string | null;
    uploadId?: string | null;
    itemId?: string | null;
    pos?: number;
  },
): { pos: number; node: PMNode } | null {
  const { galleryId, uploadId, itemId, pos } = identity;

  // 1. Búsqueda estricta por galleryId estable
  if (typeof galleryId === "string" && galleryId.trim().length > 0) {
    let found: { pos: number; node: PMNode } | null = null;
    state.doc.descendants((node, p) => {
      if (found) return false;
      if (node.type === galleryType && node.attrs?.galleryId === galleryId) {
        found = { pos: p, node };
        return false;
      }
      return true;
    });
    if (found) return found;
  }

  // 2. Búsqueda por uploadId o itemId contenido en la colección de imágenes (útil en galerías rehidratadas sin galleryId)
  if (uploadId || itemId) {
    let found: { pos: number; node: PMNode } | null = null;
    state.doc.descendants((node, p) => {
      if (found) return false;
      if (node.type === galleryType && Array.isArray(node.attrs?.images)) {
        const imgs = node.attrs.images as EditorialGalleryItem[];
        const hasMatch = imgs.some(
          (img) =>
            (uploadId && img.uploadId === uploadId) ||
            (itemId && img.id === itemId),
        );
        if (hasMatch) {
          found = { pos: p, node };
          return false;
        }
      }
      return true;
    });
    if (found) return found;
  }

  // 3. Fallback por posición explícita SOLO si no se especificó un galleryId ausente
  if (
    !galleryId &&
    typeof pos === "number" &&
    pos >= 0 &&
    pos < state.doc.content.size
  ) {
    const nodeAtPos = state.doc.nodeAt(pos);
    if (nodeAtPos && nodeAtPos.type === galleryType) {
      return { pos, node: nodeAtPos };
    }
  }

  return null;
}

function resolveGalleryTarget(
  state: EditorState,
  galleryType: NodeType,
  pos?: number,
): { pos: number; node: PMNode } | null {
  if (typeof pos === "number" && pos >= 0 && pos < state.doc.content.size) {
    const nodeAtPos = state.doc.nodeAt(pos);
    if (nodeAtPos && nodeAtPos.type === galleryType) {
      return { pos, node: nodeAtPos };
    }
  }

  const { selection } = state;
  if (selection instanceof NodeSelection && selection.node.type === galleryType) {
    return { pos: selection.from, node: selection.node };
  }

  for (let d = selection.$from.depth; d > 0; d--) {
    const node = selection.$from.node(d);
    if (node.type === galleryType) {
      return { pos: selection.$from.before(d), node };
    }
  }

  // Fallback 1: Si el cursor se encuentra adyacente al bloque de galería
  if (selection.$from.nodeAfter?.type === galleryType) {
    return { pos: selection.$from.pos, node: selection.$from.nodeAfter };
  }
  if (selection.$from.nodeBefore?.type === galleryType) {
    return {
      pos: selection.$from.pos - selection.$from.nodeBefore.nodeSize,
      node: selection.$from.nodeBefore,
    };
  }

  // Fallback 2: Si existe una única galería en todo el documento activo
  let singlePos = -1;
  let singleNode: PMNode | null = null;
  let galleryCount = 0;
  state.doc.descendants((node, p) => {
    if (node.type === galleryType) {
      galleryCount++;
      singlePos = p;
      singleNode = node;
    }
  });

  if (galleryCount === 1 && singleNode) {
    return { pos: singlePos, node: singleNode };
  }

  return null;
}
