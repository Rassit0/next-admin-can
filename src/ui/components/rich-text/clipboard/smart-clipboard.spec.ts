/**
 * @jest-environment jsdom
 */
import React from "react";
import { render, screen, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import { Editor } from "@tiptap/core";
import {
  RichTextEditor,
  createRichTextExtensions,
  transformPastedHTML,
  plainTextToEditorialHtml,
  parsePlainTextParagraphs,
  clipboardTextParser,
} from "../index";
import {
  WORD_CLIPBOARD_FIXTURES,
  GOOGLE_DOCS_CLIPBOARD_FIXTURES,
  PLAIN_TEXT_CLIPBOARD_FIXTURES,
  EXTERNAL_HTML_CLIPBOARD_FIXTURES,
} from "./clipboard-fixtures";

// Polyfill básico de geometría DOM y ClipboardEvent para ProseMirror en JSDOM
beforeAll(() => {
  if (typeof globalThis.ClipboardEvent === "undefined") {
    globalThis.ClipboardEvent = class ClipboardEvent extends Event {
      clipboardData: DataTransfer | null = null;
    } as unknown as typeof globalThis.ClipboardEvent;
  }
  if (!Range.prototype.getClientRects) {
    Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  }
  if (!Range.prototype.getBoundingClientRect) {
    Range.prototype.getBoundingClientRect = () =>
      ({
        bottom: 0,
        height: 0,
        left: 0,
        right: 0,
        top: 0,
        width: 0,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect;
  }
});

describe("Fase 3B — Pegado Inteligente desde Microsoft Word, Google Docs, HTML Externo y Texto Plano", () => {
  describe("1. Matriz de Pruebas: Microsoft Word (12 escenarios)", () => {
    it("1.1. Limpia párrafos normales con estilos de Word, bloques <style>, <xml> y <o:p>", () => {
      const normalized = transformPastedHTML(WORD_CLIPBOARD_FIXTURES.normalParagraphs);

      expect(normalized).not.toContain("MsoNormal");
      expect(normalized).not.toContain("mso-");
      expect(normalized).not.toContain("<style");
      expect(normalized).not.toContain("<xml");
      expect(normalized).not.toContain("o:p");
      expect(normalized).not.toContain("Calibri");
      expect(normalized).toBe(
        "<p>Primer párrafo institucional redactado en Microsoft Word.</p><p>Segundo párrafo con separación limpia y sin basura de plantilla.</p>",
      );
    });

    it("1.2. Reconstruye una lista simple con viñetas de Word en <ul><li> sin pseudoviñetas", () => {
      const normalized = transformPastedHTML(WORD_CLIPBOARD_FIXTURES.bulletListSimple);

      expect(normalized).toContain("<ul>");
      expect(normalized).not.toContain("MsoListParagraph");
      expect(normalized).not.toContain("mso-list");
      expect(normalized).not.toContain("·");
      expect(normalized).toBe(
        "<ul><li>Convocatoria oficial de clubes afiliados</li><li>Inscripción de categorías formativas</li><li>Publicación del calendario departamental</li></ul>",
      );
    });

    it("1.3. Reconstruye una lista numerada de Word en <ol><li> sin numeración literal", () => {
      const normalized = transformPastedHTML(WORD_CLIPBOARD_FIXTURES.numberedListSimple);

      expect(normalized).toContain("<ol>");
      expect(normalized).not.toContain("1.");
      expect(normalized).not.toContain("2.");
      expect(normalized).not.toContain("3.");
      expect(normalized).toBe(
        "<ol><li>Presentar certificado médico vigente</li><li>Adjuntar documento de identidad</li><li>Confirmar registro en secretaría general</li></ol>",
      );
    });

    it("1.4. Reconstruye una lista de Word con dos niveles de anidamiento (level1 + level2)", () => {
      const normalized = transformPastedHTML(WORD_CLIPBOARD_FIXTURES.nestedListTwoLevels);

      expect(normalized).not.toContain("·");
      expect(normalized).not.toMatch(/<li>o\s/);
      expect(normalized).toBe(
        "<ul><li>Disciplina de Natación<ul><li>Estilo libre 50 metros</li><li>Estilo mariposa 100 metros</li></ul></li><li>Disciplina de Baloncesto</li></ul>",
      );
    });

    it("1.5. Reconstruye una lista de Word con tres niveles de anidamiento (numérico -> alfabético -> romano)", () => {
      const normalized = transformPastedHTML(WORD_CLIPBOARD_FIXTURES.nestedListThreeLevels);

      expect(normalized).not.toContain("1.");
      expect(normalized).not.toContain("a.");
      expect(normalized).not.toContain("i.");
      expect(normalized).not.toContain("ii.");
      expect(normalized).toBe(
        "<ol><li>Fase Clasificatoria<ol><li>Serie A Juvenil<ol><li>Turno mañana</li><li>Turno tarde</li></ol></li></ol></li></ol>",
      );
    });

    it("1.6. Reconstruye listas de Word con marcadores dentro de comentarios condicionales <!--[if !supportLists]-->", () => {
      const normalized = transformPastedHTML(WORD_CLIPBOARD_FIXTURES.conditionalCommentList);

      expect(normalized).not.toContain("•");
      expect(normalized).not.toContain("supportLists");
      expect(normalized).toBe(
        "<ul><li>Requisito con comentario condicional estándar</li><li>Requisito con comentario condicional compacto</li></ul>",
      );
    });

    it("1.7. Preserva negritas, cursivas y subrayados (etiquetas y spans con estilos inline)", () => {
      const normalized = transformPastedHTML(WORD_CLIPBOARD_FIXTURES.inlineFormatting);

      expect(normalized).toContain("<strong>negrita clásica</strong>");
      expect(normalized).toContain("<em>cursiva editorial</em>");
      expect(normalized).toContain("<u>subrayado oficial</u>");
      expect(normalized).toContain(
        "<strong><em><u>combinación triple en span</u></em></strong>",
      );
      expect(normalized).not.toContain("Calibri");
    });

    it("1.8. Preserva alineación centrada y justificada eliminando estilos mso-*", () => {
      const normalized = transformPastedHTML(WORD_CLIPBOARD_FIXTURES.alignedParagraphs);

      expect(normalized).toBe(
        '<p style="text-align: center"><strong>RESOLUCIÓN DE DIRECTORIO N° 045/2026</strong></p><p style="text-align: justify">El Directorio del Club Atlético Nacional dispone la apertura oficial de la temporada deportiva con participación de todas las escuelas.</p>',
      );
    });

    it("1.9. Conserva texto con sangría de primera línea como párrafo normal sin inventar una lista", () => {
      const normalized = transformPastedHTML(WORD_CLIPBOARD_FIXTURES.firstLineIndentParagraph);

      expect(normalized).not.toContain("<ul>");
      expect(normalized).not.toContain("<ol>");
      expect(normalized).not.toContain("text-indent");
      expect(normalized).toBe(
        "<p>Este párrafo tiene sangría de primera línea y margen izquierdo en Word, pero no es una lista y debe mantenerse como un párrafo normal.</p>",
      );
    });

    it("1.10. Normaliza múltiples &nbsp; consecutivos y conserva NBSP tipográficos entre números y unidades", () => {
      const normalized = transformPastedHTML(WORD_CLIPBOARD_FIXTURES.multipleNbspAndUnits);

      // No debe haber secuencias de múltiples &nbsp;
      expect(normalized).not.toMatch(/(?:&nbsp;|\u00A0){2,}/);
      // Debe conservar la separación normal entre "con" y "espaciado"
      expect(normalized).toContain("con espaciado artificial");
      // Debe conservar NBSP (\u00A0 / &nbsp;) entre "100" y "m", y entre "25" y "%"
      const parser = new DOMParser();
      const doc = parser.parseFromString(normalized, "text/html");
      const text = doc.body.textContent || "";
      expect(text).toContain("100\u00A0m");
      expect(text).toContain("25\u00A0%");
    });

    it("1.11. Normaliza elementos span con mso-tab-count y tabulaciones literales", () => {
      const normalized = transformPastedHTML(WORD_CLIPBOARD_FIXTURES.tabCountContent);

      expect(normalized).not.toContain("mso-tab-count");
      expect(normalized).not.toContain("\t");
      expect(normalized).toBe("<p>Categoría Juvenil Horario: 08:30 a 10:30</p>");
    });

    it("1.12. Transforma párrafos consecutivos de Word con estilos MsoHeading2, MsoNormal y MsoQuote", () => {
      const normalized = transformPastedHTML(WORD_CLIPBOARD_FIXTURES.mixedConsecutiveStyles);

      expect(normalized).toBe(
        "<h2>Cronograma de Actividades</h2><p>Las actividades iniciarán el primer lunes del mes.</p><blockquote><p>La formación deportiva integral es nuestra prioridad institucional.</p></blockquote>",
      );
    });
  });

  describe("2. Matriz de Pruebas: Google Docs (6 escenarios)", () => {
    it("2.1. Desenvuelve el wrapper docs-internal-guid con font-weight:normal sin aplicar negrita global", () => {
      const normalized = transformPastedHTML(GOOGLE_DOCS_CLIPBOARD_FIXTURES.guidWrapperBasic);

      expect(normalized).not.toContain("docs-internal-guid");
      expect(normalized).not.toContain("<strong>");
      expect(normalized).not.toContain("<b>");
      expect(normalized).toBe("<p>Noticia redactada en Google Docs sin negrita accidental.</p>");
    });

    it("2.2. Preserva negrita real (font-weight:700) dentro del wrapper con font-weight:normal", () => {
      const normalized = transformPastedHTML(
        GOOGLE_DOCS_CLIPBOARD_FIXTURES.boldInsideNormalWrapper,
      );

      expect(normalized).toBe(
        "<p>Texto introductorio con <strong>énfasis en negrita real</strong> dentro del mismo párrafo.</p>",
      );
    });

    it("2.3. Preserva cursiva y subrayado expresados en spans de Google Docs", () => {
      const normalized = transformPastedHTML(GOOGLE_DOCS_CLIPBOARD_FIXTURES.italicAndUnderline);

      expect(normalized).toBe(
        "<p><em>Término en cursiva</em> y <u>cláusula subrayada</u><strong><em><u> más formato combinado</u></em></strong></p>",
      );
    });

    it("2.4. Preserva enlaces de Google Docs limpiando estilos internos redundantes", () => {
      const normalized = transformPastedHTML(GOOGLE_DOCS_CLIPBOARD_FIXTURES.links);

      expect(normalized).toBe(
        '<p>Consulte el reglamento en <a href="https://can.org.bo/reglamento" target="_blank" rel="noopener noreferrer">Portal Oficial CAN</a> para más información.</p>',
      );
    });

    it("2.5. Normaliza listas de Google Docs desenvolviendo <p role='presentation'> y reparando sublistas mal anidadas", () => {
      const normalized = transformPastedHTML(GOOGLE_DOCS_CLIPBOARD_FIXTURES.lists);

      expect(normalized).not.toContain('role="presentation"');
      expect(normalized).toBe(
        "<ul><li>Primer punto de Google Docs<ul><li>Subpunto anidado en Google Docs</li></ul></li><li>Segundo punto principal</li></ul>",
      );
    });

    it("2.6. Preserva alineación centrada y justificada de párrafos de Google Docs", () => {
      const normalized = transformPastedHTML(
        GOOGLE_DOCS_CLIPBOARD_FIXTURES.alignedParagraphs,
      );

      expect(normalized).toBe(
        '<p style="text-align: center"><strong>COMUNICADO OFICIAL</strong></p><p style="text-align: justify">Contenido justificado exportado desde Google Docs.</p>',
      );
    });
  });

  describe("3. Matriz de Pruebas: Texto Plano (6 escenarios)", () => {
    it("3.1. Convierte una línea simple de texto plano sin saltos adicionales", () => {
      const html = plainTextToEditorialHtml(PLAIN_TEXT_CLIPBOARD_FIXTURES.singleLine);
      expect(html).toBe("<p>Comunicado breve de una sola línea sin saltos.</p>");
    });

    it("3.2. Convierte saltos de línea simples en hardBreak (<br>) dentro del mismo párrafo", () => {
      const html = plainTextToEditorialHtml(PLAIN_TEXT_CLIPBOARD_FIXTURES.singleLineBreaks);
      expect(html).toBe(
        "<p>Club Atlético Nacional<br>Secretaría General<br>Oruro - Bolivia</p>",
      );
    });

    it("3.3. Convierte saltos de línea dobles en párrafos separados (<p>)", () => {
      const html = plainTextToEditorialHtml(PLAIN_TEXT_CLIPBOARD_FIXTURES.doubleLineBreaks);
      expect(html).toBe(
        "<p>Primer párrafo del comunicado oficial.</p><p>Segundo párrafo con detalles del torneo.</p><p>Tercer párrafo de cierre.</p>",
      );
    });

    it("3.4. Normaliza múltiples líneas vacías consecutivas sin crear decenas de párrafos vacíos", () => {
      const paragraphs = parsePlainTextParagraphs(
        PLAIN_TEXT_CLIPBOARD_FIXTURES.multipleEmptyLines,
      );
      expect(paragraphs).toHaveLength(3);

      const html = plainTextToEditorialHtml(PLAIN_TEXT_CLIPBOARD_FIXTURES.multipleEmptyLines);
      expect(html).toBe(
        "<p>Encabezado en texto plano.</p><p>Párrafo posterior tras múltiples líneas en blanco.</p><p>Último párrafo.</p>",
      );
    });

    it("3.5. Preserva caracteres Unicode, tildes, eñes y símbolos especiales", () => {
      const html = plainTextToEditorialHtml(PLAIN_TEXT_CLIPBOARD_FIXTURES.unicodeAndSpaces);
      expect(html).toBe(
        "<p>Campeonato «Integración Andina 2026» — Categorías: Niños, Jóvenes y Sénior (100 % confirmado — Pingüino / Ñandú).</p>",
      );
    });

    it("3.6. Procesa texto largo editorial combinando párrafos y saltos de línea simples", () => {
      const html = plainTextToEditorialHtml(PLAIN_TEXT_CLIPBOARD_FIXTURES.longEditorialText);
      expect(html).toContain(
        "<p>Horarios de atención:<br>Lunes a viernes: 08:30 a 18:30<br>Sábados: 09:00 a 12:30</p>",
      );
      const paragraphs = parsePlainTextParagraphs(
        PLAIN_TEXT_CLIPBOARD_FIXTURES.longEditorialText,
      );
      expect(paragraphs).toHaveLength(3);
    });
  });

  describe("4. Matriz de Pruebas: HTML Externo (6 escenarios)", () => {
    it("4.1. Limpia clases y estilos innecesarios en listas estándar conservando marcas inline", () => {
      const normalized = transformPastedHTML(EXTERNAL_HTML_CLIPBOARD_FIXTURES.standardLists);
      expect(normalized).toBe(
        "<ul><li>Elemento externo <strong>uno</strong></li><li>Elemento externo <em>dos</em></li></ul>",
      );
    });

    it("4.2. Conserva encabezados H1-H6 y su alineación útil eliminando clases e IDs externos", () => {
      const normalized = transformPastedHTML(EXTERNAL_HTML_CLIPBOARD_FIXTURES.headings);
      expect(normalized).toBe(
        '<h2 style="text-align: center">Resultados del Torneo Nacional</h2><h3>Categoría Mayores</h3>',
      );
    });

    it("4.3. Conserva citas <blockquote> limpiando estilos inline externos", () => {
      const normalized = transformPastedHTML(EXTERNAL_HTML_CLIPBOARD_FIXTURES.blockquote);
      expect(normalized).toBe(
        "<blockquote><p>El trabajo en equipo construye grandes victorias institucionales.</p></blockquote>",
      );
    });

    it("4.4. Conserva enlaces seguros y neutraliza enlaces con esquema javascript: o handlers onclick", () => {
      const normalized = transformPastedHTML(EXTERNAL_HTML_CLIPBOARD_FIXTURES.links);
      expect(normalized).not.toContain("onclick");
      expect(normalized).not.toContain("javascript:");
      expect(normalized).toBe(
        '<p>Visita <a href="https://can.org.bo/noticias" target="_blank" rel="noopener noreferrer">Noticias CAN</a> o evita enlace malicioso.</p>',
      );
    });

    it("4.5. Limpia estilos de fuente, color y fondo en párrafos externos conservando negrita y tachado", () => {
      const normalized = transformPastedHTML(
        EXTERNAL_HTML_CLIPBOARD_FIXTURES.noisyStyledParagraphs,
      );
      expect(normalized).not.toContain("Times New Roman");
      expect(normalized).not.toContain("background");
      expect(normalized).toBe(
        "<p>Texto copiado de un portal externo con <strong>palabras destacadas</strong> y <s>texto corregido</s>.</p>",
      );
    });

    it("4.6. Desenvuelve wrappers estructurales redundantes (<section>, <article>, <div>, <span>)", () => {
      const normalized = transformPastedHTML(
        EXTERNAL_HTML_CLIPBOARD_FIXTURES.redundantWrappers,
      );
      expect(normalized).toBe(
        "<p>Párrafo dentro de múltiples contenedores anidados.</p>",
      );
    });
  });

  describe("5. Integración en TipTap (Standalone y Adaptador Puck) y No-Regresión", () => {
    it("registra SmartClipboardExtension tanto en modo standalone como en modo Puck (forPuck: true)", () => {
      const standaloneExts = createRichTextExtensions("news", { forPuck: false });
      const puckNewsExts = createRichTextExtensions("news", { forPuck: true });
      const puckCompactExts = createRichTextExtensions("compact", { forPuck: true });

      expect(standaloneExts.map((e) => e.name)).toContain("smartClipboard");
      expect(puckNewsExts.map((e) => e.name)).toContain("smartClipboard");
      expect(puckCompactExts.map((e) => e.name)).toContain("smartClipboard");
    });

    it("procesa el pegado de listas de Word directamente en una instancia TipTap mediante view.pasteHTML", () => {
      const editor = new Editor({
        extensions: createRichTextExtensions("news", { forPuck: true }),
        content: "",
      });

      act(() => {
        editor.view.pasteHTML(WORD_CLIPBOARD_FIXTURES.nestedListTwoLevels);
      });

      const html = editor.getHTML();
      expect(html).toContain("<ul>");
      expect(html).toContain("Disciplina de Natación");
      expect(html).toContain("Estilo libre 50 metros");
      expect(html).not.toContain("MsoListParagraph");
      expect(html).not.toContain("·");

      editor.destroy();
    });

    it("procesa el pegado de texto plano directamente en una instancia TipTap mediante view.pasteText y clipboardTextParser", () => {
      const editor = new Editor({
        extensions: createRichTextExtensions("news", { forPuck: false }),
        content: "<p></p>",
      });

      // Verificar clipboardTextParser directamente con el $context real de ProseMirror
      const $context = editor.state.selection.$from;
      const slice = clipboardTextParser(
        PLAIN_TEXT_CLIPBOARD_FIXTURES.singleLineBreaks,
        $context,
        true,
        editor.view,
      );
      expect(slice.content.childCount).toBe(1);

      act(() => {
        editor.view.pasteText(
          "Párrafo uno línea A\nPárrafo uno línea B\n\n\nPárrafo dos final",
        );
      });

      const html = editor.getHTML();
      expect(html).toBe(
        "<p>Párrafo uno línea A<br>Párrafo uno línea B</p><p>Párrafo dos final</p>",
      );

      editor.destroy();
    });

    it("NO altera contenido existente ya almacenado cuando se monta o actualiza el editor sin pegar", () => {
      const existingStoredHtml =
        '<h2>Noticia Existente</h2><p style="text-align: justify">Contenido previamente guardado con <strong>formato</strong> y <a href="https://can.org.bo">enlace</a>.</p><ul><li>Punto guardado 1</li><li>Punto guardado 2</li></ul>';

      render(
        React.createElement(RichTextEditor, {
          value: existingStoredHtml,
          immediatelyRender: true,
        }),
      );

      const editorRoot = screen.getByTestId("rich-text-editor");
      expect(editorRoot.querySelector("h2")).toHaveTextContent("Noticia Existente");
      expect(editorRoot.querySelectorAll("ul li")).toHaveLength(2);
      expect(editorRoot.querySelector("a")).toHaveAttribute(
        "href",
        "https://can.org.bo",
      );
    });
  });

  describe("6. Regresión de Casos Límite — Correcciones B-2, A-1, A-2 y B-1", () => {
    describe("6.1. Corrección B-2: Conservación de contenido editorial legítimo al inicio de listas", () => {
      it("conserva 'A. García', 'I. Encuentro Nacional de Clubes', '1. Objetivos institucionales' y 'o bien...' dentro de listas con viñetas (HTML y nodos del editor)", () => {
        const wordBulletListWithPrefixes = `
          <p class="MsoListParagraphCxSpFirst" style="margin-left:36.0pt;text-indent:-18.0pt;mso-list:l0 level1 lfo1">
            <span style="font-family:Symbol;mso-list:Ignore">·<span style="font:7.0pt &quot;Times New Roman&quot;">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span></span>
            <span>A. García (Presidente del Comité Técnico)<o:p></o:p></span>
          </p>
          <p class="MsoListParagraphCxSpMiddle" style="margin-left:36.0pt;text-indent:-18.0pt;mso-list:l0 level1 lfo1">
            <span style="font-family:Symbol;mso-list:Ignore">·<span style="font:7.0pt &quot;Times New Roman&quot;">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span></span>
            <span>I. Encuentro Nacional de Clubes<o:p></o:p></span>
          </p>
          <p class="MsoListParagraphCxSpMiddle" style="margin-left:36.0pt;text-indent:-18.0pt;mso-list:l0 level1 lfo1">
            <span style="font-family:Symbol;mso-list:Ignore">·<span style="font:7.0pt &quot;Times New Roman&quot;">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span></span>
            <span>1. Objetivos institucionales<o:p></o:p></span>
          </p>
          <p class="MsoListParagraphCxSpLast" style="margin-left:36.0pt;text-indent:-18.0pt;mso-list:l0 level1 lfo1">
            <span style="font-family:Symbol;mso-list:Ignore">·<span style="font:7.0pt &quot;Times New Roman&quot;">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span></span>
            <span>o bien se reprogramará el partido<o:p></o:p></span>
          </p>
        `;

        const normalized = transformPastedHTML(wordBulletListWithPrefixes);
        expect(normalized).toBe(
          "<ul><li>A. García (Presidente del Comité Técnico)</li><li>I. Encuentro Nacional de Clubes</li><li>1. Objetivos institucionales</li><li>o bien se reprogramará el partido</li></ul>",
        );

        // Verificar también el texto final almacenado en los nodos de ProseMirror/TipTap tras pegar
        const editor = new Editor({
          extensions: createRichTextExtensions("news", { forPuck: false }),
          content: "",
        });

        act(() => {
          editor.view.pasteHTML(wordBulletListWithPrefixes);
        });

        const listItemsText: string[] = [];
        editor.state.doc.descendants((node) => {
          if (node.type.name === "listItem") {
            listItemsText.push(node.textContent);
          }
        });

        expect(listItemsText).toEqual([
          "A. García (Presidente del Comité Técnico)",
          "I. Encuentro Nacional de Clubes",
          "1. Objetivos institucionales",
          "o bien se reprogramará el partido",
        ]);

        editor.destroy();
      });

      it("conserva 'o bien se reprogramará el partido' en un párrafo normal de Word y sigue eliminando marcadores auténticos cuando no hay span mso-list:Ignore", () => {
        const html = `
          <p class="MsoNormal"><span>o bien se reprogramará el partido en caso de lluvia.<o:p></o:p></span></p>
          <p class="MsoListParagraphCxSpFirst" style="mso-list:l0 level1 lfo1">•&nbsp;&nbsp;&nbsp;Marcador heurístico sin span ignore uno</p>
          <p class="MsoListParagraphCxSpLast" style="mso-list:l0 level1 lfo1">•&nbsp;&nbsp;&nbsp;Marcador heurístico sin span ignore dos</p>
        `;

        const normalized = transformPastedHTML(html);
        expect(normalized).toBe(
          "<p>o bien se reprogramará el partido en caso de lluvia.</p><ul><li>Marcador heurístico sin span ignore uno</li><li>Marcador heurístico sin span ignore dos</li></ul>",
        );
      });
    });

    describe("6.2. Corrección A-1: Reconstrucción de niveles huérfanos en listas multinivel", () => {
      it("1. Nivel 1 → nivel 3 → nivel 3: mantiene ambos elementos de nivel 3 como hermanos sin anidarlos entre sí", () => {
        const html = `
          <p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">· </span><span>Elemento principal N1</span></p>
          <p class="MsoListParagraph" style="mso-list:l0 level3 lfo1"><span style="mso-list:Ignore">▪ </span><span>Subelemento N3-A</span></p>
          <p class="MsoListParagraph" style="mso-list:l0 level3 lfo1"><span style="mso-list:Ignore">▪ </span><span>Subelemento N3-B</span></p>
        `;

        expect(transformPastedHTML(html)).toBe(
          "<ul><li>Elemento principal N1<ul><li>Subelemento N3-A</li><li>Subelemento N3-B</li></ul></li></ul>",
        );
      });

      it("2. Nivel 1 → nivel 3 → nivel 3 → nivel 1: recupera correctamente el nivel 1 tras salto huérfano", () => {
        const html = `
          <p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">· </span><span>N1-A</span></p>
          <p class="MsoListParagraph" style="mso-list:l0 level3 lfo1"><span style="mso-list:Ignore">▪ </span><span>N3-A</span></p>
          <p class="MsoListParagraph" style="mso-list:l0 level3 lfo1"><span style="mso-list:Ignore">▪ </span><span>N3-B</span></p>
          <p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">· </span><span>N1-B</span></p>
        `;

        expect(transformPastedHTML(html)).toBe(
          "<ul><li>N1-A<ul><li>N3-A</li><li>N3-B</li></ul></li><li>N1-B</li></ul>",
        );
      });

      it("3. Nivel 1 → nivel 2 → nivel 4 → nivel 4 → nivel 2: mantiene hermanos de nivel 4 y recupera nivel 2", () => {
        const html = `
          <p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">1. </span><span>N1</span></p>
          <p class="MsoListParagraph" style="mso-list:l0 level2 lfo1"><span style="mso-list:Ignore">a. </span><span>N2-A</span></p>
          <p class="MsoListParagraph" style="mso-list:l0 level4 lfo1"><span style="mso-list:Ignore">i. </span><span>N4-A</span></p>
          <p class="MsoListParagraph" style="mso-list:l0 level4 lfo1"><span style="mso-list:Ignore">ii. </span><span>N4-B</span></p>
          <p class="MsoListParagraph" style="mso-list:l0 level2 lfo1"><span style="mso-list:Ignore">b. </span><span>N2-B</span></p>
        `;

        expect(transformPastedHTML(html)).toBe(
          "<ol><li>N1<ol><li>N2-A<ol><li>N4-A</li><li>N4-B</li></ol></li><li>N2-B</li></ol></li></ol>",
        );
      });

      it("4. Nivel 1 → nivel 2 → nivel 3 → nivel 1: reconstruye 3 niveles continuos y regresa a la raíz", () => {
        const html = `
          <p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">1. </span><span>N1-A</span></p>
          <p class="MsoListParagraph" style="mso-list:l0 level2 lfo1"><span style="mso-list:Ignore">a. </span><span>N2-A</span></p>
          <p class="MsoListParagraph" style="mso-list:l0 level3 lfo1"><span style="mso-list:Ignore">i. </span><span>N3-A</span></p>
          <p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">2. </span><span>N1-B</span></p>
        `;

        expect(transformPastedHTML(html)).toBe(
          "<ol><li>N1-A<ol><li>N2-A<ol><li>N3-A</li></ol></li></ol></li><li>N1-B</li></ol>",
        );
      });
    });

    describe("6.3. Corrección A-2: Identidad de listas independientes consecutivas", () => {
      it("separa dos listas <ol> consecutivas con distinto listId (l0 y l1) sin párrafo intermedio", () => {
        const html = `
          <p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">1. </span><span>Lista 1 - Ítem 1</span></p>
          <p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">2. </span><span>Lista 1 - Ítem 2</span></p>
          <p class="MsoListParagraph" style="mso-list:l1 level1 lfo2"><span style="mso-list:Ignore">1. </span><span>Lista 2 - Ítem 1</span></p>
          <p class="MsoListParagraph" style="mso-list:l1 level1 lfo2"><span style="mso-list:Ignore">2. </span><span>Lista 2 - Ítem 2</span></p>
        `;

        expect(transformPastedHTML(html)).toBe(
          "<ol><li>Lista 1 - Ítem 1</li><li>Lista 1 - Ítem 2</li></ol><ol><li>Lista 2 - Ítem 1</li><li>Lista 2 - Ítem 2</li></ol>",
        );
      });

      it("separa dos listas <ul> consecutivas con distinto listId (l0 y l1) sin párrafo intermedio", () => {
        const html = `
          <p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="font-family:Symbol;mso-list:Ignore">· </span><span>Viñeta Lista 1A</span></p>
          <p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="font-family:Symbol;mso-list:Ignore">· </span><span>Viñeta Lista 1B</span></p>
          <p class="MsoListParagraph" style="mso-list:l1 level1 lfo2"><span style="font-family:Symbol;mso-list:Ignore">· </span><span>Viñeta Lista 2A</span></p>
        `;

        expect(transformPastedHTML(html)).toBe(
          "<ul><li>Viñeta Lista 1A</li><li>Viñeta Lista 1B</li></ul><ul><li>Viñeta Lista 2A</li></ul>",
        );
      });

      it("mantiene unida una misma lista con varios niveles y el mismo identificador (l0) que regresa de nivel 2 a nivel 1", () => {
        const html = `
          <p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">1. </span><span>Paso 1</span></p>
          <p class="MsoListParagraph" style="mso-list:l0 level2 lfo1"><span style="mso-list:Ignore">a. </span><span>Subpaso 1.a</span></p>
          <p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">2. </span><span>Paso 2</span></p>
        `;

        expect(transformPastedHTML(html)).toBe(
          "<ol><li>Paso 1<ol><li>Subpaso 1.a</li></ol></li><li>Paso 2</li></ol>",
        );
      });

      it("separa dos listas independientes separadas por un párrafo vacío de Word", () => {
        const html = `
          <p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">1. </span><span>Primera lista</span></p>
          <p class="MsoNormal"><o:p>&nbsp;</o:p></p>
          <p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">1. </span><span>Segunda lista tras espacio</span></p>
        `;

        expect(transformPastedHTML(html)).toBe(
          "<ol><li>Primera lista</li></ol><ol><li>Segunda lista tras espacio</li></ol>",
        );
      });
    });

    describe("6.4. Corrección B-1: Protección del símbolo jurídico §", () => {
      it("preserva párrafos jurídicos y estatutarios que comienzan con § o §§ sin convertirlos en listas", () => {
        const html = `
          <p class="MsoNormal"><span>§ 12 del Estatuto Orgánico.<o:p></o:p></span></p>
          <p class="MsoNormal"><span>§ 5. Derechos y obligaciones.<o:p></o:p></span></p>
          <p class="MsoNormal"><span>§§ 10-15 del reglamento.<o:p></o:p></span></p>
        `;

        expect(transformPastedHTML(html)).toBe(
          "<p>§ 12 del Estatuto Orgánico.</p><p>§ 5. Derechos y obligaciones.</p><p>§§ 10-15 del reglamento.</p>",
        );
      });

      it("reconoce correctamente una lista real de Word con viñetas simbólicas admitidas (incluyendo Wingdings con mso-list:Ignore)", () => {
        const html = `
          <p class="MsoListParagraphCxSpFirst" style="mso-list:l0 level1 lfo1">
            <span style="font-family:Wingdings;mso-list:Ignore">§<span style="font:7.0pt &quot;Times New Roman&quot;">&nbsp;&nbsp;&nbsp;&nbsp;</span></span>
            <span>Viñeta real de Wingdings con evidencia estructural</span>
          </p>
          <p class="MsoListParagraphCxSpLast" style="mso-list:l0 level1 lfo1">
            <span style="font-family:Symbol;mso-list:Ignore">·<span style="font:7.0pt &quot;Times New Roman&quot;">&nbsp;&nbsp;&nbsp;&nbsp;</span></span>
            <span>Viñeta real de Symbol con evidencia estructural</span>
          </p>
        `;

        expect(transformPastedHTML(html)).toBe(
          "<ul><li>Viñeta real de Wingdings con evidencia estructural</li><li>Viñeta real de Symbol con evidencia estructural</li></ul>",
        );
      });
    });
  });
});
