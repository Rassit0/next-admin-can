import { Extension, type CommandProps } from "@tiptap/core";

export type ParagraphSpacingPreset = "0px" | "4px" | "8px" | "12px" | "16px" | "24px" | "32px";

export const PARAGRAPH_SPACING_PRESETS: ParagraphSpacingPreset[] = [
  "0px",
  "4px",
  "8px",
  "12px",
  "16px",
  "24px",
  "32px",
];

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

export const ParagraphSpacingExtension = Extension.create<ParagraphSpacingOptions>({
  name: "paragraphSpacing",

      addOptions() {
        return {
          types: ["paragraph", "heading"],
          spacingValues: PARAGRAPH_SPACING_PRESETS,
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
                            if (!raw || raw === "initial" || raw === "inherit" || raw === "0px" || raw === "0") {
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
                      if (!raw || raw === "initial" || raw === "inherit" || raw === "0px" || raw === "0") {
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
                                      marginTop: value,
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
                                      marginTop: value,
                                    });
                                  }
                                });

                                return hasApplicableBlock;
                              },

  unsetMarginTop:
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
                    if (dispatch && node.attrs.marginTop !== null) {
                      const nodePos = $pos.before(depth);
                      tr.setNodeMarkup(nodePos, undefined, {
                        ...node.attrs,
                        marginTop: null,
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
                    if (dispatch && node.attrs.marginTop !== null) {
                      tr.setNodeMarkup(pos, undefined, {
                        ...node.attrs,
                        marginTop: null,
                      });
                    }
                  });

                  return hasApplicableBlock;
                },

setMarginBottom:
(value: string) =>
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
              marginBottom: value,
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
          marginBottom: value,
        });
      }
    });

    return hasApplicableBlock;
  },

  unsetMarginBottom:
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
            if (dispatch && node.attrs.marginBottom !== null) {
              const nodePos = $pos.before(depth);
              tr.setNodeMarkup(nodePos, undefined, {
                ...node.attrs,
                marginBottom: null,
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
          if (dispatch && node.attrs.marginBottom !== null) {
            tr.setNodeMarkup(pos, undefined, {
              ...node.attrs,
              marginBottom: null,
            });
          }
        });

        return hasApplicableBlock;
      },

      setParagraphSpacing:
    ({ top, bottom }) =>
      ({ tr, state, dispatch }: CommandProps) => {
        const { selection } = state;
        const { from, to, empty } = selection;
        let hasApplicableBlock = false;

        const applyAttrs = (existingAttrs: Record<string, unknown>) => {
          const updated = { ...existingAttrs };
          if (top !== undefined) updated.marginTop = top || null;
          if (bottom !== undefined) updated.marginBottom = bottom || null;
          return updated;
        };

        if (empty) {
          const $pos = selection.$from;
          for (let depth = $pos.depth; depth > 0; depth--) {
            const node = $pos.node(depth);
            if (this.options.types.includes(node.type.name)) {
              hasApplicableBlock = true;
              if (dispatch) {
                const nodePos = $pos.before(depth);
                tr.setNodeMarkup(nodePos, undefined, applyAttrs(node.attrs));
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
            tr.setNodeMarkup(pos, undefined, applyAttrs(node.attrs));
          }
        });

        return hasApplicableBlock;
      },

      unsetParagraphSpacing:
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
              if (dispatch) {
                const nodePos = $pos.before(depth);
                tr.setNodeMarkup(nodePos, undefined, {
                  ...node.attrs,
                  marginTop: null,
                  marginBottom: null,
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
      marginTop: null,
      marginBottom: null,
    });
  }
});

return hasApplicableBlock;
        },
    };
  },
});

export default ParagraphSpacingExtension;
