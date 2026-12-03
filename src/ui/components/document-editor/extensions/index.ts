import { Extension, type Extensions } from "@tiptap/core";
import { Document } from "@tiptap/extension-document";
import { Paragraph } from "@tiptap/extension-paragraph";
import { Text } from "@tiptap/extension-text";
import { Heading, type Level } from "@tiptap/extension-heading";
import { Bold } from "@tiptap/extension-bold";
import { Italic } from "@tiptap/extension-italic";
import { Underline } from "@tiptap/extension-underline";
import { Strike } from "@tiptap/extension-strike";
import { Blockquote } from "@tiptap/extension-blockquote";
import { HorizontalRule } from "@tiptap/extension-horizontal-rule";
import { Link } from "@tiptap/extension-link";
import {
  BulletList,
  ListItem,
  ListKeymap,
  OrderedList,
} from "@tiptap/extension-list";
import TextAlign from "@tiptap/extension-text-align";
import { history, undo, redo } from "@tiptap/pm/history";
import type { DocumentFeatures } from "../types/editor-api";
import { isValidLinkHref } from "../types/document-schema";
import {
  TextColorExtension,
  TextHighlightExtension,
  DOCUMENT_COLOR_PALETTE,
  DOCUMENT_HIGHLIGHT_PALETTE,
} from "./marks";
import { LineHeightExtension } from "./line-height";
import {
  ParagraphSpacingExtension,
  PARAGRAPH_SPACING_PRESETS,
} from "./paragraph-spacing";
import {
  IndentationExtension,
  MIN_INDENT_LEVEL,
  MAX_INDENT_LEVEL,
  INDENT_STEP_PX,
} from "./indentation";
import {
  DocumentImageExtension,
  type DocumentImageOptions,
} from "./document-image";
import {
  EditorialColumnsExtension,
  EditorialColumnExtension,
} from "./editorial-columns";
import { EditorialGalleryExtension } from "./editorial-gallery";
import { EditorialBlockquoteExtension } from "./editorial-blockquote";
import { EditorialVideoExtension } from "./editorial-video";
import {
  LivePreviewExtension,
  type FormatPreviewSpec,
  livePreviewPluginKey,
} from "./live-preview";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    documentHistory: {
      /**
       * Deshacer la última acción en el historial documental.
       */
      undo: () => ReturnType;
      /**
       * Rehacer la última acción deshecha en el historial documental.
       */
      redo: () => ReturnType;
    };
  }
}

/**
 * Extensión de historial ProseMirror autónoma para DocumentEditor.
 */
export const DocumentHistoryExtension = Extension.create({
  name: "documentHistory",

  addCommands() {
    return {
      undo:
        () =>
          ({ state, dispatch }) => {
            return undo(state, dispatch);
          },
      redo:
        () =>
          ({ state, dispatch }) => {
            return redo(state, dispatch);
          },
    };
  },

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

export interface CreateDocumentExtensionsOptions {
  features: DocumentFeatures;
  tabKeyBehavior?: "navigate-form" | "indent-paragraphs";
}

/**
 * Fábrica de extensiones para DocumentEditor.
 */
export function createDocumentExtensions({
  features,
  tabKeyBehavior = "navigate-form",
}: CreateDocumentExtensionsOptions): Extensions {
  const extensions: Extensions = [
    Document,
    Paragraph,
    Text,
  ];

  if (features.headings !== false) {
    const levels: Level[] = Array.isArray(features.headings)
      ? (features.headings as Level[])
      : [1, 2, 3, 4, 5, 6];

    extensions.push(
      Heading.configure({
        levels,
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

  if (features.strike) {
    extensions.push(Strike);
  }

  if (features.bulletList || features.orderedList) {
    extensions.push(ListItem);
    extensions.push(ListKeymap);

    if (features.bulletList) {
      extensions.push(BulletList);
    }

    if (features.orderedList) {
      extensions.push(OrderedList);
    }
  }

  if (features.textAlign !== false) {
    const alignments = Array.isArray(features.textAlign)
      ? features.textAlign
      : ["left", "center", "right", "justify"];

    extensions.push(
      TextAlign.configure({
        types: ["heading", "paragraph"],
        alignments,
      }),
    );
  }

  if (features.textColor) {
    extensions.push(TextColorExtension);
  }

  if (features.textHighlight) {
    extensions.push(TextHighlightExtension);
  }

  if (features.history) {
    extensions.push(DocumentHistoryExtension);
  }

  // Fase 2: Herramientas tipográficas y formato avanzado
  if (features.lineHeight) {
    const lineHeights = Array.isArray(features.lineHeight)
      ? features.lineHeight
      : ["1", "1.15", "1.5", "2"];
    extensions.push(
      LineHeightExtension.configure({
        lineHeights,
      }),
    );
  }

  if (features.paragraphSpacing) {
    extensions.push(ParagraphSpacingExtension);
  }

  if (features.indent || features.firstLineIndent) {
    extensions.push(
      IndentationExtension.configure({
        allowLeftRightIndent: features.indent !== false,
        allowFirstLineIndent: features.firstLineIndent !== false,
        tabKeyBehavior,
      }),
    );
  }

  // Fase 3A: Soporte de imágenes documentales
  if (features.images) {
    extensions.push(DocumentImageExtension);
  }

  // Fase B + Fase 5.2.5: Soporte de citas en bloque con autoría editable
  if (features.blockquote) {
    extensions.push(EditorialBlockquoteExtension);
  }

  // Fase B: Soporte de separadores horizontales
  if (features.horizontalRule) {
    extensions.push(HorizontalRule);
  }

  // Fase B: Soporte de enlaces con política de seguridad estricta
  if (features.link) {
    extensions.push(
      Link.configure({
        openOnClick: false,
        autolink: true,
        defaultProtocol: "https",
        validate: (href) => isValidLinkHref(href),
        HTMLAttributes: {
          rel: "noopener noreferrer",
          target: "_blank",
          class: "doc-link",
        },
      }),
    );
  }

  // Fase 4.2: Soporte de composiciones editoriales multi-columna
  if (features.columns) {
    extensions.push(EditorialColumnsExtension, EditorialColumnExtension);
  }

  // Fase 4.3: Soporte de galerías editoriales nativas
  if (features.gallery || features.images) {
    extensions.push(EditorialGalleryExtension);
  }

  // Fase 5.5: Soporte de bloques editoriales de video (YouTube)
  if (features.video) {
    extensions.push(EditorialVideoExtension);
  }

  // Soporte de Live Preview de formatos efímeros (Decorations)
  extensions.push(LivePreviewExtension);

  return extensions;
}

export {
  LivePreviewExtension,
  type FormatPreviewSpec,
  livePreviewPluginKey,
  TextColorExtension,
  TextHighlightExtension,
  DOCUMENT_COLOR_PALETTE,
  DOCUMENT_HIGHLIGHT_PALETTE,
  LineHeightExtension,
  ParagraphSpacingExtension,
  PARAGRAPH_SPACING_PRESETS,
  IndentationExtension,
  MIN_INDENT_LEVEL,
  MAX_INDENT_LEVEL,
  INDENT_STEP_PX,
  DocumentImageExtension,
  type DocumentImageOptions,
  EditorialColumnsExtension,
  EditorialColumnExtension,
  EditorialGalleryExtension,
  EditorialBlockquoteExtension,
  EditorialVideoExtension,
  Blockquote,
  HorizontalRule,
  Link,
};
