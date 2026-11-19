import { Extension } from "@tiptap/core";

export type ParagraphSpacingValue = "0px" | "4px" | "8px" | "16px" | "24px";

export interface ParagraphSpacingOptions {
  types: string[];
  spacingValues: string[];
  defaultMarginTop: string | null;
  defaultMarginBottom: string | null;
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    paragraphSpacing: {
      /**
       * Establece el margen superior (espacio anterior) en los bloques seleccionados.
       */
      setMarginTop: (value: string) => ReturnType;
      /**
       * Restablece el margen superior eliminando el estilo inline.
       */
      unsetMarginTop: () => ReturnType;
      /**
       * Establece el margen inferior (espacio posterior) en los bloques seleccionados.
       */
      setMarginBottom: (value: string) => ReturnType;
      /**
       * Restablece el margen inferior eliminando el estilo inline.
       */
      unsetMarginBottom: () => ReturnType;
      /**
       * Establece simultáneamente espacio anterior y/o posterior.
       */
      setParagraphSpacing: (spacing: {
        top?: string;
        bottom?: string;
      }) => ReturnType;
      /**
       * Restablece tanto el margen superior como el inferior eliminando los estilos inline.
       */
      unsetParagraphSpacing: () => ReturnType;
    };
  }
}

export const ParagraphSpacing = Extension.create<ParagraphSpacingOptions>({
  name: "paragraphSpacing",

  addOptions() {
    return {
      types: ["paragraph", "heading"],
      spacingValues: ["0px", "4px", "8px", "16px", "24px"],
      defaultMarginTop: null,
      defaultMarginBottom: null,
    };
  },

  addGlobalAttributes() {
    return [
      {
        types: this.options.types,
        attributes: {
          marginTop: {
            default: this.options.defaultMarginTop,
            parseHTML: (element) => {
              const raw = element.style.marginTop?.trim();
              if (!raw || raw === "initial" || raw === "inherit") {
                return this.options.defaultMarginTop;
              }
              return raw;
            },
            renderHTML: (attributes) => {
              if (!attributes.marginTop) {
                return {};
              }
              return {
                style: `margin-top: ${attributes.marginTop}`,
              };
            },
          },
          marginBottom: {
            default: this.options.defaultMarginBottom,
            parseHTML: (element) => {
              const raw = element.style.marginBottom?.trim();
              if (!raw || raw === "initial" || raw === "inherit") {
                return this.options.defaultMarginBottom;
              }
              return raw;
            },
            renderHTML: (attributes) => {
              if (!attributes.marginBottom) {
                return {};
              }
              return {
                style: `margin-bottom: ${attributes.marginBottom}`,
              };
            },
          },
        },
      },
    ];
  },

  addCommands() {
    return {
      setMarginTop:
        (value: string) =>
        ({ commands }) => {
          return this.options.types
            .map((type) => commands.updateAttributes(type, { marginTop: value }))
            .some((res) => res);
        },

      unsetMarginTop:
        () =>
        ({ commands }) => {
          return this.options.types
            .map((type) => commands.resetAttributes(type, "marginTop"))
            .some((res) => res);
        },

      setMarginBottom:
        (value: string) =>
        ({ commands }) => {
          return this.options.types
            .map((type) =>
              commands.updateAttributes(type, { marginBottom: value }),
            )
            .some((res) => res);
        },

      unsetMarginBottom:
        () =>
        ({ commands }) => {
          return this.options.types
            .map((type) => commands.resetAttributes(type, "marginBottom"))
            .some((res) => res);
        },

      setParagraphSpacing:
        ({ top, bottom }) =>
        ({ commands }) => {
          const attrs: Record<string, string> = {};
          if (top !== undefined) attrs.marginTop = top;
          if (bottom !== undefined) attrs.marginBottom = bottom;

          return this.options.types
            .map((type) => commands.updateAttributes(type, attrs))
            .some((res) => res);
        },

      unsetParagraphSpacing:
        () =>
        ({ commands }) => {
          return this.options.types
            .map((type) =>
              commands.resetAttributes(type, ["marginTop", "marginBottom"]),
            )
            .some((res) => res);
        },
    };
  },
});

export default ParagraphSpacing;

