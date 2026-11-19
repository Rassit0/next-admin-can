import { Mark, mergeAttributes } from "@tiptap/core";

export interface TextColorOptions {
  HTMLAttributes: Record<string, unknown>;
}

export interface ColorSwatch {
  name: string;
  value: string;
}

/**
 * Normaliza cualquier formato de color CSS (hexadecimal o rgb(r, g, b))
 * a una cadena hexadecimal consistente en minúsculas (#rrggbb).
 */
export function normalizeColor(
  color: string | null | undefined,
): string | null {
  if (!color) return null;
  const trimmed = color.trim();
  if (trimmed.startsWith("#")) {
    return trimmed.toLowerCase();
  }
  const match = trimmed.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
  if (match) {
    const r = parseInt(match[1], 10).toString(16).padStart(2, "0");
    const g = parseInt(match[2], 10).toString(16).padStart(2, "0");
    const b = parseInt(match[3], 10).toString(16).padStart(2, "0");
    return `#${r}${g}${b}`.toLowerCase();
  }
  return trimmed;
}

export const TEXT_COLOR_PALETTE: ColorSwatch[] = [
  // Colores institucionales CAN
  { name: "Azul CAN", value: "#0d4eab" },
  { name: "Azul Marino", value: "#0a2540" },
  { name: "Azul Cielo", value: "#0284c7" },
  { name: "Cian Neón", value: "#00b4d8" },
  // Escala neutra
  { name: "Negro Editorial", value: "#0f172a" },
  { name: "Gris Oscuro", value: "#475569" },
  { name: "Gris Medio", value: "#94a3b8" },
  { name: "Blanco", value: "#ffffff" },
  // Semánticos / Acentos
  { name: "Rojo Urgente", value: "#dc2626" },
  { name: "Naranja Alerta", value: "#ea580c" },
  { name: "Verde Éxito", value: "#16a34a" },
  { name: "Dorado / Ámbar", value: "#d97706" },
];

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    textColor: {
      /**
       * Aplica un color de texto inline (color) al texto seleccionado o al cursor activo.
       * Si se pasa un valor vacío o null, elimina el formato de color.
       */
      setTextColor: (color: string) => ReturnType;
      /**
       * Restablece el color del texto recuperando el estilo editorial predeterminado.
       */
      unsetTextColor: () => ReturnType;
    };
  }
}

/**
 * Extensión de TipTap para gestionar color de texto inline (color)
 * mediante marcas ProseMirror sin alterar otros formatos inline ni atributos de bloque.
 */
export const TextColor = Mark.create<TextColorOptions>({
  name: "textColor",

  addOptions() {
    return {
      HTMLAttributes: {},
    };
  },

  addAttributes() {
    return {
      color: {
        default: null,
        parseHTML: (element) => element.style.color || null,
        renderHTML: (attributes) => {
          if (!attributes.color) {
            return {};
          }
          return {
            style: `color: ${attributes.color}`,
          };
        },
      },
    };
  },

  parseHTML() {
    return [
      {
        style: "color",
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
          const color = (element as HTMLElement).style?.color;
          const normalized = normalizeColor(color);
          return normalized ? { color: normalized } : false;
        },
      },
      {
        tag: "font[color]",
        getAttrs: (element) => {
          const color = (element as HTMLElement).getAttribute("color");
          const normalized = normalizeColor(color);
          return normalized ? { color: normalized } : false;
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
      setTextColor:
        (color: string) =>
        ({ commands }) => {
          const normalized = normalizeColor(color);
          if (!normalized) {
            return commands.unsetMark(this.name);
          }
          return commands.setMark(this.name, { color: normalized });
        },
      unsetTextColor:
        () =>
        ({ commands }) => {
          return commands.unsetMark(this.name);
        },
    };
  },
});

