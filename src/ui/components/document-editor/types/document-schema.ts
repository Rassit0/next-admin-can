/**
 * Esquema documental canónico de Gestión360 (DocumentJSON).
 *
 * Fase 1 — Núcleo Mínimo Reutilizable:
 * - Uniones discriminadas estrictas por `type`.
 * - Atributos tipados específicamente por cada tipo de nodo y marca.
 * - Sin comodines genéricos `Record<string, unknown>`.
 * - Declaración versionada: `schemaVersion: 1`, `schemaType: "gestion360/document"`.
 *
 * Fase 2 — Herramientas tipográficas y formato avanzado (line-height, espaciado, sangrías).
 *
 * Fase 3A — Modelo documental y nodo de imagen (DocumentImageNode).
 * Separación estricta entre referencias persistentes canónicas y referencias temporales de display.
 */

export type TextAlignment = "left" | "center" | "right" | "justify";

export type DocumentImageLayout =
  | "float-left"
  | "float-right"
  | "block-center"
  | "full-width";

export const DOCUMENT_IMAGE_LAYOUTS: readonly DocumentImageLayout[] = [
  "float-left",
  "float-right",
  "block-center",
  "full-width",
] as const;

export type DocumentImageRadius = "0px" | "8px" | "16px" | "24px";

export const DOCUMENT_IMAGE_RADII: readonly DocumentImageRadius[] = [
  "0px",
  "8px",
  "16px",
  "24px",
] as const;

export type DocumentImageFrameRatio = "auto" | "16/9" | "4/3" | "1/1" | "3/4";

export const DOCUMENT_IMAGE_FRAME_RATIOS: readonly DocumentImageFrameRatio[] = [
  "auto",
  "16/9",
  "4/3",
  "1/1",
  "3/4",
] as const;

/**
 * Fase 5.4: Comportamiento independiente del flujo textual respecto a la imagen.
 * - `"wrap"`: Rodear imagen (default histórico: las imágenes a izq/der permiten texto lateral).
 * - `"below"`: Debajo de imagen (la imagen conserva su alineación izq/centro/der, pero el texto siguiente comienza debajo).
 */
export type DocumentImageTextWrap = "wrap" | "below";

export const DOCUMENT_IMAGE_TEXT_WRAPS: readonly DocumentImageTextWrap[] = [
  "wrap",
  "below",
] as const;

// ============================================================================
// 1. MARCAS DISCRIMINADAS
// ============================================================================

export interface BoldMark {
  type: "bold";
}

export interface ItalicMark {
  type: "italic";
}

export interface UnderlineMark {
  type: "underline";
}

export interface StrikeMark {
  type: "strike";
}

export interface TextColorMark {
  type: "textColor";
  attrs: {
    color: string;
  };
}

export interface TextHighlightMark {
  type: "textHighlight";
  attrs: {
    color: string;
  };
}

/**
 * Fase B: Marca documental de enlace hipertexto.
 */
export interface LinkMark {
  type: "link";
  attrs: {
    href: string;
    target?: string | null;
    rel?: string | null;
  };
}

export type DocumentMark =
  | BoldMark
  | ItalicMark
  | UnderlineMark
  | StrikeMark
  | TextColorMark
  | TextHighlightMark
  | LinkMark;

// ============================================================================
// 2. NODOS INLINE
// ============================================================================

export interface TextNode {
  type: "text";
  text: string;
  marks?: DocumentMark[];
}

export type InlineNode = TextNode;

// ============================================================================
// 3. NODOS DE BLOQUE DISCRIMINADOS
// ============================================================================

export interface ParagraphNode {
  type: "paragraph";
  attrs?: {
    textAlign?: TextAlignment;
    lineHeight?: string | null;
    marginTop?: string | null;
    marginBottom?: string | null;
    spaceBefore?: string | null;
    spaceAfter?: string | null;
    indentLeft?: number | null;
    indentRight?: number | null;
    firstLineIndent?: string | null;
  };
  content?: InlineNode[];
}

export interface HeadingNode {
  type: "heading";
  attrs: {
    level: 1 | 2 | 3 | 4 | 5 | 6;
    textAlign?: TextAlignment;
    lineHeight?: string | null;
    marginTop?: string | null;
    marginBottom?: string | null;
    spaceBefore?: string | null;
    spaceAfter?: string | null;
    indentLeft?: number | null;
    indentRight?: number | null;
  };
  content?: InlineNode[];
}

export interface ListItemNode {
  type: "listItem";
  content: Array<
    | ParagraphNode
    | BulletListNode
    | OrderedListNode
    | DocumentImageNode
  >;
}

export interface BulletListNode {
  type: "bulletList";
  content: ListItemNode[];
}

export interface OrderedListNode {
  type: "orderedList";
  attrs?: {
    start?: number;
  };
  content: ListItemNode[];
}

/**
 * Fase 3A: Atributos canónicos de imagen documental.
 * `src` debe contener siempre una URL persistente válida (HTTP/HTTPS o ruta autorizada).
 * `displaySrc` es opcional y se utiliza únicamente para vistas previas temporales en el DOM,
 * sin ser persistida en `DocumentJSON`.
 */
export interface DocumentImageAttrs {
  src: string;
  displaySrc?: string | null;
  assetId?: string | null;
  alt?: string | null;
  caption?: string | null;
  width?: string | number | null;
  height?: string | number | null;
  layout?: DocumentImageLayout;
  textWrap?: DocumentImageTextWrap;
  radius?: DocumentImageRadius | string | null;
  fit?: EditorialGalleryImageFit;
  positionX?: number;
  positionY?: number;
  frameRatio?: DocumentImageFrameRatio;
  uploadId?: string | null;
}

/**
 * Fase 3A: Nodo documental atómico de imagen.
 */
export interface DocumentImageNode {
  type: "documentImage";
  attrs: DocumentImageAttrs;
}

/**
 * Fase B: Nodo documental de cita en bloque (blockquote).
 */
export interface BlockquoteNode {
  type: "blockquote";
  attrs?: {
    author?: string | null;
  };
  content?: Array<
    | ParagraphNode
    | BulletListNode
    | OrderedListNode
    | DocumentImageNode
    | HorizontalRuleNode
  >;
}

/**
 * Fase B: Nodo documental atómico de separador horizontal (horizontalRule).
 */
export interface HorizontalRuleNode {
  type: "horizontalRule";
}

// ============================================================================
// 3.1. COMPOSICIÓN EDITORIAL DE COLUMNAS (FASE 4.2)
// ============================================================================

export type EditorialColumnsRatio =
  | "50-50"
  | "60-40"
  | "40-60"
  | "33-33-33";

export const EDITORIAL_COLUMNS_RATIOS: readonly EditorialColumnsRatio[] = [
  "50-50",
  "60-40",
  "40-60",
  "33-33-33",
] as const;

export type EditorialColumnsGap = "compact" | "medium" | "wide";

export const EDITORIAL_COLUMNS_GAPS: readonly EditorialColumnsGap[] = [
  "compact",
  "medium",
  "wide",
] as const;

export interface EditorialColumnsAttrs {
  columns: 2 | 3;
  ratio: EditorialColumnsRatio;
  gap: EditorialColumnsGap;
}

export interface EditorialColumnNode {
  type: "editorialColumn";
  content: BlockNode[];
}

export interface EditorialColumnsNode {
  type: "editorialColumns";
  attrs: EditorialColumnsAttrs;
  content: EditorialColumnNode[];
}

// ============================================================================
// 3.2. GALERÍAS EDITORIALES NATIVAS (FASE 4.3)
// ============================================================================

export type EditorialGalleryLayout = "grid" | "mosaic" | "strip";

export const EDITORIAL_GALLERY_LAYOUTS: readonly EditorialGalleryLayout[] = [
  "grid",
  "mosaic",
  "strip",
] as const;

export type EditorialGalleryMosaicVariant =
  | "featured-left"
  | "featured-right"
  | "featured-top"
  | "editorial-bento";

export const EDITORIAL_GALLERY_MOSAIC_VARIANTS: readonly EditorialGalleryMosaicVariant[] =
  [
    "featured-left",
    "featured-right",
    "featured-top",
    "editorial-bento",
  ] as const;

export type EditorialGalleryGap = "compact" | "medium" | "wide";

export const EDITORIAL_GALLERY_GAPS: readonly EditorialGalleryGap[] = [
  "compact",
  "medium",
  "wide",
] as const;

export type EditorialGalleryColumns = 2 | 3 | 4;

export const EDITORIAL_GALLERY_COLUMNS: readonly EditorialGalleryColumns[] = [
  2,
  3,
  4,
] as const;

/**
 * Límite máximo canónico de imágenes admitidas en una única galería editorial
 * conforme al contrato vigente del backend (NestJS / structured-content.validator.ts).
 */
export const MAX_EDITORIAL_GALLERY_IMAGES = 20;

export type EditorialGalleryImageFit = "cover" | "contain";

export const EDITORIAL_GALLERY_IMAGE_FITS: readonly EditorialGalleryImageFit[] = [
  "cover",
  "contain",
] as const;

export type EditorialGalleryFocalPreset =
  | "center"
  | "top"
  | "bottom"
  | "left"
  | "right";

export interface EditorialGalleryImagePresentation {
  fit: EditorialGalleryImageFit;
  positionX: number;
  positionY: number;
}

export interface EditorialGalleryItem {
  id: string;
  assetId?: string | null;
  src: string;
  displaySrc?: string | null;
  alt?: string | null;
  caption?: string | null;
  fit?: EditorialGalleryImageFit;
  positionX?: number;
  positionY?: number;
  naturalWidth?: number | null;
  naturalHeight?: number | null;
  uploadId?: string | null;
  status?: "pending" | "uploading" | "completed" | "error";
  error?: string | null;
}

export interface EditorialGalleryAttrs {
  galleryId?: string;
  layout: EditorialGalleryLayout;
  columns: EditorialGalleryColumns;
  mosaicVariant?: EditorialGalleryMosaicVariant;
  gap: EditorialGalleryGap;
  images: EditorialGalleryItem[];
}

export interface EditorialGalleryNode {
  type: "editorialGallery";
  attrs: EditorialGalleryAttrs;
}

export type EditorialVideoProvider = "youtube";

export const EDITORIAL_VIDEO_PROVIDERS: readonly EditorialVideoProvider[] = [
  "youtube",
] as const;

export type EditorialVideoAspectRatio = "16/9";

export const EDITORIAL_VIDEO_ASPECT_RATIOS: readonly EditorialVideoAspectRatio[] = [
  "16/9",
] as const;

export interface EditorialVideoAttrs {
  provider: EditorialVideoProvider;
  videoId: string;
  url: string;
  caption?: string | null;
  aspectRatio?: EditorialVideoAspectRatio;
}

export interface EditorialVideoNode {
  type: "editorialVideo";
  attrs: EditorialVideoAttrs;
}

export type BlockNode =
  | ParagraphNode
  | HeadingNode
  | BulletListNode
  | OrderedListNode
  | DocumentImageNode
  | BlockquoteNode
  | HorizontalRuleNode
  | EditorialColumnsNode
  | EditorialColumnNode
  | EditorialGalleryNode
  | EditorialVideoNode;

// ============================================================================
// 4. ESTRUCTURA CANÓNICA DEL DOCUMENTO
// ============================================================================

export interface DocumentRootNode {
  type: "doc";
  content: BlockNode[];
}

export interface DocumentJSON {
  schemaVersion: 1;
  schemaType: "gestion360/document";
  createdAt?: string;
  updatedAt?: string;
  doc: DocumentRootNode;
}

// ============================================================================
// 5. VALIDACIÓN DE URLs Y SEGURIDAD
// ============================================================================

/**
 * Validador estricto para fuentes de imagen que pueden persistir en el modelo canónico (DocumentJSON).
 *
 * Rechaza terminantemente:
 * - Esquemas temporales (blob:).
 * - Data URLs de cualquier tipo (data:image/*, data:image/svg+xml, etc.).
 * - Protocolos ejecutables o peligrosos (javascript:, vbscript:, etc.).
 * - Protocolos no web (file:, ftp:, etc.).
 * - Cadenas vacías, espacios en blanco y valores no string o malformados.
 *
 * Acepta exclusivamente:
 * - URLs absolutas HTTP y HTTPS seguras (http://, https://).
 * - Rutas relativas persistentes autorizadas en la aplicación (ej. /uploads/..., ./assets/..., assets/...).
 */
export function isValidPersistentImageSrc(src: unknown): boolean {
  if (typeof src !== "string") return false;
  const trimmed = src.trim();
  if (!trimmed) return false;

  const lower = trimmed.toLowerCase();

  // 1. Rechazo explícito de esquemas temporales y no persistibles
  if (lower.startsWith("blob:") || lower.startsWith("data:")) {
    return false;
  }

  // 2. Rechazo explícito de esquemas ejecutables o peligrosos
  if (
    lower.startsWith("javascript:") ||
    lower.startsWith("vbscript:") ||
    lower.startsWith("file:") ||
    lower.startsWith("ftp:")
  ) {
    return false;
  }

  // 3. URLs absolutas HTTP / HTTPS
  if (lower.startsWith("https://") || lower.startsWith("http://")) {
    try {
      const url = new URL(trimmed);
      return url.protocol === "https:" || url.protocol === "http:";
    } catch {
      return false;
    }
  }

  // 4. Rutas relativas persistentes autorizadas
  // Deben comenzar con '/' (ej. '/uploads/...'), './', '../' o ser relativas directas sin protocolo (sin ':')
  if (
    lower.startsWith("/") ||
    lower.startsWith("./") ||
    lower.startsWith("../") ||
    !lower.includes(":")
  ) {
    return true;
  }

  return false;
}

/**
 * Validador de referencias de imagen para visualización y vista previa en el lienzo (DOM).
 * Admite referencias persistentes Y referencias temporales legítimas durante edición (blob:, data:image/*),
 * pero rechaza categóricamente esquemas peligrosos como javascript:, vbscript: o data:text/html.
 */
export function isValidDisplayImageSrc(src: unknown): boolean {
  if (typeof src !== "string") return false;
  const trimmed = src.trim();
  if (!trimmed) return false;

  const lower = trimmed.toLowerCase();

  // Bloqueo explícito de esquemas ejecutables o peligrosos
  if (
    lower.startsWith("javascript:") ||
    lower.startsWith("vbscript:") ||
    lower.startsWith("data:text/html") ||
    lower.startsWith("data:text/javascript") ||
    lower.startsWith("data:application/") ||
    lower.startsWith("file:") ||
    lower.startsWith("ftp:")
  ) {
    return false;
  }

  // Si es persistente válida, es válida para display
  if (isValidPersistentImageSrc(trimmed)) {
    return true;
  }

  // Admite temporalmente blob: o data:image/* únicamente para renderizado visual transitorio
  if (lower.startsWith("blob:") || lower.startsWith("data:image/")) {
    return true;
  }

  return false;
}

/**
 * Alias de compatibilidad para validación de display.
 */
export const isValidImageSrc = isValidDisplayImageSrc;

/**
 * Fase B: Validador estricto de seguridad para URLs de enlaces editoriales.
 *
 * Admite:
 * - https:// y http://
 * - mailto:
 * - tel:
 * - Rutas relativas autorizadas (/, ./, ../) y anclas (#)
 * - Nombres de dominio sin protocolo que serán normalizados con https://
 *
 * Rechaza terminantemente:
 * - Protocolos ejecutables o no seguros: javascript:, vbscript:, data:, file:, ftp:, etc.
 * - Caracteres de control, variantes ofuscadas y URLs malformadas.
 */
export function isValidLinkHref(href: unknown): boolean {
  if (typeof href !== "string") return false;

  // 0. Quitar caracteres de control ASCII (0-31, 127) y caracteres de ancho cero / separadores invisibles
  const stripped = href.replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200D\uFEFF]/g, "").trim();
  if (!stripped) return false;

  // 1. Decodificar variantes porcentuales para detectar esquemas ofuscados (ej. javascript%3A o java%00script)
  let decoded = stripped;
  try {
    decoded = decodeURIComponent(stripped);
  } catch {
    // Si la URI contiene porcentajes malformados, continuar con stripped
  }

  const checkTargets = [stripped.toLowerCase(), decoded.toLowerCase()];

  for (const target of checkTargets) {
    const compact = target.replace(/\s+/g, "");
    if (
      compact.startsWith("javascript:") ||
      compact.startsWith("vbscript:") ||
      compact.startsWith("data:") ||
      compact.startsWith("file:") ||
      compact.startsWith("ftp:")
    ) {
      return false;
    }
  }

  const lower = stripped.toLowerCase();

  // 2. Rutas relativas y anclas seguras
  if (
    lower.startsWith("#") ||
    lower.startsWith("/") ||
    lower.startsWith("./") ||
    lower.startsWith("../")
  ) {
    return true;
  }

  // 3. URLs con protocolo estándar
  if (lower.startsWith("https://") || lower.startsWith("http://")) {
    try {
      const url = new URL(stripped);
      return url.protocol === "https:" || url.protocol === "http:";
    } catch {
      return false;
    }
  }

  if (lower.startsWith("mailto:") || lower.startsWith("tel:")) {
    return true;
  }

  // 4. Dominios sin protocolo que serán normalizados a https:// (ej. www.ejemplo.com o clubatleticonacional.com)
  if (!lower.includes(":") && (lower.includes(".") || lower.startsWith("localhost"))) {
    return true;
  }

  return false;
}

// ============================================================================
// 6. TYPE GUARDS Y VALIDADORES EN RUNTIME
// ============================================================================

const VALID_LAYOUT_SET = new Set<string>(DOCUMENT_IMAGE_LAYOUTS);

export interface DocumentImageExecutionNode {
  type: "documentImage";
  attrs: DocumentImageAttrs;
}

/**
 * Type guard estricto en runtime para nodo DocumentImageNode en el modelo canónico persistente.
 * Comprueba exhaustivamente:
 * - Estructura del nodo (`type === "documentImage"`).
 * - Existencia del contenedor de atributos `attrs`.
 * - `src` no vacío y estrictamente persistente (`isValidPersistentImageSrc`).
 * - Ausencia de identificador transitorio de carga (`uploadId` nulo o ausente).
 * - `assetId`, `alt` y `caption` opcionales con tipo string, null o undefined.
 * - `width` y `height` opcionales con valores válidos (números positivos o cadenas no vacías).
 * - `layout` opcional perteneciente al conjunto cerrado de layouts permitidos.
 */
export function isDocumentImageNode(node: unknown): node is DocumentImageNode {
  if (!node || typeof node !== "object") return false;
  const n = node as Partial<DocumentImageNode>;
  if (n.type !== "documentImage" || !n.attrs || typeof n.attrs !== "object") {
    return false;
  }

  const { src, assetId, alt, caption, width, height, layout, uploadId } = n.attrs;

  // 1. src obligatorio y estrictamente persistente
  if (!isValidPersistentImageSrc(src)) {
    return false;
  }

  // 2. Un nodo persistente canónico no puede poseer identificador transitorio de carga activo
  if (uploadId !== undefined && uploadId !== null && uploadId.trim() !== "") {
    return false;
  }

  // 3. assetId opcional (debe ser string, null o undefined)
  if (assetId !== undefined && assetId !== null && typeof assetId !== "string") {
    return false;
  }

  // 4. alt y caption opcionales (deben ser string, null o undefined)
  if (alt !== undefined && alt !== null && typeof alt !== "string") {
    return false;
  }
  if (caption !== undefined && caption !== null && typeof caption !== "string") {
    return false;
  }

  // 5. width y height opcionales (string, number, null o undefined)
  if (
    width !== undefined &&
    width !== null &&
    typeof width !== "string" &&
    typeof width !== "number"
  ) {
    return false;
  }
  if (typeof width === "number" && (isNaN(width) || width <= 0)) {
    return false;
  }
  if (typeof width === "string" && !width.trim()) {
    return false;
  }

  if (
    height !== undefined &&
    height !== null &&
    typeof height !== "string" &&
    typeof height !== "number"
  ) {
    return false;
  }
  if (typeof height === "number" && (isNaN(height) || height <= 0)) {
    return false;
  }
  if (typeof height === "string" && !height.trim()) {
    return false;
  }

  // 6. layout opcional, si existe debe pertenecer al conjunto cerrado
  if (layout !== undefined && layout !== null && !VALID_LAYOUT_SET.has(layout)) {
    return false;
  }

  return true;
}

/**
 * Type guard en runtime para nodo de imagen durante su ciclo de ejecución en el editor.
 * Admite nodos con previsualización temporal (`displaySrc` con blob: o data:image/*) y `uploadId`,
 * o nodos que ya cuentan con URL persistente.
 */
export function isDocumentImageExecutionNode(
  node: unknown,
): node is DocumentImageExecutionNode {
  if (!node || typeof node !== "object") return false;
  const n = node as Partial<DocumentImageExecutionNode>;
  if (n.type !== "documentImage" || !n.attrs || typeof n.attrs !== "object") {
    return false;
  }

  const { src, displaySrc, width, height, layout } = n.attrs;

  // Debe tener al menos una URL persistente válida o una URL de display temporal válida
  const hasValidPersistent = isValidPersistentImageSrc(src);
  const hasValidDisplay = isValidDisplayImageSrc(displaySrc);

  if (!hasValidPersistent && !hasValidDisplay) {
    return false;
  }

  // Dimensiones válidas si están presentes
  if (typeof width === "number" && (isNaN(width) || width <= 0)) return false;
  if (typeof height === "number" && (isNaN(height) || height <= 0)) return false;

  // Layout válido si está presente
  if (layout !== undefined && layout !== null && !VALID_LAYOUT_SET.has(layout)) {
    return false;
  }

  return true;
}

/**
 * Validador recursivo en profundidad (Tree Traversal).
 * Recorre exhaustivamente cualquier contenedor descendiente con array `content`
 * (párrafos, listas, listItems, contenedores anidados) y comprueba que TODOS
 * los nodos de tipo `documentImage` satisfagan estrictamente el contrato persistente.
 */
export function validateDocumentImagesRecursively(node: unknown): boolean {
  if (!node || typeof node !== "object") return true;
  const candidate = node as { type?: unknown };

  if (candidate.type === "documentImage") {
    if (!isDocumentImageNode(candidate)) {
      return false;
    }
    // Un bloque atómico de imagen no posee nodos hijos
    return true;
  }

  const contentArray = (node as { content?: unknown[] }).content;
  if (Array.isArray(contentArray)) {
    for (const child of contentArray) {
      if (!validateDocumentImagesRecursively(child)) {
        return false;
      }
    }
  }

  return true;
}

/**
 * Validador recursivo integral de árbol de nodos canónicos.
 * Verifica en profundidad:
 * 1. Todos los nodos `documentImage` satisfacen `isDocumentImageNode`.
 * 2. Todas las marcas `link` en nodos de texto poseen URLs seguras según `isValidLinkHref`.
 */
export function validateDocumentNodesRecursively(node: unknown): boolean {
  if (!node || typeof node !== "object") return true;
  const candidate = node as {
    type?: unknown;
    marks?: Array<{ type?: unknown; attrs?: { href?: unknown } }>;
    content?: unknown[];
  };

  // Validar nodos de imagen, galería y video editorial
  if (candidate.type === "documentImage") {
    return isDocumentImageNode(candidate);
  }
  if (candidate.type === "editorialGallery") {
    return isEditorialGalleryNode(candidate);
  }
  if (candidate.type === "editorialVideo") {
    return isEditorialVideoNode(candidate);
  }

  // Validar marcas de enlace en nodos (ej. text)
  if (Array.isArray(candidate.marks)) {
    for (const mark of candidate.marks) {
      if (mark && typeof mark === "object" && mark.type === "link") {
        if (!isValidLinkHref(mark.attrs?.href)) {
          return false;
        }
      }
    }
  }

  // Validar recursivamente hijos
  if (Array.isArray(candidate.content)) {
    for (const child of candidate.content) {
      if (!validateDocumentNodesRecursively(child)) {
        return false;
      }
    }
  }

  return true;
}

export function isDocumentJSON(val: unknown): val is DocumentJSON {
  if (!val || typeof val !== "object") return false;
  const candidate = val as Partial<DocumentJSON>;
  if (
    candidate.schemaVersion !== 1 ||
    candidate.schemaType !== "gestion360/document" ||
    !candidate.doc ||
    typeof candidate.doc !== "object" ||
    candidate.doc.type !== "doc" ||
    !Array.isArray(candidate.doc.content)
  ) {
    return false;
  }

  // Validación recursiva en profundidad de nodos (imágenes y enlaces) en toda la jerarquía documental
  return validateDocumentNodesRecursively(candidate.doc);
}

export function isHeadingNode(node: unknown): node is HeadingNode {
  if (!node || typeof node !== "object") return false;
  const n = node as Partial<HeadingNode>;
  if (n.type !== "heading" || !n.attrs) return false;
  const level = n.attrs.level;
  return typeof level === "number" && level >= 1 && level <= 6;
}

export function isParagraphNode(node: unknown): node is ParagraphNode {
  if (!node || typeof node !== "object") return false;
  return (node as Partial<ParagraphNode>).type === "paragraph";
}

export function isBulletListNode(node: unknown): node is BulletListNode {
  if (!node || typeof node !== "object") return false;
  const n = node as Partial<BulletListNode>;
  return n.type === "bulletList" && Array.isArray(n.content);
}

export function isOrderedListNode(node: unknown): node is OrderedListNode {
  if (!node || typeof node !== "object") return false;
  const n = node as Partial<OrderedListNode>;
  return n.type === "orderedList" && Array.isArray(n.content);
}

export function isBlockquoteNode(node: unknown): node is BlockquoteNode {
  if (!node || typeof node !== "object") return false;
  return (node as Partial<BlockquoteNode>).type === "blockquote";
}

export function isHorizontalRuleNode(node: unknown): node is HorizontalRuleNode {
  if (!node || typeof node !== "object") return false;
  return (node as Partial<HorizontalRuleNode>).type === "horizontalRule";
}

export function isEditorialColumnsNode(node: unknown): node is EditorialColumnsNode {
  if (!node || typeof node !== "object") return false;
  const n = node as Partial<EditorialColumnsNode>;
  return n.type === "editorialColumns" && Array.isArray(n.content);
}

export function isEditorialColumnNode(node: unknown): node is EditorialColumnNode {
  if (!node || typeof node !== "object") return false;
  const n = node as Partial<EditorialColumnNode>;
  return n.type === "editorialColumn" && Array.isArray(n.content);
}

export function isEditorialGalleryNode(node: unknown): node is EditorialGalleryNode {
  if (!node || typeof node !== "object") return false;
  const n = node as Partial<EditorialGalleryNode>;
  if (n.type !== "editorialGallery" || !n.attrs || typeof n.attrs !== "object") return false;
  const images = n.attrs.images;
  if (images !== undefined) {
    if (!Array.isArray(images) || images.length > MAX_EDITORIAL_GALLERY_IMAGES) {
      return false;
    }
  }
  return true;
}

const VALID_EDITORIAL_VIDEO_PROVIDER_SET = new Set<string>(EDITORIAL_VIDEO_PROVIDERS);
const VALID_EDITORIAL_VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

export function isEditorialVideoNode(node: unknown): node is EditorialVideoNode {
  if (!node || typeof node !== "object") return false;
  const n = node as Partial<EditorialVideoNode>;
  if (n.type !== "editorialVideo" || !n.attrs || typeof n.attrs !== "object") {
    return false;
  }
  const { provider, videoId, url, aspectRatio } = n.attrs;
  if (typeof provider !== "string" || !VALID_EDITORIAL_VIDEO_PROVIDER_SET.has(provider)) {
    return false;
  }
  if (typeof videoId !== "string" || !VALID_EDITORIAL_VIDEO_ID_REGEX.test(videoId.trim())) {
    return false;
  }
  if (typeof url !== "string" || !isValidLinkHref(url)) {
    return false;
  }
  if (
    aspectRatio !== undefined &&
    aspectRatio !== null &&
    !(EDITORIAL_VIDEO_ASPECT_RATIOS as readonly string[]).includes(aspectRatio)
  ) {
    return false;
  }
  return true;
}

export function isLinkMark(mark: unknown): mark is LinkMark {
  if (!mark || typeof mark !== "object") return false;
  const m = mark as Partial<LinkMark>;
  return m.type === "link" && typeof m.attrs?.href === "string" && isValidLinkHref(m.attrs.href);
}

// ============================================================================
// 7. POLÍTICA DE FORMATOS Y TAMAÑO DE ARCHIVOS
// ============================================================================

export const SUPPORTED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type SupportedImageMimeType = typeof SUPPORTED_IMAGE_MIME_TYPES[number];

/** Tamaño máximo de imagen por defecto: 10 MB (10 * 1024 * 1024 bytes) */
export const DEFAULT_MAX_IMAGE_FILE_SIZE = 10 * 1024 * 1024;

export interface ImageFileValidationResult {
  valid: boolean;
  error?: "unsupported_format" | "file_too_large" | "invalid_file";
  message?: string;
}

/**
 * Valida un archivo de imagen en el cliente según tipo MIME y tamaño en bytes.
 * Primera barrera de UX previa al inicio de la carga.
 */
export function validateImageFile(
  file: File,
  options?: {
    maxSizeBytes?: number;
    allowedMimeTypes?: readonly string[];
  },
): ImageFileValidationResult {
  if (!file || typeof file !== "object" || typeof file.size !== "number") {
    return {
      valid: false,
      error: "invalid_file",
      message: "El archivo proporcionado no es válido.",
    };
  }

  const maxBytes = options?.maxSizeBytes ?? DEFAULT_MAX_IMAGE_FILE_SIZE;
  const allowedTypes = options?.allowedMimeTypes ?? SUPPORTED_IMAGE_MIME_TYPES;

  if (file.size > maxBytes) {
    const maxMB = (maxBytes / (1024 * 1024)).toFixed(0);
    return {
      valid: false,
      error: "file_too_large",
      message: `El archivo supera el tamaño máximo permitido de ${maxMB} MB.`,
    };
  }

  const mimeType = (file.type || "").toLowerCase().trim();
  const isAllowed = allowedTypes.some((t) => t.toLowerCase() === mimeType);

  if (!isAllowed) {
    return {
      valid: false,
      error: "unsupported_format",
      message:
        "Formato de imagen no admitido. Se admiten exclusivamente imágenes JPEG, PNG o WebP.",
    };
  }

  return { valid: true };
}
