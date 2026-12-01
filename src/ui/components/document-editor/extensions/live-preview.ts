import { Extension } from "@tiptap/core";
import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

export type FormatPreviewSpec =
  // Formatos en línea (Marks / Inline styles)
  | { type: "bold" }
  | { type: "italic" }
  | { type: "underline" }
  | { type: "strike" }
  | { type: "textColor"; color: string }
  | { type: "textHighlight"; color: string }
  | { type: "fontSize"; size: string }
  // Formatos de bloque (Block / Node styles)
  | { type: "textAlign"; align: "left" | "center" | "right" | "justify" }
  | { type: "heading"; level: 1 | 2 | 3 | 4 | 5 | 6 }
  | { type: "paragraph" }
  | { type: "blockquote" }
  | { type: "lineHeight"; lineHeight: string }
  | { type: "marginTop"; margin: string }
  | { type: "marginBottom"; margin: string }
  | { type: "indent"; level?: number; direction?: "increase" | "decrease" }
  | { type: "firstLineIndent" }
  | { type: "custom"; style: string; isBlock?: boolean };

export interface LivePreviewState {
  preview: FormatPreviewSpec | null;
  from: number;
  to: number;
}

export const livePreviewPluginKey = new PluginKey<LivePreviewState>("livePreviewPlugin");

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    livePreview: {
      /**
       * Activa la previsualización efímera de un formato sin modificar el documento ni su historial.
       */
      setFormatPreview: (spec: FormatPreviewSpec) => ReturnType;
      /**
       * Limpia cualquier previsualización activa restaurando instantáneamente la apariencia canónica.
       */
      clearFormatPreview: () => ReturnType;
    };
  }
}

/**
 * Determina si una especificación de previsualización corresponde a un formato en línea (inline mark).
 */
export function isInlinePreview(preview: FormatPreviewSpec): boolean {
  switch (preview.type) {
    case "bold":
    case "italic":
    case "underline":
    case "strike":
    case "textColor":
    case "textHighlight":
    case "fontSize":
      return true;
    case "custom":
      return !preview.isBlock;
    default:
      return false;
  }
}

/**
 * Retorna las reglas CSS correspondientes para una previsualización en línea.
 */
function getInlineStyle(preview: FormatPreviewSpec): string {
  switch (preview.type) {
    case "bold":
      return "font-weight: bold !important;";
    case "italic":
      return "font-style: italic !important;";
    case "underline":
      return "text-decoration: underline !important;";
    case "strike":
      return "text-decoration: line-through !important;";
    case "textColor":
      return preview.color === "inherit"
        ? "color: inherit !important;"
        : `color: ${preview.color} !important;`;
    case "textHighlight":
      return preview.color === "transparent"
        ? "background-color: transparent !important;"
        : `background-color: ${preview.color} !important;`;
    case "fontSize":
      return `font-size: ${preview.size} !important;`;
    case "custom":
      return preview.style;
    default:
      return "";
  }
}

/**
 * Retorna las reglas CSS correspondientes para una previsualización de bloque.
 */
function getBlockStyle(preview: FormatPreviewSpec, state: EditorState): string {
  switch (preview.type) {
    case "textAlign":
      return `text-align: ${preview.align} !important;`;

    case "heading": {
      switch (preview.level) {
        case 1:
          return "font-family: var(--font-heading) !important; font-size: 2.25rem !important; font-weight: 700 !important; text-transform: uppercase !important; line-height: 1.25 !important; letter-spacing: -0.025em !important;";
        case 2:
          return "font-family: var(--font-heading) !important; font-size: 1.875rem !important; font-weight: 700 !important; text-transform: uppercase !important; line-height: 1.3 !important; letter-spacing: -0.025em !important;";
        case 3:
          return "font-family: var(--font-heading) !important; font-size: 1.5rem !important; font-weight: 700 !important; text-transform: uppercase !important; line-height: 1.35 !important; letter-spacing: -0.02em !important;";
        case 4:
          return "font-family: var(--font-heading) !important; font-size: 1.25rem !important; font-weight: 700 !important; text-transform: uppercase !important; line-height: 1.4 !important;";
        case 5:
          return "font-family: var(--font-heading) !important; font-size: 1.125rem !important; font-weight: 700 !important; text-transform: uppercase !important; line-height: 1.4 !important;";
        case 6:
        default:
          return "font-family: var(--font-heading) !important; font-size: 0.875rem !important; font-weight: 700 !important; text-transform: uppercase !important; letter-spacing: 0.05em !important;";
      }
    }

    case "paragraph":
      return "font-size: 1rem !important; font-weight: 400 !important; line-height: 1.8 !important;";

    case "blockquote":
      return "border-left: 4px solid var(--neon, #00b4d8) !important; padding-left: 1.25rem !important; font-style: italic !important; background-color: rgba(0, 180, 216, 0.05) !important; border-radius: 0 0.75rem 0.75rem 0 !important;";

    case "lineHeight":
      return `line-height: ${preview.lineHeight} !important;`;

    case "marginTop":
      return `margin-top: ${preview.margin} !important;`;

    case "marginBottom":
      return `margin-bottom: ${preview.margin} !important;`;

    case "indent": {
      let currentLevel = 0;
      const $from = state.selection.$from;
      const parentNode = $from.parent;
      if (parentNode && parentNode.attrs && typeof parentNode.attrs.indentLeft === "number") {
        currentLevel = parentNode.attrs.indentLeft;
      }
      let targetLevel = preview.level ?? currentLevel;
      if (preview.direction === "increase") targetLevel = Math.min(8, currentLevel + 1);
      if (preview.direction === "decrease") targetLevel = Math.max(0, currentLevel - 1);
      return `padding-left: ${targetLevel * 24}px !important;`;
    }

    case "firstLineIndent":
      return "text-indent: 2rem !important;";

    case "custom":
      return preview.style;

    default:
      return "";
  }
}

/**
 * Computa el DecorationSet de ProseMirror efímero basado en el estado de previsualización.
 */
export function computePreviewDecorations(
  state: EditorState,
  previewState: LivePreviewState | null | undefined,
): DecorationSet {
  if (!previewState || !previewState.preview) {
    return DecorationSet.empty;
  }

  const { doc } = state;
  const { preview, from, to } = previewState;
  const isInline = isInlinePreview(preview);

  if (isInline) {
    // Para formatos en línea, solo se aplican si hay texto seleccionado (from < to)
    if (from >= to || from < 0 || to > doc.content.size) {
      return DecorationSet.empty;
    }

    const inlineStyle = getInlineStyle(preview);
    const inlineClass = "live-preview-inline";

    try {
      return DecorationSet.create(doc, [
        Decoration.inline(from, to, {
          style: inlineStyle,
          class: inlineClass,
          "data-preview": "true",
          "data-preview-type": preview.type,
        }),
      ]);
    } catch {
      return DecorationSet.empty;
    }
  } else {
    // Para formatos de bloque, se aplica a todos los bloques de texto que intersecan la selección
    // (o el bloque actual si la selección está colapsada)
    const blockStyle = getBlockStyle(preview, state);
    const blockClass = "live-preview-block";
    const decs: Decoration[] = [];

    const effectiveFrom = Math.min(Math.max(0, from), doc.content.size);
    const effectiveTo = Math.min(Math.max(0, to), doc.content.size);

    doc.nodesBetween(effectiveFrom, effectiveTo, (node, pos) => {
      if (node.isTextblock) {
        decs.push(
          Decoration.node(pos, pos + node.nodeSize, {
            style: blockStyle,
            class: blockClass,
            "data-preview": "true",
            "data-preview-type": preview.type,
          }),
        );
        return false;
      }
      return true;
    });

    if (decs.length === 0) return DecorationSet.empty;

    try {
      return DecorationSet.create(doc, decs);
    } catch {
      return DecorationSet.empty;
    }
  }
}

/**
 * Extensión TipTap autónoma para Live Preview de formatos mediante ProseMirror Decorations.
 * Garantiza cero mutaciones al documento canónico, cero incremento de revisiones y cero impacto en Undo/Redo.
 */
export const LivePreviewExtension = Extension.create({
  name: "livePreview",

  addCommands() {
    return {
      setFormatPreview:
        (spec: FormatPreviewSpec) =>
        ({ tr, dispatch, state, editor }) => {
          if (!editor.isEditable) return false;
          if (dispatch) {
            tr.setMeta(livePreviewPluginKey, {
              preview: spec,
              from: state.selection.from,
              to: state.selection.to,
            });
            dispatch(tr);
          }
          return true;
        },

      clearFormatPreview:
        () =>
        ({ tr, dispatch, editor }) => {
          if (!editor.isEditable) return false;
          if (dispatch) {
            tr.setMeta(livePreviewPluginKey, null);
            dispatch(tr);
          }
          return true;
        },
    };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: livePreviewPluginKey,
        state: {
          init() {
            return null;
          },
          apply(tr, value: LivePreviewState | null) {
            const meta = tr.getMeta(livePreviewPluginKey);
            if (meta !== undefined) {
              return meta;
            }
            // Si el documento cambia por una acción real, cancelar inmediatamente la previsualización
            if (tr.docChanged) {
              return null;
            }
            // Si hay un cambio de selección y teníamos un preview activo
            if (value && tr.selectionSet) {
              // Si la selección colapsó y el preview es inline, limpiar
              if (tr.selection.empty && isInlinePreview(value.preview!)) {
                return null;
              }
              // Actualizar el rango con la nueva selección
              return {
                ...value,
                from: tr.selection.from,
                to: tr.selection.to,
              };
            }
            return value;
          },
        },
        props: {
          decorations(state) {
            const pluginState = livePreviewPluginKey.getState(state);
            return computePreviewDecorations(state, pluginState);
          },
        },
      }),
    ];
  },
});
