import { Extension, type CommandProps } from "@tiptap/core";
import type { ResolvedPos } from "@tiptap/pm/model";

export const MIN_INDENT_LEVEL = 0;
export const MAX_INDENT_LEVEL = 8;
export const INDENT_STEP_PX = 24;

export interface IndentationOptions {
  allowLeftRightIndent: boolean;
  allowFirstLineIndent: boolean;
  tabKeyBehavior?: "navigate-form" | "indent-paragraphs";
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    indentation: {
      /** Sangría izquierda */
      increaseIndentLeft: () => ReturnType;
      decreaseIndentLeft: () => ReturnType;
      setIndentLeft: (level: number) => ReturnType;
      unsetIndentLeft: () => ReturnType;

      /** Sangría derecha */
      increaseIndentRight: () => ReturnType;
      decreaseIndentRight: () => ReturnType;
      setIndentRight: (level: number) => ReturnType;
      unsetIndentRight: () => ReturnType;

      /** Shorthands estándar */
      increaseIndent: () => ReturnType;
      decreaseIndent: () => ReturnType;

      /** Sangría de primera línea */
      increaseFirstLineIndent: () => ReturnType;
      decreaseFirstLineIndent: () => ReturnType;
      setFirstLineIndent: (value: number | string) => ReturnType;
      unsetFirstLineIndent: () => ReturnType;
      toggleFirstLineIndent: () => ReturnType;

      /** Restablecimiento de sangrías */
      resetIndentation: () => ReturnType;

      /** Restablecimiento de formato avanzado de párrafo */
      resetParagraphFormatting: () => ReturnType;
    };
  }
}

      /**
       * Determina si una posición está contenida dentro de un elemento de lista (listItem).
       * Para evitar alterar accidentalmente la estructura de viñetas o numeración.
       */
      function isInsideListItem($pos: ResolvedPos): boolean {
        for (let depth = $pos.depth; depth > 0; depth--) {
          if ($pos.node(depth).type.name === "listItem") {
            return true;
          }
        }
        return false;
      }

      export const IndentationExtension = Extension.create<IndentationOptions>({
        name: "indentation",

        addOptions() {
          return {
            allowLeftRightIndent: true,
            allowFirstLineIndent: true,
            tabKeyBehavior: "navigate-form",
          };
        },

        addGlobalAttributes() {
          return [
            {
              types: ["paragraph", "heading"],
              attributes: {
                indentLeft: {
                  default: null,
                  parseHTML: (element) => {
                    const dataAttr = element.getAttribute("data-indent-left");
                    if (dataAttr !== null) {
                      const parsed = parseInt(dataAttr, 10);
                      return isNaN(parsed) || parsed <= 0 ? null : Math.min(parsed, MAX_INDENT_LEVEL);
                    }
                    const ml = element.style.marginLeft?.trim();
                    if (ml && ml !== "0px" && ml !== "0") {
                      const px = parseFloat(ml);
                      const level = Math.min(MAX_INDENT_LEVEL, Math.max(0, Math.round(px / INDENT_STEP_PX)));
                      return level > 0 ? level : null;
                    }
                    return null;
                  },
                  renderHTML: (attributes) => {
                      const level = attributes.indentLeft;
                      if (!level || typeof level !== "number" || level <= 0) {
                        return {};
                      }
                      return {
                        "data-indent-left": String(level),
                        style: `margin-left: ${level * INDENT_STEP_PX}px`,
                      };
                    },
                },
                indentRight: {
                  default: null,
                  parseHTML: (element) => {
                    const dataAttr = element.getAttribute("data-indent-right");
                    if (dataAttr !== null) {
                      const parsed = parseInt(dataAttr, 10);
                      return isNaN(parsed) || parsed <= 0 ? null : Math.min(parsed, MAX_INDENT_LEVEL);
                    }
                    const mr = element.style.marginRight?.trim();
                    if (mr && mr !== "0px" && mr !== "0") {
                      const px = parseFloat(mr);
                      const level = Math.min(MAX_INDENT_LEVEL, Math.max(0, Math.round(px / INDENT_STEP_PX)));
                      return level > 0 ? level : null;
                    }
                    return null;
                  },
                  renderHTML: (attributes) => {
                      const level = attributes.indentRight;
                      if (!level || typeof level !== "number" || level <= 0) {
                        return {};
                      }
                      return {
                        "data-indent-right": String(level),
                        style: `margin-right: ${level * INDENT_STEP_PX}px`,
                      };
                    },
                },
              },
            },
            {
              types: ["paragraph"],
              attributes: {
                firstLineIndent: {
                  default: null,
                  parseHTML: (element) => {
                      const dataAttr = element.getAttribute("data-first-line-indent");
                      if (dataAttr) return dataAttr;
                      const ti = element.style.textIndent?.trim();
                      if (ti && ti !== "0px" && ti !== "0") {
                        return ti;
                      }
                      return null;
                    },
                  renderHTML: (attributes) => {
                    const val = attributes.firstLineIndent;
                    if (!val) return {};
                    const styleVal = typeof val === "number" ? `${val * INDENT_STEP_PX}px` : val;
                    return {
                      "data-first-line-indent": String(val),
                      style: `text-indent: ${styleVal}`,
                    };
                  },
                },
              },
            },
          ];
        },

        addCommands() {
          return {
              increaseIndentLeft:
        () =>
        ({ tr, state, dispatch }: CommandProps) => {
          if (!this.options.allowLeftRightIndent) return false;
          const { selection } = state;
          const { from, to, empty } = selection;
          let changed = false;

          if (empty) {
            const $pos = selection.$from;
            if (isInsideListItem($pos)) return false;

            for (let depth = $pos.depth; depth > 0; depth--) {
              const node = $pos.node(depth);
                if (node.type.name === "paragraph" || node.type.name === "heading") {
                  const current = (node.attrs.indentLeft as number) || 0;
                  if (current >= MAX_INDENT_LEVEL) return false;
                  changed = true;
                  if (dispatch) {
                    const nodePos = $pos.before(depth);
                    tr.setNodeMarkup(nodePos, undefined, {
                      ...node.attrs,
                      indentLeft: current + 1,
                    });
                  }
                  break;
                }
              }
              return changed;
            }

            state.doc.nodesBetween(from, to, (node, pos) => {
              if (node.type.name !== "paragraph" && node.type.name !== "heading") return;
              if (to <= pos || from >= pos + node.nodeSize) return false;
              const $pos = state.doc.resolve(pos);
              if (isInsideListItem($pos)) return false;

                const current = (node.attrs.indentLeft as number) || 0;
                if (current < MAX_INDENT_LEVEL) {
                  changed = true;
                  if (dispatch) {
                    tr.setNodeMarkup(pos, undefined, {
                      ...node.attrs,
                      indentLeft: current + 1,
                    });
                  }
                }
              });

            return changed;
          },

          decreaseIndentLeft:
          () =>
              ({ tr, state, dispatch }: CommandProps) => {
                if (!this.options.allowLeftRightIndent) return false;
                const { selection } = state;
                const { from, to, empty } = selection;
                let changed = false;

                if (empty) {
                  const $pos = selection.$from;
                  if (isInsideListItem($pos)) return false;

                  for (let depth = $pos.depth; depth > 0; depth--) {
                    const node = $pos.node(depth);
                      if (node.type.name === "paragraph" || node.type.name === "heading") {
                        const current = (node.attrs.indentLeft as number) || 0;
                        if (current <= MIN_INDENT_LEVEL) return false;
                        changed = true;
                        if (dispatch) {
                          const nodePos = $pos.before(depth);
                          const nextVal = current - 1;
                          tr.setNodeMarkup(nodePos, undefined, {
                            ...node.attrs,
                            indentLeft: nextVal > 0 ? nextVal : null,
                          });
                        }
                        break;
                      }
                    }
                    return changed;
                  }

                  state.doc.nodesBetween(from, to, (node, pos) => {
                    if (node.type.name !== "paragraph" && node.type.name !== "heading") return;
                    if (to <= pos || from >= pos + node.nodeSize) return false;
                    const $pos = state.doc.resolve(pos);
                    if (isInsideListItem($pos)) return false;

                      const current = (node.attrs.indentLeft as number) || 0;
                      if (current > MIN_INDENT_LEVEL) {
                        changed = true;
                        if (dispatch) {
                          const nextVal = current - 1;
                          tr.setNodeMarkup(pos, undefined, {
                            ...node.attrs,
                            indentLeft: nextVal > 0 ? nextVal : null,
                          });
                        }
                      }
                    });

                  return changed;
                },

                  setIndentLeft:
                    (level: number) =>
                      ({ tr, state, dispatch }: CommandProps) => {
                        if (!this.options.allowLeftRightIndent) return false;
                        const clamped = Math.max(MIN_INDENT_LEVEL, Math.min(MAX_INDENT_LEVEL, level));
                        const val = clamped > 0 ? clamped : null;
                        const { selection } = state;
                        const { from, to, empty } = selection;
                        let changed = false;

                        if (empty) {
                          const $pos = selection.$from;
                          if (isInsideListItem($pos)) return false;

                          for (let depth = $pos.depth; depth > 0; depth--) {
                            const node = $pos.node(depth);
                              if (node.type.name === "paragraph" || node.type.name === "heading") {
                                changed = true;
                                if (dispatch) {
                                  const nodePos = $pos.before(depth);
                                  tr.setNodeMarkup(nodePos, undefined, {
                                    ...node.attrs,
                                    indentLeft: val,
                                  });
                                }
                                break;
                              }
                            }
                            return changed;
                          }

                          state.doc.nodesBetween(from, to, (node, pos) => {
                            if (node.type.name !== "paragraph" && node.type.name !== "heading") return;
                            if (to <= pos || from >= pos + node.nodeSize) return false;
                            const $pos = state.doc.resolve(pos);
                            if (isInsideListItem($pos)) return false;

                            changed = true;
                            if (dispatch) {
                              tr.setNodeMarkup(pos, undefined, {
                                ...node.attrs,
                                indentLeft: val,
                              });
                            }
                          });

                          return changed;
                        },

                        unsetIndentLeft:
                        () =>
                            ({ commands }: CommandProps) =>
                              commands.setIndentLeft(0),

                                  increaseIndent:
                                  () =>
                                    ({ commands }: CommandProps) =>
                                      commands.increaseIndentLeft(),

                            decreaseIndent:
                            () =>
                              ({ commands }: CommandProps) =>
                                commands.decreaseIndentLeft(),

                          increaseIndentRight:
                        () =>
                            ({ tr, state, dispatch }: CommandProps) => {
                              if (!this.options.allowLeftRightIndent) return false;
                              const { selection } = state;
                              const { from, to, empty } = selection;
                              let changed = false;

                              if (empty) {
                                const $pos = selection.$from;
                                if (isInsideListItem($pos)) return false;

                                for (let depth = $pos.depth; depth > 0; depth--) {
                                  const node = $pos.node(depth);
                                    if (node.type.name === "paragraph" || node.type.name === "heading") {
                                      const current = (node.attrs.indentRight as number) || 0;
                                      if (current >= MAX_INDENT_LEVEL) return false;
                                      changed = true;
                                      if (dispatch) {
                                        const nodePos = $pos.before(depth);
                                        tr.setNodeMarkup(nodePos, undefined, {
                                          ...node.attrs,
                                          indentRight: current + 1,
                                        });
                                      }
                                      break;
                                    }
                                  }
                                  return changed;
                                }

                                state.doc.nodesBetween(from, to, (node, pos) => {
                                  if (node.type.name !== "paragraph" && node.type.name !== "heading") return;
                                  if (to <= pos || from >= pos + node.nodeSize) return false;
                                  const $pos = state.doc.resolve(pos);
                                  if (isInsideListItem($pos)) return false;

                                    const current = (node.attrs.indentRight as number) || 0;
                                    if (current < MAX_INDENT_LEVEL) {
                                      changed = true;
                                      if (dispatch) {
                                        tr.setNodeMarkup(pos, undefined, {
                                          ...node.attrs,
                                          indentRight: current + 1,
                                        });
                                      }
                                    }
                                  });

                                return changed;
                              },

                              decreaseIndentRight:
                              () =>
                                  ({ tr, state, dispatch }: CommandProps) => {
                                    if (!this.options.allowLeftRightIndent) return false;
                                    const { selection } = state;
                                    const { from, to, empty } = selection;
                                    let changed = false;

                                    if (empty) {
                                      const $pos = selection.$from;
                                      if (isInsideListItem($pos)) return false;

                                      for (let depth = $pos.depth; depth > 0; depth--) {
                                        const node = $pos.node(depth);
                                          if (node.type.name === "paragraph" || node.type.name === "heading") {
                                            const current = (node.attrs.indentRight as number) || 0;
                                            if (current <= MIN_INDENT_LEVEL) return false;
                                            changed = true;
                                            if (dispatch) {
                                              const nodePos = $pos.before(depth);
                                              const nextVal = current - 1;
                                              tr.setNodeMarkup(nodePos, undefined, {
                                                ...node.attrs,
                                                indentRight: nextVal > 0 ? nextVal : null,
                                              });
                                            }
                                            break;
                                          }
                                        }
                                        return changed;
                                      }

                                      state.doc.nodesBetween(from, to, (node, pos) => {
                                        if (node.type.name !== "paragraph" && node.type.name !== "heading") return;
                                        if (to <= pos || from >= pos + node.nodeSize) return false;
                                        const $pos = state.doc.resolve(pos);
                                        if (isInsideListItem($pos)) return false;

                                          const current = (node.attrs.indentRight as number) || 0;
                                          if (current > MIN_INDENT_LEVEL) {
                                            changed = true;
                                            if (dispatch) {
                                              const nextVal = current - 1;
                                              tr.setNodeMarkup(pos, undefined, {
                                                ...node.attrs,
                                                indentRight: nextVal > 0 ? nextVal : null,
                                              });
                                            }
                                          }
                                        });

                                      return changed;
                                    },

                                    setIndentRight:
                                        (level: number) =>
                                          ({ tr, state, dispatch }: CommandProps) => {
                                            if (!this.options.allowLeftRightIndent) return false;
                                            const clamped = Math.max(MIN_INDENT_LEVEL, Math.min(MAX_INDENT_LEVEL, level));
                                            const val = clamped > 0 ? clamped : null;
                                            const { selection } = state;
                                            const { from, to, empty } = selection;
                                            let changed = false;

                                            if (empty) {
                                              const $pos = selection.$from;
                                              if (isInsideListItem($pos)) return false;

                                              for (let depth = $pos.depth; depth > 0; depth--) {
                                                const node = $pos.node(depth);
                                                  if (node.type.name === "paragraph" || node.type.name === "heading") {
                                                    changed = true;
                                                    if (dispatch) {
                                                      const nodePos = $pos.before(depth);
                                                      tr.setNodeMarkup(nodePos, undefined, {
                                                        ...node.attrs,
                                                        indentRight: val,
                                                      });
                                                    }
                                                    break;
                                                  }
                                                }
                                                return changed;
                                              }

                                              state.doc.nodesBetween(from, to, (node, pos) => {
                                                if (node.type.name !== "paragraph" && node.type.name !== "heading") return;
                                                if (to <= pos || from >= pos + node.nodeSize) return false;
                                                const $pos = state.doc.resolve(pos);
                                                if (isInsideListItem($pos)) return false;

                                                changed = true;
                                                if (dispatch) {
                                                  tr.setNodeMarkup(pos, undefined, {
                                                    ...node.attrs,
                                                    indentRight: val,
                                                  });
                                                }
                                              });

                                              return changed;
                                            },

                                            unsetIndentRight:
                                            () =>
                                                ({ commands }: CommandProps) =>
                                                  commands.setIndentRight(0),

                                                  setFirstLineIndent:
                                                (value: number | string) =>
                                                  ({ tr, state, dispatch }: CommandProps) => {
                                                    if (!this.options.allowFirstLineIndent) return false;
                                                    const { selection } = state;
                                                    const { from, to, empty } = selection;
                                                    let changed = false;

                                                    const val = typeof value === "number" && value <= 0 ? null : value === "0px" || value === "0" ? null : value;

                                                    if (empty) {
                                                      const $pos = selection.$from;
                                                      if (isInsideListItem($pos)) return false;

                                                      for (let depth = $pos.depth; depth > 0; depth--) {
                                                        const node = $pos.node(depth);
                                                            if (node.type.name === "paragraph") {
                                                              changed = true;
                                                              if (dispatch) {
                                                                const nodePos = $pos.before(depth);
                                                                tr.setNodeMarkup(nodePos, undefined, {
                                                                  ...node.attrs,
                                                                  firstLineIndent: val,
                                                                });
                                                              }
                                                              break;
                                                            }
                                                          }
                                                          return changed;
                                                        }

                                                        state.doc.nodesBetween(from, to, (node, pos) => {
                                                          if (node.type.name !== "paragraph") return;
                                                          if (to <= pos || from >= pos + node.nodeSize) return false;
                                                          const $pos = state.doc.resolve(pos);
                                                          if (isInsideListItem($pos)) return false;

                                                            changed = true;
                                                            if (dispatch) {
                                                              tr.setNodeMarkup(pos, undefined, {
                                                                ...node.attrs,
                                                                firstLineIndent: val,
                                                              });
                                                            }
                                                          });

                                                        return changed;
                                                      },

                                                          unsetFirstLineIndent:
                                                          () =>
                                                            ({ commands }: CommandProps) =>
                                                              commands.setFirstLineIndent(0),

                                                            toggleFirstLineIndent:
                                                          () =>
                                                            ({ tr, state, dispatch }: CommandProps) => {
                                                              if (!this.options.allowFirstLineIndent) return false;
                                                              const { selection } = state;
                                                              const $pos = selection.$from;
                                                              if (isInsideListItem($pos)) return false;

                                                                    for (let depth = $pos.depth; depth > 0; depth--) {
                                                                      const node = $pos.node(depth);
                                                                      if (node.type.name === "paragraph") {
                                                                        const current = node.attrs.firstLineIndent;
                                                                        const nextVal = current ? null : `${INDENT_STEP_PX}px`;
                                                                        if (dispatch) {
                                                                          const nodePos = $pos.before(depth);
                                                                          tr.setNodeMarkup(nodePos, undefined, {
                                                                            ...node.attrs,
                                                                            firstLineIndent: nextVal,
                                                                          });
                                                                        }
                                                                        return true;
                                                                      }
                                                                    }
                                                                    return false;
                                                                  },

                                                                  increaseFirstLineIndent:
                                                                  () =>
                                                                    ({ tr, state, dispatch }: CommandProps) => {
                                                                      if (!this.options.allowFirstLineIndent) return false;
                                                                      const { selection } = state;
                                                                      const $pos = selection.$from;
                                                                      if (isInsideListItem($pos)) return false;

                                                                      for (let depth = $pos.depth; depth > 0; depth--) {
                                                                        const node = $pos.node(depth);
                                                                        if (node.type.name === "paragraph") {
                                                                          const current = node.attrs.firstLineIndent;
                                                                          let currentPx = 0;
                                                                          if (typeof current === "number") currentPx = current * INDENT_STEP_PX;
                                                                          else if (typeof current === "string") currentPx = parseFloat(current) || 0;
                                                                          const nextPx = Math.min(currentPx + INDENT_STEP_PX, INDENT_STEP_PX * 4);
                                                                          if (dispatch) {
                                                                            const nodePos = $pos.before(depth);
                                                                            tr.setNodeMarkup(nodePos, undefined, {
                                                                              ...node.attrs,
                                                                              firstLineIndent: `${nextPx}px`,
                                                                            });
                                                                          }
                                                                          return true;
                                                                        }
                                                                      }
                                                                      return false;
                                                                    },

                                                                      decreaseFirstLineIndent:
                                                                      () =>
                                                                        ({ tr, state, dispatch }: CommandProps) => {
                                                                          if (!this.options.allowFirstLineIndent) return false;
                                                                          const { selection } = state;
                                                                          const $pos = selection.$from;
                                                                          if (isInsideListItem($pos)) return false;

                                                                            for (let depth = $pos.depth; depth > 0; depth--) {
                                                                              const node = $pos.node(depth);
                                                                              if (node.type.name === "paragraph") {
                                                                                const current = node.attrs.firstLineIndent;
                                                                                if (!current) return false;
                                                                                let currentPx = 0;
                                                                                if (typeof current === "number") currentPx = current * INDENT_STEP_PX;
                                                                                else if (typeof current === "string") currentPx = parseFloat(current) || 0;
                                                                                const nextPx = currentPx - INDENT_STEP_PX;
                                                                                if (dispatch) {
                                                                                  const nodePos = $pos.before(depth);
                                                                                  tr.setNodeMarkup(nodePos, undefined, {
                                                                                    ...node.attrs,
                                                                                    firstLineIndent: nextPx > 0 ? `${nextPx}px` : null,
                                                                                  });
                                                                                }
                                                                                return true;
                                                                              }
                                                                }
                                                                return false;
                                                              },

                                                              resetIndentation:
                                                              () =>
                                                                  ({ tr, state, dispatch }: CommandProps) => {
                                                                    const { selection } = state;
                                                                    const { from, to, empty } = selection;
                                                                    let changed = false;

                                                                    if (empty) {
                                                                      const $pos = selection.$from;
                                                                      for (let depth = $pos.depth; depth > 0; depth--) {
                                                                        const node = $pos.node(depth);
                                                                            if (node.type.name === "paragraph" || node.type.name === "heading") {
                                                                              changed = true;
                                                                              if (dispatch) {
                                                                                const nodePos = $pos.before(depth);
                                                                                tr.setNodeMarkup(nodePos, undefined, {
                                                                                  ...node.attrs,
                                                                                  indentLeft: null,
                                                                                  indentRight: null,
                                                                                  firstLineIndent: null,
                                                                                });
                                                                              }
                                                                              break;
                                                                            }
                                                                          }
                                                                          return changed;
                                                                        }

                                                                        state.doc.nodesBetween(from, to, (node, pos) => {
                                                                          if (node.type.name !== "paragraph" && node.type.name !== "heading") return;
                                                                          if (to <= pos || from >= pos + node.nodeSize) return false;

                                                                            changed = true;
                                                                            if (dispatch) {
                                                                              tr.setNodeMarkup(pos, undefined, {
                                                                                ...node.attrs,
                                                                                indentLeft: null,
                                                                                indentRight: null,
                                                                                firstLineIndent: null,
                                                                              });
                                                                            }
                                                                          });

                                                                        return changed;
                                                                      },

                                                                      resetParagraphFormatting:
                                                                      () =>
                                                                          ({ tr, state, dispatch }: CommandProps) => {
                                                                            const { selection } = state;
                                                                            const { from, to, empty } = selection;
                                                                            let changed = false;

                                                                            if (empty) {
                                                                              const $pos = selection.$from;
                                                                              for (let depth = $pos.depth; depth > 0; depth--) {
                                                                                const node = $pos.node(depth);
                                                                                  if (node.type.name === "paragraph" || node.type.name === "heading") {
                                                                                    changed = true;
                                                                                    if (dispatch) {
                                                                                      const nodePos = $pos.before(depth);
                                                                                      tr.setNodeMarkup(nodePos, undefined, {
                                                                                        ...node.attrs,
                                                                                        lineHeight: null,
                                                                                        marginTop: null,
                                                                                        marginBottom: null,
                                                                                        spaceBefore: null,
                                                                                        spaceAfter: null,
                                                                                        indentLeft: null,
                                                                                        indentRight: null,
                                                                                        firstLineIndent: null,
                                                                                      });
                                                                                    }
                                                                                    break;
                                                                                  }
                                                                                }
                                                                                return changed;
                                                                              }

                                                                              state.doc.nodesBetween(from, to, (node, pos) => {
                                                                                if (node.type.name !== "paragraph" && node.type.name !== "heading") return;
                                                                                if (to <= pos || from >= pos + node.nodeSize) return false;

                                                                                changed = true;
                                                                                if (dispatch) {
                                                                                  tr.setNodeMarkup(pos, undefined, {
                                                                                    ...node.attrs,
                                                                                    lineHeight: null,
                                                                                    marginTop: null,
                                                                                    marginBottom: null,
                                                                                    spaceBefore: null,
                                                                                    spaceAfter: null,
                                                                                    indentLeft: null,
                                                                                    indentRight: null,
                                                                                    firstLineIndent: null,
                                                                                  });
                                                                                }
                                                                              });

                                                                              return changed;
                                                                            },
                                                                          };
                                                                        },

                                                                        addKeyboardShortcuts() {
                                                                        return {
                                                                          Tab: () => {
                                                                            if (this.options.tabKeyBehavior !== "indent-paragraphs") {
                                                                              return false;
                                                                            }
                                                                            return this.editor.commands.increaseIndent();
                                                                          },
                                                                          "Shift-Tab": () => {
                                                                            if (this.options.tabKeyBehavior !== "indent-paragraphs") {
                                                                              return false;
                                                                            }
                                                                            return this.editor.commands.decreaseIndent();
                                                                          },
                                                                        };
                                                                      },
                                                                    });

                                                                    export default IndentationExtension;
