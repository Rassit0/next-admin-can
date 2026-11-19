import type { Editor, EditorStateSnapshot } from "@tiptap/react";
import { undoDepth, redoDepth } from "@tiptap/pm/history";
import type { TextAlignment } from "./profiles";

export type RichTextBlockType =
  | "paragraph"
  | "h1"
  | "h2"
  | "h3"
  | "h4"
  | "h5"
  | "h6";

export interface RichTextToolbarState {
  activeBlockType: "p" | "h1" | "h2" | "h3" | "h4" | "h5" | "h6";
  blockType: RichTextBlockType;
  isBold: boolean;
  canBold: boolean;
  isItalic: boolean;
  canItalic: boolean;
  isUnderline: boolean;
  canUnderline: boolean;
  isStrike: boolean;
  canStrike: boolean;
  isBulletList: boolean;
  canBulletList: boolean;
  isOrderedList: boolean;
  canOrderedList: boolean;
  isBlockquote: boolean;
  canBlockquote: boolean;
  textAlign: TextAlignment;
  isAlignLeft: boolean;
  canAlignLeft: boolean;
  isAlignCenter: boolean;
  canAlignCenter: boolean;
  isAlignRight: boolean;
  canAlignRight: boolean;
  isAlignJustify: boolean;
  canAlignJustify: boolean;
  isLink: boolean;
  canLink: boolean;
  activeLinkHref: string;
  activeLinkTarget: string;
  linkHref: string | null;
  linkTarget: string | null;
  canClearFormat: boolean;
  canUndo: boolean;
  canRedo: boolean;
  lineHeight: string | null;
  canLineHeight: boolean;
  marginTop: string | null;
  marginBottom: string | null;
  canParagraphSpacing: boolean;
  fontSize: string | null;
  canFontSize: boolean;
  textColor: string | null;
  canTextColor: boolean;
  textHighlight: string | null;
  canTextHighlight: boolean;
}

export const DEFAULT_RICHTEXT_TOOLBAR_STATE: RichTextToolbarState = {
  activeBlockType: "p",
  blockType: "paragraph",
  isBold: false,
  canBold: false,
  isItalic: false,
  canItalic: false,
  isUnderline: false,
  canUnderline: false,
  isStrike: false,
  canStrike: false,
  isBulletList: false,
  canBulletList: false,
  isOrderedList: false,
  canOrderedList: false,
  isBlockquote: false,
  canBlockquote: false,
  textAlign: "left",
  isAlignLeft: true,
  canAlignLeft: false,
  isAlignCenter: false,
  canAlignCenter: false,
  isAlignRight: false,
  canAlignRight: false,
  isAlignJustify: false,
  canAlignJustify: false,
  isLink: false,
  canLink: false,
  activeLinkHref: "",
  activeLinkTarget: "",
  linkHref: null,
  linkTarget: null,
  canClearFormat: false,
  canUndo: false,
  canRedo: false,
  lineHeight: null,
  canLineHeight: false,
  marginTop: null,
  marginBottom: null,
  canParagraphSpacing: false,
  fontSize: null,
  canFontSize: false,
  textColor: null,
  canTextColor: false,
  textHighlight: null,
  canTextHighlight: false,
};

export const computeRichTextToolbarState = (
  editor: Editor | null | undefined,
  readOnly = false,
): RichTextToolbarState => {
  if (!editor || editor.isDestroyed) {
    return DEFAULT_RICHTEXT_TOOLBAR_STATE;
  }

  const isEffectiveReadOnly = readOnly || !editor.isEditable;

  let activeBlockType: RichTextToolbarState["activeBlockType"] = "p";
  let blockType: RichTextBlockType = "paragraph";
  for (let level = 1; level <= 6; level++) {
    if (editor.isActive("heading", { level })) {
      activeBlockType = `h${level}` as RichTextToolbarState["activeBlockType"];
      blockType = `h${level}` as RichTextBlockType;
      break;
    }
  }

  const isAlignCenter = editor.isActive({ textAlign: "center" });
  const isAlignRight = editor.isActive({ textAlign: "right" });
  const isAlignJustify = editor.isActive({ textAlign: "justify" });
  const textAlign: TextAlignment = isAlignCenter
    ? "center"
    : isAlignRight
      ? "right"
      : isAlignJustify
        ? "justify"
        : "left";
  const isAlignLeft = textAlign === "left";

  const canChain = () => editor.can().chain();
  const safeCan = (fn: () => boolean): boolean => {
    if (isEffectiveReadOnly) return false;
    try {
      return Boolean(fn());
    } catch {
      return false;
    }
  };

  const isLink = editor.isActive("link");
  const linkAttrs = isLink ? editor.getAttributes("link") : {};
  const activeLinkHref =
    typeof linkAttrs?.href === "string" ? linkAttrs.href : "";
  const activeLinkTarget =
    typeof linkAttrs?.target === "string" ? linkAttrs.target : "";

  let canUndo = false;
  let canRedo = false;
  if (!isEffectiveReadOnly && editor.state) {
    try {
      canUndo = undoDepth(editor.state) > 0;
      canRedo = redoDepth(editor.state) > 0;
    } catch {
      canUndo = false;
      canRedo = false;
    }
  }

  const paragraphAttrs = editor.getAttributes("paragraph") || {};
  const headingAttrs = editor.getAttributes("heading") || {};

  let activeBlockLineHeight: string | null = null;
  const $from = editor.state?.selection?.$from;
  if ($from) {
    for (let depth = $from.depth; depth > 0; depth--) {
      const node = $from.node(depth);
      if (node.type.name === "paragraph" || node.type.name === "heading") {
        activeBlockLineHeight = (node.attrs.lineHeight as string) || null;
        break;
      }
    }
  }

  const lineHeight =
    activeBlockLineHeight !== null
      ? activeBlockLineHeight
      : ((headingAttrs.lineHeight || paragraphAttrs.lineHeight || null) as
          | string
          | null);
  const marginTop =
    (headingAttrs.marginTop || paragraphAttrs.marginTop || null) as
      | string
      | null;
  const marginBottom =
    (headingAttrs.marginBottom || paragraphAttrs.marginBottom || null) as
      | string
      | null;

  const canLineHeight = safeCan(() => {
    const commands = editor.commands as Record<string, unknown>;
    return (
      typeof commands.setLineHeight === "function" &&
      editor.can().setLineHeight("1.5")
    );
  });

  const canParagraphSpacing = safeCan(() => {
    const commands = editor.commands as Record<string, unknown>;
    return (
      typeof commands.setMarginTop === "function" &&
      editor.can().setMarginTop("8px")
    );
  });

  const fontSize =
    (editor.getAttributes("fontSize")?.size as string | undefined) || null;
  const canFontSize = safeCan(() => {
    const commands = editor.commands as Record<string, unknown>;
    return (
      typeof commands.setFontSize === "function" &&
      editor.can().setFontSize("16px")
    );
  });

  const textColor =
    (editor.getAttributes("textColor")?.color as string | undefined) || null;
  const canTextColor = safeCan(() => {
    const commands = editor.commands as Record<string, unknown>;
    return (
      typeof commands.setTextColor === "function" &&
      editor.can().setTextColor("#000000")
    );
  });

  const textHighlight =
    (editor.getAttributes("textHighlight")?.color as string | undefined) || null;
  const canTextHighlight = safeCan(() => {
    const commands = editor.commands as Record<string, unknown>;
    return (
      typeof commands.setTextHighlight === "function" &&
      editor.can().setTextHighlight("#fef08a")
    );
  });

  return {
    activeBlockType,
    blockType,
    isBold: editor.isActive("bold"),
    canBold: safeCan(() => canChain().toggleBold().run()),
    isItalic: editor.isActive("italic"),
    canItalic: safeCan(() => canChain().toggleItalic().run()),
    isUnderline: editor.isActive("underline"),
    canUnderline: safeCan(() => canChain().toggleUnderline().run()),
    isStrike: editor.isActive("strike"),
    canStrike: safeCan(() => canChain().toggleStrike().run()),
    isBulletList: editor.isActive("bulletList"),
    canBulletList: safeCan(() => canChain().toggleBulletList().run()),
    isOrderedList: editor.isActive("orderedList"),
    canOrderedList: safeCan(() => canChain().toggleOrderedList().run()),
    isBlockquote: editor.isActive("blockquote"),
    canBlockquote: safeCan(() => canChain().toggleBlockquote().run()),
    textAlign,
    isAlignLeft,
    canAlignLeft: safeCan(() => canChain().setTextAlign("left").run()),
    isAlignCenter,
    canAlignCenter: safeCan(() => canChain().setTextAlign("center").run()),
    isAlignRight,
    canAlignRight: safeCan(() => canChain().setTextAlign("right").run()),
    isAlignJustify,
    canAlignJustify: safeCan(() => canChain().setTextAlign("justify").run()),
    isLink,
    canLink: !readOnly,
    activeLinkHref,
    activeLinkTarget,
    linkHref: activeLinkHref || null,
    linkTarget: activeLinkTarget || null,
    canClearFormat: !readOnly,
    canUndo,
    canRedo,
    lineHeight,
    canLineHeight,
    marginTop,
    marginBottom,
    canParagraphSpacing,
    fontSize,
    canFontSize,
    textColor,
    canTextColor,
    textHighlight,
    canTextHighlight,
  };
};

export const selectRichTextState = (
  ctx: EditorStateSnapshot,
  readOnly = false,
): RichTextToolbarState => {
  return computeRichTextToolbarState(ctx.editor, readOnly);
};
