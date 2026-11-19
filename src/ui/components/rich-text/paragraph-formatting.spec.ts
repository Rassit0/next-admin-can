/**
 * @jest-environment jsdom
 */
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { Editor } from "@tiptap/core";
import Document from "@tiptap/extension-document";
import Paragraph from "@tiptap/extension-paragraph";
import Heading from "@tiptap/extension-heading";
import Text from "@tiptap/extension-text";
import {
  RichTextEditor,
  RichTextContent,
  RichTextToolbar,
  resolveRichTextProfile,
  createRichTextExtensions,
  computeRichTextToolbarState,
  LineHeight,
  ParagraphSpacing,
} from "./index";

beforeAll(() => {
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

describe("Fase 3C.1 — Interlineado y Espaciado de Párrafos", () => {
  describe("1. Extensión LineHeight", () => {
    let editor: Editor;

    beforeEach(() => {
      editor = new Editor({
        extensions: [
          Document,
          Paragraph,
          Heading.configure({ levels: [1, 2, 3] }),
          Text,
          LineHeight.configure({ types: ["heading", "paragraph"] }),
        ],
        content: "<p>Primer párrafo</p><h2>Título de prueba</h2>",
      });
    });

    afterEach(() => {
      editor.destroy();
    });

    it("aplica cada uno de los valores permitidos de interlineado ('1', '1.15', '1.25', '1.5', '1.75', '2')", () => {
      const allowedValues = ["1", "1.15", "1.25", "1.5", "1.75", "2"];

      for (const val of allowedValues) {
        editor.commands.setTextSelection(2); // dentro de <p>
        editor.commands.setLineHeight(val);
        expect(editor.getHTML()).toContain(`line-height: ${val}`);
        expect(editor.getAttributes("paragraph").lineHeight).toBe(val);
      }
    });

    it("cambia fluidamente de un valor a otro sin alterar el texto ni la estructura", () => {
      editor.commands.setTextSelection(2);
      editor.commands.setLineHeight("1.25");
      expect(editor.getHTML()).toBe(
        '<p style="line-height: 1.25;">Primer párrafo</p><h2>Título de prueba</h2>',
      );

      editor.commands.setLineHeight("2");
      expect(editor.getHTML()).toBe(
        '<p style="line-height: 2;">Primer párrafo</p><h2>Título de prueba</h2>',
      );
      expect(editor.getText()).toContain("Primer párrafo");
    });

    it("elimina el interlineado con unsetLineHeight() removiendo el estilo inline", () => {
      editor.commands.setTextSelection(2);
      editor.commands.setLineHeight("1.5");
      expect(editor.getHTML()).toContain('style="line-height: 1.5;"');

      editor.commands.unsetLineHeight();
      expect(editor.getHTML()).toBe(
        "<p>Primer párrafo</p><h2>Título de prueba</h2>",
      );
      expect(editor.getAttributes("paragraph").lineHeight).toBeNull();
    });

    it("deserializa y reconoce correctamente el interlineado desde HTML existente", () => {
      const existingEditor = new Editor({
        extensions: [
          Document,
          Paragraph,
          Heading.configure({ levels: [1, 2, 3] }),
          Text,
          LineHeight.configure({ types: ["heading", "paragraph"] }),
        ],
        content:
          '<h2 style="line-height: 1.25;">Encabezado existente</h2><p style="line-height: 1.5;">Párrafo existente</p>',
      });

      existingEditor.commands.setTextSelection(2);
      expect(existingEditor.getAttributes("heading").lineHeight).toBe("1.25");

      existingEditor.commands.setTextSelection(30);
      expect(existingEditor.getAttributes("paragraph").lineHeight).toBe("1.5");

      existingEditor.destroy();
    });

    it("aplica interlineado simultáneamente a múltiples bloques compatibles cuando la selección abarca varios nodos", () => {
      editor.commands.selectAll();
      editor.commands.setLineHeight("1.5");

      const html = editor.getHTML();
      expect(html).toContain('<p style="line-height: 1.5;">Primer párrafo</p>');
      expect(html).toContain('<h2 style="line-height: 1.5;">Título de prueba</h2>');
    });

    describe("Precisión de selección y aislamiento de bloques (Corrección de alcance)", () => {
      let threeParagraphsEditor: Editor;

      beforeEach(() => {
        threeParagraphsEditor = new Editor({
          extensions: [
            Document,
            Paragraph,
            Heading.configure({ levels: [1, 2, 3] }),
            Text,
            LineHeight.configure({ types: ["heading", "paragraph"] }),
          ],
          content:
            '<p style="line-height: 1.15;">P1 anterior</p><p style="line-height: 1.15;">P2 objetivo</p><p style="line-height: 1.15;">P3 posterior</p>',
        });
      });

      afterEach(() => {
        threeParagraphsEditor.destroy();
      });

      it("caso de regresión: en tres párrafos consecutivos, modifica únicamente el segundo ante cursor colapsado", () => {
        // Encontrar la posición exacta de P2
        let p2Pos = 0;
        threeParagraphsEditor.state.doc.descendants((node, pos) => {
          if (node.textContent === "P2 objetivo") p2Pos = pos;
        });

        // Colocar cursor colapsado dentro de P2
        threeParagraphsEditor.commands.setTextSelection(p2Pos + 3);
        threeParagraphsEditor.commands.setLineHeight("1.5");

        const html = threeParagraphsEditor.getHTML();
        // P1 conserva 1.15
        expect(html).toContain('<p style="line-height: 1.15;">P1 anterior</p>');
        // P2 cambia a 1.5
        expect(html).toContain('<p style="line-height: 1.5;">P2 objetivo</p>');
        // P3 conserva 1.15
        expect(html).toContain('<p style="line-height: 1.15;">P3 posterior</p>');
      });

      it("selección parcial dentro de un párrafo: cambia únicamente ese párrafo y conserva los demás", () => {
        let p2Pos = 0;
        threeParagraphsEditor.state.doc.descendants((node, pos) => {
          if (node.textContent === "P2 objetivo") p2Pos = pos;
        });

        // Seleccionar solo la palabra "objetivo" (rango parcial dentro de P2)
        threeParagraphsEditor.commands.setTextSelection({
          from: p2Pos + 4,
          to: p2Pos + 11,
        });
        threeParagraphsEditor.commands.setLineHeight("2");

        const html = threeParagraphsEditor.getHTML();
        expect(html).toContain('<p style="line-height: 1.15;">P1 anterior</p>');
        expect(html).toContain('<p style="line-height: 2;">P2 objetivo</p>');
        expect(html).toContain('<p style="line-height: 1.15;">P3 posterior</p>');
      });

      it("selección de dos párrafos: modifica ambos y conserva el no seleccionado", () => {
        let p1Pos = 0;
        let p2Pos = 0;
        threeParagraphsEditor.state.doc.descendants((node, pos) => {
          if (node.textContent === "P1 anterior") p1Pos = pos;
          if (node.textContent === "P2 objetivo") p2Pos = pos;
        });

        // Seleccionar desde la mitad de P1 hasta la mitad de P2
        threeParagraphsEditor.commands.setTextSelection({
          from: p1Pos + 3,
          to: p2Pos + 5,
        });
        threeParagraphsEditor.commands.setLineHeight("1.75");

        const html = threeParagraphsEditor.getHTML();
        expect(html).toContain('<p style="line-height: 1.75;">P1 anterior</p>');
        expect(html).toContain('<p style="line-height: 1.75;">P2 objetivo</p>');
        // P3 debe conservarse sin alteraciones
        expect(html).toContain('<p style="line-height: 1.15;">P3 posterior</p>');
      });

      it("selección que termina exactamente en el límite de un párrafo no afecta al párrafo posterior", () => {
        let p1Pos = 0;
        let p1Size = 0;
        threeParagraphsEditor.state.doc.descendants((node, pos) => {
          if (node.textContent === "P1 anterior") {
            p1Pos = pos;
            p1Size = node.nodeSize;
          }
        });

        // Seleccionar P1 hasta su límite exacto (to = pos + nodeSize)
        threeParagraphsEditor.commands.setTextSelection({
          from: p1Pos + 1,
          to: p1Pos + p1Size,
        });
        threeParagraphsEditor.commands.setLineHeight("1.25");

        const html = threeParagraphsEditor.getHTML();
        expect(html).toContain('<p style="line-height: 1.25;">P1 anterior</p>');
        // P2 no debe ser afectado por colindancia
        expect(html).toContain('<p style="line-height: 1.15;">P2 objetivo</p>');
        expect(html).toContain('<p style="line-height: 1.15;">P3 posterior</p>');
      });

      it("selección mixta con encabezado y párrafo: modifica solo los comprendidos y conserva el párrafo externo", () => {
        const mixedEditor = new Editor({
          extensions: [
            Document,
            Paragraph,
            Heading.configure({ levels: [1, 2, 3] }),
            Text,
            LineHeight.configure({ types: ["heading", "paragraph"] }),
          ],
          content:
            '<h2 style="line-height: 1.15;">Título de sección</h2><p style="line-height: 1.15;">Párrafo 1 en sección</p><p style="line-height: 1.15;">Párrafo 2 externo</p>',
        });

        let h2Pos = 0;
        let p1Pos = 0;
        mixedEditor.state.doc.descendants((node, pos) => {
          if (node.textContent === "Título de sección") h2Pos = pos;
          if (node.textContent === "Párrafo 1 en sección") p1Pos = pos;
        });

        // Seleccionar abarcando parte de H2 y parte de P1
        mixedEditor.commands.setTextSelection({
          from: h2Pos + 3,
          to: p1Pos + 6,
        });
        mixedEditor.commands.setLineHeight("1.5");

        const html = mixedEditor.getHTML();
        expect(html).toContain('<h2 style="line-height: 1.5;">Título de sección</h2>');
        expect(html).toContain('<p style="line-height: 1.5;">Párrafo 1 en sección</p>');
        expect(html).toContain('<p style="line-height: 1.15;">Párrafo 2 externo</p>');

        mixedEditor.destroy();
      });

      it("restablecimiento preciso: unsetLineHeight solo afecta al párrafo seleccionado", () => {
        let p2Pos = 0;
        threeParagraphsEditor.state.doc.descendants((node, pos) => {
          if (node.textContent === "P2 objetivo") p2Pos = pos;
        });

        // Cursor en P2 y ejecutar unset
        threeParagraphsEditor.commands.setTextSelection(p2Pos + 2);
        threeParagraphsEditor.commands.unsetLineHeight();

        const html = threeParagraphsEditor.getHTML();
        // P1 conserva 1.15
        expect(html).toContain('<p style="line-height: 1.15;">P1 anterior</p>');
        // P2 pierde line-height (vuelve a diseño editorial sin estilo inline)
        expect(html).toContain('<p>P2 objetivo</p>');
        // P3 conserva 1.15
        expect(html).toContain('<p style="line-height: 1.15;">P3 posterior</p>');
      });
    });
  });

  describe("2. Extensión ParagraphSpacing (margin-top y margin-bottom)", () => {
    let editor: Editor;

    beforeEach(() => {
      editor = new Editor({
        extensions: [
          Document,
          Paragraph,
          Heading.configure({ levels: [1, 2, 3] }),
          Text,
          ParagraphSpacing.configure({ types: ["heading", "paragraph"] }),
        ],
        content: "<p>Párrafo editorial</p><h3>Subtítulo de sección</h3>",
      });
    });

    afterEach(() => {
      editor.destroy();
    });

    it("aplica de manera independiente margin-top con cada valor sugerido ('0px', '4px', '8px', '16px', '24px')", () => {
      const values = ["0px", "4px", "8px", "16px", "24px"];

      for (const val of values) {
        editor.commands.setTextSelection(2);
        editor.commands.setMarginTop(val);
        expect(editor.getHTML()).toContain(`margin-top: ${val}`);
        expect(editor.getAttributes("paragraph").marginTop).toBe(val);
      }
    });

    it("aplica de manera independiente margin-bottom con cada valor sugerido", () => {
      const values = ["0px", "4px", "8px", "16px", "24px"];

      for (const val of values) {
        editor.commands.setTextSelection(2);
        editor.commands.setMarginBottom(val);
        expect(editor.getHTML()).toContain(`margin-bottom: ${val}`);
        expect(editor.getAttributes("paragraph").marginBottom).toBe(val);
      }
    });

    it("aplica y combina simultáneamente margin-top y margin-bottom con setParagraphSpacing", () => {
      editor.commands.setTextSelection(2);
      editor.commands.setParagraphSpacing({ top: "16px", bottom: "24px" });

      const html = editor.getHTML();
      expect(html).toContain("margin-top: 16px;");
      expect(html).toContain("margin-bottom: 24px;");

      const attrs = editor.getAttributes("paragraph");
      expect(attrs.marginTop).toBe("16px");
      expect(attrs.marginBottom).toBe("24px");
    });

    it("permite restablecer de forma independiente margin-top sin alterar margin-bottom", () => {
      editor.commands.setTextSelection(2);
      editor.commands.setParagraphSpacing({ top: "16px", bottom: "8px" });

      editor.commands.unsetMarginTop();
      const html = editor.getHTML();
      expect(html).not.toContain("margin-top");
      expect(html).toContain("margin-bottom: 8px;");
      expect(editor.getAttributes("paragraph").marginTop).toBeNull();
      expect(editor.getAttributes("paragraph").marginBottom).toBe("8px");
    });

    it("permite restablecer de forma independiente margin-bottom sin alterar margin-top", () => {
      editor.commands.setTextSelection(2);
      editor.commands.setParagraphSpacing({ top: "16px", bottom: "8px" });

      editor.commands.unsetMarginBottom();
      const html = editor.getHTML();
      expect(html).toContain("margin-top: 16px;");
      expect(html).not.toContain("margin-bottom");
      expect(editor.getAttributes("paragraph").marginTop).toBe("16px");
      expect(editor.getAttributes("paragraph").marginBottom).toBeNull();
    });

    it("restablece ambos márgenes con unsetParagraphSpacing() eliminando completamente los estilos inline", () => {
      editor.commands.setTextSelection(2);
      editor.commands.setParagraphSpacing({ top: "24px", bottom: "24px" });

      editor.commands.unsetParagraphSpacing();
      expect(editor.getHTML()).toBe(
        "<p>Párrafo editorial</p><h3>Subtítulo de sección</h3>",
      );
      expect(editor.getAttributes("paragraph").marginTop).toBeNull();
      expect(editor.getAttributes("paragraph").marginBottom).toBeNull();
    });

    it("deserializa y respeta márgenes inline desde HTML existente", () => {
      const existingEditor = new Editor({
        extensions: [
          Document,
          Paragraph,
          Heading.configure({ levels: [1, 2, 3] }),
          Text,
          ParagraphSpacing.configure({ types: ["heading", "paragraph"] }),
        ],
        content:
          '<p style="margin-top: 8px; margin-bottom: 16px;">Contenido con margen</p>',
      });

      existingEditor.commands.setTextSelection(2);
      expect(existingEditor.getAttributes("paragraph").marginTop).toBe("8px");
      expect(existingEditor.getAttributes("paragraph").marginBottom).toBe("16px");

      existingEditor.destroy();
    });
  });

  describe("3. Fusión armónica de LineHeight y ParagraphSpacing", () => {
    it("combina line-height, margin-top y margin-bottom en un solo atributo style sin colisiones", () => {
      const editor = new Editor({
        extensions: [
          Document,
          Paragraph,
          Heading.configure({ levels: [1, 2, 3] }),
          Text,
          LineHeight.configure({ types: ["heading", "paragraph"] }),
          ParagraphSpacing.configure({ types: ["heading", "paragraph"] }),
        ],
        content: "<p>Párrafo completo</p>",
      });

      editor.commands.setTextSelection(2);
      editor.commands.setLineHeight("1.5");
      editor.commands.setMarginTop("16px");
      editor.commands.setMarginBottom("8px");

      const html = editor.getHTML();
      expect(html).toContain("line-height: 1.5;");
      expect(html).toContain("margin-top: 16px;");
      expect(html).toContain("margin-bottom: 8px;");

      editor.destroy();
    });
  });

  describe("4. Configuración declarativa por perfiles", () => {
    it("habilita lineHeight y paragraphSpacing en los perfiles news y document", () => {
      const news = resolveRichTextProfile("news");
      expect(news.features.lineHeight).toBe(true);
      expect(news.features.paragraphSpacing).toBe(true);

      const doc = resolveRichTextProfile("document");
      expect(doc.features.lineHeight).toBe(true);
      expect(doc.features.paragraphSpacing).toBe(true);
    });

    it("deshabilita lineHeight y paragraphSpacing en los perfiles compact y basic", () => {
      const compact = resolveRichTextProfile("compact");
      expect(compact.features.lineHeight).toBe(false);
      expect(compact.features.paragraphSpacing).toBe(false);

      const basic = resolveRichTextProfile("basic");
      expect(basic.features.lineHeight).toBe(false);
      expect(basic.features.paragraphSpacing).toBe(false);
    });

    it("la factoría createRichTextExtensions solo registra LineHeight y ParagraphSpacing cuando el perfil lo habilita", () => {
      const newsExts = createRichTextExtensions("news");
      const newsNames = newsExts.map((e) => e.name);
      expect(newsNames).toContain("lineHeight");
      expect(newsNames).toContain("paragraphSpacing");

      const compactExts = createRichTextExtensions("compact");
      const compactNames = compactExts.map((e) => e.name);
      expect(compactNames).not.toContain("lineHeight");
      expect(compactNames).not.toContain("paragraphSpacing");

      const basicExts = createRichTextExtensions("basic");
      const basicNames = basicExts.map((e) => e.name);
      expect(basicNames).not.toContain("lineHeight");
      expect(basicNames).not.toContain("paragraphSpacing");
    });
  });

  describe("5. Selector de estado computeRichTextToolbarState", () => {
    it("detecta los atributos activos de lineHeight y espaciados del bloque actual", () => {
      const editor = new Editor({
        extensions: createRichTextExtensions("news"),
        content:
          '<p style="line-height: 1.5; margin-top: 8px; margin-bottom: 16px;">Párrafo formateado</p>',
      });

      editor.commands.setTextSelection(2);
      const state = computeRichTextToolbarState(editor);

      expect(state.lineHeight).toBe("1.5");
      expect(state.marginTop).toBe("8px");
      expect(state.marginBottom).toBe("16px");
      expect(state.canLineHeight).toBe(true);
      expect(state.canParagraphSpacing).toBe(true);

      editor.destroy();
    });

    it("devuelve null cuando el bloque no tiene estilos explícitos (diseño editorial predeterminado)", () => {
      const editor = new Editor({
        extensions: createRichTextExtensions("news"),
        content: "<p>Párrafo limpio sin estilos</p>",
      });

      editor.commands.setTextSelection(2);
      const state = computeRichTextToolbarState(editor);

      expect(state.lineHeight).toBeNull();
      expect(state.marginTop).toBeNull();
      expect(state.marginBottom).toBeNull();

      editor.destroy();
    });
  });

  describe("6. Integración en RichTextToolbar", () => {
    it("renderiza el selector de interlineado y el botón de espaciado en perfil news", () => {
      const editor = new Editor({
        extensions: createRichTextExtensions("news"),
        content: "<p>Texto en editor</p>",
      });

      render(
        React.createElement(RichTextToolbar, {
          editor,
          profile: "news",
        }),
      );

      expect(screen.getByTestId("rte-line-height-select")).toBeInTheDocument();
      expect(
        screen.getByTestId("rte-btn-paragraph-spacing"),
      ).toBeInTheDocument();

      editor.destroy();
    });

    it("no renderiza los controles de interlineado ni espaciado en perfiles compact o basic", () => {
      const editor = new Editor({
        extensions: createRichTextExtensions("compact"),
        content: "<p>Texto en editor</p>",
      });

      render(
        React.createElement(RichTextToolbar, {
          editor,
          profile: "compact",
        }),
      );

      expect(
        screen.queryByTestId("rte-line-height-select"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("rte-btn-paragraph-spacing"),
      ).not.toBeInTheDocument();

      editor.destroy();
    });

    it("abre el panel de espaciado al pulsar el botón de espaciado y permite seleccionar márgenes", () => {
      const editor = new Editor({
        extensions: createRichTextExtensions("news"),
        content: "<p>Texto de prueba</p>",
      });
      editor.commands.setTextSelection(2);

      render(
        React.createElement(RichTextToolbar, {
          editor,
          profile: "news",
        }),
      );

      const spacingBtn = screen.getByTestId("rte-btn-paragraph-spacing");
      fireEvent.click(spacingBtn);

      expect(screen.getByTestId("rte-spacing-panel")).toBeInTheDocument();
      expect(screen.getByTestId("rte-margin-top-select")).toBeInTheDocument();
      expect(screen.getByTestId("rte-margin-bottom-select")).toBeInTheDocument();

      // Cambiar margin-top
      fireEvent.change(screen.getByTestId("rte-margin-top-select"), {
        target: { value: "16px" },
      });
      expect(editor.getHTML()).toContain("margin-top: 16px;");

      // Cambiar margin-bottom
      fireEvent.change(screen.getByTestId("rte-margin-bottom-select"), {
        target: { value: "24px" },
      });
      expect(editor.getHTML()).toContain("margin-bottom: 24px;");

      // Pulsar cerrar panel
      fireEvent.click(screen.getByTestId("rte-spacing-close"));
      expect(screen.queryByTestId("rte-spacing-panel")).not.toBeInTheDocument();

      editor.destroy();
    });

    it("permite cambiar interlineado mediante el select de la toolbar", () => {
      const editor = new Editor({
        extensions: createRichTextExtensions("news"),
        content: "<p>Texto de prueba interlineado</p>",
      });
      editor.commands.setTextSelection(2);

      render(
        React.createElement(RichTextToolbar, {
          editor,
          profile: "news",
        }),
      );

      const lhSelect = screen.getByTestId("rte-line-height-select");
      fireEvent.change(lhSelect, { target: { value: "1.5" } });
      expect(editor.getHTML()).toContain("line-height: 1.5;");

      // Restablecer al predeterminado seleccionando ""
      fireEvent.change(lhSelect, { target: { value: "" } });
      expect(editor.getHTML()).not.toContain("line-height");

      editor.destroy();
    });

    it("el botón Limpiar formato también elimina interlineado y espaciados", () => {
      const editor = new Editor({
        extensions: createRichTextExtensions("news"),
        content:
          '<p style="line-height: 1.5; margin-top: 16px; margin-bottom: 24px;">Texto con estilos</p>',
      });
      editor.commands.setTextSelection(2);

      render(
        React.createElement(RichTextToolbar, {
          editor,
          profile: "news",
        }),
      );

      const clearBtn = screen.getByTestId("rte-btn-clear-format");
      fireEvent.click(clearBtn);

      expect(editor.getHTML()).toBe("<p>Texto con estilos</p>");

      editor.destroy();
    });
  });

  describe("7. Renderizado con RichTextContent dentro de .editorial-content", () => {
    it("renderiza el HTML con los estilos inline intactos", () => {
      const html =
        '<p style="line-height: 1.5; margin-top: 8px; margin-bottom: 16px;">Texto institucional renderizado</p>';

      const { container } = render(
        React.createElement(RichTextContent, {
          content: html,
        }),
      );
      const p = container.querySelector("p");

      expect(p).toBeInTheDocument();
      expect(p?.getAttribute("style")).toContain("line-height: 1.5");
      expect(p?.getAttribute("style")).toContain("margin-top: 8px");
      expect(p?.getAttribute("style")).toContain("margin-bottom: 16px");
      expect(container.querySelector(".editorial-content")).toBeInTheDocument();
    });

    it("se monta correctamente en modo standalone con <RichTextEditor /> e inicializa con estilos de párrafo", () => {
      const html =
        '<h2 style="line-height: 1.25; margin-bottom: 16px;">Título Autónomo</h2><p style="line-height: 1.5; margin-top: 8px;">Párrafo Autónomo</p>';

      const { container } = render(
        React.createElement(RichTextEditor, {
          value: html,
          profile: "news",
          immediatelyRender: true,
        }),
      );

      const h2 = container.querySelector("h2");
      const p = container.querySelector("p");

      expect(h2).toBeInTheDocument();
      expect(h2?.getAttribute("style")).toContain("line-height: 1.25");
      expect(h2?.getAttribute("style")).toContain("margin-bottom: 16px");

      expect(p).toBeInTheDocument();
      expect(p?.getAttribute("style")).toContain("line-height: 1.5");
      expect(p?.getAttribute("style")).toContain("margin-top: 8px");
    });
  });
});
