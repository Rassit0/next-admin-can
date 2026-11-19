import { Mark, mergeAttributes } from "@tiptap/core";
import { type ColorSwatch, normalizeColor } from "./text-color";

export interface TextHighlightOptions {
  HTMLAttributes: Record<string, unknown>;
}

export const TEXT_HIGHLIGHT_PALETTE: ColorSwatch[] = [
  { name: "Amarillo resaltador", value: "#fef08a" },
  { name: "Verde menta", value: "#bbf7d0" },
  { name: "Celeste suave", value: "#bae6fd" },
  { name: "Naranja pastel", value: "#fed7aa" },
  { name: "Rosa tenue", value: "#fbcfe8" },
  { name: "Lavanda / Violeta", value: "#e9d5ff" },
  { name: "Gris sutil", value: "#f1f5f9" },
  { name: "Pizarra tenue", value: "#334155" },
];

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    textHighlight: {
      /**
       * Aplica un color de fondo o resaltado inline (background-color) al texto seleccionado.
       * Si se pasa un valor vacío o null, elimina el resaltado.
       */
      setTextHighlight: (color: string) => ReturnType;
      /**
       * Elimina el fondo de resaltado sin alterar el color del texto ni otros formatos.
       */
      unsetTextHighlight: () => ReturnType;
      /**
       * Alterna el resaltado de texto con un color opcional (por defecto amarillo #fef08a).
       */
      toggleTextHighlight: (attributes?: { color?: string }) => ReturnType;
    };
  }
}

/**
 * Extensión de TipTap para gestionar resaltado de texto (background-color)
 * mediante marcas ProseMirror sin alterar otros formatos inline ni atributos de bloque.
 * Representado en HTML con etiquetas <span> compatibles con el sanitizador.
 */
export const TextHighlight = Mark.create<TextHighlightOptions>({
  name: "textHighlight",

  addOptions() {
    return {
      HTMLAttributes: {},
    };
  },

  addAttributes() {
    return {
      color: {
        default: null,
        parseHTML: (element) =>
          element.style.backgroundColor || element.style.background || null,
        renderHTML: (attributes) => {
          if (!attributes.color) {
            return {};
          }
          return {
            style: `background-color: ${attributes.color}`,
          };
        },
      },
    };
  },

  parseHTML() {
    return [
      {
        style: "background-color",
        consuming: false,
        getAttrs: (value) => {
          const normalized = normalizeColor(value as string);
          return normalized ? { color: normalized } : false;
        },
      },
      {
        style: "background",
        consuming: false,
        getAttrs: (value) => {
          const normalized = normalizeColor(value as string);
          return normalized ? { color: normalized } : false;
        },
      },
      {
        tag: "span",
        consuming: false,
        getAttrs: (element) => {
          const bg =
            (element as HTMLElement).style?.backgroundColor ||
            (element as HTMLElement).style?.background;
          const normalized = normalizeColor(bg);
          return normalized ? { color: normalized } : false;
        },
      },
      {
        tag: "mark",
        getAttrs: (element) => {
          const bg =
            (element as HTMLElement).style?.backgroundColor ||
            (element as HTMLElement).style?.background;
          return { color: normalizeColor(bg) || "#fef08a" };
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "span",
      mergeAttributes(this.options.HTMLAttributes, HTMLAttributes),
      0,
    ];
  },

  addCommands() {
    return {
      setTextHighlight:
        (color: string) =>
        ({ commands }) => {
          const normalized = normalizeColor(color);
          if (!normalized) {
            return commands.unsetMark(this.name);
          }
          return commands.setMark(this.name, { color: normalized });
        },
      unsetTextHighlight:
        () =>
        ({ commands }) => {
          return commands.unsetMark(this.name);
        },
      toggleTextHighlight:
        (attributes) =>
        ({ commands }) => {
          const normalized = normalizeColor(attributes?.color) || "#fef08a";
          return commands.toggleMark(this.name, { color: normalized });
        },
    };
  },
});

