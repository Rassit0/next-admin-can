import { Node, mergeAttributes } from "@tiptap/core";
import { AllSelection, NodeSelection, TextSelection, type EditorState } from "@tiptap/pm/state";
import type { Node as PMNode } from "@tiptap/pm/model";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { EditorialVideoView } from "../views/EditorialVideoView";
import {
  DEFAULT_EDITORIAL_VIDEO_ASPECT_RATIO,
  aspectRatioToVideoCssClass,
  extractAspectRatioFromVideoClasses,
  getEditorialVideoProviderLabel,
  normalizeEditorialVideoAspectRatio,
  parseEditorialVideoUrl,
  resolveEditorialVideoFromAttrs,
  sanitizeEditorialVideoCaption,
  type EditorialVideoAspectRatio,
  type EditorialVideoProvider,
} from "../utils/editorial-video";

export interface InsertEditorialVideoOptions {
  url: string;
  caption?: string | null;
  aspectRatio?: EditorialVideoAspectRatio;
}

export interface UpdateEditorialVideoOptions {
  url?: string;
  caption?: string | null;
  aspectRatio?: EditorialVideoAspectRatio;
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    editorialVideo: {
      /**
       * Inserta un bloque editorial de video validado (YouTube, TikTok, Instagram o Facebook).
       * Rechaza URLs inválidas o proveedores no permitidos devolviendo `false` sin alterar el documento.
       */
      insertEditorialVideo: (options: InsertEditorialVideoOptions) => ReturnType;
      /**
       * Actualiza la URL, pie o proporción de un bloque editorial de video existente.
       */
      updateEditorialVideo: (
        options: UpdateEditorialVideoOptions,
        pos?: number,
      ) => ReturnType;
      /**
       * Elimina un bloque editorial de video de forma atómica sin perder contenido adyacente.
       */
      deleteEditorialVideo: (pos?: number) => ReturnType;
    };
  }
}

/**
 * Extrae el proveedor desde clases persistidas en backend cuando `data-*` fue filtrado.
 */
function extractProviderFromClassName(
  className?: string | null,
): EditorialVideoProvider | undefined {
  if (!className) return undefined;
  if (className.includes("editorial-video--tiktok")) return "tiktok";
  if (className.includes("editorial-video--instagram")) return "instagram";
  if (className.includes("editorial-video--facebook")) return "facebook";
  if (className.includes("editorial-video--youtube")) return "youtube";
  return undefined;
}

/**
 * Extrae y valida los atributos de video a partir de un elemento DOM
 * (`div[data-node="editorialVideo"]` o `div.editorial-video` sanitizado por backend).
 */
function extractValidatedVideoFromElement(element: HTMLElement): {
  provider: EditorialVideoProvider;
  videoId: string;
  url: string;
  caption: string | null;
  aspectRatio: EditorialVideoAspectRatio;
} | null {
  const linkEl = element.querySelector(
    "a.editorial-video__link, a[href]",
  ) as HTMLAnchorElement | null;
  const hrefFromLink = linkEl?.getAttribute("href") ?? "";
  const urlAttr = element.getAttribute("data-url") ?? "";
  const providerAttr =
    element.getAttribute("data-provider") ??
    extractProviderFromClassName(element.className);
  const videoIdAttr = element.getAttribute("data-video-id") ?? undefined;
  const aspectAttr =
    element.getAttribute("data-aspect-ratio") ??
    extractAspectRatioFromVideoClasses(element.className);

  const resolved = resolveEditorialVideoFromAttrs({
    provider: providerAttr,
    videoId: videoIdAttr,
    url: hrefFromLink || urlAttr,
    aspectRatio: aspectAttr,
  });

  if (!resolved) {
    return null;
  }

  const captionEl = element.querySelector(".editorial-video__caption, figcaption");
  const rawCaption =
    captionEl?.textContent ?? element.getAttribute("data-caption") ?? null;

  return {
    provider: resolved.provider,
    videoId: resolved.videoId,
    url: resolved.canonicalUrl,
    caption: sanitizeEditorialVideoCaption(rawCaption),
    aspectRatio: resolved.aspectRatio,
  };
}

/**
 * Localiza el nodo `editorialVideo` activo en la posición proporcionada o en la selección actual.
 */
function findTargetVideoNode(
  state: EditorState,
  explicitPos?: number,
): { node: PMNode; pos: number } | null {
  if (
    typeof explicitPos === "number" &&
    explicitPos >= 0 &&
    explicitPos < state.doc.content.size
  ) {
    const candidate = state.doc.nodeAt(explicitPos);
    if (candidate && candidate.type.name === "editorialVideo") {
      return { node: candidate, pos: explicitPos };
    }
  }

  const { selection } = state;
  if (selection instanceof NodeSelection && selection.node.type.name === "editorialVideo") {
    return { node: selection.node, pos: selection.from };
  }

  const $from = selection.$from;
  for (let d = $from.depth; d >= 0; d--) {
    const ancestor = $from.node(d);
    if (ancestor.type.name === "editorialVideo") {
      return { node: ancestor, pos: $from.before(d) };
    }
  }

  return null;
}

/**
 * Extensión TipTap nativa y multiplataforma para bloques editoriales de video (Fases 5.5 y 5.5.1).
 *
 * Utiliza un único tipo de nodo (`editorialVideo`) respaldado por el registro de adaptadores
 * de proveedor (`youtube`, `tiktok`, `instagram`, `facebook`) con:
 * - Validación estricta de URL y proveedor en `parseHTML` y comandos.
 * - Serialización HTML 100% compatible con el sanitizador del backend (`<div><a><p>`).
 * - Renderizado interactivo seguro mediante React NodeView (`EditorialVideoView`).
 */
export const EditorialVideoExtension = Node.create({
  name: "editorialVideo",

  group: "block",
  atom: true,
  draggable: true,
  selectable: true,
  defining: true,
  isolating: true,

  addAttributes() {
    return {
      provider: {
        default: "youtube",
        parseHTML: (element: HTMLElement): EditorialVideoProvider => {
          const parsed = extractValidatedVideoFromElement(element);
          return parsed?.provider ?? "youtube";
        },
      },
      videoId: {
        default: "",
        parseHTML: (element: HTMLElement): string => {
          const parsed = extractValidatedVideoFromElement(element);
          return parsed?.videoId ?? "";
        },
      },
      url: {
        default: "",
        parseHTML: (element: HTMLElement): string => {
          const parsed = extractValidatedVideoFromElement(element);
          return parsed?.url ?? "";
        },
      },
      caption: {
        default: null,
        parseHTML: (element: HTMLElement): string | null => {
          const parsed = extractValidatedVideoFromElement(element);
          return parsed?.caption ?? null;
        },
      },
      aspectRatio: {
        default: DEFAULT_EDITORIAL_VIDEO_ASPECT_RATIO,
        parseHTML: (element: HTMLElement): EditorialVideoAspectRatio => {
          const parsed = extractValidatedVideoFromElement(element);
          return parsed?.aspectRatio ?? DEFAULT_EDITORIAL_VIDEO_ASPECT_RATIO;
        },
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'div[data-node="editorialVideo"]',
        getAttrs: (dom) => {
          if (!(dom instanceof HTMLElement)) return false;
          const parsed = extractValidatedVideoFromElement(dom);
          return parsed ? parsed : false;
        },
      },
      {
        tag: "div.editorial-video",
        getAttrs: (dom) => {
          if (!(dom instanceof HTMLElement)) return false;
          const parsed = extractValidatedVideoFromElement(dom);
          return parsed ? parsed : false;
        },
      },
    ];
  },

  renderHTML({ node, HTMLAttributes }) {
    const resolved = resolveEditorialVideoFromAttrs({
      provider: node.attrs.provider,
      videoId: node.attrs.videoId,
      url: node.attrs.url,
      aspectRatio: node.attrs.aspectRatio,
    });

    const provider = resolved?.provider ?? "youtube";
    const providerLabel = resolved?.providerLabel ?? getEditorialVideoProviderLabel(provider);
    const videoId = resolved?.videoId ?? "";
    const canonicalUrl = resolved?.canonicalUrl ?? "";
    const aspectRatio = resolved?.aspectRatio ?? normalizeEditorialVideoAspectRatio(node.attrs.aspectRatio);
    const aspectClass = aspectRatioToVideoCssClass(aspectRatio);
    const caption = sanitizeEditorialVideoCaption(node.attrs.caption);

    const children: unknown[] = [
      [
        "a",
        {
          class: "editorial-video__link",
          href: canonicalUrl || "https://www.youtube.com/",
          target: "_blank",
          rel: "noopener noreferrer",
        },
        `Ver video en ${providerLabel}`,
      ],
    ];

    if (caption) {
      children.push(["p", { class: "editorial-video__caption" }, caption]);
    }

    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        class: `editorial-video editorial-video--${provider} ${aspectClass}`,
        "data-node": "editorialVideo",
        "data-provider": provider,
        "data-video-id": videoId,
        "data-url": canonicalUrl,
        "data-aspect-ratio": aspectRatio,
        ...(caption ? { "data-caption": caption } : {}),
      }),
      ...(children as [string, Record<string, string>, string][]),
    ];
  },

  addCommands() {
    return {
      insertEditorialVideo:
        (options: InsertEditorialVideoOptions) =>
        ({ state, dispatch }) => {
          const parsed = parseEditorialVideoUrl(options.url, options.aspectRatio);
          if (!parsed.ok) {
            return false;
          }

          const nodeType = state.schema.nodes[this.name];
          if (!nodeType) return false;

          const caption = sanitizeEditorialVideoCaption(options.caption);
          const videoNode = nodeType.create({
            provider: parsed.video.provider,
            videoId: parsed.video.videoId,
            url: parsed.video.canonicalUrl,
            caption,
            aspectRatio: parsed.video.aspectRatio,
          });

          if (!dispatch) return true;

          const { selection, tr, doc } = state;
          const paragraphType = state.schema.nodes.paragraph;

          // Protección contra AllSelection: nunca destruir el documento completo
          if (selection instanceof AllSelection) {
            const insertPos = doc.content.size;
            tr.insert(insertPos, videoNode);
            if (paragraphType) {
              const afterVideoPos = insertPos + videoNode.nodeSize;
              tr.insert(afterVideoPos, paragraphType.create());
              tr.setSelection(TextSelection.near(tr.doc.resolve(afterVideoPos + 1)));
            }
            dispatch(tr.scrollIntoView());
            return true;
          }

          const $from = selection.$from;

          // Si el cursor está dentro de columnas editoriales, insertar después del contenedor de columnas
          for (let d = $from.depth; d > 0; d--) {
            if ($from.node(d).type.name === "editorialColumns") {
              const afterColsPos = $from.after(d);
              tr.insert(afterColsPos, videoNode);
              const afterVideoPos = afterColsPos + videoNode.nodeSize;
              if (paragraphType && afterVideoPos >= tr.doc.content.size) {
                tr.insert(afterVideoPos, paragraphType.create());
                tr.setSelection(TextSelection.near(tr.doc.resolve(afterVideoPos + 1)));
              } else {
                try {
                  tr.setSelection(NodeSelection.create(tr.doc, afterColsPos));
                } catch {
                  // fallback
                }
              }
              dispatch(tr.scrollIntoView());
              return true;
            }
          }

          // Si el cursor está en un párrafo raíz completamente vacío, reemplazarlo por el bloque de video
          const isRootEmptyParagraph =
            $from.depth === 1 &&
            $from.parent.type.name === "paragraph" &&
            $from.parent.content.size === 0;

          let insertedPos: number;
          if (isRootEmptyParagraph) {
            const replaceFrom = $from.before(1);
            const replaceTo = $from.after(1);
            tr.replaceWith(replaceFrom, replaceTo, videoNode);
            insertedPos = replaceFrom;
          } else {
            const rootInsertPos = $from.depth >= 1 ? $from.after(1) : doc.content.size;
            tr.insert(rootInsertPos, videoNode);
            insertedPos = rootInsertPos;
          }

          const afterInsertedPos = insertedPos + videoNode.nodeSize;
          if (paragraphType && afterInsertedPos >= tr.doc.content.size) {
            tr.insert(afterInsertedPos, paragraphType.create());
          }

          try {
            tr.setSelection(NodeSelection.create(tr.doc, insertedPos));
          } catch {
            if (afterInsertedPos + 1 <= tr.doc.content.size) {
              tr.setSelection(TextSelection.near(tr.doc.resolve(afterInsertedPos + 1)));
            }
          }

          dispatch(tr.scrollIntoView());
          return true;
        },

      updateEditorialVideo:
        (options: UpdateEditorialVideoOptions, pos?: number) =>
        ({ state, dispatch }) => {
          const target = findTargetVideoNode(state, pos);
          if (!target) return false;

          const nextAttrs: Record<string, unknown> = { ...target.node.attrs };

          if (options.url !== undefined) {
            const parsed = parseEditorialVideoUrl(options.url, options.aspectRatio);
            if (!parsed.ok) {
              return false;
            }
            nextAttrs.provider = parsed.video.provider;
            nextAttrs.videoId = parsed.video.videoId;
            nextAttrs.url = parsed.video.canonicalUrl;
            nextAttrs.aspectRatio = parsed.video.aspectRatio;
          } else if (options.aspectRatio !== undefined) {
            nextAttrs.aspectRatio = normalizeEditorialVideoAspectRatio(
              options.aspectRatio,
            );
          }

          if (options.caption !== undefined) {
            nextAttrs.caption = sanitizeEditorialVideoCaption(options.caption);
          }

          if (!dispatch) return true;

          const tr = state.tr.setNodeMarkup(target.pos, undefined, nextAttrs);
          dispatch(tr);
          return true;
        },

      deleteEditorialVideo:
        (pos?: number) =>
        ({ state, dispatch }) => {
          const target = findTargetVideoNode(state, pos);
          if (!target) return false;
          if (!dispatch) return true;

          const { tr } = state;
          tr.delete(target.pos, target.pos + target.node.nodeSize);

          const paragraphType = state.schema.nodes.paragraph;
          if (tr.doc.content.size === 0 && paragraphType) {
            tr.insert(0, paragraphType.create());
            tr.setSelection(TextSelection.near(tr.doc.resolve(1)));
          } else {
            const safePos = Math.min(target.pos, tr.doc.content.size);
            try {
              tr.setSelection(TextSelection.near(tr.doc.resolve(safePos)));
            } catch {
              // ignore
            }
          }

          dispatch(tr.scrollIntoView());
          return true;
        },
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(EditorialVideoView);
  },
});
