import { Fragment, Slice, type Node as PMNode, type ResolvedPos, type Schema } from "@tiptap/pm/model";
import type { EditorView } from "@tiptap/pm/view";

/**
 * Parsea una cadena de texto plano en una estructura bidimensional:
 * - Nivel 1: Párrafos (separados por saltos de línea dobles o múltiples líneas vacías consecutivas).
 * - Nivel 2: Líneas dentro de cada párrafo (separadas por saltos de línea simples -> `hardBreak`).
 */
export function parsePlainTextParagraphs(rawText: string): string[][] {
  if (!rawText || typeof rawText !== "string") {
    return [];
  }

  // 1. Normalizar finales de línea Windows/Mac (\r\n, \r) a \n
  let normalized = rawText.replace(/\r\n?/g, "\n");

  // 2. Convertir tabulaciones en espacios simples
  normalized = normalized.replace(/\t+/g, " ");

  // 3. Eliminar líneas puramente vacías al inicio y al final del texto pegado
  normalized = normalized.replace(/^(?:[ \u00A0]*\n)+/, "").replace(/(?:\n[ \u00A0]*)+$/, "");

  if (!normalized.trim()) {
    return [];
  }

  // 4. Dividir en bloques de párrafo cuando hay 2 o más saltos de línea consecutivos
  // (normalizando múltiples líneas vacías consecutivas en una única separación de párrafo)
  const rawParagraphBlocks = normalized.split(/\n(?:[ \u00A0]*\n)+/);

  const paragraphs: string[][] = [];

  for (const block of rawParagraphBlocks) {
    const rawLines = block.split("\n");
    const cleanedLines: string[] = [];

    for (const line of rawLines) {
      // Normalizar secuencias repetidas de espacios o NBSP sin alterar caracteres Unicode
      const cleanedLine = line
        .replace(/[\u00A0 ]{2,}/g, " ")
        .trim();

      cleanedLines.push(cleanedLine);
    }

    // Filtrar si todas las líneas del bloque quedaron vacías
    if (cleanedLines.some((line) => line.length > 0)) {
      paragraphs.push(cleanedLines);
    }
  }

  return paragraphs;
}

/**
 * Convierte texto plano en HTML semántico editorial (`<p>` y `<br>`)
 * siguiendo las mismas reglas de `clipboardTextParser`.
 */
export function plainTextToEditorialHtml(rawText: string): string {
  const paragraphs = parsePlainTextParagraphs(rawText);
  if (paragraphs.length === 0) {
    return "";
  }

  const escapeHtml = (str: string) =>
    str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  return paragraphs
    .map((lines) => `<p>${lines.map(escapeHtml).join("<br>")}</p>`)
    .join("");
}

/**
 * Implementación de `clipboardTextParser` para ProseMirror / TipTap.
 * - Saltos dobles (`\n\n` o múltiples líneas vacías): separan párrafos (`<p>`).
 * - Saltos simples (`\n`): insertan `hardBreak` (`<br>`) dentro del mismo párrafo.
 */
export function clipboardTextParser(
  text: string,
  $context: ResolvedPos,
  _plainText?: boolean,
  view?: EditorView,
): Slice {
  const schema: Schema | undefined =
    $context?.doc?.type?.schema ??
    $context?.parent?.type?.schema ??
    view?.state?.schema;

  if (!schema) {
    return Slice.empty;
  }

  const paragraphs = parsePlainTextParagraphs(text);
  if (paragraphs.length === 0) {
    return Slice.empty;
  }

  const paragraphType = schema.nodes.paragraph;
  const hardBreakType = schema.nodes.hardBreak;
  const activeMarks = typeof $context?.marks === "function" ? $context.marks() : [];

  if (!paragraphType) {
    return Slice.empty;
  }

  const paragraphNodes: PMNode[] = [];

  for (const lines of paragraphs) {
    const inlineNodes: PMNode[] = [];

    for (let i = 0; i < lines.length; i++) {
      if (i > 0) {
        if (hardBreakType) {
          inlineNodes.push(hardBreakType.create());
        } else {
          inlineNodes.push(schema.text(" ", activeMarks));
        }
      }

      const lineText = lines[i];
      if (lineText.length > 0) {
        inlineNodes.push(schema.text(lineText, activeMarks));
      }
    }

    paragraphNodes.push(paragraphType.create(null, inlineNodes));
  }

  if (paragraphNodes.length === 0) {
    return Slice.empty;
  }

  return new Slice(Fragment.from(paragraphNodes), 1, 1);
}

