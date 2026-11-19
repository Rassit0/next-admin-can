import { Extension, type Extensions } from "@tiptap/core";
import { Blockquote } from "@tiptap/extension-blockquote";
import { Bold } from "@tiptap/extension-bold";
import { Code } from "@tiptap/extension-code";
import { CodeBlock } from "@tiptap/extension-code-block";
import { Document } from "@tiptap/extension-document";
import { HardBreak } from "@tiptap/extension-hard-break";
import { Heading } from "@tiptap/extension-heading";
import { HorizontalRule } from "@tiptap/extension-horizontal-rule";
import { Italic } from "@tiptap/extension-italic";
import { Link } from "@tiptap/extension-link";
import {
  BulletList,
  ListItem,
  ListKeymap,
  OrderedList,
} from "@tiptap/extension-list";
import { Paragraph } from "@tiptap/extension-paragraph";
import { Strike } from "@tiptap/extension-strike";
import { Text } from "@tiptap/extension-text";
import TextAlign from "@tiptap/extension-text-align";
import { Underline } from "@tiptap/extension-underline";
import { history, undo, redo } from "@tiptap/pm/history";
import {
  getRichTextProfile,
  type RichTextProfileConfig,
  type RichTextProfileName,
} from "../config/profiles";
import { LineHeight } from "./line-height";
import { ParagraphSpacing } from "./paragraph-spacing";
import { FontSize } from "./font-size";
import { TextColor } from "./text-color";
import { TextHighlight } from "./text-highlight";
import { SmartClipboardExtension } from "./smart-clipboard";

/**
 * Opciones para desactivar las extensiones internas de PuckRichText
 * cuando se utiliza createPuckRichTextField, garantizando que el 100%
 * de las extensiones provengan del factory centralizado createRichTextExtensions.
 */
export const PUCK_DISABLED_BUILTIN_OPTIONS = {
  bold: false,
  blockquote: false,
  code: false,
  codeBlock: false,
  document: false,
  hardBreak: false,
  heading: false,
  horizontalRule: false,
  italic: false,
  listItem: false,
  bulletList: false,
  orderedList: false,
  listKeymap: false,
  link: false,
  paragraph: false,
  strike: false,
  text: false,
  underline: false,
} as const;

/**
 * Extensión de historial local (ProseMirror History) utilizada exclusivamente
 * cuando el editor se monta en modo standalone (fuera de Puck), evitando
 * cualquier interferencia con el historial global appStore.history de Puck.
 */
export const StandaloneHistoryExtension = Extension.create({
  name: "standaloneHistory",
  addProseMirrorPlugins() {
    return [
      history({
        depth: 100,
        newGroupDelay: 350,
      }),
    ];
  },
  addKeyboardShortcuts() {
    return {
      "Mod-z": () => undo(this.editor.state, this.editor.view.dispatch),
      "Mod-y": () => redo(this.editor.state, this.editor.view.dispatch),
      "Shift-Mod-z": () => redo(this.editor.state, this.editor.view.dispatch),
    };
  },
});

export interface CreateRichTextExtensionsOptions {
  /**
   * Cuando `forPuck` es `true`:
   * 1. No registra `StandaloneHistoryExtension` (Puck gestiona el historial en `appStore.history`).
   * 2. No duplica `TextAlign` (ya que `PuckRichText` registra `TextAlign` internamente).
   */
  forPuck?: boolean;
}

export const createRichTextExtensions = (
  profileOrName: RichTextProfileName | RichTextProfileConfig = "news",
  options?: CreateRichTextExtensionsOptions,
): Extensions => {
  const profile = getRichTextProfile(profileOrName);
  const { features } = profile;
  const forPuck = Boolean(options?.forPuck);

  const extensions: Extensions = [
    Document,
    Paragraph,
    Text,
    HardBreak,
  ];

  // Mantener Heading en el esquema para asegurar compatibilidad con documentos existentes;
  // si el perfil restringe niveles, se configuran los niveles permitidos.
  if (features.headings !== false) {
    extensions.push(
      Heading.configure({
        levels: features.headings,
      }),
    );
  } else {
    extensions.push(
      Heading.configure({
        levels: [1, 2, 3, 4, 5, 6],
      }),
    );
  }

  if (features.bold) {
    extensions.push(Bold);
  }

  if (features.italic) {
    extensions.push(Italic);
  }

  if (features.underline) {
    extensions.push(Underline);
  }

  // En modo Puck o cuando el perfil habilita strike, se incluye Strike para no perder <s> existentes
  if (features.strike || forPuck) {
    extensions.push(Strike);
  }

  if (features.bulletList || features.orderedList) {
    extensions.push(ListItem);
    if (features.bulletList) {
      extensions.push(BulletList);
    }
    if (features.orderedList) {
      extensions.push(OrderedList);
    }
    extensions.push(ListKeymap);
  }

  if (features.blockquote || forPuck) {
    extensions.push(Blockquote);
  }

  if (features.link) {
    extensions.push(
      Link.configure({
        openOnClick: false,
        autolink: true,
        defaultProtocol: "https",
      }),
    );
  }

  if (features.code || forPuck) {
    extensions.push(Code);
  }

  if (features.codeBlock || forPuck) {
    extensions.push(CodeBlock);
  }

  if (features.horizontalRule || forPuck) {
    extensions.push(HorizontalRule);
  }

  if (!forPuck && features.textAlign !== false) {
    extensions.push(
      TextAlign.configure({
        types: ["heading", "paragraph"],
        alignments: features.textAlign,
      }),
    );
  }

  if (!forPuck && features.history) {
    extensions.push(StandaloneHistoryExtension);
  }

  if (features.lineHeight) {
    extensions.push(
      LineHeight.configure({
        types: ["heading", "paragraph"],
      }),
    );
  }

  if (features.paragraphSpacing) {
    extensions.push(
      ParagraphSpacing.configure({
        types: ["heading", "paragraph"],
      }),
    );
  }

  if (features.fontSize || forPuck) {
    extensions.push(FontSize);
  }

  if (features.textColor || forPuck) {
    extensions.push(TextColor);
  }

  if (features.textHighlight || forPuck) {
    extensions.push(TextHighlight);
  }

  extensions.push(SmartClipboardExtension);

  return extensions;
};

export { LineHeight } from "./line-height";
export { ParagraphSpacing } from "./paragraph-spacing";
export { FontSize, FONT_SIZE_PRESETS } from "./font-size";
export { TextColor, TEXT_COLOR_PALETTE, type ColorSwatch } from "./text-color";
export { TextHighlight, TEXT_HIGHLIGHT_PALETTE } from "./text-highlight";
export { SmartClipboardExtension } from "./smart-clipboard";

