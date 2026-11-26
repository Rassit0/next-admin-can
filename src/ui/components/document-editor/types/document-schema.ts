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

export type DocumentMark =
  | BoldMark
  | ItalicMark
  | UnderlineMark
  | StrikeMark
  | TextColorMark
  | TextHighlightMark;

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
  uploadId?: string | null;
}

/**
 * Fase 3A: Nodo documental atómico de imagen.
 */
export interface DocumentImageNode {
  type: "documentImage";
  attrs: DocumentImageAttrs;
}

export type BlockNode =
  | ParagraphNode
  | HeadingNode
  | BulletListNode
  | OrderedListNode
  | DocumentImageNode;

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

  // Validación recursiva en profundidad de imágenes en toda la jerarquía documental
  return validateDocumentImagesRecursively(candidate.doc);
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
