export {
  RichTextEditor,
  type RichTextEditorProps,
} from "./RichTextEditor";

export {
  RichTextToolbar,
  type RichTextToolbarProps,
  type RichTextHistoryOverride,
} from "./RichTextToolbar";

export {
  RichTextBubbleToolbar,
  richTextBubbleMenuPluginKey,
  type RichTextBubbleToolbarProps,
} from "./RichTextBubbleToolbar";

export {
  RichTextContent,
  type RichTextContentProps,
} from "./RichTextContent";

export {
  RICH_TEXT_PROFILES,
  resolveRichTextProfile,
  type RichTextProfileName,
  type RichTextProfileConfig,
  type RichTextProfileFeatures,
  type HeadingLevel,
  type RichTextAlignment,
  type LineHeightValue,
  type ParagraphSpacingValue,
} from "./config/profiles";

export {
  computeRichTextToolbarState,
  selectRichTextState,
  type RichTextToolbarState,
  type RichTextBlockType,
} from "./config/selector";

export {
  createRichTextExtensions,
  PUCK_DISABLED_BUILTIN_OPTIONS,
  StandaloneHistoryExtension,
  SmartClipboardExtension,
  LineHeight,
  ParagraphSpacing,
  FontSize,
  FONT_SIZE_PRESETS,
  TextColor,
  TEXT_COLOR_PALETTE,
  TextHighlight,
  TEXT_HIGHLIGHT_PALETTE,
  InlineDocument,
  SingleLineExtension,
  QuoteBreakExtension,
  type ColorSwatch,
  type CreateRichTextExtensionsOptions,
} from "./extensions";

export {
  sanitizeInlineHtml,
  INLINE_ALLOWED_TAGS,
} from "./sanitizer";

export {
  transformPastedHTML,
} from "./clipboard/word-html-normalizer";

export {
  clipboardTextParser,
  parsePlainTextParagraphs,
  plainTextToEditorialHtml,
} from "./clipboard/plain-text-parser";

