import { Mark, mergeAttributes } from "@tiptap/core";

export interface FontSizeOptions {
  HTMLAttributes: Record<string, unknown>;
  defaultSize?: string;
}

export const FONT_SIZE_PRESETS = [
  { label: "Predeterminado", value: "" },
  { label: "12 px — Muy pequeño", value: "12px" },
  { label: "14 px — Pequeño", value: "14px" },
  { label: "16 px — Normal", value: "16px" },
  { label: "18 px — Editorial", value: "18px" },
  { label: "20 px — Mediano", value: "20px" },
  { label: "24 px — Grande", value: "24px" },
  { label: "28 px — Muy grande", value: "28px" },
  { label: "32 px — Extra grande", value: "32px" },
  { label: "36 px — Título", value: "36px" },
] as const;

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    fontSize: {
      /**
       * Aplica un tamaño de fuente inline al texto seleccionado o al cursor activo.
       * Si se pasa un valor vacío o null, elimina el formato de tamaño.
       */
      setFontSize: (size: string) => ReturnType;
      /**
       * Restablece el tamaño de fuente inline recuperando el estilo editorial predeterminado.
       */
      unsetFontSize: () => ReturnType;
    };
  }
}

/**
 * Extensión de TipTap para gestionar tamaño de fuente inline (font-size)
 * mediante marcas ProseMirror sin mutar la jerarquía de bloques ni eliminar otros formatos.
 */
export const FontSize = Mark.create<FontSizeOptions>({
  name: "fontSize",

  addOptions() {
    return {
      HTMLAttributes: {},
      defaultSize: undefined,
    };
  },

  addAttributes() {
    return {
      size: {
        default: null,
        parseHTML: (element) => element.style.fontSize || null,
        renderHTML: (attributes) => {
          if (!attributes.size) {
            return {};
          }
          return {
            style: `font-size: ${attributes.size}`,
          };
        },
      },
    };
  },

  parseHTML() {
    return [
      {
        style: "font-size",
        consuming: false,
        getAttrs: (value) => {
          if (!value) return false;
          return { size: typeof value === "string" ? value : String(value) };
        },
      },
      {
        tag: "span",
        consuming: false,
        getAttrs: (element) => {
          const fontSize = (element as HTMLElement).style?.fontSize;
          return fontSize ? { size: fontSize } : false;
        },
      },
      {
        tag: "font[size]",
        getAttrs: (element) => {
          const sizeAttr = (element as HTMLElement).getAttribute("size");
          if (!sizeAttr) return false;
          // Mapeo básico de tamaños tradicionales de HTML <font size="1-7">
          const sizeMap: Record<string, string> = {
            "1": "12px",
            "2": "14px",
            "3": "16px",
            "4": "18px",
            "5": "24px",
            "6": "32px",
            "7": "36px",
          };
          return { size: sizeMap[sizeAttr] || `${sizeAttr}px` };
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
      setFontSize:
        (size: string) =>
        ({ commands }) => {
          if (!size) {
            return commands.unsetMark(this.name);
          }
          return commands.setMark(this.name, { size });
        },
      unsetFontSize:
        () =>
        ({ commands }) => {
          return commands.unsetMark(this.name);
        },
    };
  },
});

