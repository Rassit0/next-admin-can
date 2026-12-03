/**
 * Normalizador Documental Canónico (Fase 4.4.1).
 *
 * Convierte de manera pura, determinista y desacoplada las diversas fuentes
 * documentales de Gestión360 (DocumentJSON, Puck v1, Noticias completas y HTML legado)
 * en un árbol documental canónico `NormalizedDocumentTree`.
 *
 * Implementación 100% TypeScript pura, sin dependencias externas de parser/DOM,
 * compatible con SSR (Node.js/Next.js Server), Cliente (React) y entornos de testing (Jest).
 */

import type {
  DocumentJSON,
  BlockNode,
  InlineNode,
  DocumentImageNode,
  EditorialColumnsNode,
  EditorialGalleryNode,
  EditorialVideoNode,
  EditorialColumnsRatio,
  EditorialColumnsGap,
  EditorialGalleryLayout,
  EditorialGalleryGap,
  DocumentImageLayout,
  TextAlignment,
} from "../types/document-schema";
import { MAX_EDITORIAL_GALLERY_IMAGES } from "../types/document-schema";
import {
  normalizeDocumentImageFrameRatio,
  normalizeDocumentImageRadius,
  normalizeDocumentImageTextWrap,
  parseImagePresentationFromVerticalAlignment,
  resolveGalleryImagePresentation,
} from "../utils/gallery-image-presentation";
import {
  isMosaicColumnsValue,
  resolveMosaicVariant,
} from "../utils/gallery-layout";
import type {
  DocumentSourceInput,
  NormalizedDocumentTree,
  NormalizedBlockNode,
  NormalizedImageNode,
  NormalizedColumnNode,
  NormalizedGalleryImage,
  NormalizedListItemNode,
  NormalizedTableCellNode,
  NormalizedTableRowNode,
  NormalizedInlineNode,
  NormalizedMark,
  DocumentNormalizationDiagnostic,
  NormalizedDocumentMetadata,
  NewsPayloadInput,
} from "../types/document-renderer.types";
import type {
  NormalizedStructuredContent,
  StructuredBlock,
} from "@/modules/cms/news/adapters/document-news-adapter";
import { sanitizeDocumentHtml } from "../utils/document-sanitizer";
import {
  extractAspectRatioFromVideoClasses,
  resolveEditorialVideoFromAttrs,
  sanitizeEditorialVideoCaption,
} from "../utils/editorial-video";

// ============================================================================
// 1. GENERADOR DETERMINISTA DE IDENTIFICADORES
// ============================================================================

/**
 * Genera un identificador determinista, reproducible y estable a partir de la ruta
 * o preservando un ID canónico previo válido.
 */
function createDeterministicId(
  prefix: string,
  path: (string | number)[],
  existingId?: unknown,
): string {
  if (typeof existingId === "string" && existingId.trim().length > 0) {
    return existingId.trim();
  }
  return `${prefix}-${path.join("-")}`;
}

// ============================================================================
// 2. SEGURIDAD Y SANITIZACIÓN DOCUMENTAL CENTRALIZADA
// ============================================================================

const DANGEROUS_PATTERNS_DETECTION = [
  /<script\b[^>]*>/i,
  /<iframe\b[^>]*>/i,
  /<object\b[^>]*>/i,
  /<embed\b[^>]*>/i,
  /<applet\b[^>]*>/i,
  /<svg\b[^>]*>/i,
  /\bon\w+\s*=/i,
  /javascript\s*:/i,
  /vbscript\s*:/i,
  /data\s*:\s*text\/html/i,
];

/**
 * Sanitiza una cadena HTML completa delegando en la frontera centralizada
 * `sanitizeDocumentHtml`, generando diagnósticos de seguridad cuando corresponde.
 */
function sanitizeHtmlDocument(
  html: string,
  diagnostics: DocumentNormalizationDiagnostic[],
  contextPath = "html",
): string {
  if (!html || typeof html !== "string") return "";

  // 1. Detección previa para diagnóstico
  for (const pattern of DANGEROUS_PATTERNS_DETECTION) {
    if (pattern.test(html)) {
      diagnostics.push({
        code: "HTML_SECURITY_STRIPPED",
        level: "warning",
        message:
          "Se detectó y neutralizó contenido ejecutable o no autorizado en la cadena HTML.",
        path: contextPath,
        details: { pattern: pattern.toString() },
      });
      break;
    }
  }

  // 2. Delegar obligatoriamente en la frontera central de sanitización (`sanitize-html`)
  return sanitizeDocumentHtml(html);
}

// ============================================================================
// 3. PARSER HTML A ÁRBOL DE ELEMENTOS PURO (STACK-BASED)
// ============================================================================

interface ParsedHtmlElement {
  tagName: string;
  attribs: Record<string, string>;
  children: Array<ParsedHtmlElement | string>;
}

const VOID_TAGS = new Set(["br", "hr", "img", "input", "meta", "link"]);

function parseHtmlToElementTree(html: string): Array<ParsedHtmlElement | string> {
  const root: ParsedHtmlElement = { tagName: "root", attribs: {}, children: [] };
  const stack: ParsedHtmlElement[] = [root];

  const tagRegex =
    /<(?:\/([a-zA-Z0-9-]+)|([a-zA-Z0-9-]+)([^>]*?)(\/?))>|([^<]+)/g;

  let match: RegExpExecArray | null;
  while ((match = tagRegex.exec(html)) !== null) {
    const [, closeTag, openTag, attrsStr, selfClose, textContent] = match;

    if (textContent) {
      stack[stack.length - 1].children.push(textContent);
    } else if (openTag) {
      const tagLower = openTag.toLowerCase();
      const attribs: Record<string, string> = {};

      const attrRegex =
        /([a-zA-Z0-9-:]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
      let attrMatch: RegExpExecArray | null;
      while ((attrMatch = attrRegex.exec(attrsStr || "")) !== null) {
        attribs[attrMatch[1].toLowerCase()] =
          attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? "";
      }

      const el: ParsedHtmlElement = {
        tagName: tagLower,
        attribs,
        children: [],
      };

      stack[stack.length - 1].children.push(el);

      if (!VOID_TAGS.has(tagLower) && !selfClose) {
        stack.push(el);
      }
    } else if (closeTag) {
      const closeLower = closeTag.toLowerCase();
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tagName === closeLower) {
          stack.splice(i);
          break;
        }
      }
    }
  }

  return root.children;
}

// ============================================================================
// 4. PARSEO DE ESTILOS TIPOGRÁFICOS INLINE
// ============================================================================

function parseInlineTypographyStyles(styleAttr?: string | null): {
  textAlign?: TextAlignment;
  lineHeight?: string | null;
  marginTop?: string | null;
  marginBottom?: string | null;
  indentLeft?: number | null;
  indentRight?: number | null;
  firstLineIndent?: string | null;
} {
  if (!styleAttr || typeof styleAttr !== "string") return {};

  const result: ReturnType<typeof parseInlineTypographyStyles> = {};
  const declarations = styleAttr.split(";");

  for (const decl of declarations) {
    const colonIdx = decl.indexOf(":");
    if (colonIdx === -1) continue;

    const prop = decl.slice(0, colonIdx).trim().toLowerCase();
    const val = decl.slice(colonIdx + 1).trim();

    if (prop === "text-align") {
      if (["left", "center", "right", "justify"].includes(val)) {
        result.textAlign = val as TextAlignment;
      }
    } else if (prop === "line-height") {
      if (/^\d+(\.\d+)?(px|rem|em|%)?$/.test(val)) {
        result.lineHeight = val;
      }
    } else if (prop === "margin-top") {
      if (/^\d+(\.\d+)?px$/.test(val)) {
        result.marginTop = val;
      }
    } else if (prop === "margin-bottom") {
      if (/^\d+(\.\d+)?px$/.test(val)) {
        result.marginBottom = val;
      }
    } else if (prop === "margin-left") {
      const match = /^(\d+)px$/.exec(val);
      if (match) {
        const px = parseInt(match[1], 10);
        result.indentLeft = Math.round(px / 24);
      }
    } else if (prop === "margin-right") {
      const match = /^(\d+)px$/.exec(val);
      if (match) {
        const px = parseInt(match[1], 10);
        result.indentRight = Math.round(px / 24);
      }
    } else if (prop === "text-indent") {
      if (/^\d+(\.\d+)?px$/.test(val)) {
        result.firstLineIndent = val;
      }
    }
  }

  return result;
}

// ============================================================================
// 5. CONVERSIÓN DE DOCUMENTJSON (AST NATIVO)
// ============================================================================

function convertDocumentJSONToNodes(
  docNodes: BlockNode[],
  diagnostics: DocumentNormalizationDiagnostic[],
  parentPath: (string | number)[] = ["doc"],
): NormalizedBlockNode[] {
  const result: NormalizedBlockNode[] = [];

  for (let idx = 0; idx < docNodes.length; idx++) {
    const node = docNodes[idx];
    const path = [...parentPath, idx];

    if (!node || typeof node !== "object" || !("type" in node)) {
      diagnostics.push({
        code: "INVALID_AST_NODE",
        level: "warning",
        message: "Se encontró un nodo AST nulo o no estructurado en DocumentJSON.",
        path: path.join("."),
      });
      continue;
    }

    switch (node.type) {
      case "paragraph": {
        const inlineContent = convertInlineNodesToNormalized(node.content);
        result.push({
          type: "paragraph",
          id: createDeterministicId("p", path),
          attrs: {
            textAlign: node.attrs?.textAlign,
            lineHeight: node.attrs?.lineHeight ?? null,
            marginTop: node.attrs?.marginTop ?? null,
            marginBottom: node.attrs?.marginBottom ?? null,
            indentLeft: node.attrs?.indentLeft ?? null,
            indentRight: node.attrs?.indentRight ?? null,
            firstLineIndent: node.attrs?.firstLineIndent ?? null,
          },
          content: inlineContent,
        });
        break;
      }

      case "heading": {
        const inlineContent = convertInlineNodesToNormalized(node.content);
        const level = (node.attrs?.level && [1, 2, 3, 4, 5, 6].includes(node.attrs.level)
          ? node.attrs.level
          : 2) as 1 | 2 | 3 | 4 | 5 | 6;

        result.push({
          type: "heading",
          id: createDeterministicId("h", path),
          attrs: {
            level,
            textAlign: node.attrs?.textAlign,
            lineHeight: node.attrs?.lineHeight ?? null,
            marginTop: node.attrs?.marginTop ?? null,
            marginBottom: node.attrs?.marginBottom ?? null,
          },
          content: inlineContent,
        });
        break;
      }

      case "documentImage": {
        const imgNode = node as DocumentImageNode;
        const attrs = imgNode.attrs || {};
        const src = typeof attrs.src === "string" ? attrs.src.trim() : "";

        if (!src) {
          diagnostics.push({
            code: "IMAGE_MISSING_SRC",
            level: "warning",
            message: "La imagen carece de una URL 'src' válida.",
            path: path.join("."),
          });
        }

        const layout: DocumentImageLayout = [
          "float-left",
          "float-right",
          "block-center",
          "full-width",
        ].includes(attrs.layout as DocumentImageLayout)
          ? (attrs.layout as DocumentImageLayout)
          : "block-center";

        const presentation = resolveGalleryImagePresentation({
          fit: attrs.fit,
          positionX: attrs.positionX,
          positionY: attrs.positionY,
        });
        const frameRatio = normalizeDocumentImageFrameRatio(attrs.frameRatio);
        const radius = normalizeDocumentImageRadius(attrs.radius);
        const textWrap = normalizeDocumentImageTextWrap(attrs.textWrap);

        result.push({
          type: "image",
          id: createDeterministicId("img", path, attrs.uploadId),
          attrs: {
            src,
            assetId: attrs.assetId ?? null,
            alt: attrs.alt ?? null,
            caption: attrs.caption ?? null,
            layout,
            textWrap,
            width: attrs.width ?? null,
            height: attrs.height ?? null,
            radius: radius ?? null,
            fit: presentation.fit,
            positionX: presentation.positionX,
            positionY: presentation.positionY,
            frameRatio,
            alignment:
              layout === "float-left"
                ? "flex-start"
                : layout === "float-right"
                ? "flex-end"
                : "center",
          },
        });
        break;
      }

      case "editorialColumns": {
        const colNode = node as EditorialColumnsNode;
        const rawColumns = Array.isArray(colNode.content) ? colNode.content : [];
        const colsNum = colNode.attrs?.columns === 3 ? 3 : 2;
        const ratio: EditorialColumnsRatio = [
          "50-50",
          "60-40",
          "40-60",
          "33-33-33",
        ].includes(colNode.attrs?.ratio)
          ? colNode.attrs.ratio
          : colsNum === 3
          ? "33-33-33"
          : "50-50";

        const gap: EditorialColumnsGap = ["compact", "medium", "wide"].includes(
          colNode.attrs?.gap,
        )
          ? colNode.attrs.gap
          : "medium";

        const normalizedCols: NormalizedColumnNode[] = [];
        for (let cIdx = 0; cIdx < rawColumns.length; cIdx++) {
          const colChild = rawColumns[cIdx];
          const colContent = Array.isArray(colChild?.content)
            ? convertDocumentJSONToNodes(
                colChild.content as BlockNode[],
                diagnostics,
                [...path, "col", cIdx],
              )
            : [];

          normalizedCols.push({
            type: "column",
            id: createDeterministicId("col", [...path, cIdx]),
            content: colContent,
          });
        }

        result.push({
          type: "columns",
          id: createDeterministicId("columns", path),
          attrs: {
            columnsCount: colsNum,
            ratio,
            gap,
          },
          columns: normalizedCols,
        });
        break;
      }

      case "editorialGallery": {
        const galNode = node as EditorialGalleryNode;
        const rawImages = Array.isArray(galNode.attrs?.images)
          ? galNode.attrs.images
          : [];
        const layout: EditorialGalleryLayout = [
          "grid",
          "mosaic",
          "strip",
        ].includes(galNode.attrs?.layout)
          ? galNode.attrs.layout
          : "grid";

        const colsNum: 2 | 3 | 4 =
          galNode.attrs?.columns === 4
            ? 4
            : galNode.attrs?.columns === 3
            ? 3
            : 2;
        const gap: EditorialGalleryGap = ["compact", "medium", "wide"].includes(
          galNode.attrs?.gap,
        )
          ? galNode.attrs.gap
          : "medium";

        if (rawImages.length > MAX_EDITORIAL_GALLERY_IMAGES) {
          diagnostics.push({
            code: "GALLERY_EXCEEDS_LIMIT",
            level: "warning",
            message: `La galería editorial contiene ${rawImages.length} imágenes, superando el límite máximo permitido de ${MAX_EDITORIAL_GALLERY_IMAGES}.`,
            path: path.join("."),
            details: { count: rawImages.length, limit: MAX_EDITORIAL_GALLERY_IMAGES },
          });
        }

        const images: NormalizedGalleryImage[] = rawImages.map(
          (img, imgIdx) => {
            const presentation = resolveGalleryImagePresentation(img);
            return {
              id: createDeterministicId("gal-img", [...path, imgIdx], img.id),
              src: typeof img.src === "string" ? img.src : "",
              assetId: img.assetId ?? null,
              alt: img.alt ?? null,
              caption: img.caption ?? null,
              fit: presentation.fit,
              positionX: presentation.positionX,
              positionY: presentation.positionY,
              width: null,
              height: null,
              radius: null,
            };
          },
        );

        result.push({
          type: "gallery",
          id: createDeterministicId("gallery", path),
          attrs: {
            layout,
            columnsCount: colsNum,
            ...(layout === "mosaic"
              ? { mosaicVariant: resolveMosaicVariant(galNode.attrs?.mosaicVariant) }
              : {}),
            gap,
            images,
            totalImagesCount: rawImages.length,
          },
        });
        break;
      }

      case "editorialVideo": {
        const videoNode = node as EditorialVideoNode;
        const resolved = resolveEditorialVideoFromAttrs({
          provider: videoNode.attrs?.provider,
          videoId: videoNode.attrs?.videoId,
          url: videoNode.attrs?.url,
          aspectRatio: videoNode.attrs?.aspectRatio,
        });

        if (!resolved) {
          diagnostics.push({
            code: "INVALID_VIDEO_NODE",
            level: "warning",
            message: "Nodo editorialVideo omitido por URL o identificador de video no válido.",
            path: path.join("."),
          });
          break;
        }

        const caption = sanitizeEditorialVideoCaption(videoNode.attrs?.caption);

        result.push({
          type: "video",
          id: createDeterministicId("video", path),
          attrs: {
            provider: resolved.provider,
            videoId: resolved.videoId,
            url: resolved.canonicalUrl,
            embedUrl: resolved.embedUrl,
            caption,
            aspectRatio: resolved.aspectRatio,
          },
        });
        break;
      }

      case "blockquote": {
        const rawContent = Array.isArray(node.content) ? node.content : [];
        const childNodes = convertDocumentJSONToNodes(
          rawContent as BlockNode[],
          diagnostics,
          [...path, "quote"],
        );
        const quoteText = extractPlainTextFromNodes(childNodes);
        const blockquoteAttrs = (node as { attrs?: { author?: unknown } }).attrs;
        const author =
          typeof blockquoteAttrs?.author === "string" &&
          blockquoteAttrs.author.trim().length > 0
            ? blockquoteAttrs.author.trim()
            : null;

        result.push({
          type: "quote",
          id: createDeterministicId("quote", path),
          attrs: {
            author,
          },
          content: childNodes,
          quoteText,
        });
        break;
      }

      case "horizontalRule": {
        result.push({
          type: "divider",
          id: createDeterministicId("hr", path),
        });
        break;
      }

      case "bulletList":
      case "orderedList": {
        const isOrdered = node.type === "orderedList";
        const nodeWithAttrs = node as { attrs?: { start?: unknown } };
        const start =
          isOrdered &&
          typeof nodeWithAttrs.attrs?.start === "number"
            ? nodeWithAttrs.attrs.start
            : null;

        const rawItems = Array.isArray(node.content) ? node.content : [];
        const items: NormalizedListItemNode[] = [];

        for (let iIdx = 0; iIdx < rawItems.length; iIdx++) {
          const itemNode = rawItems[iIdx];
          const itemContent = Array.isArray(itemNode?.content)
            ? convertDocumentJSONToNodes(
                itemNode.content as BlockNode[],
                diagnostics,
                [...path, "item", iIdx],
              )
            : [];

          items.push({
            type: "listItem",
            id: createDeterministicId("li", [...path, iIdx]),
            content: itemContent,
          });
        }

        result.push({
          type: "list",
          id: createDeterministicId("list", path),
          attrs: {
            listType: isOrdered ? "ordered" : "bullet",
            start,
          },
          items,
        });
        break;
      }

      default: {
        const unknownType = String(
          (node as { type?: unknown }).type || "unknown",
        );
        diagnostics.push({
          code: "UNKNOWN_DOCUMENT_NODE_TYPE",
          level: "warning",
          message: `Nodo de tipo '${unknownType}' no reconocido en DocumentJSON.`,
          path: path.join("."),
        });

        result.push({
          type: "unsupported",
          id: createDeterministicId("unsupported", path),
          attrs: {
            originalType: unknownType,
            reason:
              "Nodo no contemplado en la especificación DocumentJSON canónica.",
            rawProps: {},
          },
        });
        break;
      }
    }
  }

  return result;
}

function convertInlineNodesToNormalized(
  inlineNodes?: InlineNode[] | unknown[],
): NormalizedInlineNode[] {
  if (!Array.isArray(inlineNodes)) return [];

  const result: NormalizedInlineNode[] = [];

  for (const node of inlineNodes) {
    if (!node || typeof node !== "object") continue;
    const typedNode = node as {
      type?: string;
      text?: string;
      marks?: Array<{ type?: string; attrs?: Record<string, unknown> }>;
    };

    if (typedNode.type === "text" && typeof typedNode.text === "string") {
      const marks: NormalizedMark[] = [];
      if (Array.isArray(typedNode.marks)) {
        for (const m of typedNode.marks) {
          if (!m || typeof m !== "object" || typeof m.type !== "string") continue;
          switch (m.type) {
            case "bold":
            case "italic":
            case "underline":
            case "strike":
              marks.push({ type: m.type });
              break;
            case "textColor":
              if (m.attrs?.color) {
                marks.push({
                  type: "textColor",
                  attrs: { color: String(m.attrs.color) },
                });
              }
              break;
            case "textHighlight":
              if (m.attrs?.color) {
                marks.push({
                  type: "textHighlight",
                  attrs: { color: String(m.attrs.color) },
                });
              }
              break;
            case "link":
              if (m.attrs?.href) {
                marks.push({
                  type: "link",
                  attrs: {
                    href: String(m.attrs.href),
                    target: m.attrs.target ? String(m.attrs.target) : null,
                    rel: m.attrs.rel ? String(m.attrs.rel) : null,
                  },
                });
              }
              break;
          }
        }
      }

      result.push({
        type: "text",
        text: typedNode.text,
        marks: marks.length > 0 ? marks : undefined,
      });
    } else if (typedNode.type === "hardBreak") {
      result.push({ type: "hardBreak" });
    }
  }

  return result;
}

// ============================================================================
// 6. CONVERSIÓN DE BLOQUES PUCK V1
// ============================================================================

function convertPuckBlocksToNodes(
  blocks: StructuredBlock[],
  diagnostics: DocumentNormalizationDiagnostic[],
): NormalizedBlockNode[] {
  const result: NormalizedBlockNode[] = [];

  for (let idx = 0; idx < blocks.length; idx++) {
    const block = blocks[idx];
    const path = ["puck", idx];

    if (!block || typeof block !== "object" || !("type" in block)) {
      diagnostics.push({
        code: "INVALID_PUCK_BLOCK",
        level: "warning",
        message: "Bloque Puck nulo o no estructurado detectado en content[].",
        path: path.join("."),
      });
      continue;
    }

    const type = block.type;
    const props = (block.props || {}) as Record<string, unknown>;
    const blockId = createDeterministicId("puck-block", path, props.id);

    switch (type) {
      case "Heading": {
        const text = typeof props.text === "string" ? props.text : "";
        const levelStr = String(props.level || "h2")
          .toLowerCase()
          .replace("h", "");
        const parsedLevel = parseInt(levelStr, 10);
        const level = ([1, 2, 3, 4, 5, 6].includes(parsedLevel)
          ? parsedLevel
          : 2) as 1 | 2 | 3 | 4 | 5 | 6;

        result.push({
          type: "heading",
          id: blockId,
          attrs: {
            level,
          },
          content: parseInlineHtmlToPhrasing(text),
        });
        break;
      }

      case "RichText": {
        const rawHtml = typeof props.text === "string" ? props.text : "";
        if (rawHtml.trim()) {
          const sanitizedHtml = sanitizeHtmlDocument(
            rawHtml,
            diagnostics,
            path.join("."),
          );
          const htmlNodes = convertHtmlToNormalizedNodes(
            sanitizedHtml,
            diagnostics,
            path,
          );
          result.push(...htmlNodes);
        }
        break;
      }

      case "Image": {
        const assetId =
          typeof props.assetId === "string" ? props.assetId.trim() : null;
        const src =
          typeof props.url === "string"
            ? props.url.trim()
            : typeof props.src === "string"
            ? props.src.trim()
            : "";
        const alt = typeof props.alt === "string" ? props.alt : null;
        const caption = typeof props.caption === "string" ? props.caption : null;
        const alignment =
          typeof props.alignment === "string" ? props.alignment : null;
        const verticalAlignment =
          typeof props.verticalAlignment === "string"
            ? props.verticalAlignment
            : null;
        const explicitLayout =
          typeof props.layout === "string" ? props.layout : null;

        const parsedPresentation =
          parseImagePresentationFromVerticalAlignment(verticalAlignment);

        let layout: DocumentImageLayout = "block-center";
        if (
          explicitLayout === "float-left" ||
          explicitLayout === "float-right" ||
          explicitLayout === "full-width" ||
          explicitLayout === "block-center"
        ) {
          layout = explicitLayout;
        } else if (alignment === "flex-start" || alignment === "left") {
          layout = "float-left";
        } else if (alignment === "flex-end" || alignment === "right") {
          layout = "float-right";
        } else if (parsedPresentation.isFullWidth) {
          layout = "full-width";
        }

        if (!assetId && src) {
          diagnostics.push({
            code: "IMAGE_MISSING_ASSET_ID",
            level: "info",
            message: "Bloque Image no posee assetId persistente asociado.",
            path: path.join("."),
          });
        }

        const textWrap =
          typeof props.textWrap === "string"
            ? normalizeDocumentImageTextWrap(props.textWrap)
            : parsedPresentation.textWrap;

        result.push({
          type: "image",
          id: blockId,
          attrs: {
            src,
            assetId,
            alt,
            caption,
            layout,
            textWrap,
            width:
              typeof props.size === "string" || typeof props.size === "number"
                ? props.size
                : null,
            height: null,
            radius:
              normalizeDocumentImageRadius(props.radius) ??
              (typeof props.radius === "string" ? props.radius : null),
            fit: parsedPresentation.fit,
            positionX: parsedPresentation.positionX,
            positionY: parsedPresentation.positionY,
            frameRatio: parsedPresentation.frameRatio,
            alignment: alignment as "flex-start" | "center" | "flex-end" | null,
            verticalAlignment: parsedPresentation.baseVerticalAlignment,
          },
        });
        break;
      }

      case "TextImage":
      case "ImageText": {
        const isImageFirst = type === "ImageText";
        const assetId =
          typeof props.assetId === "string" ? props.assetId.trim() : null;
        const src =
          typeof props.url === "string"
            ? props.url.trim()
            : typeof props.src === "string"
            ? props.src.trim()
            : "";
        const alt = typeof props.alt === "string" ? props.alt : null;
        const caption = typeof props.caption === "string" ? props.caption : null;
        const rawText = typeof props.text === "string" ? props.text : "";
        const ratio: EditorialColumnsRatio =
          props.layout === "60-40" ? "60-40" : "50-50";

        const imageVerticalAlignment =
          typeof props.imageVerticalAlignment === "string"
            ? props.imageVerticalAlignment
            : null;
        const parsedPresentation = parseImagePresentationFromVerticalAlignment(
          imageVerticalAlignment,
        );

        const imageNode: NormalizedImageNode = {
          type: "image",
          id: `${blockId}-img`,
          attrs: {
            src,
            assetId,
            alt,
            caption,
            layout: "block-center",
            width:
              typeof props.imageSize === "string" ||
              typeof props.imageSize === "number"
                ? props.imageSize
                : null,
            radius:
              normalizeDocumentImageRadius(props.imageRadius) ??
              (typeof props.imageRadius === "string"
                ? props.imageRadius
                : null),
            fit: parsedPresentation.fit,
            positionX: parsedPresentation.positionX,
            positionY: parsedPresentation.positionY,
            frameRatio: parsedPresentation.frameRatio,
            alignment: "center",
          },
        };

        const sanitizedText = sanitizeHtmlDocument(
          rawText,
          diagnostics,
          `${path.join(".")}.text`,
        );
        const textNodes = convertHtmlToNormalizedNodes(
          sanitizedText,
          diagnostics,
          [...path, "text"],
        );

        const colImage: NormalizedColumnNode = {
          type: "column",
          id: `${blockId}-col-img`,
          content: [imageNode],
        };

        const colText: NormalizedColumnNode = {
          type: "column",
          id: `${blockId}-col-text`,
          content:
            textNodes.length > 0
              ? textNodes
              : [
                  {
                    type: "paragraph",
                    id: `${blockId}-p-fallback`,
                    attrs: {},
                    content: [{ type: "text", text: "" }],
                  },
                ],
        };

        result.push({
          type: "columns",
          id: blockId,
          attrs: {
            columnsCount: 2,
            ratio,
            gap: "medium",
          },
          columns: isImageFirst ? [colImage, colText] : [colText, colImage],
        });
        break;
      }

      case "Quote": {
        const rawQuote = typeof props.quote === "string" ? props.quote : "";
        const author =
          typeof props.author === "string" ? props.author.trim() : null;

        // Separar párrafos múltiples de la cita
        const paragraphs = rawQuote
          .split(/\n\n+/)
          .map((p) => p.trim())
          .filter(Boolean);

        const childNodes: NormalizedBlockNode[] = (
          paragraphs.length > 0 ? paragraphs : [rawQuote]
        ).map((pText, pIdx) => ({
          type: "paragraph" as const,
          id: `${blockId}-p-${pIdx}`,
          attrs: {},
          content: parseInlineHtmlToPhrasing(pText),
        }));

        result.push({
          type: "quote",
          id: blockId,
          attrs: {
            author,
          },
          content: childNodes,
          quoteText: rawQuote,
        });
        break;
      }

      case "Gallery": {
        const rawImages = Array.isArray(props.images)
          ? (props.images as Array<Record<string, unknown>>)
          : [];
        const cols = props.columns;
        let layout: EditorialGalleryLayout = "grid";
        let colsNum: 2 | 3 | 4 = 2;
        const mosaicVariant = resolveMosaicVariant(props.mosaicVariant, cols);

        if (isMosaicColumnsValue(cols) || props.layout === "mosaic") {
          layout = "mosaic";
        } else if (cols === "strip" || props.layout === "strip") {
          layout = "strip";
        } else {
          colsNum = Number(cols) === 4 ? 4 : Number(cols) === 3 ? 3 : 2;
        }

        const gap: EditorialGalleryGap = [
          "compact",
          "medium",
          "wide",
        ].includes(props.gap as string)
          ? (props.gap as EditorialGalleryGap)
          : "medium";

        if (rawImages.length > MAX_EDITORIAL_GALLERY_IMAGES) {
          diagnostics.push({
            code: "GALLERY_EXCEEDS_LIMIT",
            level: "warning",
            message: `El bloque Puck Gallery contiene ${rawImages.length} imágenes, excediendo el límite de ${MAX_EDITORIAL_GALLERY_IMAGES}.`,
            path: path.join("."),
            details: {
              count: rawImages.length,
              limit: MAX_EDITORIAL_GALLERY_IMAGES,
            },
          });
        }

        const galleryImages: NormalizedGalleryImage[] = rawImages.map(
          (img, imgIdx) => {
            const presentation = resolveGalleryImagePresentation({
              fit: img.fit,
              positionX: img.positionX,
              positionY: img.positionY,
              size: img.size,
              alignment: img.alignment,
              verticalAlignment: img.verticalAlignment,
            });
            return {
              id: createDeterministicId(
                "puck-gal-img",
                [...path, imgIdx],
                img.id,
              ),
              src:
                typeof img.url === "string"
                  ? img.url
                  : typeof img.src === "string"
                  ? img.src
                  : "",
              assetId: typeof img.assetId === "string" ? img.assetId : null,
              alt: typeof img.alt === "string" ? img.alt : null,
              caption: typeof img.caption === "string" ? img.caption : null,
              fit: presentation.fit,
              positionX: presentation.positionX,
              positionY: presentation.positionY,
              width: null,
              height: null,
              radius: typeof img.radius === "string" ? img.radius : null,
            };
          },
        );

        result.push({
          type: "gallery",
          id: blockId,
          attrs: {
            layout,
            columnsCount: colsNum,
            ...(layout === "mosaic" ? { mosaicVariant } : {}),
            gap,
            images: galleryImages,
            totalImagesCount: rawImages.length,
          },
        });
        break;
      }

      case "Divider": {
        result.push({
          type: "divider",
          id: blockId,
        });
        break;
      }

      default: {
        diagnostics.push({
          code: "UNKNOWN_PUCK_BLOCK_TYPE",
          level: "warning",
          message: `Tipo de bloque Puck '${type}' no reconocido en content[].`,
          path: path.join("."),
          details: { blockType: type },
        });

        const recoverableText =
          typeof props.text === "string"
            ? props.text
            : typeof props.title === "string"
            ? props.title
            : typeof props.quote === "string"
            ? props.quote
            : undefined;

        result.push({
          type: "unsupported",
          id: blockId,
          attrs: {
            originalType: type,
            reason: "Bloque Puck no soportado por el contrato de normalización.",
            recoverableText,
            rawProps: Object.fromEntries(
              Object.entries(props)
                .filter(
                  ([, v]) =>
                    typeof v === "string" ||
                    typeof v === "number" ||
                    typeof v === "boolean" ||
                    v === null,
                )
                .map(([k, v]) => [k, v as string | number | boolean | null]),
            ),
          },
        });
        break;
      }
    }
  }

  return result;
}

// ============================================================================
// 7. PARSEO DE HTML LEGADO A NODOS CANÓNICOS
// ============================================================================

function parseInlineHtmlToPhrasing(html: string): NormalizedInlineNode[] {
  if (!html || typeof html !== "string") return [];

  const elements = parseHtmlToElementTree(html);
  const result: NormalizedInlineNode[] = [];

  function walk(
    item: ParsedHtmlElement | string,
    currentMarks: NormalizedMark[] = [],
  ) {
    if (typeof item === "string") {
      if (item.length > 0) {
        result.push({
          type: "text",
          text: item,
          marks: currentMarks.length > 0 ? [...currentMarks] : undefined,
        });
      }
      return;
    }

    const tagName = item.tagName;
    if (tagName === "br") {
      result.push({ type: "hardBreak" });
      return;
    }

    const nextMarks = [...currentMarks];
    if (tagName === "strong" || tagName === "b") {
      nextMarks.push({ type: "bold" });
    } else if (tagName === "em" || tagName === "i") {
      nextMarks.push({ type: "italic" });
    } else if (tagName === "u") {
      nextMarks.push({ type: "underline" });
    } else if (tagName === "s" || tagName === "strike") {
      nextMarks.push({ type: "strike" });
    } else if (tagName === "a" && item.attribs?.href) {
      nextMarks.push({
        type: "link",
        attrs: {
          href: item.attribs.href,
          target: item.attribs.target || null,
          rel: item.attribs.rel || null,
        },
      });
    } else if (tagName === "span" && item.attribs?.style) {
      const style = item.attribs.style;
      const colorMatch = /color\s*:\s*([^;]+)/i.exec(style);
      if (colorMatch) {
        nextMarks.push({
          type: "textColor",
          attrs: { color: colorMatch[1].trim() },
        });
      }
      const bgMatch = /background-color\s*:\s*([^;]+)/i.exec(style);
      if (bgMatch) {
        nextMarks.push({
          type: "textHighlight",
          attrs: { color: bgMatch[1].trim() },
        });
      }
    }

    for (const ch of item.children) {
      walk(ch, nextMarks);
    }
  }

  for (const el of elements) {
    walk(el);
  }

  return result.length > 0 ? result : [{ type: "text", text: "" }];
}

function convertHtmlToNormalizedNodes(
  html: string,
  diagnostics: DocumentNormalizationDiagnostic[],
  parentPath: (string | number)[] = ["html"],
): NormalizedBlockNode[] {
  const elements = parseHtmlToElementTree(html);
  return processParsedHtmlElements(elements, diagnostics, parentPath);
}

function processParsedHtmlElements(
  items: Array<ParsedHtmlElement | string>,
  diagnostics: DocumentNormalizationDiagnostic[],
  parentPath: (string | number)[],
): NormalizedBlockNode[] {
  const result: NormalizedBlockNode[] = [];

  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];
    const path = [...parentPath, idx];

    if (typeof item === "string") {
      const textVal = item.trim();
      if (textVal.length > 0) {
        result.push({
          type: "paragraph",
          id: createDeterministicId("p", path),
          attrs: {},
          content: [{ type: "text", text: textVal }],
        });
      }
      continue;
    }

    const tagName = item.tagName;
    const attribs = item.attribs || {};
    const styleAttr = attribs.style || null;
    const typography = parseInlineTypographyStyles(styleAttr);

    // 1. Grilla editorial (.editorial-grid)
    if (
      attribs["data-node"] === "editorialColumns" ||
      attribs.class?.includes("editorial-grid")
    ) {
      const colsNum =
        attribs["data-columns"] === "3" ||
        attribs.class?.includes("editorial-grid--3cols")
          ? 3
          : 2;

      let ratio: EditorialColumnsRatio = colsNum === 3 ? "33-33-33" : "50-50";
      if (attribs["data-ratio"]) {
        ratio = attribs["data-ratio"] as EditorialColumnsRatio;
      } else if (attribs.class?.includes("editorial-grid--60-40")) {
        ratio = "60-40";
      } else if (attribs.class?.includes("editorial-grid--40-60")) {
        ratio = "40-60";
      }

      let gap: EditorialColumnsGap = "medium";
      if (
        attribs["data-gap"] &&
        ["compact", "medium", "wide"].includes(attribs["data-gap"])
      ) {
        gap = attribs["data-gap"] as EditorialColumnsGap;
      } else if (attribs.class?.includes("editorial-grid--gap-compact")) {
        gap = "compact";
      } else if (attribs.class?.includes("editorial-grid--gap-wide")) {
        gap = "wide";
      }

      const colElements = item.children.filter(
        (c) =>
          typeof c !== "string" &&
          (c.attribs?.class?.includes("editorial-column") ||
            c.attribs?.["data-node"] === "editorialColumn"),
      ) as ParsedHtmlElement[];

      const columns: NormalizedColumnNode[] = [];
      for (let cIdx = 0; cIdx < colElements.length; cIdx++) {
        const cEl = colElements[cIdx];
        const colChildren = processParsedHtmlElements(
          cEl.children,
          diagnostics,
          [...path, "col", cIdx],
        );
        columns.push({
          type: "column",
          id: createDeterministicId("col", [...path, cIdx]),
          content: colChildren,
        });
      }

      result.push({
        type: "columns",
        id: createDeterministicId("columns", path),
        attrs: {
          columnsCount: colsNum,
          ratio,
          gap,
        },
        columns,
      });
      continue;
    }

    // 2. Galería editorial (.editorial-gallery)
    if (
      attribs["data-node"] === "editorialGallery" ||
      attribs.class?.includes("editorial-gallery")
    ) {
      const layout: EditorialGalleryLayout =
        attribs["data-layout"] === "mosaic" ||
        attribs.class?.includes("editorial-gallery--mosaic")
          ? "mosaic"
          : attribs["data-layout"] === "strip" ||
            attribs.class?.includes("editorial-gallery--strip")
          ? "strip"
          : "grid";

      const colsNum: 2 | 3 | 4 =
        attribs["data-columns"] === "4" ||
        attribs.class?.includes("editorial-gallery--cols-4")
          ? 4
          : attribs["data-columns"] === "3" ||
            attribs.class?.includes("editorial-gallery--cols-3")
          ? 3
          : 2;

      let gap: EditorialGalleryGap = "medium";
      if (
        attribs["data-gap"] &&
        ["compact", "medium", "wide"].includes(attribs["data-gap"])
      ) {
        gap = attribs["data-gap"] as EditorialGalleryGap;
      }

      let images: NormalizedGalleryImage[] = [];
      if (attribs["data-images"]) {
        try {
          const parsedImgs = JSON.parse(attribs["data-images"]);
          if (Array.isArray(parsedImgs)) {
            images = parsedImgs.map(
              (img: Record<string, unknown>, imgIdx: number) => {
                const presentation = resolveGalleryImagePresentation({
                  fit: img.fit,
                  positionX: img.positionX,
                  positionY: img.positionY,
                  size: img.size,
                  alignment: img.alignment,
                  verticalAlignment: img.verticalAlignment,
                });
                return {
                  id: createDeterministicId("gal-img", [...path, imgIdx], img.id),
                  src:
                    typeof img.src === "string"
                      ? img.src
                      : typeof img.url === "string"
                      ? img.url
                      : "",
                  assetId: typeof img.assetId === "string" ? img.assetId : null,
                  alt: typeof img.alt === "string" ? img.alt : null,
                  caption: typeof img.caption === "string" ? img.caption : null,
                  fit: presentation.fit,
                  positionX: presentation.positionX,
                  positionY: presentation.positionY,
                  width: null,
                  height: null,
                  radius: null,
                };
              },
            );
          }
        } catch {
          // Ignorar parseo fallido y buscar figuras hijas
        }
      }

      if (images.length === 0) {
        const itemFigures: ParsedHtmlElement[] = [];
        const findFigures = (parent: ParsedHtmlElement) => {
          if (
            parent.tagName === "figure" &&
            parent.attribs?.class?.includes("editorial-gallery__item")
          ) {
            itemFigures.push(parent);
          } else {
            for (const ch of parent.children) {
              if (typeof ch !== "string") findFigures(ch);
            }
          }
        };
        findFigures(item);

        images = itemFigures.map((fig, figIdx) => {
          let src = "";
          let alt = "";
          let assetId = fig.attribs?.["data-asset-id"] || null;
          let caption: string | null = null;

          for (const ch of fig.children) {
            if (typeof ch !== "string") {
              if (ch.tagName === "img") {
                src = ch.attribs?.src || "";
                alt = ch.attribs?.alt || "";
                if (!assetId && ch.attribs?.["data-asset-id"]) {
                  assetId = ch.attribs["data-asset-id"];
                }
              } else if (ch.tagName === "figcaption") {
                caption = extractTextFromParsedElement(ch).trim();
              }
            }
          }

          const presentation = resolveGalleryImagePresentation({
            fit: fig.attribs?.["data-fit"],
            positionX: fig.attribs?.["data-position-x"],
            positionY: fig.attribs?.["data-position-y"],
          });

          return {
            id: createDeterministicId("gal-fig", [...path, figIdx]),
            src,
            assetId,
            alt,
            caption,
            fit: presentation.fit,
            positionX: presentation.positionX,
            positionY: presentation.positionY,
            width: null,
            height: null,
            radius: null,
          };
        });
      }

      if (images.length > MAX_EDITORIAL_GALLERY_IMAGES) {
        diagnostics.push({
          code: "GALLERY_EXCEEDS_LIMIT",
          level: "warning",
          message: `La galería en HTML contiene ${images.length} imágenes, superando el límite de ${MAX_EDITORIAL_GALLERY_IMAGES}.`,
          path: path.join("."),
          details: {
            count: images.length,
            limit: MAX_EDITORIAL_GALLERY_IMAGES,
          },
        });
      }

      result.push({
        type: "gallery",
        id: createDeterministicId("gallery", path),
        attrs: {
          layout,
          columnsCount: colsNum,
          ...(layout === "mosaic"
            ? {
                mosaicVariant: resolveMosaicVariant(
                  attribs["data-mosaic-variant"],
                  attribs["data-columns"],
                ),
              }
            : {}),
          gap,
          images,
          totalImagesCount: images.length,
        },
      });
      continue;
    }

    // 2.5. Video editorial (.editorial-video o data-node="editorialVideo")
    if (
      tagName === "div" &&
      (attribs["data-node"] === "editorialVideo" ||
        attribs.class?.includes("editorial-video"))
    ) {
      let linkHref = "";
      let captionText: string | null = attribs["data-caption"]
        ? decodeBasicHtmlEntities(attribs["data-caption"])
        : null;

      const findVideoMeta = (nodesToWalk: Array<ParsedHtmlElement | string>) => {
        for (const ch of nodesToWalk) {
          if (typeof ch === "string") continue;
          if (ch.tagName === "a" && ch.attribs?.href && !linkHref) {
            if (
              !ch.attribs.class ||
              ch.attribs.class.includes("editorial-video__link")
            ) {
              linkHref = decodeBasicHtmlEntities(ch.attribs.href);
            }
          } else if (
            (ch.tagName === "p" || ch.tagName === "figcaption") &&
            (ch.attribs?.class?.includes("editorial-video__caption") ||
              ch.tagName === "figcaption") &&
            !captionText
          ) {
            captionText =
              decodeBasicHtmlEntities(extractTextFromParsedElement(ch)).trim() || null;
          }
          if (ch.children.length > 0) {
            findVideoMeta(ch.children);
          }
        }
      };
      findVideoMeta(item.children);

      const classAspect = extractAspectRatioFromVideoClasses(attribs.class);
      const classProvider = attribs.class?.includes("editorial-video--tiktok")
        ? "tiktok"
        : attribs.class?.includes("editorial-video--instagram")
          ? "instagram"
          : attribs.class?.includes("editorial-video--facebook")
            ? "facebook"
            : attribs.class?.includes("editorial-video--youtube")
              ? "youtube"
              : undefined;

      const rawDataUrl = attribs["data-url"]
        ? decodeBasicHtmlEntities(attribs["data-url"])
        : undefined;

      const resolved = resolveEditorialVideoFromAttrs({
        provider: attribs["data-provider"] || classProvider,
        videoId: attribs["data-video-id"],
        url: linkHref || rawDataUrl,
        aspectRatio: attribs["data-aspect-ratio"] || classAspect,
      });

      if (resolved) {
        result.push({
          type: "video",
          id: createDeterministicId("video", path),
          attrs: {
            provider: resolved.provider,
            videoId: resolved.videoId,
            url: resolved.canonicalUrl,
            embedUrl: resolved.embedUrl,
            caption: sanitizeEditorialVideoCaption(captionText),
            aspectRatio: resolved.aspectRatio,
          },
        });
        continue;
      }

      diagnostics.push({
        code: "INVALID_VIDEO_HTML",
        level: "warning",
        message: "Bloque HTML editorial-video ignorado por enlace de video no válido.",
        path: path.join("."),
      });
      continue;
    }

    // 3. Imagen documental (<figure class="doc-image"> o <img>)
    if (
      tagName === "figure" &&
      (attribs["data-node"] === "documentImage" ||
        attribs.class?.includes("doc-image"))
    ) {
      let src = "";
      let alt = "";
      let caption: string | null = null;
      let assetId = attribs["data-asset-id"] || null;

      for (const ch of item.children) {
        if (typeof ch !== "string") {
          if (ch.tagName === "img") {
            src = ch.attribs?.src || "";
            alt = ch.attribs?.alt || "";
            if (!assetId && ch.attribs?.["data-asset-id"]) {
              assetId = ch.attribs["data-asset-id"];
            }
          } else if (ch.tagName === "figcaption") {
            caption = extractTextFromParsedElement(ch).trim();
          }
        }
      }

      let layout: DocumentImageLayout = "block-center";
      if (
        attribs["data-layout"] &&
        [
          "float-left",
          "float-right",
          "block-center",
          "full-width",
        ].includes(attribs["data-layout"])
      ) {
        layout = attribs["data-layout"] as DocumentImageLayout;
      } else if (
        attribs.class?.includes("doc-image--float-left") ||
        attribs.class?.includes("doc-image--align-left")
      ) {
        layout = "float-left";
      } else if (
        attribs.class?.includes("doc-image--float-right") ||
        attribs.class?.includes("doc-image--align-right")
      ) {
        layout = "float-right";
      } else if (attribs.class?.includes("doc-image--full-width")) {
        layout = "full-width";
      }

      const presentation = resolveGalleryImagePresentation({
        fit: attribs["data-fit"],
        positionX: attribs["data-position-x"],
        positionY: attribs["data-position-y"],
      });
      const frameRatio = normalizeDocumentImageFrameRatio(
        attribs["data-frame-ratio"],
      );
      const radius = normalizeDocumentImageRadius(attribs["data-radius"]);
      const textWrap = attribs["data-text-wrap"]
        ? normalizeDocumentImageTextWrap(attribs["data-text-wrap"])
        : attribs.class?.includes("doc-image--wrap-below")
        ? "below"
        : "wrap";

      result.push({
        type: "image",
        id: createDeterministicId("img", path),
        attrs: {
          src,
          assetId,
          alt: alt || null,
          caption,
          layout,
          textWrap,
          width: attribs["data-width"] || null,
          height: null,
          radius: radius ?? null,
          fit: presentation.fit,
          positionX: presentation.positionX,
          positionY: presentation.positionY,
          frameRatio,
          alignment:
            layout === "float-left"
              ? "flex-start"
              : layout === "float-right"
              ? "flex-end"
              : "center",
        },
      });
      continue;
    }

    if (tagName === "img") {
      const src = attribs.src || "";
      const alt = attribs.alt || null;
      const assetId = attribs["data-asset-id"] || null;

      let layout: DocumentImageLayout = "block-center";
      if (
        styleAttr?.includes("float: left") ||
        styleAttr?.includes("float:left")
      ) {
        layout = "float-left";
      } else if (
        styleAttr?.includes("float: right") ||
        styleAttr?.includes("float:right")
      ) {
        layout = "float-right";
      }

      result.push({
        type: "image",
        id: createDeterministicId("img", path),
        attrs: {
          src,
          assetId,
          alt,
          caption: null,
          layout,
          width: attribs.width || null,
          height: attribs.height || null,
          alignment:
            layout === "float-left"
              ? "flex-start"
              : layout === "float-right"
              ? "flex-end"
              : "center",
        },
      });
      continue;
    }

    // 4. Encabezados H1-H6
    if (["h1", "h2", "h3", "h4", "h5", "h6"].includes(tagName)) {
      const level = parseInt(tagName.replace("h", ""), 10) as
        | 1
        | 2
        | 3
        | 4
        | 5
        | 6;
      const inlineChildren = parseParsedElementsToPhrasing(item.children);

      result.push({
        type: "heading",
        id: createDeterministicId("h", path),
        attrs: {
          level,
          textAlign: typography.textAlign,
          lineHeight: typography.lineHeight,
          marginTop: typography.marginTop,
          marginBottom: typography.marginBottom,
        },
        content: inlineChildren,
      });
      continue;
    }

    // 5. Párrafos (<p>) — extrayendo imágenes embebidas en párrafos legados sin pérdida
    if (tagName === "p") {
      const embeddedImages: ParsedHtmlElement[] = [];
      const collectEmbeddedImages = (
        nodes: Array<ParsedHtmlElement | string>,
      ): Array<ParsedHtmlElement | string> => {
        const filtered: Array<ParsedHtmlElement | string> = [];
        for (const ch of nodes) {
          if (typeof ch === "string") {
            filtered.push(ch);
          } else if (ch.tagName === "img") {
            embeddedImages.push(ch);
          } else {
            filtered.push({
              ...ch,
              children: collectEmbeddedImages(ch.children),
            });
          }
        }
        return filtered;
      };

      const phrasingOnlyChildren = collectEmbeddedImages(item.children);
      const inlineChildren = parseParsedElementsToPhrasing(phrasingOnlyChildren);

      if (inlineChildren.length > 0 || embeddedImages.length === 0) {
        result.push({
          type: "paragraph",
          id: createDeterministicId("p", path),
          attrs: typography,
          content: inlineChildren,
        });
      }

      if (embeddedImages.length > 0) {
        const imageNodes = processParsedHtmlElements(
          embeddedImages,
          diagnostics,
          [...path, "p-img"],
        );
        result.push(...imageNodes);
      }
      continue;
    }

    // 6. Citas (<blockquote>)
    if (tagName === "blockquote") {
      let author: string | null = attribs["data-author"]?.trim() || null;
      const remainingChildren: Array<ParsedHtmlElement | string> = [];

      for (const ch of item.children) {
        if (typeof ch !== "string" && ch.tagName === "cite") {
          const citeText = extractTextFromParsedElement(ch).trim();
          if (citeText) {
            author = citeText;
          }
        } else {
          remainingChildren.push(ch);
        }
      }

      const childBlockNodes = processParsedHtmlElements(
        remainingChildren,
        diagnostics,
        [...path, "quote"],
      );
      const quoteText = extractPlainTextFromNodes(childBlockNodes);

      result.push({
        type: "quote",
        id: createDeterministicId("quote", path),
        attrs: {
          author,
        },
        content: childBlockNodes,
        quoteText,
      });
      continue;
    }

    // 7. Divisor (<hr>)
    if (tagName === "hr") {
      result.push({
        type: "divider",
        id: createDeterministicId("hr", path),
      });
      continue;
    }

    // 8. Listas (<ul>, <ol>)
    if (tagName === "ul" || tagName === "ol") {
      const isOrdered = tagName === "ol";
      const start =
        isOrdered && attribs.start ? parseInt(attribs.start, 10) : null;
      const itemsList: NormalizedListItemNode[] = [];

      const liElements = item.children.filter(
        (c) => typeof c !== "string" && c.tagName === "li",
      ) as ParsedHtmlElement[];

      for (let liIdx = 0; liIdx < liElements.length; liIdx++) {
        const liEl = liElements[liIdx];
        const liChildren = processParsedHtmlElements(
          liEl.children,
          diagnostics,
          [...path, "li", liIdx],
        );

        itemsList.push({
          type: "listItem",
          id: createDeterministicId("li", [...path, liIdx]),
          content:
            liChildren.length > 0
              ? liChildren
              : [
                  {
                    type: "paragraph",
                    id: createDeterministicId("p", [
                      ...path,
                      "li",
                      liIdx,
                      "fallback",
                    ]),
                    attrs: {},
                    content: parseParsedElementsToPhrasing(liEl.children),
                  },
                ],
        });
      }

      result.push({
        type: "list",
        id: createDeterministicId("list", path),
        attrs: {
          listType: isOrdered ? "ordered" : "bullet",
          start: isNaN(start as number) ? null : start,
        },
        items: itemsList,
      });
      continue;
    }

    // 9. Tablas (<table>)
    if (tagName === "table") {
      const rows: NormalizedTableRowNode[] = [];
      const trElements: ParsedHtmlElement[] = [];

      const collectTr = (parent: ParsedHtmlElement) => {
        if (parent.tagName === "tr") {
          trElements.push(parent);
        } else {
          for (const ch of parent.children) {
            if (typeof ch !== "string") collectTr(ch);
          }
        }
      };
      collectTr(item);

      for (let rIdx = 0; rIdx < trElements.length; rIdx++) {
        const trEl = trElements[rIdx];
        const cellElements = trEl.children.filter(
          (c) =>
            typeof c !== "string" &&
            (c.tagName === "td" || c.tagName === "th"),
        ) as ParsedHtmlElement[];

        const cells: NormalizedTableCellNode[] = [];
        for (let cIdx = 0; cIdx < cellElements.length; cIdx++) {
          const cellEl = cellElements[cIdx];
          const isHeader = cellEl.tagName === "th";
          const colspan = cellEl.attribs?.colspan
            ? parseInt(cellEl.attribs.colspan, 10)
            : null;
          const rowspan = cellEl.attribs?.rowspan
            ? parseInt(cellEl.attribs.rowspan, 10)
            : null;
          const rawAlign = cellEl.attribs?.align;
          const align =
            rawAlign &&
            ["left", "center", "right", "justify"].includes(rawAlign)
              ? (rawAlign as "left" | "center" | "right" | "justify")
              : null;

          const cellBlockChildren = processParsedHtmlElements(
            cellEl.children,
            diagnostics,
            [...path, "tr", rIdx, "cell", cIdx],
          );

          cells.push({
            type: "tableCell",
            id: createDeterministicId("cell", [...path, rIdx, cIdx]),
            attrs: {
              isHeader,
              colspan: isNaN(colspan as number) ? null : colspan,
              rowspan: isNaN(rowspan as number) ? null : rowspan,
              align,
            },
            content:
              cellBlockChildren.length > 0
                ? cellBlockChildren
                : [
                    {
                      type: "paragraph",
                      id: createDeterministicId("p", [
                        ...path,
                        rIdx,
                        cIdx,
                        "p",
                      ]),
                      attrs: {},
                      content: parseParsedElementsToPhrasing(cellEl.children),
                    },
                  ],
          });
        }

        rows.push({
          type: "tableRow",
          id: createDeterministicId("row", [...path, rIdx]),
          cells,
        });
      }

      result.push({
        type: "table",
        id: createDeterministicId("table", path),
        rows,
      });
      continue;
    }

    // 10. Divs genéricos o contenedores transparentes
    if (tagName === "div") {
      const childNodes = processParsedHtmlElements(
        item.children,
        diagnostics,
        path,
      );
      if (childNodes.length > 0) {
        result.push(...childNodes);
      }
      continue;
    }

    // 11. Cualquier otra etiqueta permitida
    const textVal = extractTextFromParsedElement(item).trim();
    if (textVal) {
      diagnostics.push({
        code: "UNRECOGNIZED_HTML_ELEMENT",
        level: "info",
        message: `Elemento HTML '<${tagName}>' transformado en párrafo para preservar contenido.`,
        path: path.join("."),
      });
      result.push({
        type: "paragraph",
        id: createDeterministicId("p-fallback", path),
        attrs: {},
        content: parseParsedElementsToPhrasing([item]),
      });
    }
  }

  return result;
}

function parseParsedElementsToPhrasing(
  nodes: Array<ParsedHtmlElement | string>,
): NormalizedInlineNode[] {
  const result: NormalizedInlineNode[] = [];

  function walk(
    item: ParsedHtmlElement | string,
    currentMarks: NormalizedMark[] = [],
  ) {
    if (typeof item === "string") {
      if (item.length > 0) {
        result.push({
          type: "text",
          text: item,
          marks: currentMarks.length > 0 ? [...currentMarks] : undefined,
        });
      }
      return;
    }

    const tagName = item.tagName;
    if (tagName === "br") {
      result.push({ type: "hardBreak" });
      return;
    }

    const nextMarks = [...currentMarks];
    if (tagName === "strong" || tagName === "b") {
      nextMarks.push({ type: "bold" });
    } else if (tagName === "em" || tagName === "i") {
      nextMarks.push({ type: "italic" });
    } else if (tagName === "u") {
      nextMarks.push({ type: "underline" });
    } else if (tagName === "s" || tagName === "strike") {
      nextMarks.push({ type: "strike" });
    } else if (tagName === "a" && item.attribs?.href) {
      nextMarks.push({
        type: "link",
        attrs: {
          href: item.attribs.href,
          target: item.attribs.target || null,
          rel: item.attribs.rel || null,
        },
      });
    } else if (tagName === "span" && item.attribs?.style) {
      const style = item.attribs.style;
      const colorMatch = /color\s*:\s*([^;]+)/i.exec(style);
      if (colorMatch) {
        nextMarks.push({
          type: "textColor",
          attrs: { color: colorMatch[1].trim() },
        });
      }
      const bgMatch = /background-color\s*:\s*([^;]+)/i.exec(style);
      if (bgMatch) {
        nextMarks.push({
          type: "textHighlight",
          attrs: { color: bgMatch[1].trim() },
        });
      }
    }

    for (const ch of item.children) {
      walk(ch, nextMarks);
    }
  }

  for (const n of nodes) {
    walk(n);
  }

  return result.length > 0 ? result : [{ type: "text", text: "" }];
}

function decodeBasicHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, " ")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&#x27;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&");
}

function extractTextFromParsedElement(
  item: ParsedHtmlElement | string,
): string {
  if (typeof item === "string") return item;
  return item.children.map(extractTextFromParsedElement).join("");
}

// ============================================================================
// 8. CÁLCULO DE METADATOS Y TEXTO DERIVADO
// ============================================================================

function extractPlainTextFromNodes(nodes: NormalizedBlockNode[]): string {
  const parts: string[] = [];

  for (const node of nodes) {
    switch (node.type) {
      case "paragraph":
      case "heading": {
        const line = node.content.map((c) => c.text || "").join("");
        if (line.trim()) parts.push(line.trim());
        break;
      }
      case "quote": {
        if (node.quoteText) {
          parts.push(node.quoteText);
        } else if (node.content) {
          parts.push(extractPlainTextFromNodes(node.content));
        }
        break;
      }
      case "columns": {
        for (const col of node.columns) {
          parts.push(extractPlainTextFromNodes(col.content));
        }
        break;
      }
      case "list": {
        for (const item of node.items) {
          parts.push(extractPlainTextFromNodes(item.content));
        }
        break;
      }
      case "table": {
        for (const row of node.rows) {
          for (const cell of row.cells) {
            parts.push(extractPlainTextFromNodes(cell.content));
          }
        }
        break;
      }
      case "gallery": {
        for (const img of node.attrs.images) {
          if (img.caption) parts.push(img.caption);
        }
        break;
      }
      case "image": {
        if (node.attrs.caption) parts.push(node.attrs.caption);
        break;
      }
      case "video": {
        if (node.attrs.caption) parts.push(node.attrs.caption);
        break;
      }
      case "unsupported": {
        if (node.attrs.recoverableText) parts.push(node.attrs.recoverableText);
        break;
      }
    }
  }

  return parts.join("\n\n");
}

function calculateDocumentMetadata(
  nodes: NormalizedBlockNode[],
  title?: string,
): NormalizedDocumentMetadata {
  const fullText = extractPlainTextFromNodes(nodes);
  const words = fullText.trim().split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const readingTimeMinutes = Math.max(1, Math.ceil(wordCount / 200));

  let hasImages = false;
  let hasGalleries = false;
  let hasVideos = false;
  let hasColumns = false;
  let hasTables = false;

  const inspectFlags = (items: NormalizedBlockNode[]) => {
    for (const item of items) {
      if (item.type === "image") hasImages = true;
      if (item.type === "gallery") {
        hasImages = true;
        hasGalleries = true;
      }
      if (item.type === "video") hasVideos = true;
      if (item.type === "columns") {
        hasColumns = true;
        for (const col of item.columns) inspectFlags(col.content);
      }
      if (item.type === "table") hasTables = true;
      if (item.type === "list") {
        for (const li of item.items) inspectFlags(li.content);
      }
      if (item.type === "quote") inspectFlags(item.content);
    }
  };

  inspectFlags(nodes);

  return {
    title,
    wordCount,
    readingTimeMinutes,
    hasImages,
    hasGalleries,
    hasVideos,
    hasColumns,
    hasTables,
  };
}

// ============================================================================
// 9. FUNCIÓN PRINCIPAL DE NORMALIZACIÓN (normalizeDocumentSource)
// ============================================================================

export function normalizeDocumentSource(
  input: DocumentSourceInput,
): NormalizedDocumentTree {
  const diagnostics: DocumentNormalizationDiagnostic[] = [];

  // CASO 1: Entrada nula, indefinida o vacía
  if (input === null || input === undefined) {
    diagnostics.push({
      code: "EMPTY_SOURCE",
      level: "info",
      message: "La fuente documental proporcionada es nula o indefinida.",
    });
    return {
      version: 1,
      sourceType: "empty",
      nodes: [],
      diagnostics,
      metadata: {
        wordCount: 0,
        readingTimeMinutes: 1,
        hasImages: false,
        hasGalleries: false,
        hasColumns: false,
        hasTables: false,
      },
    };
  }

  if (typeof input === "string" && input.trim() === "") {
    diagnostics.push({
      code: "EMPTY_SOURCE",
      level: "info",
      message: "La fuente documental es una cadena de texto vacía.",
    });
    return {
      version: 1,
      sourceType: "empty",
      nodes: [],
      diagnostics,
      metadata: {
        wordCount: 0,
        readingTimeMinutes: 1,
        hasImages: false,
        hasGalleries: false,
        hasColumns: false,
        hasTables: false,
      },
    };
  }

  // CASO 2: DocumentJSON nativo (AST Canónico de DocumentEditor)
  if (
    typeof input === "object" &&
    input !== null &&
    "schemaType" in input &&
    input.schemaType === "gestion360/document"
  ) {
    const docJson = input as DocumentJSON;

    if (
      !docJson.doc ||
      typeof docJson.doc !== "object" ||
      docJson.doc.type !== "doc" ||
      !Array.isArray(docJson.doc.content)
    ) {
      diagnostics.push({
        code: "MALFORMED_DOCUMENT_JSON",
        level: "error",
        message:
          "El objeto DocumentJSON contiene una estructura 'doc.content' malformada o ausente.",
      });
      return {
        version: 1,
        sourceType: "canonical-ast",
        nodes: [],
        diagnostics,
        metadata: {
          wordCount: 0,
          readingTimeMinutes: 1,
          hasImages: false,
          hasGalleries: false,
          hasColumns: false,
          hasTables: false,
        },
      };
    }

    const nodes = convertDocumentJSONToNodes(docJson.doc.content, diagnostics);
    const metadata = calculateDocumentMetadata(nodes);

    return {
      version: 1,
      sourceType: "canonical-ast",
      nodes,
      diagnostics,
      metadata,
    };
  }

  // CASO 3: Objeto Noticia Completo (NewsPayloadInput)
  const inputRecord =
    typeof input === "object" && input !== null
      ? (input as Record<string, unknown>)
      : null;

  if (
    inputRecord !== null &&
    !("schemaType" in inputRecord) &&
    !Array.isArray(inputRecord.content) &&
    ("structuredContent" in inputRecord ||
      "contentSchemaVersion" in inputRecord ||
      typeof inputRecord.content === "string")
  ) {
    const newsObj = input as NewsPayloadInput;
    const structured = newsObj.structuredContent as
      | NormalizedStructuredContent
      | null
      | undefined;
    const title = typeof newsObj.title === "string" ? newsObj.title : undefined;

    // Subcaso 3A: Presencia de DocumentJSON en root.props.documentJSON
    if (
      structured?.root?.props?.documentJSON &&
      typeof structured.root.props.documentJSON === "object" &&
      (structured.root.props.documentJSON as DocumentJSON).schemaType ===
        "gestion360/document"
    ) {
      diagnostics.push({
        code: "SOURCE_NEWS_CANONICAL_AST",
        level: "info",
        message:
          "Noticia normalizada prioritariamente desde root.props.documentJSON canónico.",
      });
      const canonicalTree = normalizeDocumentSource(
        structured.root.props.documentJSON as DocumentJSON,
      );
      return {
        ...canonicalTree,
        diagnostics: [...diagnostics, ...canonicalTree.diagnostics],
        metadata: {
          ...canonicalTree.metadata,
          title: title || canonicalTree.metadata.title,
        },
      };
    }

    // Subcaso 3B: Bloques estructurados de Puck v1
    if (Array.isArray(structured?.content) && structured.content.length > 0) {
      diagnostics.push({
        code: "SOURCE_NEWS_STRUCTURED_V1",
        level: "info",
        message:
          "Noticia normalizada desde bloques estructurados Puck v1 (contentSchemaVersion: 1).",
      });
      const nodes = convertPuckBlocksToNodes(structured.content, diagnostics);
      const metadata = calculateDocumentMetadata(nodes, title);

      return {
        version: 1,
        sourceType: "puck-v1",
        nodes,
        diagnostics,
        metadata,
      };
    }

    // Subcaso 3C: Fallback a HTML legado en `content`
    if (
      typeof newsObj.content === "string" &&
      newsObj.content.trim().length > 0
    ) {
      if (
        structured &&
        (!Array.isArray(structured.content) || structured.content.length === 0)
      ) {
        diagnostics.push({
          code: "FALLBACK_TO_LEGACY_HTML",
          level: "warning",
          message:
            "structuredContent ausente o vacío; se aplicó fallback seguro hacia content legado.",
        });
      } else {
        diagnostics.push({
          code: "SOURCE_NEWS_LEGACY_HTML",
          level: "info",
          message:
            "Noticia normalizada desde contenido histórico HTML en propiedad content.",
        });
      }

      const sanitizedHtml = sanitizeHtmlDocument(
        newsObj.content,
        diagnostics,
        "news.content",
      );
      const nodes = convertHtmlToNormalizedNodes(sanitizedHtml, diagnostics, [
        "news",
        "content",
      ]);
      const metadata = calculateDocumentMetadata(nodes, title);

      return {
        version: 1,
        sourceType: "legacy-html",
        nodes,
        diagnostics,
        metadata,
      };
    }

    // Subcaso 3D: Noticia sin contenido alguno
    diagnostics.push({
      code: "EMPTY_SOURCE",
      level: "info",
      message:
        "La noticia no cuenta con contenido estructurado ni texto HTML legado.",
    });
    return {
      version: 1,
      sourceType: "empty",
      nodes: [],
      diagnostics,
      metadata: {
        title,
        wordCount: 0,
        readingTimeMinutes: 1,
        hasImages: false,
        hasGalleries: false,
        hasColumns: false,
        hasTables: false,
      },
    };
  }

  // CASO 4: Estructura Puck v1 entregada directamente (NormalizedStructuredContent)
  if (
    inputRecord !== null &&
    !("schemaType" in inputRecord) &&
    !("contentSchemaVersion" in inputRecord) &&
    "content" in inputRecord &&
    Array.isArray(inputRecord.content)
  ) {
    const puckData = input as unknown as NormalizedStructuredContent;

    if (
      puckData.root?.props?.documentJSON &&
      typeof puckData.root.props.documentJSON === "object" &&
      (puckData.root.props.documentJSON as DocumentJSON).schemaType ===
        "gestion360/document"
    ) {
      return normalizeDocumentSource(
        puckData.root.props.documentJSON as DocumentJSON,
      );
    }

    if (puckData.content.length === 0) {
      diagnostics.push({
        code: "EMPTY_PUCK_CONTENT",
        level: "info",
        message: "Estructura Puck recibida con arreglo content[] vacío.",
      });
      return {
        version: 1,
        sourceType: "puck-v1",
        nodes: [],
        diagnostics,
        metadata: {
          wordCount: 0,
          readingTimeMinutes: 1,
          hasImages: false,
          hasGalleries: false,
          hasColumns: false,
          hasTables: false,
        },
      };
    }

    const nodes = convertPuckBlocksToNodes(puckData.content, diagnostics);
    const metadata = calculateDocumentMetadata(nodes);

    return {
      version: 1,
      sourceType: "puck-v1",
      nodes,
      diagnostics,
      metadata,
    };
  }

  // CASO 5: Cadena HTML Legado pura (string)
  if (typeof input === "string") {
    diagnostics.push({
      code: "SOURCE_LEGACY_HTML_STRING",
      level: "info",
      message: "Fuente normalizada desde cadena HTML directa.",
    });

    const sanitizedHtml = sanitizeHtmlDocument(input, diagnostics, "string");
    const nodes = convertHtmlToNormalizedNodes(sanitizedHtml, diagnostics, [
      "html",
    ]);
    const metadata = calculateDocumentMetadata(nodes);

    return {
      version: 1,
      sourceType: "legacy-html",
      nodes,
      diagnostics,
      metadata,
    };
  }

  // CASO 6: Entrada desconocida, inválida o malformada
  diagnostics.push({
    code: "UNRECOGNIZED_SOURCE_FORMAT",
    level: "error",
    message:
      "El formato de entrada proporcionado no coincide con ninguna firma documental reconocida.",
    details: { inputType: typeof input },
  });

  return {
    version: 1,
    sourceType: "unsupported",
    nodes: [
      {
        type: "unsupported",
        id: "unsupported-root",
        attrs: {
          originalType: typeof input,
          reason:
            "Entrada no serializable o con estructura documental no admitida.",
          rawProps: {},
        },
      },
    ],
    diagnostics,
    metadata: {
      wordCount: 0,
      readingTimeMinutes: 1,
      hasImages: false,
      hasGalleries: false,
      hasColumns: false,
      hasTables: false,
    },
  };
}
