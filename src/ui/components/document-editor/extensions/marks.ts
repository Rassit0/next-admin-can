import { Mark, mergeAttributes } from "@tiptap/core";

export interface ColorSwatch {
  name: string;
  value: string;
}

export const DOCUMENT_COLOR_PALETTE: ColorSwatch[] = [
  { name: "Por defecto", value: "inherit" },
  { name: "Negro", value: "#000000" },
  { name: "Gris Oscuro", value: "#4b5563" },
  { name: "Gris Claro", value: "#9ca3af" },
  { name: "Azul CAN", value: "#0d4eab" },
  { name: "Azul Marino", value: "#0a2540" },
  { name: "Azul Cielo", value: "#0284c7" },
  { name: "Cian Neón", value: "#00b4d8" },
  { name: "Verde Éxito", value: "#16a34a" },
  { name: "Amarillo Alerta", value: "#ca8a04" },
  { name: "Rojo Peligro", value: "#dc2626" },
];

export const DOCUMENT_HIGHLIGHT_PALETTE: ColorSwatch[] = [
  { name: "Sin resaltado", value: "transparent" },
  { name: "Amarillo Suave", value: "#fef08a" },
  { name: "Verde Suave", value: "#bbf7d0" },
  { name: "Cian Suave", value: "#bae6fd" },
  { name: "Rosa Suave", value: "#fbcfe8" },
  { name: "Naranja Suave", value: "#fed7aa" },
];

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    textColor: {
      setTextColor: (color: string) => ReturnType;
      unsetTextColor: () => ReturnType;
    };
    textHighlight: {
      setTextHighlight: (color: string) => ReturnType;
      unsetTextHighlight: () => ReturnType;
      toggleTextHighlight: (attributes?: { color?: string }) => ReturnType;
    };
  }
}

export const TextColorExtension = Mark.create({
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
          if (!attributes.color || attributes.color === "inherit") {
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
        tag: "span[style*='color']",
        getAttrs: (element) => {
          const style = (element as HTMLElement).style.color;
          return style ? { color: style } : false;
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes(this.options.HTMLAttributes, HTMLAttributes), 0];
  },

  addCommands() {
    return {
      setTextColor:
        (color: string) =>
        ({ chain }) => {
          if (color === "inherit" || !color) {
            return chain().unsetMark(this.name).run();
          }
          return chain().setMark(this.name, { color }).run();
        },
      unsetTextColor:
        () =>
        ({ chain }) => {
          return chain().unsetMark(this.name).run();
        },
    };
  },
});

export const TextHighlightExtension = Mark.create({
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
        parseHTML: (element) => element.style.backgroundColor || null,
        renderHTML: (attributes) => {
          if (!attributes.color || attributes.color === "transparent") {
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
        tag: "span[style*='background-color']",
        getAttrs: (element) => {
          const style = (element as HTMLElement).style.backgroundColor;
          return style ? { color: style } : false;
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes(this.options.HTMLAttributes, HTMLAttributes), 0];
  },

  addCommands() {
    return {
      setTextHighlight:
        (color: string) =>
        ({ chain }) => {
          if (color === "transparent" || !color) {
            return chain().unsetMark(this.name).run();
          }
          return chain().setMark(this.name, { color }).run();
        },
      unsetTextHighlight:
        () =>
        ({ chain }) => {
          return chain().unsetMark(this.name).run();
        },
    };
  },
});
