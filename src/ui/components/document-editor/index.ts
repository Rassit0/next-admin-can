// ============================================================================
// NÚCLEO DOCUMENTAL REUTILIZABLE: src/ui/components/document-editor/
// ============================================================================

export { DocumentEditor } from "./DocumentEditor";

export { DocumentTopRibbon, type DocumentTopRibbonProps } from "./DocumentTopRibbon";

export {
  type DocumentJSON,
  type DocumentRootNode,
  type BlockNode,
  type InlineNode,
  type ParagraphNode,
  type HeadingNode,
  type ListItemNode,
  type BulletListNode,
  type OrderedListNode,
  type TextNode,
  type DocumentImageAttrs,
  type DocumentImageNode,
  type DocumentImageLayout,
  DOCUMENT_IMAGE_LAYOUTS,
  type DocumentMark,
  type BoldMark,
  type ItalicMark,
  type UnderlineMark,
  type StrikeMark,
  type TextColorMark,
  type TextHighlightMark,
  type TextAlignment,
  isDocumentJSON,
  isHeadingNode,
  isParagraphNode,
  isBulletListNode,
  isOrderedListNode,
  isDocumentImageNode,
  isValidImageSrc,
  isValidPersistentImageSrc,
  isValidDisplayImageSrc,
} from "./types/document-schema";

export {
  type DocumentChangeEvent,
  type DocumentSaveContext,
  type DocumentSaveAcknowledgement,
  type DocumentConflictEvent,
} from "./types/sync";

export {
  type DocumentProfileName,
  type DocumentFeatures,
  type DocumentToolbarConfig,
  type DocumentKeyboardOptions,
  type DocumentSyncOptions,
  type DocumentEditorProps,
  type DocumentEditorRef,
} from "./types/editor-api";

export {
  DOCUMENT_PROFILES,
  resolveDocumentProfile,
} from "./config/profiles";

export {
  LineHeightExtension,
  ParagraphSpacingExtension,
  IndentationExtension,
  DocumentImageExtension,
} from "./extensions";

export { computeContentHash } from "./utils/hash";
