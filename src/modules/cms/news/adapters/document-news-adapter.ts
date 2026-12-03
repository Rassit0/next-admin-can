import {
  type DocumentJSON,
  MAX_EDITORIAL_GALLERY_IMAGES,
  resolveGalleryImagePresentation,
  isDefaultGalleryImagePresentation,
  serializePresentationToPuckFields,
  normalizeDocumentImageRadius,
  normalizeDocumentImageFrameRatio,
  normalizeDocumentImageTextWrap,
  isDefaultDocumentImagePresentation,
  serializeImagePresentationToVerticalAlignment,
  parseImagePresentationFromVerticalAlignment,
  isMosaicColumnsValue,
  resolveMosaicVariant,
  serializeMosaicColumns,
  resolveEditorialVideoFromAttrs,
  sanitizeEditorialVideoCaption,
  serializeEditorialVideoToHtml,
} from "@/ui/components/document-editor";
import type { INews } from "../interfaces/news.interface";

export interface StructuredBlock {
  type: string;
  props?: Record<string, unknown>;
}

export interface NormalizedStructuredContent {
  root: {
    props?: Record<string, unknown>;
    [key: string]: unknown;
  };
  content: StructuredBlock[];
  zones?: Record<string, unknown>;
}

export interface NewsStructuredPayloadResult {
  structuredContent: NormalizedStructuredContent;
  contentSchemaVersion: number;
  derivedPlainText: string;
  assetIds: string[];
}

/**
 * Genera un identificador único para bloques estructurados (exigido por el validador del backend).
 */
export function generateBlockId(prefix = "block"): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 8);
  return `${prefix}-${timestamp}-${random}`;
}

/**
 * Mapea el layout de DocumentEditor a la alineación esperada por Puck / Backend.
 */
function mapLayoutToPuckAlignment(layout?: string): "flex-start" | "center" | "flex-end" {
  if (layout === "float-left") return "flex-start";
  if (layout === "float-right") return "flex-end";
  return "center";
}

/**
 * Mapea la alineación y verticalAlignment de Puck al layout de DocumentEditor.
 * El contrato backend actual (structured-content.validator.ts) descarta `layout` en bloques Image,
 * pero conserva `size`, `alignment` y `verticalAlignment`. Para `full-width`, el adaptador serializa
 * `size: "100%"`, `alignment: "center"` y `verticalAlignment: "stretch"` (valor CSS válido).
 */
function mapPuckAlignmentToLayout(
  alignment?: string,
  verticalAlignment?: string,
): "float-left" | "block-center" | "float-right" | "full-width" {
  if (alignment === "flex-start" || alignment === "left") return "float-left";
  if (alignment === "flex-end" || alignment === "right") return "float-right";
  const parsed = parseImagePresentationFromVerticalAlignment(verticalAlignment);
  if (parsed.isFullWidth) return "full-width";
  return "block-center";
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/**
 * Extrae texto plano de un nodo ProseMirror/DocumentJSON de forma recursiva.
 */
export function extractPlainTextFromNode(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  const n = node as { type?: string; text?: string; content?: unknown[] };
  if (n.type === "text" && typeof n.text === "string") {
    return n.text;
  }
  if (Array.isArray(n.content)) {
    return n.content.map(extractPlainTextFromNode).join("");
  }
  return "";
}

/**
 * Construye atributos de estilo inline y data-attributes semánticos para párrafos y encabezados,
 * asegurando validación estricta contra inyecciones CSS y compatibilidad total con el portal y el backend.
 */
function buildBlockStyle(attrs?: Record<string, unknown>): { styleAttr: string; dataAttrs: string } {
  if (!attrs || typeof attrs !== "object") return { styleAttr: "", dataAttrs: "" };

  const styleParts: string[] = [];
  const dataParts: string[] = [];

  // 1. Alineación de texto
  if (
    typeof attrs.textAlign === "string" &&
    ["center", "right", "justify"].includes(attrs.textAlign)
  ) {
    styleParts.push(`text-align: ${attrs.textAlign}`);
  }

  // 2. Interlineado (numérico seguro o unidades estándar)
  if (attrs.lineHeight !== undefined && attrs.lineHeight !== null) {
    const lh = String(attrs.lineHeight).trim();
    if (/^\d+(\.\d+)?$/.test(lh) || /^\d+(\.\d+)?(px|rem|em)$/.test(lh)) {
      styleParts.push(`line-height: ${lh}`);
    }
  }

  // 3. Espacio anterior (marginTop)
  if (typeof attrs.marginTop === "string") {
    const mt = attrs.marginTop.trim();
    if (/^\d+(\.\d+)?px$/.test(mt) && mt !== "0px" && mt !== "0") {
      styleParts.push(`margin-top: ${mt}`);
    }
  }

  // 4. Espacio posterior (marginBottom)
  if (typeof attrs.marginBottom === "string") {
    const mb = attrs.marginBottom.trim();
    if (/^\d+(\.\d+)?px$/.test(mb) && mb !== "0px" && mb !== "0") {
      styleParts.push(`margin-bottom: ${mb}`);
    }
  }

  // 5. Sangría izquierda (indentLeft, nivel 1..8 con paso canónico de 24px)
  if (
    typeof attrs.indentLeft === "number" &&
    attrs.indentLeft > 0 &&
    attrs.indentLeft <= 8
  ) {
    const px = attrs.indentLeft * 24;
    styleParts.push(`margin-left: ${px}px`);
    dataParts.push(`data-indent-left="${attrs.indentLeft}"`);
  }

  // 6. Sangría derecha (indentRight, nivel 1..8 con paso canónico de 24px)
  if (
    typeof attrs.indentRight === "number" &&
    attrs.indentRight > 0 &&
    attrs.indentRight <= 8
  ) {
    const px = attrs.indentRight * 24;
    styleParts.push(`margin-right: ${px}px`);
    dataParts.push(`data-indent-right="${attrs.indentRight}"`);
  }

  // 7. Sangría de primera línea (firstLineIndent)
  if (attrs.firstLineIndent !== undefined && attrs.firstLineIndent !== null) {
    const fli = attrs.firstLineIndent;
    if (typeof fli === "number" && fli > 0 && fli <= 8) {
      const px = fli * 24;
      styleParts.push(`text-indent: ${px}px`);
      dataParts.push(`data-first-line-indent="${px}px"`);
    } else if (typeof fli === "string") {
      const fliStr = fli.trim();
      if (/^\d+(\.\d+)?px$/.test(fliStr) && fliStr !== "0px" && fliStr !== "0") {
        styleParts.push(`text-indent: ${fliStr}`);
        dataParts.push(`data-first-line-indent="${escapeHtml(fliStr)}"`);
      }
    }
  }

  const styleAttr = styleParts.length > 0 ? ` style="${styleParts.join("; ")}"` : "";
  const dataAttrs = dataParts.length > 0 ? " " + dataParts.join(" ") : "";

  return { styleAttr, dataAttrs };
}

/**
 * Serializa nodos y marcas en línea a HTML seguro y semántico.
 */
function serializeInlineNodes(nodes?: unknown[]): string {
  if (!Array.isArray(nodes)) return "";

  return nodes
    .map((rawNode) => {
      if (!rawNode || typeof rawNode !== "object") return "";
      const node = rawNode as {
        type?: string;
        text?: string;
        marks?: Array<{ type?: string; attrs?: Record<string, unknown> }>;
      };

      if (node.type === "text" && typeof node.text === "string") {
        let html = escapeHtml(node.text);
        if (Array.isArray(node.marks)) {
          for (const mark of node.marks) {
            if (!mark || typeof mark !== "object") continue;
            switch (mark.type) {
              case "bold":
                html = `<strong>${html}</strong>`;
                break;
              case "italic":
                html = `<em>${html}</em>`;
                break;
              case "underline":
                html = `<u>${html}</u>`;
                break;
              case "strike":
                html = `<s>${html}</s>`;
                break;
              case "textColor":
                if (mark.attrs?.color) {
                  html = `<span style="color: ${escapeHtml(String(mark.attrs.color))}">${html}</span>`;
                }
                break;
              case "textHighlight":
                if (mark.attrs?.color) {
                  html = `<span style="background-color: ${escapeHtml(String(mark.attrs.color))}">${html}</span>`;
                }
                break;
              case "link":
                if (mark.attrs?.href) {
                  const href = escapeHtml(String(mark.attrs.href));
                  const target = mark.attrs.target ? ` target="${escapeHtml(String(mark.attrs.target))}"` : "";
                  const rel = mark.attrs.rel ? ` rel="${escapeHtml(String(mark.attrs.rel))}"` : "";
                  html = `<a href="${href}"${target}${rel}>${html}</a>`;
                }
                break;
            }
          }
        }
        return html;
      }

      if (node.type === "hardBreak") {
        return "<br />";
      }

      return "";
    })
    .join("");
}

/**
 * Serializa un conjunto de nodos estándar de ProseMirror a fragmentos de HTML enriquecidos
 * con estilos inline semánticos de tipografía avanzada (márgenes, interlineado, sangrías, alineación).
 */
export function serializeNodesToHtml(nodes: unknown[]): string {
  if (!Array.isArray(nodes)) return "";

  return nodes
    .map((rawNode) => {
      if (!rawNode || typeof rawNode !== "object") return "";
      const node = rawNode as {
        type?: string;
        attrs?: Record<string, unknown>;
        content?: unknown[];
      };

      const children = serializeInlineNodes(node.content);

      switch (node.type) {
        case "paragraph": {
          const { styleAttr, dataAttrs } = buildBlockStyle(node.attrs);
          return `<p${dataAttrs}${styleAttr}>${children || "<br />"}</p>`;
        }
        case "heading": {
          const level = node.attrs?.level || 2;
          const { styleAttr, dataAttrs } = buildBlockStyle(node.attrs);
          return `<h${level}${dataAttrs}${styleAttr}>${children}</h${level}>`;
        }
        case "bulletList": {
          const listItems = Array.isArray(node.content)
            ? node.content.map((item) => serializeNodesToHtml([item])).join("")
            : "";
          return `<ul>${listItems}</ul>`;
        }
        case "orderedList": {
          const listItems = Array.isArray(node.content)
            ? node.content.map((item) => serializeNodesToHtml([item])).join("")
            : "";
          return `<ol>${listItems}</ol>`;
        }
        case "listItem": {
          const content = Array.isArray(node.content)
            ? serializeNodesToHtml(node.content)
            : "";
          return `<li>${content}</li>`;
        }
        case "blockquote": {
          const content = Array.isArray(node.content)
            ? serializeNodesToHtml(node.content)
            : children;
          const author =
            typeof node.attrs?.author === "string" && node.attrs.author.trim()
              ? ` data-author="${escapeHtml(node.attrs.author.trim())}"`
              : "";
          return `<blockquote${author}>${content}</blockquote>`;
        }
        case "horizontalRule": {
          return "<hr />";
        }
        case "editorialColumns": {
          const colsNum = node.attrs?.columns === 3 ? 3 : 2;
          const ratio = (node.attrs?.ratio as string) || (colsNum === 3 ? "33-33-33" : "50-50");
          const gap = (node.attrs?.gap as string) || "medium";
          const childrenHtml = Array.isArray(node.content)
            ? node.content.map((col) => serializeNodesToHtml([col])).join("")
            : "";
          return `<div class="editorial-grid editorial-grid--${colsNum}cols editorial-grid--${ratio} editorial-grid--gap-${gap}" data-node="editorialColumns" data-columns="${colsNum}" data-ratio="${ratio}" data-gap="${gap}">${childrenHtml}</div>`;
        }
        case "editorialColumn": {
          const childrenHtml = Array.isArray(node.content)
            ? serializeNodesToHtml(node.content)
            : "<p><br /></p>";
          return `<div class="editorial-column" data-node="editorialColumn">${childrenHtml}</div>`;
        }
        case "documentImage": {
          const assetId = typeof node.attrs?.assetId === "string" ? node.attrs.assetId.trim() : "";
          const url = typeof node.attrs?.src === "string" ? node.attrs.src.trim() : "";
          const alt = typeof node.attrs?.alt === "string" ? escapeHtml(node.attrs.alt) : "";
          const caption = typeof node.attrs?.caption === "string" ? escapeHtml(node.attrs.caption) : "";
          const layout = typeof node.attrs?.layout === "string" ? node.attrs.layout : "block-center";
          const textWrap = normalizeDocumentImageTextWrap(node.attrs?.textWrap);
          const layoutClass =
            textWrap === "below" && layout === "float-left"
              ? "doc-image--align-left doc-image--wrap-below"
              : textWrap === "below" && layout === "float-right"
                ? "doc-image--align-right doc-image--wrap-below"
                : `doc-image--${layout}${textWrap === "below" ? " doc-image--wrap-below" : ""}`;
          const textWrapAttr = textWrap === "below" ? ' data-text-wrap="below"' : "";
          const width = node.attrs?.width;
          const size = width ? (typeof width === "number" ? `${width}px` : String(width)) : undefined;
          const widthAttr = size ? ` data-width="${escapeHtml(size)}"` : "";
          const styleAttr = size ? ` style="width: ${escapeHtml(size)}"` : "";
          const assetAttr = assetId ? ` data-asset-id="${escapeHtml(assetId)}"` : "";
          const radius = normalizeDocumentImageRadius(node.attrs?.radius);
          const radiusAttr = radius ? ` data-radius="${escapeHtml(radius)}"` : "";
          const presentation = resolveGalleryImagePresentation({
            fit: node.attrs?.fit,
            positionX: node.attrs?.positionX,
            positionY: node.attrs?.positionY,
          });
          const frameRatio = normalizeDocumentImageFrameRatio(node.attrs?.frameRatio);
          const hasCustomPresentation = !isDefaultDocumentImagePresentation({
            ...presentation,
            frameRatio,
          });
          const presentationAttrs = hasCustomPresentation
            ? ` data-fit="${presentation.fit}" data-position-x="${presentation.positionX}" data-position-y="${presentation.positionY}" data-frame-ratio="${frameRatio}"`
            : "";

          return (
            `<figure class="doc-image ${layoutClass}" data-node="documentImage" data-layout="${layout}"${textWrapAttr}${assetAttr}${widthAttr}${radiusAttr}${presentationAttrs}${styleAttr}>` +
            `<img src="${escapeHtml(url)}" alt="${alt}"${assetAttr} />` +
            (caption ? `<figcaption>${caption}</figcaption>` : "") +
            `</figure>`
          );
        }
        case "editorialGallery": {
          const layout = (node.attrs?.layout as string) || "grid";
          const colsNum = node.attrs?.columns === 4 ? 4 : (node.attrs?.columns === 3 ? 3 : 2);
          const mosaicVariant = resolveMosaicVariant(node.attrs?.mosaicVariant);
          const gap = (node.attrs?.gap as string) || "medium";
          const rawImages = Array.isArray(node.attrs?.images)
            ? (node.attrs.images as Array<Record<string, unknown>>)
            : [];
          const cleanImages = rawImages.map((img, idx: number) => {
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
              id: typeof img.id === "string" ? img.id : `img-${idx}`,
              assetId: typeof img.assetId === "string" ? img.assetId : "",
              src: typeof img.src === "string" ? img.src : typeof img.url === "string" ? img.url : "",
              alt: typeof img.alt === "string" ? img.alt : "",
              caption: typeof img.caption === "string" ? img.caption : "",
              ...(hasCustomPresentation
                ? {
                    fit: presentation.fit,
                    positionX: presentation.positionX,
                    positionY: presentation.positionY,
                  }
                : {}),
            };
          });

          const itemsHtml = cleanImages
            .map((img) => {
              const presentation = resolveGalleryImagePresentation(img);
              return (
                `<figure class="editorial-gallery__item" data-asset-id="${escapeHtml(img.assetId)}" data-fit="${presentation.fit}" data-position-x="${presentation.positionX}" data-position-y="${presentation.positionY}">` +
                `<img src="${escapeHtml(img.src)}" alt="${escapeHtml(img.alt)}" data-asset-id="${escapeHtml(img.assetId)}" style="object-fit: ${presentation.fit}; object-position: ${presentation.positionX}% ${presentation.positionY}%;" />` +
                (img.caption ? `<figcaption>${escapeHtml(img.caption)}</figcaption>` : "") +
                `</figure>`
              );
            })
            .join("");

          return (
            `<div class="editorial-gallery editorial-gallery--${layout} editorial-gallery--cols-${colsNum} editorial-gallery--gap-${gap}" ` +
            `data-node="editorialGallery" data-layout="${layout}" data-columns="${colsNum}"` +
            (layout === "mosaic" ? ` data-mosaic-variant="${mosaicVariant}"` : "") +
            ` data-gap="${gap}" ` +
            `data-images="${escapeHtml(JSON.stringify(cleanImages))}">` +
            `<div class="editorial-gallery__items">${itemsHtml}</div>` +
            `</div>`
          );
        }
        case "editorialVideo": {
          return serializeEditorialVideoToHtml({
            provider: node.attrs?.provider,
            videoId: node.attrs?.videoId,
            url: node.attrs?.url,
            caption: node.attrs?.caption,
            aspectRatio: node.attrs?.aspectRatio,
          });
        }
        default:
          return children;
      }
    })
    .join("");
}

/**
 * Adapta el contenido guardado en una Noticia (sea legacy HTML, bloques de Puck v1 o DocumentJSON)
 * a una representación inicial compatible con DocumentEditor.
 */
export function newsToDocumentEditorContent(news?: Partial<INews> | null): {
  initialContent: string | DocumentJSON;
  isStructured: boolean;
} {
  if (!news) {
    return { initialContent: "", isStructured: false };
  }

  const structured = news.structuredContent as NormalizedStructuredContent | undefined;

  // 1. Si ya se guardó previamente un DocumentJSON canónico en root.props.documentJSON,
  // restaurarlo directamente para preservar el 100% de la precisión del AST.
  if (
    structured?.root?.props?.documentJSON &&
    typeof structured.root.props.documentJSON === "object" &&
    (structured.root.props.documentJSON as DocumentJSON).schemaType === "gestion360/document"
  ) {
    return {
      initialContent: structured.root.props.documentJSON as DocumentJSON,
      isStructured: true,
    };
  }

  // 2. Si tiene bloques estructurados (Puck v1), transformarlos en HTML que DocumentEditor
  // pueda parsear en nodos nativos (headings, rich text, imágenes documentales, citas, separadores).
  if (Array.isArray(structured?.content) && structured.content.length > 0) {
    const htmlChunks: string[] = [];

    for (const block of structured.content) {
      if (!block || typeof block !== "object") continue;
      const type = block.type;
      const props = block.props || {};

      switch (type) {
        case "Heading": {
          const level = typeof props.level === "string" ? props.level.replace("h", "") : "2";
          const text = typeof props.text === "string" ? escapeHtml(props.text) : "";
          htmlChunks.push(`<h${level}>${text}</h${level}>`);
          break;
        }

        case "RichText": {
          if (typeof props.text === "string" && props.text.trim()) {
            htmlChunks.push(props.text);
          }
          break;
        }

        case "Image": {
          const assetId = typeof props.assetId === "string" ? props.assetId.trim() : "";
          const url = typeof props.url === "string" ? props.url.trim() : "";
          const alt = typeof props.alt === "string" ? escapeHtml(props.alt) : "";
          const caption = typeof props.caption === "string" ? escapeHtml(props.caption) : "";
          const alignment = typeof props.alignment === "string" ? props.alignment : undefined;
          const verticalAlignment =
            typeof props.verticalAlignment === "string" ? props.verticalAlignment : undefined;
          const explicitLayout = typeof props.layout === "string" ? props.layout : undefined;
          const layout = explicitLayout || mapPuckAlignmentToLayout(alignment, verticalAlignment);
          const parsedPresentation = parseImagePresentationFromVerticalAlignment(verticalAlignment);
          const textWrap =
            typeof props.textWrap === "string"
              ? normalizeDocumentImageTextWrap(props.textWrap)
              : parsedPresentation.textWrap;
          const layoutClass =
            textWrap === "below" && layout === "float-left"
              ? "doc-image--align-left doc-image--wrap-below"
              : textWrap === "below" && layout === "float-right"
                ? "doc-image--align-right doc-image--wrap-below"
                : `doc-image--${layout}${textWrap === "below" ? " doc-image--wrap-below" : ""}`;
          const textWrapAttr = textWrap === "below" ? ' data-text-wrap="below"' : "";
          const radius = normalizeDocumentImageRadius(props.radius);
          const radiusAttr = radius ? ` data-radius="${escapeHtml(radius)}"` : "";
          const presentationAttrs = parsedPresentation.hasCustomPresentation
            ? ` data-fit="${parsedPresentation.fit}" data-position-x="${parsedPresentation.positionX}" data-position-y="${parsedPresentation.positionY}" data-frame-ratio="${parsedPresentation.frameRatio}"`
            : "";

          const size =
            layout === "full-width"
              ? "100%"
              : props.size !== undefined && props.size !== null
              ? typeof props.size === "number"
                ? `${props.size}px`
                : String(props.size)
              : undefined;
          const style = size ? ` style="width: ${size}"` : "";
          const widthAttr = size ? ` data-width="${size}"` : "";

          // Solo incorporar si cuenta con referencia persistente
          if (url || assetId) {
            htmlChunks.push(
              `<figure class="doc-image ${layoutClass}" data-node="documentImage" data-layout="${layout}"${textWrapAttr} data-asset-id="${assetId}"${widthAttr}${radiusAttr}${presentationAttrs}${style}>` +
                `<img src="${url}" alt="${alt}" data-asset-id="${assetId}" />` +
                (caption ? `<figcaption>${caption}</figcaption>` : "") +
                `</figure>`,
            );
          }
          break;
        }

        case "Quote": {
          const rawQuote = typeof props.quote === "string" ? props.quote : "";
          const author = typeof props.author === "string" ? escapeHtml(props.author.trim()) : "";

          // Preservar la separación de párrafos en citas multipárrafo
          const paragraphs = rawQuote
            .split(/\n\n+/)
            .map((p) => p.trim())
            .filter(Boolean)
            .map((p) => `<p>${escapeHtml(p).replace(/\n/g, "<br />")}</p>`)
            .join("");

          htmlChunks.push(
            `<blockquote${author ? ` data-author="${author}"` : ""}>${paragraphs || "<p></p>"}</blockquote>`,
          );
          break;
        }

        case "Divider": {
          htmlChunks.push("<hr />");
          break;
        }

        case "TextImage": {
          const assetId = typeof props.assetId === "string" ? props.assetId : "";
          const url = typeof props.url === "string" ? props.url : "";
          const alt = typeof props.alt === "string" ? escapeHtml(props.alt) : "";
          const caption = typeof props.caption === "string" ? escapeHtml(props.caption) : "";
          const text = typeof props.text === "string" ? props.text : "";
          const layout = props.layout === "60-40" ? "60-40" : "50-50";
          const imgSize =
            props.imageSize !== undefined && props.imageSize !== null
              ? typeof props.imageSize === "number"
                ? `${props.imageSize}px`
                : String(props.imageSize)
              : undefined;
          const imgWidthAttr = imgSize ? ` data-width="${escapeHtml(imgSize)}"` : "";
          const imgStyleAttr = imgSize ? ` style="width: ${escapeHtml(imgSize)}"` : "";
          const imgRadius = normalizeDocumentImageRadius(props.imageRadius);
          const imgRadiusAttr = imgRadius ? ` data-radius="${escapeHtml(imgRadius)}"` : "";
          const imgPres = parseImagePresentationFromVerticalAlignment(props.imageVerticalAlignment);
          const imgPresAttrs = imgPres.hasCustomPresentation
            ? ` data-fit="${imgPres.fit}" data-position-x="${imgPres.positionX}" data-position-y="${imgPres.positionY}" data-frame-ratio="${imgPres.frameRatio}"`
            : "";

          htmlChunks.push(
            `<div class="editorial-grid editorial-grid--2cols editorial-grid--${layout} editorial-grid--gap-medium" data-node="editorialColumns" data-columns="2" data-ratio="${layout}" data-gap="medium">` +
              `<div class="editorial-column" data-node="editorialColumn">${text || "<p></p>"}</div>` +
              `<div class="editorial-column" data-node="editorialColumn">` +
                `<figure class="doc-image doc-image--block-center" data-node="documentImage" data-asset-id="${assetId}"${imgWidthAttr}${imgRadiusAttr}${imgPresAttrs}${imgStyleAttr}>` +
                  `<img src="${url}" alt="${alt}" data-asset-id="${assetId}" />` +
                  (caption ? `<figcaption>${caption}</figcaption>` : "") +
                `</figure>` +
              `</div>` +
            `</div>`,
          );
          break;
        }

        case "ImageText": {
          const assetId = typeof props.assetId === "string" ? props.assetId : "";
          const url = typeof props.url === "string" ? props.url : "";
          const alt = typeof props.alt === "string" ? escapeHtml(props.alt) : "";
          const caption = typeof props.caption === "string" ? escapeHtml(props.caption) : "";
          const text = typeof props.text === "string" ? props.text : "";
          const layout = props.layout === "60-40" ? "60-40" : "50-50";
          const imgSize =
            props.imageSize !== undefined && props.imageSize !== null
              ? typeof props.imageSize === "number"
                ? `${props.imageSize}px`
                : String(props.imageSize)
              : undefined;
          const imgWidthAttr = imgSize ? ` data-width="${escapeHtml(imgSize)}"` : "";
          const imgStyleAttr = imgSize ? ` style="width: ${escapeHtml(imgSize)}"` : "";
          const imgRadius = normalizeDocumentImageRadius(props.imageRadius);
          const imgRadiusAttr = imgRadius ? ` data-radius="${escapeHtml(imgRadius)}"` : "";
          const imgPres = parseImagePresentationFromVerticalAlignment(props.imageVerticalAlignment);
          const imgPresAttrs = imgPres.hasCustomPresentation
            ? ` data-fit="${imgPres.fit}" data-position-x="${imgPres.positionX}" data-position-y="${imgPres.positionY}" data-frame-ratio="${imgPres.frameRatio}"`
            : "";

          htmlChunks.push(
            `<div class="editorial-grid editorial-grid--2cols editorial-grid--${layout} editorial-grid--gap-medium" data-node="editorialColumns" data-columns="2" data-ratio="${layout}" data-gap="medium">` +
              `<div class="editorial-column" data-node="editorialColumn">` +
                `<figure class="doc-image doc-image--block-center" data-node="documentImage" data-asset-id="${assetId}"${imgWidthAttr}${imgRadiusAttr}${imgPresAttrs}${imgStyleAttr}>` +
                  `<img src="${url}" alt="${alt}" data-asset-id="${assetId}" />` +
                  (caption ? `<figcaption>${caption}</figcaption>` : "") +
                `</figure>` +
              `</div>` +
              `<div class="editorial-column" data-node="editorialColumn">${text || "<p></p>"}</div>` +
            `</div>`,
          );
          break;
        }

        case "Gallery": {
          const cols = props.columns;
          let layout: "grid" | "mosaic" | "strip" = "grid";
          let colNum: 2 | 3 | 4 = 2;
          let mosaicVariant = resolveMosaicVariant(props.mosaicVariant, cols);
          if (isMosaicColumnsValue(cols) || props.layout === "mosaic") {
            layout = "mosaic";
            mosaicVariant = resolveMosaicVariant(props.mosaicVariant, cols);
          } else if (cols === "strip" || props.layout === "strip") {
            layout = "strip";
          } else {
            colNum = Number(cols) === 4 ? 4 : (Number(cols) === 3 ? 3 : 2);
          }
          const gap = typeof props.gap === "string" ? props.gap : "medium";

          const imagesList = Array.isArray(props.images)
            ? (props.images as Array<Record<string, unknown>>).map((imgObj, idx: number) => {
                const presentation = resolveGalleryImagePresentation({
                  fit: imgObj.fit,
                  positionX: imgObj.positionX,
                  positionY: imgObj.positionY,
                  size: imgObj.size,
                  alignment: imgObj.alignment,
                  verticalAlignment: imgObj.verticalAlignment,
                });
                const hasCustomPresentation =
                  !isDefaultGalleryImagePresentation(presentation);
                return {
                  id: `gallery-item-${idx}-${Date.now().toString(36)}`,
                  assetId: typeof imgObj.assetId === "string" ? imgObj.assetId : "",
                  src: typeof imgObj.url === "string" ? imgObj.url : (typeof imgObj.src === "string" ? imgObj.src : ""),
                  alt: typeof imgObj.alt === "string" ? imgObj.alt : "",
                  caption: typeof imgObj.caption === "string" ? imgObj.caption : "",
                  ...(hasCustomPresentation
                    ? {
                        fit: presentation.fit,
                        positionX: presentation.positionX,
                        positionY: presentation.positionY,
                      }
                    : {}),
                  status: "completed",
                };
              })
            : [];

          const itemsHtml = imagesList
            .map((img) => {
              const presentation = resolveGalleryImagePresentation(img);
              return (
                `<figure class="editorial-gallery__item" data-asset-id="${escapeHtml(img.assetId)}" data-fit="${presentation.fit}" data-position-x="${presentation.positionX}" data-position-y="${presentation.positionY}">` +
                `<img src="${escapeHtml(img.src)}" alt="${escapeHtml(img.alt)}" data-asset-id="${escapeHtml(img.assetId)}" style="object-fit: ${presentation.fit}; object-position: ${presentation.positionX}% ${presentation.positionY}%;" />` +
                (img.caption ? `<figcaption>${escapeHtml(img.caption)}</figcaption>` : "") +
                `</figure>`
              );
            })
            .join("");

          htmlChunks.push(
            `<div class="editorial-gallery editorial-gallery--${layout} editorial-gallery--cols-${colNum} editorial-gallery--gap-${gap}" ` +
              `data-node="editorialGallery" data-layout="${layout}" data-columns="${colNum}"` +
              (layout === "mosaic" ? ` data-mosaic-variant="${mosaicVariant}"` : "") +
              ` data-gap="${gap}" ` +
              `data-images="${escapeHtml(JSON.stringify(imagesList))}">` +
              `<div class="editorial-gallery__items">${itemsHtml}</div>` +
            `</div>`,
          );
          break;
        }

        default:
          break;
      }
    }

    const compiledHtml = htmlChunks.join("\n");
    return {
      initialContent: compiledHtml || "",
      isStructured: true,
    };
  }

  // 3. Noticia histórica legacy sin structuredContent (solo `content` con HTML o texto)
  if (typeof news.content === "string" && news.content.trim()) {
    return {
      initialContent: news.content,
      isStructured: false,
    };
  }

  return { initialContent: "", isStructured: false };
}

/**
 * Convierte el estado documental de DocumentEditor (AST canónico + HTML) a la estructura
 * compatible requerida por el backend de Gestión360 (`structuredContent` con bloques normalizados,
 * `contentSchemaVersion = 1` y texto derivado).
 */
export function documentEditorToNewsPayload(params: {
  json: DocumentJSON;
  html: string;
}): NewsStructuredPayloadResult {
  const { json, html } = params;
  const blocks: StructuredBlock[] = [];
  const assetIdsSet = new Set<string>();
  let derivedPlainText = "";

  const docNodes = Array.isArray(json?.doc?.content) ? json.doc.content : [];
  let pendingRichTextNodes: unknown[] = [];

  const flushPendingRichText = () => {
    if (pendingRichTextNodes.length === 0) return;
    const richTextHtml = serializeNodesToHtml(pendingRichTextNodes).trim();
    if (richTextHtml) {
      blocks.push({
        type: "RichText",
        props: {
          id: generateBlockId("richtext"),
          text: richTextHtml,
        },
      });
      for (const n of pendingRichTextNodes) {
        const text = extractPlainTextFromNode(n).trim();
        if (text) {
          derivedPlainText += `${text}\n\n`;
        }
      }
    }
    pendingRichTextNodes = [];
  };

  for (const rawNode of docNodes) {
    if (!rawNode || typeof rawNode !== "object") continue;
    const node = rawNode as {
      type?: string;
      attrs?: Record<string, unknown>;
      content?: unknown[];
    };

    switch (node.type) {
      case "heading": {
        flushPendingRichText();
        const text = extractPlainTextFromNode(node).trim();
        const levelNum = node.attrs?.level || 2;
        const level = `h${levelNum}`;
        blocks.push({
          type: "Heading",
          props: {
            id: generateBlockId("heading"),
            text,
            level,
          },
        });
        derivedPlainText += `${text}\n\n`;
        break;
      }

      case "documentImage": {
        flushPendingRichText();
        const assetId = typeof node.attrs?.assetId === "string" ? node.attrs.assetId.trim() : "";
        const url = typeof node.attrs?.src === "string" ? node.attrs.src.trim() : "";
        const displaySrc = typeof node.attrs?.displaySrc === "string" ? node.attrs.displaySrc : null;
        const uploadId = typeof node.attrs?.uploadId === "string" ? node.attrs.uploadId : null;

        // Omitir imágenes no resueltas (transitorias, con error o sin assetId persistente)
        // para impedir que se envíen bloques Image con assetId vacío al backend
        if (
          !assetId ||
          !url ||
          url.startsWith("blob:") ||
          url.startsWith("data:") ||
          displaySrc ||
          uploadId
        ) {
          break;
        }

        const alt = typeof node.attrs?.alt === "string" ? node.attrs.alt : "";
        const caption = typeof node.attrs?.caption === "string" ? node.attrs.caption : undefined;
        const layout = typeof node.attrs?.layout === "string" ? node.attrs.layout : "block-center";
        const textWrap = normalizeDocumentImageTextWrap(node.attrs?.textWrap);
        const isFullWidth = layout === "full-width";
        const alignment = mapLayoutToPuckAlignment(layout);
        const radius = normalizeDocumentImageRadius(node.attrs?.radius);
        const verticalAlignment = serializeImagePresentationToVerticalAlignment({
          isFullWidth,
          textWrap,
          fit: node.attrs?.fit,
          positionX: node.attrs?.positionX,
          positionY: node.attrs?.positionY,
          frameRatio: node.attrs?.frameRatio,
        });

        const width = node.attrs?.width;
        const size = isFullWidth
          ? "100%"
          : width
            ? typeof width === "number"
              ? `${width}px`
              : String(width)
            : undefined;

        assetIdsSet.add(assetId);

        blocks.push({
          type: "Image",
          props: {
            id: generateBlockId("image"),
            assetId,
            url,
            alt,
            caption,
            alignment,
            ...(verticalAlignment ? { verticalAlignment } : {}),
            ...(radius ? { radius } : {}),
            layout,
            ...(size ? { size } : {}),
          },
        });

        if (caption) {
          derivedPlainText += `${caption}\n\n`;
        } else if (alt) {
          derivedPlainText += `[Imagen: ${alt}]\n\n`;
        }
        break;
      }

      case "blockquote": {
        flushPendingRichText();
        // Preservar la separación de párrafos múltiples con \n\n en el texto plano
        let quoteText = "";
        if (Array.isArray(node.content) && node.content.length > 0) {
          const pTexts = node.content
            .map((c) => extractPlainTextFromNode(c).trim())
            .filter(Boolean);
          quoteText = pTexts.join("\n\n");
        } else {
          quoteText = extractPlainTextFromNode(node).trim();
        }
        const author =
          typeof node.attrs?.author === "string" && node.attrs.author.trim()
            ? node.attrs.author.trim()
            : undefined;

        blocks.push({
          type: "Quote",
          props: {
            id: generateBlockId("quote"),
            quote: quoteText,
            ...(author ? { author } : {}),
          },
        });
        derivedPlainText += `"${quoteText}"\n`;
        if (author) {
          derivedPlainText += `- ${author}\n`;
        }
        derivedPlainText += "\n";
        break;
      }

      case "horizontalRule": {
        flushPendingRichText();
        blocks.push({
          type: "Divider",
          props: {
            id: generateBlockId("divider"),
          },
        });
        break;
      }

      case "editorialColumns": {
        flushPendingRichText();

        // 1. Añadir el texto plano derivado de todas las columnas al índice de búsqueda
        const colText = extractPlainTextFromNode(node).trim();
        if (colText) {
          derivedPlainText += `${colText}\n\n`;
        }

        // 2. Trazabilidad crítica de imágenes: registrar cualquier assetId dentro de cualquier columna
        const collectAssetIds = (n: unknown) => {
          if (!n || typeof n !== "object") return;
          const obj = n as {
            type?: string;
            attrs?: Record<string, unknown>;
            content?: unknown[];
          };
          if (
            obj.type === "documentImage" &&
            typeof obj.attrs?.assetId === "string" &&
            obj.attrs.assetId.trim()
          ) {
            assetIdsSet.add(obj.attrs.assetId.trim());
          }
          if (Array.isArray(obj.content)) {
            for (const child of obj.content) collectAssetIds(child);
          }
        };
        collectAssetIds(node);

        // 3. Evaluar si corresponde serializar como TextImage / ImageText para validación nativa de backend
        const colChildren = Array.isArray(node.content) ? node.content : [];
        const isTwoCols =
          node.attrs?.columns === 2 || colChildren.length === 2;
        let handledAsPuckBlock = false;

        if (isTwoCols && colChildren.length === 2) {
          const col0 = colChildren[0] as { content?: unknown[] };
          const col1 = colChildren[1] as { content?: unknown[] };
          const col0Nodes = Array.isArray(col0?.content) ? col0.content : [];
          const col1Nodes = Array.isArray(col1?.content) ? col1.content : [];

          const isSingleImage = (nodes: unknown[]) =>
            nodes.length === 1 &&
            (nodes[0] as { type?: string })?.type === "documentImage";

          const ratio = (node.attrs?.ratio as string) || "50-50";
          const layout = ratio === "60-40" ? "60-40" : "50-50";

          // Caso: Imagen en Columna 0, Texto en Columna 1 -> ImageText
          if (isSingleImage(col0Nodes) && !isSingleImage(col1Nodes)) {
            const imgNode = col0Nodes[0] as {
              attrs?: Record<string, unknown>;
            };
            const assetId =
              typeof imgNode.attrs?.assetId === "string"
                ? imgNode.attrs.assetId.trim()
                : "";
            const url =
              typeof imgNode.attrs?.src === "string"
                ? imgNode.attrs.src.trim()
                : "";

            if (assetId && url) {
              const imgWidth = imgNode.attrs?.width;
              const imageSize = imgWidth
                ? typeof imgWidth === "number"
                  ? `${imgWidth}px`
                  : String(imgWidth)
                : undefined;
              const imageRadius = normalizeDocumentImageRadius(imgNode.attrs?.radius);
              const imageVerticalAlignment = serializeImagePresentationToVerticalAlignment({
                fit: imgNode.attrs?.fit,
                positionX: imgNode.attrs?.positionX,
                positionY: imgNode.attrs?.positionY,
                frameRatio: imgNode.attrs?.frameRatio,
              });

              blocks.push({
                type: "ImageText",
                props: {
                  id: generateBlockId("imagetext"),
                  assetId,
                  url,
                  alt:
                    typeof imgNode.attrs?.alt === "string"
                      ? imgNode.attrs.alt
                      : "",
                  caption:
                    typeof imgNode.attrs?.caption === "string"
                      ? imgNode.attrs.caption
                      : undefined,
                  layout,
                  ...(imageSize ? { imageSize } : {}),
                  ...(imageRadius ? { imageRadius } : {}),
                  ...(imageVerticalAlignment ? { imageVerticalAlignment } : {}),
                  text: serializeNodesToHtml(col1Nodes),
                },
              });
              handledAsPuckBlock = true;
            }
          }
          // Caso: Texto en Columna 0, Imagen en Columna 1 -> TextImage
          else if (!isSingleImage(col0Nodes) && isSingleImage(col1Nodes)) {
            const imgNode = col1Nodes[0] as {
              attrs?: Record<string, unknown>;
            };
            const assetId =
              typeof imgNode.attrs?.assetId === "string"
                ? imgNode.attrs.assetId.trim()
                : "";
            const url =
              typeof imgNode.attrs?.src === "string"
                ? imgNode.attrs.src.trim()
                : "";

            if (assetId && url) {
              const imgWidth = imgNode.attrs?.width;
              const imageSize = imgWidth
                ? typeof imgWidth === "number"
                  ? `${imgWidth}px`
                  : String(imgWidth)
                : undefined;
              const imageRadius = normalizeDocumentImageRadius(imgNode.attrs?.radius);
              const imageVerticalAlignment = serializeImagePresentationToVerticalAlignment({
                fit: imgNode.attrs?.fit,
                positionX: imgNode.attrs?.positionX,
                positionY: imgNode.attrs?.positionY,
                frameRatio: imgNode.attrs?.frameRatio,
              });

              blocks.push({
                type: "TextImage",
                props: {
                  id: generateBlockId("textimage"),
                  assetId,
                  url,
                  alt:
                    typeof imgNode.attrs?.alt === "string"
                      ? imgNode.attrs.alt
                      : "",
                  caption:
                    typeof imgNode.attrs?.caption === "string"
                      ? imgNode.attrs.caption
                      : undefined,
                  layout,
                  ...(imageSize ? { imageSize } : {}),
                  ...(imageRadius ? { imageRadius } : {}),
                  ...(imageVerticalAlignment ? { imageVerticalAlignment } : {}),
                  text: serializeNodesToHtml(col0Nodes),
                },
              });
              handledAsPuckBlock = true;
            }
          }
        }

        // 4. Si no es un bloque ImageText / TextImage (ej. texto + texto, 3 columnas, etc.),
        // serializar como estructura de grilla semántica dentro de RichText.
        // FALLBACK DEFENSIVO (Fase 4.2.1):
        // Si la composición contenía imágenes que no calificaron como ImageText/TextImage
        // (por ejemplo, 3 columnas con imagen o columnas con múltiples imágenes),
        // extraer las imágenes como bloques Puck Image independientes ANTES o DESPUÉS de la grilla
        // para garantizar que sus assetIds y datos sobrevivan a la sanitización estricta del backend.
        if (!handledAsPuckBlock) {
          const extractedImages: Array<{
            assetId: string;
            url: string;
            alt: string;
            caption?: string;
          }> = [];

          // Función recursiva para recolectar y remover documentImage de la grilla
          const collectAndFilterImages = (n: unknown): unknown => {
            if (!n || typeof n !== "object") return n;
            const obj = n as {
              type?: string;
              attrs?: Record<string, unknown>;
              content?: unknown[];
            };
            if (obj.type === "documentImage") {
              const assetId = typeof obj.attrs?.assetId === "string" ? obj.attrs.assetId.trim() : "";
              const url = typeof obj.attrs?.src === "string" ? obj.attrs.src.trim() : "";
              if (assetId || url) {
                extractedImages.push({
                  assetId,
                  url,
                  alt: typeof obj.attrs?.alt === "string" ? obj.attrs.alt : "",
                  caption: typeof obj.attrs?.caption === "string" ? obj.attrs.caption : undefined,
                });
              }
              // Omitir el nodo de imagen dentro del HTML de la columna para evitar
              // que el sanitizador del backend destruya el tag o rompa la estructura
              return null;
            }
            if (Array.isArray(obj.content)) {
              return {
                ...obj,
                content: obj.content.map(collectAndFilterImages).filter(Boolean),
              };
            }
            return obj;
          };

          // Comprobar si existen imágenes anidadas
          const hasAnyImage = (n: unknown): boolean => {
            if (!n || typeof n !== "object") return false;
            const obj = n as { type?: string; content?: unknown[] };
            if (obj.type === "documentImage") return true;
            return Array.isArray(obj.content) ? obj.content.some(hasAnyImage) : false;
          };

          let nodeToSerialize = node;
          if (hasAnyImage(node)) {
            nodeToSerialize = collectAndFilterImages(node) as typeof node;
          }

          const gridHtml = serializeNodesToHtml([nodeToSerialize]);
          blocks.push({
            type: "RichText",
            props: {
              id: generateBlockId("richtext"),
              text: gridHtml,
            },
          });

          // Fallback defensivo: agregar cada imagen como bloque Puck Image autónomo
          for (const img of extractedImages) {
            blocks.push({
              type: "Image",
              props: {
                id: generateBlockId("image"),
                assetId: img.assetId,
                url: img.url,
                alt: img.alt,
                caption: img.caption,
                layout: "block-center",
              },
            });
          }
        }
        break;
      }

      case "editorialGallery": {
        flushPendingRichText();
        const rawImages = Array.isArray(node.attrs?.images)
          ? (node.attrs.images as Array<Record<string, unknown>>)
          : [];
        const validImages = rawImages.filter(
          (img) =>
            img &&
            typeof img === "object" &&
            typeof img.assetId === "string" &&
            img.assetId.trim() &&
            typeof img.src === "string" &&
            img.src &&
            !img.src.startsWith("blob:") &&
            !img.src.startsWith("data:"),
        );

        // Si no cuenta con imágenes válidas persistibles, se omite para evitar bloques vacíos
        if (validImages.length === 0) {
          break;
        }

        // Validación estricta del límite máximo (Fase 4.3.1):
        // El adaptador no debe ocultar silenciosamente un exceso de imágenes truncando el contenido a 20.
        // Si recibe una galería inválida con más de 20 imágenes, reporta el error explícitamente.
        if (validImages.length > MAX_EDITORIAL_GALLERY_IMAGES) {
          throw new Error(
            `Galería editorial inválida: contiene ${validImages.length} imágenes, superando el límite máximo permitido de ${MAX_EDITORIAL_GALLERY_IMAGES} imágenes por galería.`,
          );
        }

        const layout = (node.attrs?.layout as string) || "grid";
        const colsNum = node.attrs?.columns === 4 ? 4 : (node.attrs?.columns === 3 ? 3 : 2);
        const mosaicVariant = resolveMosaicVariant(node.attrs?.mosaicVariant);
        const gap = (node.attrs?.gap as string) || "medium";

        // Registrar todos los assetIds para la vinculación en backend
        for (const img of validImages) {
          const assetId = (img.assetId as string).trim();
          assetIdsSet.add(assetId);
          if (typeof img.caption === "string" && img.caption.trim()) {
            derivedPlainText += `${img.caption.trim()}\n\n`;
          } else if (typeof img.alt === "string" && img.alt.trim()) {
            derivedPlainText += `[Imagen de galería: ${img.alt.trim()}]\n\n`;
          }
        }

        // Determinar columns para el bloque Puck / backend (persiste variante de mosaico en columns)
        const backendColumns =
          layout === "grid"
            ? colsNum
            : layout === "mosaic"
              ? serializeMosaicColumns(mosaicVariant)
              : layout;

        blocks.push({
          type: "Gallery",
          props: {
            id: generateBlockId("gallery"),
            columns: backendColumns,
            layout,
            ...(layout === "mosaic" ? { mosaicVariant } : {}),
            gap,
            images: validImages.map((img) => {
              const puckPresentation = serializePresentationToPuckFields({
                fit: img.fit,
                positionX: img.positionX,
                positionY: img.positionY,
                size: img.size,
                alignment: img.alignment,
                verticalAlignment: img.verticalAlignment,
              });
              return {
                assetId: img.assetId as string,
                url: img.src as string,
                alt: typeof img.alt === "string" ? img.alt : "",
                caption: typeof img.caption === "string" && img.caption ? img.caption : undefined,
                ...puckPresentation,
              };
            }),
          },
        });
        break;
      }

      case "editorialVideo": {
        flushPendingRichText();
        const resolved = resolveEditorialVideoFromAttrs({
          provider: node.attrs?.provider,
          videoId: node.attrs?.videoId,
          url: node.attrs?.url,
          aspectRatio: node.attrs?.aspectRatio,
        });
        if (!resolved) {
          break;
        }
        const caption = sanitizeEditorialVideoCaption(node.attrs?.caption);
        const videoHtml = serializeEditorialVideoToHtml({
          provider: resolved.provider,
          videoId: resolved.videoId,
          url: resolved.canonicalUrl,
          caption,
          aspectRatio: resolved.aspectRatio,
        });
        if (videoHtml) {
          blocks.push({
            type: "RichText",
            props: {
              id: generateBlockId("video"),
              text: videoHtml,
            },
          });
          if (caption) {
            derivedPlainText += `${caption}\n\n`;
          } else {
            derivedPlainText += `Ver video en ${resolved.providerLabel} (${resolved.canonicalUrl})\n\n`;
          }
        }
        break;
      }

      default: {
        // Párrafos, listas ordenadas, desordenadas u otros bloques textuales
        pendingRichTextNodes.push(node);
        break;
      }
    }
  }

  // Vaciar cualquier nodo textual restante
  flushPendingRichText();

  // Si por alguna razón no se generó ningún bloque (ej. documento vacío),
  // dejamos un bloque RichText vacío con ID para cumplir con el esquema.
  if (blocks.length === 0) {
    blocks.push({
      type: "RichText",
      props: {
        id: generateBlockId("richtext"),
        text: "",
      },
    });
  }

  const structuredContent: NormalizedStructuredContent = {
    root: {
      props: {
        documentJSON: json,
        serializedHtml: html,
      },
    },
    content: blocks,
    zones: {},
  };

  return {
    structuredContent,
    contentSchemaVersion: 1,
    derivedPlainText: derivedPlainText.trim(),
    assetIds: Array.from(assetIdsSet),
  };
}
