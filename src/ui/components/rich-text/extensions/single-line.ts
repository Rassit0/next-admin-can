import { Extension, Node } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";

/**
 * Nodo de documento raíz puramente inline para perfiles sin párrafos ni bloques (Heading, Quote).
 * Al tener `content: "inline*"`, ProseMirror garantiza que la raíz solo contiene texto y marcas inline,
 * eliminando por diseño cualquier etiqueta `<p>` o `<div>`.
 */
export const InlineDocument = Node.create({
  name: "doc",
  topNode: true,
  content: "inline*",
});

/**
 * Extensión que previene saltos de línea y división de bloques al presionar Enter en encabezados.
 * También limpia saltos de línea de texto plano o HTML pegado.
 */
export const SingleLineExtension = Extension.create({
  name: "singleLine",

  addKeyboardShortcuts() {
    return {
      Enter: () => true,
      "Shift-Enter": () => true,
      "Mod-Enter": () => true,
    };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          transformPastedText(text) {
            return text.replace(/[\r\n]+/g, " ");
          },
          transformPastedHTML(html) {
            return html.replace(/<(\/)?(p|div|h[1-6]|br)[^>]*>/gi, " ");
          },
        },
      }),
    ];
  },
});

/**
 * Extensión para Citas (Quote) que convierte Enter en un salto de línea suave (<br>),
 * permitiendo múltiples líneas editoriales sin crear párrafos ni bloques independientes.
 */
export const QuoteBreakExtension = Extension.create({
  name: "quoteBreak",

  addKeyboardShortcuts() {
    return {
      Enter: () => this.editor.commands.setHardBreak(),
      "Shift-Enter": () => this.editor.commands.setHardBreak(),
    };
  },
});

