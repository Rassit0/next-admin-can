/**
 * Contrato Documental Canónico y Tipado de Normalización (Fase 4.4.1).
 *
 * Modelo intermedio desacoplado, puro y serializable para representar el contenido
 * documental unificado de Gestión360, independiente de TipTap, Puck y React.
 */

import type {
  DocumentJSON,
  DocumentImageLayout,
  DocumentImageFrameRatio,
  DocumentImageTextWrap,
  EditorialColumnsRatio,
  EditorialColumnsGap,
  EditorialGalleryLayout,
  EditorialGalleryGap,
  EditorialGalleryImageFit,
  EditorialGalleryMosaicVariant,
  EditorialVideoProvider,
  EditorialVideoAspectRatio,
  TextAlignment,
} from "./document-schema";
import type { NormalizedStructuredContent } from "@/modules/cms/news/adapters/document-news-adapter";

// ============================================================================
// 1. FUENTES DE ENTRADA Y RESOLUCIÓN POLIMÓRFICA
// ============================================================================

export interface NewsPayloadInput {
  id?: string;
  title?: string;
  slug?: string;
  content?: string | null;
  structuredContent?: NormalizedStructuredContent | Record<string, unknown> | null;
  contentSchemaVersion?: number | null;
}

export type DocumentSourceInput =
  | DocumentJSON
  | NormalizedStructuredContent
  | NewsPayloadInput
  | string
  | null
  | undefined;

export type DocumentSourceType =
  | "canonical-ast"
  | "puck-v1"
  | "news-object"
  | "legacy-html"
  | "empty"
  | "unsupported";

// ============================================================================
// 2. DIAGNÓSTICOS DE NORMALIZACIÓN
// ============================================================================

export type DiagnosticLevel = "info" | "warning" | "error";

export interface DocumentNormalizationDiagnostic {
  code: string;
  level: DiagnosticLevel;
  message: string;
  path?: string;
  details?: Record<string, string | number | boolean | null>;
}

// ============================================================================
// 3. MARCAS Y ELEMENTOS EN LÍNEA (INLINE PHRASING)
// ============================================================================

export type NormalizedMarkType =
  | "bold"
  | "italic"
  | "underline"
  | "strike"
  | "textColor"
  | "textHighlight"
  | "link";

export interface NormalizedMarkAttrs {
  color?: string;
  href?: string;
  target?: string | null;
  rel?: string | null;
}

export interface NormalizedMark {
  type: NormalizedMarkType;
  attrs?: NormalizedMarkAttrs;
}

export interface NormalizedInlineNode {
  type: "text" | "hardBreak";
  text?: string;
  marks?: NormalizedMark[];
}

// ============================================================================
// 4. ATRIBUTOS TIPADOS DE BLOQUE
// ============================================================================

export interface NormalizedParagraphAttrs {
  textAlign?: TextAlignment;
  lineHeight?: string | null;
  marginTop?: string | null;
  marginBottom?: string | null;
  indentLeft?: number | null;
  indentRight?: number | null;
  firstLineIndent?: string | null;
}

export interface NormalizedHeadingAttrs {
  level: 1 | 2 | 3 | 4 | 5 | 6;
  textAlign?: TextAlignment;
  lineHeight?: string | null;
  marginTop?: string | null;
  marginBottom?: string | null;
}

export interface NormalizedImageAttrs {
  src: string;
  assetId?: string | null;
  alt?: string | null;
  caption?: string | null;
  layout: DocumentImageLayout;
  textWrap?: DocumentImageTextWrap;
  width?: string | number | null;
  height?: string | number | null;
  radius?: string | null;
  fit?: EditorialGalleryImageFit;
  positionX?: number;
  positionY?: number;
  frameRatio?: DocumentImageFrameRatio;
  alignment?: "flex-start" | "center" | "flex-end" | null;
  verticalAlignment?: "flex-start" | "center" | "flex-end" | "stretch" | null;
}

export interface NormalizedColumnsAttrs {
  columnsCount: 2 | 3;
  ratio: EditorialColumnsRatio;
  gap: EditorialColumnsGap;
}

export interface NormalizedGalleryImage {
  id: string;
  src: string;
  assetId?: string | null;
  alt?: string | null;
  caption?: string | null;
  fit?: EditorialGalleryImageFit;
  positionX?: number;
  positionY?: number;
  width?: string | number | null;
  height?: string | number | null;
  radius?: string | null;
}

export interface NormalizedGalleryAttrs {
  layout: EditorialGalleryLayout;
  columnsCount: 2 | 3 | 4;
  mosaicVariant?: EditorialGalleryMosaicVariant;
  gap: EditorialGalleryGap;
  images: NormalizedGalleryImage[];
  totalImagesCount: number;
}

export interface NormalizedVideoAttrs {
  provider: EditorialVideoProvider;
  videoId: string;
  url: string;
  embedUrl: string;
  caption?: string | null;
  aspectRatio: EditorialVideoAspectRatio;
}

export interface NormalizedQuoteAttrs {
  author?: string | null;
}

export interface NormalizedListAttrs {
  listType: "bullet" | "ordered";
  start?: number | null;
}

export interface NormalizedTableCellAttrs {
  isHeader?: boolean;
  colspan?: number | null;
  rowspan?: number | null;
  align?: "left" | "center" | "right" | "justify" | null;
}

export interface NormalizedUnsupportedAttrs {
  originalType: string;
  reason: string;
  recoverableText?: string;
  rawProps?: Record<string, string | number | boolean | null>;
}

// ============================================================================
// 5. NODOS DE BLOQUE NORMALIZADOS (DISCRIMINATED UNIONS)
// ============================================================================

export interface NormalizedParagraphNode {
  type: "paragraph";
  id: string;
  attrs: NormalizedParagraphAttrs;
  content: NormalizedInlineNode[];
}

export interface NormalizedHeadingNode {
  type: "heading";
  id: string;
  attrs: NormalizedHeadingAttrs;
  content: NormalizedInlineNode[];
}

export interface NormalizedImageNode {
  type: "image";
  id: string;
  attrs: NormalizedImageAttrs;
}

export interface NormalizedColumnNode {
  type: "column";
  id: string;
  content: NormalizedBlockNode[];
}

export interface NormalizedColumnsNode {
  type: "columns";
  id: string;
  attrs: NormalizedColumnsAttrs;
  columns: NormalizedColumnNode[];
}

export interface NormalizedGalleryNode {
  type: "gallery";
  id: string;
  attrs: NormalizedGalleryAttrs;
}

export interface NormalizedVideoNode {
  type: "video";
  id: string;
  attrs: NormalizedVideoAttrs;
}

export interface NormalizedQuoteNode {
  type: "quote";
  id: string;
  attrs: NormalizedQuoteAttrs;
  content: NormalizedBlockNode[];
  quoteText?: string;
}

export interface NormalizedListItemNode {
  type: "listItem";
  id: string;
  content: NormalizedBlockNode[];
}

export interface NormalizedListNode {
  type: "list";
  id: string;
  attrs: NormalizedListAttrs;
  items: NormalizedListItemNode[];
}

export interface NormalizedDividerNode {
  type: "divider";
  id: string;
}

export interface NormalizedTableCellNode {
  type: "tableCell";
  id: string;
  attrs: NormalizedTableCellAttrs;
  content: NormalizedBlockNode[];
}

export interface NormalizedTableRowNode {
  type: "tableRow";
  id: string;
  cells: NormalizedTableCellNode[];
}

export interface NormalizedTableNode {
  type: "table";
  id: string;
  rows: NormalizedTableRowNode[];
}

export interface NormalizedUnsupportedNode {
  type: "unsupported";
  id: string;
  attrs: NormalizedUnsupportedAttrs;
}

export type NormalizedBlockNode =
  | NormalizedParagraphNode
  | NormalizedHeadingNode
  | NormalizedImageNode
  | NormalizedColumnsNode
  | NormalizedGalleryNode
  | NormalizedVideoNode
  | NormalizedQuoteNode
  | NormalizedListNode
  | NormalizedDividerNode
  | NormalizedTableNode
  | NormalizedUnsupportedNode;

export type DocumentNodeType =
  | "paragraph"
  | "heading"
  | "image"
  | "columns"
  | "column"
  | "gallery"
  | "video"
  | "quote"
  | "list"
  | "listItem"
  | "divider"
  | "table"
  | "tableRow"
  | "tableCell"
  | "unsupported";

// ============================================================================
// 6. METADATOS Y ÁRBOL DOCUMENTAL CANÓNICO COMPLETO
// ============================================================================

export interface NormalizedDocumentMetadata {
  title?: string;
  wordCount: number;
  readingTimeMinutes: number;
  hasImages: boolean;
  hasGalleries: boolean;
  hasVideos?: boolean;
  hasColumns: boolean;
  hasTables: boolean;
}

export interface NormalizedDocumentTree {
  version: 1;
  sourceType: DocumentSourceType;
  nodes: NormalizedBlockNode[];
  diagnostics: DocumentNormalizationDiagnostic[];
  metadata: NormalizedDocumentMetadata;
}
