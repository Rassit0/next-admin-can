import { mergeAttributes } from "@tiptap/core";
import { Blockquote } from "@tiptap/extension-blockquote";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { EditorialBlockquoteView } from "../views/EditorialBlockquoteView";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    editorialBlockquote: {
      /**
       * Actualiza o limpia la autoría opcional de la cita en bloque activa.
       */
      setBlockquoteAuthor: (author: string | null) => ReturnType;
    };
  }
}

/**
 * Extensión editorial de cita (`blockquote`) con soporte nativo y persistente para `author`.
 * Mantiene 100% compatibilidad con el nodo `blockquote` de TipTap y con citas sin autor.
 */
export const EditorialBlockquoteExtension = Blockquote.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      author: {
        default: null,
        parseHTML: (element: HTMLElement) => {
          const dataAuthor = element.getAttribute("data-author")?.trim();
          if (dataAuthor) {
            return dataAuthor;
          }
          const cite = element.querySelector("cite");
          const citeText = cite?.textContent?.trim();
          return citeText || null;
        },
        renderHTML: (attributes: Record<string, unknown>) => {
          const author =
            typeof attributes.author === "string"
              ? attributes.author.trim()
              : "";
          if (!author) {
            return {};
          }
          return {
            "data-author": author,
          };
        },
      },
    };
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "blockquote",
      mergeAttributes(this.options.HTMLAttributes, HTMLAttributes),
      0,
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(EditorialBlockquoteView);
  },

  addCommands() {
    return {
      ...this.parent?.(),
      setBlockquoteAuthor:
        (author: string | null) =>
        ({ commands }) => {
          const normalized =
            typeof author === "string" && author.trim() ? author.trim() : null;
          return commands.updateAttributes(this.name, { author: normalized });
        },
    };
  },
});
