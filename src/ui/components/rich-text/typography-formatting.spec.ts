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
import Bold from "@tiptap/extension-bold";
import Italic from "@tiptap/extension-italic";
import {
  RichTextToolbar,
  resolveRichTextProfile,
  createRichTextExtensions,
  computeRichTextToolbarState,
  FontSize,
  TextColor,
  TextHighlight,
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

/**
 * Helper para verificar la presencia de estilos de color en HTML tanto en formato HEX
 * como en su representación computada RGB en JSDOM.
 */
function hasColorStyle(
  html: string,
  property: "color" | "background-color",
  hexColor: string,
): boolean {
  if (!html.includes(`${property}:`)) return false;
  if (html.toLowerCase().includes(hexColor.toLowerCase())) return true;
  const match = hexColor.match(/^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i);
  if (match) {
    const r = parseInt(match[1], 16);
    const g = parseInt(match[2], 16);
    const b = parseInt(match[3], 16);
    const rgbStr = `rgb(${r}, ${g}, ${b})`;
    return html.includes(rgbStr);
  }
  return false;
}

describe("Fase 3C.3 — Formato Tipográfico: Tamaño, Color y Resaltado", () => {
  describe("1. Extensión FontSize (Inline Mark)", () => {
    let editor: Editor;

    beforeEach(() => {
      editor = new Editor({
        extensions: [
          Document,
          Paragraph,
          Heading.configure({ levels: [1, 2, 3] }),
          Text,
          FontSize,
        ],
        content: "<p>Texto de prueba editorial para dimensionamiento</p>",
      });
    });

    afterEach(() => {
      editor.destroy();
    });

    it("aplica cada uno de los tamaños de fuente de la escala predeterminada", () => {
      const allowedSizes = [
        "12px",
        "14px",
        "16px",
        "18px",
        "20px",
        "24px",
        "28px",
        "32px",
        "36px",
      ];

      for (const size of allowedSizes) {
        editor.commands.selectAll();
        editor.commands.setFontSize(size);
        expect(editor.getHTML()).toContain(`font-size: ${size}`);
        expect(editor.getAttributes("fontSize").size).toBe(size);
      }
    });

    it("elimina el tamaño con unsetFontSize() o pasando string vacío", () => {
      editor.commands.selectAll();
      editor.commands.setFontSize("24px");
      expect(editor.getHTML()).toContain('style="font-size: 24px;"');

      editor.commands.unsetFontSize();
      expect(editor.getHTML()).toBe(
        "<p>Texto de prueba editorial para dimensionamiento</p>",
      );
      expect(editor.isActive("fontSize")).toBe(false);
      expect(editor.getAttributes("fontSize").size).toBeUndefined();

      // Probar vía setFontSize("")
      editor.commands.setFontSize("18px");
      expect(editor.getHTML()).toContain('style="font-size: 18px;"');
      editor.commands.setFontSize("");
      expect(editor.getHTML()).toBe(
        "<p>Texto de prueba editorial para dimensionamiento</p>",
      );
      expect(editor.isActive("fontSize")).toBe(false);
    });

    it("aplica quirúrgicamente a una sola palabra sin afectar al resto del párrafo", () => {
      let editFrom = 0;
      let editTo = 0;
      editor.state.doc.descendants((node, pos) => {
        if (node.isText && node.text) {
          const idx = node.text.indexOf("editorial");
          if (idx !== -1) {
            editFrom = pos + idx;
            editTo = editFrom + "editorial".length;
          }
        }
      });

      expect(editFrom).toBeGreaterThan(0);
      editor.commands.setTextSelection({ from: editFrom, to: editTo });
      editor.commands.setFontSize("28px");

      const html = editor.getHTML();
      expect(html).toContain(
        '<span style="font-size: 28px;">editorial</span>',
      );
      expect(html).toContain("<p>Texto de prueba ");
      expect(html).toContain(" para dimensionamiento</p>");
      // El párrafo no debe mutar su nodo ni recibir estilo font-size de bloque
      expect(html).not.toMatch(/<p style="font-size/);
    });

    it("parsea y deserializa HTML existente con <span style='font-size: ...'> y <font size='...'>", () => {
      const parsedEditor = new Editor({
        extensions: [Document, Paragraph, Text, FontSize],
        content:
          '<p><span style="font-size: 20px;">Texto grande</span> y <font size="5">Texto tradicional</font></p>',
      });

      parsedEditor.commands.setTextSelection(4); // dentro de "Texto grande"
      expect(parsedEditor.getAttributes("fontSize").size).toBe("20px");

      parsedEditor.commands.setTextSelection(25); // dentro de "Texto tradicional"
      expect(parsedEditor.getAttributes("fontSize").size).toBe("24px");

      parsedEditor.destroy();
    });
  });

  describe("2. Extensión TextColor (Inline Mark)", () => {
    let editor: Editor;

    beforeEach(() => {
      editor = new Editor({
        extensions: [Document, Paragraph, Text, TextColor],
        content: "<p>Noticias oficiales de la Comunidad Andina</p>",
      });
    });

    afterEach(() => {
      editor.destroy();
    });

    it("aplica colores institucionales CAN y colores personalizados", () => {
      editor.commands.selectAll();
      editor.commands.setTextColor("#0d4eab"); // Azul CAN
      expect(hasColorStyle(editor.getHTML(), "color", "#0d4eab")).toBe(true);
      expect(editor.getAttributes("textColor").color).toBe("#0d4eab");

      editor.commands.setTextColor("#dc2626"); // Rojo Urgente
      expect(hasColorStyle(editor.getHTML(), "color", "#dc2626")).toBe(true);
      expect(editor.getAttributes("textColor").color).toBe("#dc2626");

      editor.commands.setTextColor("#123456"); // Hex custom
      expect(hasColorStyle(editor.getHTML(), "color", "#123456")).toBe(true);
      expect(editor.getAttributes("textColor").color).toBe("#123456");
    });

    it("elimina el color con unsetTextColor() o con setTextColor('')", () => {
      editor.commands.selectAll();
      editor.commands.setTextColor("#0a2540");
      expect(hasColorStyle(editor.getHTML(), "color", "#0a2540")).toBe(true);

      editor.commands.unsetTextColor();
      expect(editor.getHTML()).toBe(
        "<p>Noticias oficiales de la Comunidad Andina</p>",
      );
      expect(editor.isActive("textColor")).toBe(false);
      expect(editor.getAttributes("textColor").color).toBeUndefined();

      editor.commands.setTextColor("#0284c7");
      expect(hasColorStyle(editor.getHTML(), "color", "#0284c7")).toBe(true);
      editor.commands.setTextColor("");
      expect(editor.getHTML()).toBe(
        "<p>Noticias oficiales de la Comunidad Andina</p>",
      );
      expect(editor.isActive("textColor")).toBe(false);
    });

    it("aplica de forma aislada a una selección parcial de caracteres", () => {
      let canFrom = 0;
      let canTo = 0;
      editor.state.doc.descendants((node, pos) => {
        if (node.isText && node.text) {
          const idx = node.text.indexOf("Comunidad Andina");
          if (idx !== -1) {
            canFrom = pos + idx;
            canTo = canFrom + "Comunidad Andina".length;
          }
        }
      });

      editor.commands.setTextSelection({ from: canFrom, to: canTo });
      editor.commands.setTextColor("#0d4eab");

      const html = editor.getHTML();
      expect(hasColorStyle(html, "color", "#0d4eab")).toBe(true);
      expect(html).toContain("Noticias oficiales de la ");
      expect(editor.getAttributes("textColor").color).toBe("#0d4eab");
    });

    it("parsea y normaliza color existente desde <span style='color: ...'> y <font color='...'>", () => {
      const parsedEditor = new Editor({
        extensions: [Document, Paragraph, Text, TextColor],
        content:
          '<p><span style="color: #0d4eab;">Texto azul</span> y <font color="#ea580c">Texto naranja</font></p>',
      });

      parsedEditor.commands.setTextSelection(3);
      expect(parsedEditor.getAttributes("textColor").color).toBe("#0d4eab");

      parsedEditor.commands.setTextSelection(22);
      expect(parsedEditor.getAttributes("textColor").color).toBe("#ea580c");

      parsedEditor.destroy();
    });
  });

  describe("3. Extensión TextHighlight (Inline Mark)", () => {
    let editor: Editor;

    beforeEach(() => {
      editor = new Editor({
        extensions: [Document, Paragraph, Text, TextHighlight],
        content: "<p>Texto importante para revisión y aprobación</p>",
      });
    });

    afterEach(() => {
      editor.destroy();
    });

    it("aplica resaltado de fondo usando span con background-color (compatible con sanitizador)", () => {
      editor.commands.selectAll();
      editor.commands.setTextHighlight("#fef08a"); // Amarillo resaltador
      const html = editor.getHTML();
      expect(hasColorStyle(html, "background-color", "#fef08a")).toBe(true);
      // No debe generar la etiqueta <mark> en el HTML generado
      expect(html).not.toContain("<mark>");
      expect(editor.getAttributes("textHighlight").color).toBe("#fef08a");
    });

    it("elimina el resaltado con unsetTextHighlight()", () => {
      editor.commands.selectAll();
      editor.commands.setTextHighlight("#bbf7d0");
      expect(hasColorStyle(editor.getHTML(), "background-color", "#bbf7d0")).toBe(true);

      editor.commands.unsetTextHighlight();
      expect(editor.getHTML()).toBe(
        "<p>Texto importante para revisión y aprobación</p>",
      );
      expect(editor.isActive("textHighlight")).toBe(false);
      expect(editor.getAttributes("textHighlight").color).toBeUndefined();
    });

    it("permite alternar el resaltado con toggleTextHighlight()", () => {
      editor.commands.selectAll();
      editor.commands.toggleTextHighlight({ color: "#fbcfe8" });
      expect(hasColorStyle(editor.getHTML(), "background-color", "#fbcfe8")).toBe(true);

      // Al alternar nuevamente con el mismo color o llamando toggle, se remueve
      editor.commands.toggleTextHighlight({ color: "#fbcfe8" });
      expect(editor.getHTML()).toBe(
        "<p>Texto importante para revisión y aprobación</p>",
      );
      expect(editor.isActive("textHighlight")).toBe(false);
    });

    it("parsea <mark> y <span style='background-color: ...'> provenientes de Word o HTML externo", () => {
      const parsedEditor = new Editor({
        extensions: [Document, Paragraph, Text, TextHighlight],
        content:
          '<p><mark>Resaltado nativo</mark> y <span style="background-color: #bae6fd;">Resaltado span</span></p>',
      });

      parsedEditor.commands.setTextSelection(3);
      expect(parsedEditor.isActive("textHighlight")).toBe(true);

      parsedEditor.commands.setTextSelection(28);
      expect(parsedEditor.getAttributes("textHighlight").color).toBe("#bae6fd");

      parsedEditor.destroy();
    });
  });

  describe("4. Convivencia, Ortogonalidad y Limpieza de Formato", () => {
    let editor: Editor;

    beforeEach(() => {
      editor = new Editor({
        extensions: [
          Document,
          Paragraph,
          Heading.configure({ levels: [1, 2, 3] }),
          Text,
          Bold,
          Italic,
          FontSize,
          TextColor,
          TextHighlight,
          LineHeight.configure({ types: ["paragraph", "heading"] }),
          ParagraphSpacing.configure({ types: ["paragraph", "heading"] }),
        ],
        content:
          '<p style="line-height: 1.5; margin-top: 8px;">Párrafo con formato avanzado y texto base</p>',
      });
    });

    afterEach(() => {
      editor.destroy();
    });

    it("permite la convivencia de negrita, cursiva, tamaño, color y resaltado simultáneamente", () => {
      editor.commands.selectAll();
      editor.commands.toggleBold();
      editor.commands.toggleItalic();
      editor.commands.setFontSize("20px");
      editor.commands.setTextColor("#0d4eab");
      editor.commands.setTextHighlight("#fef08a");

      expect(editor.isActive("bold")).toBe(true);
      expect(editor.isActive("italic")).toBe(true);
      expect(editor.getAttributes("fontSize").size).toBe("20px");
      expect(editor.getAttributes("textColor").color).toBe("#0d4eab");
      expect(editor.getAttributes("textHighlight").color).toBe("#fef08a");

      const html = editor.getHTML();
      expect(html).toContain("<strong>");
      expect(html).toContain("<em>");
      expect(html).toContain("font-size: 20px;");
      expect(hasColorStyle(html, "color", "#0d4eab")).toBe(true);
      expect(hasColorStyle(html, "background-color", "#fef08a")).toBe(true);
      // Conserva los estilos de bloque (line-height y margin-top)
      expect(html).toContain("line-height: 1.5;");
      expect(html).toContain("margin-top: 8px;");
    });

    it("eliminar unsetTextColor() NO elimina el resaltado ni el tamaño de fuente", () => {
      editor.commands.selectAll();
      editor.commands.setFontSize("18px");
      editor.commands.setTextColor("#dc2626");
      editor.commands.setTextHighlight("#fef08a");

      editor.commands.unsetTextColor();

      expect(editor.isActive("textColor")).toBe(false);
      expect(editor.getAttributes("textColor").color).toBeUndefined();
      expect(editor.getAttributes("fontSize").size).toBe("18px");
      expect(editor.getAttributes("textHighlight").color).toBe("#fef08a");
    });

    it("eliminar unsetTextHighlight() NO elimina el color del texto ni el tamaño", () => {
      editor.commands.selectAll();
      editor.commands.setFontSize("18px");
      editor.commands.setTextColor("#0d4eab");
      editor.commands.setTextHighlight("#fef08a");

      editor.commands.unsetTextHighlight();

      expect(editor.isActive("textHighlight")).toBe(false);
      expect(editor.getAttributes("textHighlight").color).toBeUndefined();
      expect(editor.getAttributes("textColor").color).toBe("#0d4eab");
      expect(editor.getAttributes("fontSize").size).toBe("18px");
    });

    it("aplicar marcas tipográficas no altera los atributos de bloque (line-height, margin)", () => {
      editor.commands.selectAll();
      editor.commands.setFontSize("24px");
      editor.commands.setTextColor("#ea580c");

      expect(editor.getAttributes("paragraph").lineHeight).toBe("1.5");
      expect(editor.getAttributes("paragraph").marginTop).toBe("8px");
    });

    it("la selección multi-párrafo aplica las marcas a todos los párrafos seleccionados respetando sus bloques", () => {
      const multiEditor = new Editor({
        extensions: [
          Document,
          Paragraph,
          Text,
          FontSize,
          TextColor,
          TextHighlight,
        ],
        content: "<p>Párrafo uno</p><p>Párrafo dos</p>",
      });

      multiEditor.commands.selectAll();
      multiEditor.commands.setFontSize("18px");
      multiEditor.commands.setTextColor("#0d4eab");

      const html = multiEditor.getHTML();
      expect(html).toContain("font-size: 18px;");
      expect(hasColorStyle(html, "color", "#0d4eab")).toBe(true);
      expect(html).toContain("Párrafo uno");
      expect(html).toContain("Párrafo dos");

      multiEditor.destroy();
    });
  });

  describe("5. Perfiles Declarativos y Selector de Estado", () => {
    it("el perfil news incluye fontSize, textColor y textHighlight habilitados", () => {
      const profile = resolveRichTextProfile("news");
      expect(profile.features.fontSize).toBe(true);
      expect(profile.features.textColor).toBe(true);
      expect(profile.features.textHighlight).toBe(true);
    });

    it("el perfil document incluye fontSize, textColor y textHighlight habilitados", () => {
      const profile = resolveRichTextProfile("document");
      expect(profile.features.fontSize).toBe(true);
      expect(profile.features.textColor).toBe(true);
      expect(profile.features.textHighlight).toBe(true);
    });

    it("los perfiles compact y basic tienen fontSize, textColor y textHighlight deshabilitados", () => {
      const compactProfile = resolveRichTextProfile("compact");
      expect(compactProfile.features.fontSize).toBe(false);
      expect(compactProfile.features.textColor).toBe(false);
      expect(compactProfile.features.textHighlight).toBe(false);

      const basicProfile = resolveRichTextProfile("basic");
      expect(basicProfile.features.fontSize).toBe(false);
      expect(basicProfile.features.textColor).toBe(false);
      expect(basicProfile.features.textHighlight).toBe(false);
    });

    it("computeRichTextToolbarState calcula correctamente fontSize, textColor y textHighlight activos", () => {
      const editor = new Editor({
        extensions: createRichTextExtensions("news"),
        content:
          '<p><span style="font-size: 20px; color: #0d4eab; background-color: #fef08a;">Texto enriquecido</span></p>',
      });

      editor.commands.setTextSelection(3);
      const state = computeRichTextToolbarState(editor);

      expect(state.fontSize).toBe("20px");
      expect(state.textColor).toBe("#0d4eab");
      expect(state.textHighlight).toBe("#fef08a");
      expect(state.canFontSize).toBe(true);
      expect(state.canTextColor).toBe(true);
      expect(state.canTextHighlight).toBe(true);

      editor.destroy();
    });

    it("computeRichTextToolbarState deshabilita canFontSize, canTextColor y canTextHighlight cuando editor es readOnly", () => {
      const editor = new Editor({
        extensions: createRichTextExtensions("news"),
        content: "<p>Texto de solo lectura</p>",
        editable: false,
      });

      const state = computeRichTextToolbarState(editor);
      expect(state.canFontSize).toBe(false);
      expect(state.canTextColor).toBe(false);
      expect(state.canTextHighlight).toBe(false);

      editor.destroy();
    });
  });

  describe("6. Integración en Toolbar (UI de RichTextToolbar)", () => {
    it("renderiza los controles de tamaño de fuente, color y resaltado en perfil news", () => {
      const editor = new Editor({
        extensions: createRichTextExtensions("news"),
        content: "<p>Contenido para toolbar</p>",
      });

      render(
        React.createElement(RichTextToolbar, {
          editor,
          profile: "news",
        }),
      );

      expect(screen.getByTestId("rte-font-size-select")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-text-color")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-highlight")).toBeInTheDocument();

      editor.destroy();
    });

    it("no renderiza los controles tipográficos en perfiles compact o basic", () => {
      const editor = new Editor({
        extensions: createRichTextExtensions("compact"),
        content: "<p>Contenido para toolbar compacto</p>",
      });

      render(
        React.createElement(RichTextToolbar, {
          editor,
          profile: "compact",
        }),
      );

      expect(screen.queryByTestId("rte-font-size-select")).not.toBeInTheDocument();
      expect(screen.queryByTestId("rte-btn-text-color")).not.toBeInTheDocument();
      expect(screen.queryByTestId("rte-btn-highlight")).not.toBeInTheDocument();

      editor.destroy();
    });

    it("permite cambiar el tamaño de fuente desde el selector rte-font-size-select", () => {
      const editor = new Editor({
        extensions: createRichTextExtensions("news"),
        content: "<p>Texto para dimensionar desde toolbar</p>",
      });
      editor.commands.selectAll();

      render(
        React.createElement(RichTextToolbar, {
          editor,
          profile: "news",
        }),
      );

      const fontSizeSelect = screen.getByTestId("rte-font-size-select");
      fireEvent.change(fontSizeSelect, { target: { value: "24px" } });

      expect(editor.getHTML()).toContain("font-size: 24px;");

      // Restablecer seleccionando valor vacío
      fireEvent.change(fontSizeSelect, { target: { value: "" } });
      expect(editor.getHTML()).not.toContain("font-size: 24px;");

      editor.destroy();
    });

    it("abre el popover de color de texto, permite seleccionar un swatch y restablecer", () => {
      const editor = new Editor({
        extensions: createRichTextExtensions("news"),
        content: "<p>Texto para colorear</p>",
      });
      editor.commands.selectAll();

      render(
        React.createElement(RichTextToolbar, {
          editor,
          profile: "news",
        }),
      );

      const colorBtn = screen.getByTestId("rte-btn-text-color");
      fireEvent.click(colorBtn);

      expect(screen.getByTestId("rte-text-color-panel")).toBeInTheDocument();

      // Seleccionar swatch Azul CAN (#0d4eab)
      const swatchCan = screen.getByTestId("rte-color-swatch-#0d4eab");
      fireEvent.click(swatchCan);
      expect(editor.getAttributes("textColor").color).toBe("#0d4eab");
      expect(hasColorStyle(editor.getHTML(), "color", "#0d4eab")).toBe(true);

      // Restablecer color
      const resetBtn = screen.getByTestId("rte-btn-reset-color");
      fireEvent.click(resetBtn);
      expect(editor.isActive("textColor")).toBe(false);
      expect(hasColorStyle(editor.getHTML(), "color", "#0d4eab")).toBe(false);

      // Cerrar panel
      const closeBtn = screen.getByTestId("rte-text-color-close");
      fireEvent.click(closeBtn);
      expect(screen.queryByTestId("rte-text-color-panel")).not.toBeInTheDocument();

      editor.destroy();
    });

    it("permite aplicar un color personalizado mediante el input hexadecimal", () => {
      const editor = new Editor({
        extensions: createRichTextExtensions("news"),
        content: "<p>Texto para color personalizado</p>",
      });
      editor.commands.selectAll();

      render(
        React.createElement(RichTextToolbar, {
          editor,
          profile: "news",
        }),
      );

      fireEvent.click(screen.getByTestId("rte-btn-text-color"));

      const hexInput = screen.getByTestId("rte-text-color-input");
      fireEvent.change(hexInput, { target: { value: "#3b82f6" } });

      const applyBtn = screen.getByTestId("rte-btn-apply-color");
      fireEvent.click(applyBtn);

      expect(editor.getAttributes("textColor").color).toBe("#3b82f6");
      expect(hasColorStyle(editor.getHTML(), "color", "#3b82f6")).toBe(true);

      editor.destroy();
    });

    it("abre el popover de resaltado, aplica swatch pastel y restablece", () => {
      const editor = new Editor({
        extensions: createRichTextExtensions("news"),
        content: "<p>Texto para resaltar</p>",
      });
      editor.commands.selectAll();

      render(
        React.createElement(RichTextToolbar, {
          editor,
          profile: "news",
        }),
      );

      const highlightBtn = screen.getByTestId("rte-btn-highlight");
      fireEvent.click(highlightBtn);

      expect(screen.getByTestId("rte-highlight-panel")).toBeInTheDocument();

      // Seleccionar swatch Amarillo resaltador (#fef08a)
      const swatchYellow = screen.getByTestId("rte-highlight-swatch-#fef08a");
      fireEvent.click(swatchYellow);
      expect(editor.getAttributes("textHighlight").color).toBe("#fef08a");
      expect(hasColorStyle(editor.getHTML(), "background-color", "#fef08a")).toBe(true);

      // Restablecer resaltado
      const resetBtn = screen.getByTestId("rte-btn-reset-highlight");
      fireEvent.click(resetBtn);
      expect(editor.isActive("textHighlight")).toBe(false);
      expect(hasColorStyle(editor.getHTML(), "background-color", "#fef08a")).toBe(false);

      // Cerrar panel
      const closeBtn = screen.getByTestId("rte-highlight-close");
      fireEvent.click(closeBtn);
      expect(screen.queryByTestId("rte-highlight-panel")).not.toBeInTheDocument();

      editor.destroy();
    });

    it("permite aplicar un resaltado personalizado mediante el input hexadecimal", () => {
      const editor = new Editor({
        extensions: createRichTextExtensions("news"),
        content: "<p>Texto para resaltado personalizado</p>",
      });
      editor.commands.selectAll();

      render(
        React.createElement(RichTextToolbar, {
          editor,
          profile: "news",
        }),
      );

      fireEvent.click(screen.getByTestId("rte-btn-highlight"));

      const hexInput = screen.getByTestId("rte-highlight-input");
      fireEvent.change(hexInput, { target: { value: "#fed7aa" } });

      const applyBtn = screen.getByTestId("rte-btn-apply-highlight");
      fireEvent.click(applyBtn);

      expect(editor.getAttributes("textHighlight").color).toBe("#fed7aa");
      expect(hasColorStyle(editor.getHTML(), "background-color", "#fed7aa")).toBe(true);

      editor.destroy();
    });

    it("el botón rte-btn-clear-format elimina tamaño, color y resaltado restableciendo el texto limpio", () => {
      const editor = new Editor({
        extensions: createRichTextExtensions("news"),
        content:
          '<p><span style="font-size: 24px; color: #0d4eab; background-color: #fef08a;"><strong><em>Texto con formato completo</em></strong></span></p>',
      });
      editor.commands.selectAll();

      render(
        React.createElement(RichTextToolbar, {
          editor,
          profile: "news",
        }),
      );

      const clearBtn = screen.getByTestId("rte-btn-clear-format");
      fireEvent.click(clearBtn);

      const html = editor.getHTML();
      expect(html).not.toContain("font-size");
      expect(html).not.toContain("color");
      expect(html).not.toContain("background-color");
      expect(html).not.toContain("<strong>");
      expect(html).not.toContain("<em>");
      expect(editor.getText()).toBe("Texto con formato completo");

      editor.destroy();
    });
  });
});
