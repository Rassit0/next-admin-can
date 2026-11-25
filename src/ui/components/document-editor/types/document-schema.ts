/**
 * Esquema documental canónico de Gestión360 (DocumentJSON).
 *
 * Fase 1 — Núcleo Mínimo Reutilizable:
 * - Uniones discriminadas estrictas por `type`.
 * - Atributos tipados específicamente por cada tipo de nodo y marca.
 * - Sin comodines genéricos `Record<string, unknown>`.
 * - Declaración versionada: `schemaVersion: 1`, `schemaType: "gestion360/document"`.
 */

export type TextAlignment = "left" | "center" | "right" | "justify";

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
// 3. NODOS DE BLOQUE DISCRIMINADOS (FASE 1)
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
  content: Array<ParagraphNode | BulletListNode | OrderedListNode>;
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

export type BlockNode =
  | ParagraphNode
  | HeadingNode
  | BulletListNode
  | OrderedListNode;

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
// 5. TYPE GUARDS Y VALIDADORES EN RUNTIME
// ============================================================================

export function isDocumentJSON(val: unknown): val is DocumentJSON {
  if (!val || typeof val !== "object") return false;
  const candidate = val as Partial<DocumentJSON>;
  return (
    candidate.schemaVersion === 1 &&
    candidate.schemaType === "gestion360/document" &&
    Boolean(candidate.doc) &&
    typeof candidate.doc === "object" &&
    candidate.doc.type === "doc" &&
    Array.isArray(candidate.doc.content)
  );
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
