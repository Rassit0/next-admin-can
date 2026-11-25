import { Extension, type CommandProps } from "@tiptap/core";

export type LineHeightValue = "1" | "1.15" | "1.5" | "2";

export interface LineHeightOptions {
  types: string[];
  lineHeights: string[];
  defaultLineHeight: string | null;
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    lineHeight: {
      /**
       * Establece el interlineado en los bloques seleccionados.
       */
      setLineHeight: (lineHeight: string) => ReturnType;
      /**
       * Restablece el interlineado eliminando el estilo y atributo inline.
       */
      unsetLineHeight: () => ReturnType;
    };
  }
}

export const LineHeightExtension = Extension.create<LineHeightOptions>({
  name: "lineHeight",

  addOptions() {
    return {
      types: ["paragraph", "heading"],
      lineHeights: ["1", "1.15", "1.5", "2"],
      defaultLineHeight: null,
    };
  },

  addGlobalAttributes() {
    return [
      {
        types: this.options.types,
        attributes: {
          lineHeight: {
            default: this.options.defaultLineHeight,
            parseHTML: (element) => {
              const raw = element.style.lineHeight?.trim();
              if (
                !raw ||
                raw === "normal" ||
                raw === "initial" ||
                raw === "inherit"
              ) {
                return this.options.defaultLineHeight;
              }
              return raw;
            },
            renderHTML: (attributes) => {
              if (!attributes.lineHeight) {
                return {};
              }
              return {
                style: `line-height: ${attributes.lineHeight}`,
              };
            },
          },
        },
      },
    ];
  },

  addCommands() {
    return {
      setLineHeight:
        (lineHeight: string) =>
            ({ tr, state, dispatch }: CommandProps) => {
              const { selection } = state;
              const { from, to, empty } = selection;
              let hasApplicableBlock = false;

              if (empty) {
                const $pos = selection.$from;
                for (let depth = $pos.depth; depth > 0; depth--) {
                  const node = $pos.node(depth);
                  if (this.options.types.includes(node.type.name)) {
                    hasApplicableBlock = true;
                    if (dispatch) {
                      const nodePos = $pos.before(depth);
                      tr.setNodeMarkup(nodePos, undefined, {
                        ...node.attrs,
                        lineHeight,
                      });
                    }
                    break;
                  }
                }
                return hasApplicableBlock;
              }

              state.doc.nodesBetween(from, to, (node, pos) => {
                if (!this.options.types.includes(node.type.name)) return;
                if (to <= pos || from >= pos + node.nodeSize) return false;

                hasApplicableBlock = true;
                if (dispatch) {
                  tr.setNodeMarkup(pos, undefined, {
                    ...node.attrs,
                    lineHeight,
                  });
                }
              });

              return hasApplicableBlock;
            },

              unsetLineHeight:
            () =>
                ({ tr, state, dispatch }: CommandProps) => {
                  const { selection } = state;
                  const { from, to, empty } = selection;
                  let hasApplicableBlock = false;

                  if (empty) {
                    const $pos = selection.$from;
                    for (let depth = $pos.depth; depth > 0; depth--) {
                      const node = $pos.node(depth);
                      if (this.options.types.includes(node.type.name)) {
                        hasApplicableBlock = true;
                        if (dispatch && node.attrs.lineHeight !== null) {
                          const nodePos = $pos.before(depth);
                          tr.setNodeMarkup(nodePos, undefined, {
                            ...node.attrs,
                            lineHeight: null,
                          });
                        }
                        break;
                      }
                    }
                    return hasApplicableBlock;
                  }

                  state.doc.nodesBetween(from, to, (node, pos) => {
                    if (!this.options.types.includes(node.type.name)) return;
                    if (to <= pos || from >= pos + node.nodeSize) return false;

                    hasApplicableBlock = true;
                    if (dispatch && node.attrs.lineHeight !== null) {
                      tr.setNodeMarkup(pos, undefined, {
                        ...node.attrs,
                        lineHeight: null,
                      });
                    }
                  });

                  return hasApplicableBlock;
                },
    };
          },
    });

export default LineHeightExtension;
