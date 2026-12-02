// ============================================================================
// NÚCLEO DOCUMENTAL REUTILIZABLE: src/ui/components/document-editor/
// ============================================================================

export {
  DocumentEditor,
  sanitizeNodeRecursive,
  sanitizeDocForPersistence,
  getPlainTextFromHTML,
} from "./DocumentEditor";

export {
  DocumentTopRibbon,
  type DocumentTopRibbonProps,
  type DocumentRibbonTab,
} from "./DocumentTopRibbon";
export { DocumentImageView } from "./DocumentImageView";
export {
  DocumentBubbleToolbar,
  type DocumentBubbleToolbarProps,
  documentBubbleMenuPluginKey,
} from "./DocumentBubbleToolbar";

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
  type BlockquoteNode,
  type HorizontalRuleNode,
  type EditorialColumnsAttrs,
  type EditorialColumnsRatio,
  type EditorialColumnsGap,
  type EditorialColumnNode,
  type EditorialColumnsNode,
  EDITORIAL_COLUMNS_RATIOS,
  EDITORIAL_COLUMNS_GAPS,
  type EditorialGalleryAttrs,
  type EditorialGalleryItem,
  type EditorialGalleryLayout,
  type EditorialGalleryMosaicVariant,
  type EditorialGalleryGap,
  type EditorialGalleryImageFit,
  type EditorialGalleryFocalPreset,
  type EditorialGalleryImagePresentation,
  type EditorialGalleryNode,
  EDITORIAL_GALLERY_LAYOUTS,
  EDITORIAL_GALLERY_MOSAIC_VARIANTS,
  EDITORIAL_GALLERY_GAPS,
  EDITORIAL_GALLERY_IMAGE_FITS,
  MAX_EDITORIAL_GALLERY_IMAGES,
  type TextNode,
  type DocumentImageAttrs,
  type DocumentImageNode,
  type DocumentImageExecutionNode,
  type DocumentImageLayout,
  DOCUMENT_IMAGE_LAYOUTS,
  type DocumentImageRadius,
  DOCUMENT_IMAGE_RADII,
  type DocumentImageFrameRatio,
  DOCUMENT_IMAGE_FRAME_RATIOS,
  type DocumentMark,
  type BoldMark,
  type ItalicMark,
  type UnderlineMark,
  type StrikeMark,
  type TextColorMark,
  type TextHighlightMark,
  type LinkMark,
  type TextAlignment,
  isDocumentJSON,
  isHeadingNode,
  isParagraphNode,
  isBulletListNode,
  isOrderedListNode,
  isBlockquoteNode,
  isHorizontalRuleNode,
  isEditorialColumnsNode,
  isEditorialColumnNode,
  isEditorialGalleryNode,
  isLinkMark,
  isValidLinkHref,
  isDocumentImageNode,
  isDocumentImageExecutionNode,
  validateDocumentImagesRecursively,
  validateDocumentNodesRecursively,
  isValidImageSrc,
  isValidPersistentImageSrc,
  isValidDisplayImageSrc,
  SUPPORTED_IMAGE_MIME_TYPES,
  type SupportedImageMimeType,
  DEFAULT_MAX_IMAGE_FILE_SIZE,
  type ImageFileValidationResult,
  validateImageFile,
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
  type DocumentImageUploadContext,
  type DocumentImageUploadResult,
  type DocumentImageUploadHandler,
  type DocumentImageUploadOptions,
  type DocumentImageUploadState,
  type DocumentImageUploadRecord,
} from "./types/editor-api";

export {
  DOCUMENT_PROFILES,
  resolveDocumentProfile,
} from "./config/profiles";

export {
  LivePreviewExtension,
  type FormatPreviewSpec,
  livePreviewPluginKey,
  LineHeightExtension,
  ParagraphSpacingExtension,
  IndentationExtension,
  DocumentImageExtension,
  EditorialColumnsExtension,
  EditorialColumnExtension,
  EditorialGalleryExtension,
  EditorialBlockquoteExtension,
  Blockquote,
  HorizontalRule,
  Link,
} from "./extensions";
export { EditorialColumnsView } from "./views/EditorialColumnsView";
export { EditorialGalleryView } from "./views/EditorialGalleryView";
export { EditorialBlockquoteView } from "./views/EditorialBlockquoteView";

export { computeContentHash } from "./utils/hash";

export {
  normalizeDocumentSource,
} from "./normalizers/document-normalizer";

export {
  DocumentRenderer,
  type DocumentRendererProps,
  type DocumentGalleryClickPayload,
  DocumentNodeRenderer,
  type DocumentNodeRendererProps,
  DocumentInlineRenderer,
  type DocumentInlineRendererProps,
} from "./renderer";

export {
  sanitizeDocumentHtml,
  sanitizeDocumentInlineHtml,
  sanitizeSafeLinkHref,
  sanitizeSafeImageSrc,
  sanitizeSafeColor,
  isSanitizedHtml,
  type SanitizedHtml,
  DOCUMENT_ALLOWED_TAGS,
  INLINE_PHRASING_TAGS,
  DOCUMENT_ALLOWED_SCHEMES,
  DOCUMENT_SANITIZER_OPTIONS,
  INLINE_SANITIZER_OPTIONS,
} from "./utils/document-sanitizer";

export {
  DEFAULT_GALLERY_IMAGE_PRESENTATION,
  GALLERY_FOCAL_PRESETS,
  clampFocalPercent,
  parseGalleryImageFit,
  parseFocalAxisValue,
  resolveGalleryImagePresentation,
  isDefaultGalleryImagePresentation,
  getActiveFocalPreset,
  getFocalPresetCoords,
  serializePresentationToPuckFields,
  getGalleryImageVisualStyles,
  evaluatePresentationAfterReplace,
  DOCUMENT_IMAGE_RADIUS_PRESETS,
  DOCUMENT_IMAGE_FRAME_RATIO_OPTIONS,
  normalizeDocumentImageRadius,
  normalizeDocumentImageFrameRatio,
  getDocumentImageFrameAspectClass,
  isDefaultDocumentImagePresentation,
  serializeImagePresentationToVerticalAlignment,
  parseImagePresentationFromVerticalAlignment,
  type DocumentImagePresentationState,
  type GalleryImagePresentationSource,
  type GalleryImageVisualStyles,
} from "./utils/gallery-image-presentation";

export {
  DEFAULT_MOSAIC_VARIANT,
  MOSAIC_VARIANT_OPTIONS,
  isMosaicColumnsValue,
  resolveMosaicVariant,
  serializeMosaicColumns,
  getGalleryGapClass,
  getGalleryContainerClasses,
  getGalleryItemClasses,
} from "./utils/gallery-layout";

export {
  type DocumentSourceInput,
  type DocumentSourceType,
  type DocumentNormalizationDiagnostic,
  type DiagnosticLevel,
  type NormalizedMark,
  type NormalizedMarkType,
  type NormalizedMarkAttrs,
  type NormalizedInlineNode,
  type NormalizedParagraphAttrs,
  type NormalizedHeadingAttrs,
  type NormalizedImageAttrs,
  type NormalizedColumnsAttrs,
  type NormalizedGalleryImage,
  type NormalizedGalleryAttrs,
  type NormalizedQuoteAttrs,
  type NormalizedListAttrs,
  type NormalizedTableCellAttrs,
  type NormalizedUnsupportedAttrs,
  type NormalizedParagraphNode,
  type NormalizedHeadingNode,
  type NormalizedImageNode,
  type NormalizedColumnNode,
  type NormalizedColumnsNode,
  type NormalizedGalleryNode,
  type NormalizedQuoteNode,
  type NormalizedListItemNode,
  type NormalizedListNode,
  type NormalizedDividerNode,
  type NormalizedTableCellNode,
  type NormalizedTableRowNode,
  type NormalizedTableNode,
  type NormalizedUnsupportedNode,
  type NormalizedBlockNode,
  type DocumentNodeType,
  type NormalizedDocumentMetadata,
  type NormalizedDocumentTree,
  type NewsPayloadInput,
} from "./types/document-renderer.types";

