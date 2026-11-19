import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { transformPastedHTML } from "../clipboard/word-html-normalizer";
import { clipboardTextParser } from "../clipboard/plain-text-parser";

export const smartClipboardPluginKey = new PluginKey("smartClipboard");

/**
 * Extensión centralizada de portapapeles inteligente (`SmartClipboardExtension`).
 *
 * Intercepta exclusivamente las operaciones de pegado en ProseMirror / TipTap:
 * 1. `transformPastedHTML`: Normaliza HTML procedente de Microsoft Word, Google Docs
 *    y páginas web externas, reconstruyendo listas semánticas (`<ul>`, `<ol>`, `<li>`)
 *    y limpiando estilos `mso-*` / wrappers redundantes.
 * 2. `clipboardTextParser`: Convierte texto plano pegado respetando saltos dobles como
 *    párrafos (`<p>`) y saltos simples como saltos de línea (`<br>` / `hardBreak`).
 *
 * No altera contenido previamente almacenado al inicializar o hidratar el editor.
 */
export const SmartClipboardExtension = Extension.create({
  name: "smartClipboard",

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: smartClipboardPluginKey,
        props: {
          transformPastedHTML(html: string): string {
            return transformPastedHTML(html);
          },
          clipboardTextParser(text, $context, plainText, view) {
            return clipboardTextParser(text, $context, plainText, view);
          },
        },
      }),
    ];
  },
});

