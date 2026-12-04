/**
 * @jest-environment jsdom
 */
import React from "react";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { Editor } from "@tiptap/core";
import {
  resolveRichTextProfile,
  createRichTextExtensions,
  sanitizeInlineHtml,
  RichTextBubbleToolbar,
} from "./index";
import {
  createPuckHeadingField,
  createPuckQuoteField,
  createPuckRichTextBlockField,
} from "@/modules/cms/news/components/puck/puck-richtext-adapter";
import {
  HeadingBlock,
  QuoteBlock,
  RichTextBlock,
} from "@/modules/cms/news/components/puck/shared-blocks";

const mockPuckHistory = {
  back: jest.fn(),
  forward: jest.fn(),
  hasPast: true,
  hasFuture: false,
};

jest.mock("@puckeditor/core", () => ({
  createUsePuck: () => (selector: (state: { history: typeof mockPuckHistory }) => unknown) =>
    selector({ history: mockPuckHistory }),
}));

// Polyfill básico de geometría DOM para ProseMirror en JSDOM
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

beforeEach(() => {
  jest.clearAllMocks();
});

describe("Fase 3D.2 — Edición Inline de Heading y Quote", () => {
  describe("1. Perfiles declarativos y adaptadores Puck (Heading y Quote)", () => {
    it("createPuckHeadingField produce un campo richtext configurado con el perfil 'heading'", () => {
      const headingField = createPuckHeadingField();
      expect(headingField.type).toBe("richtext");
      expect(headingField.label).toBe("Texto del encabezado");
      expect(headingField.contentEditable).toBe(true);
      expect(headingField.visible).toBe(false);
      expect(headingField.tiptap?.extensions).toBeDefined();
      expect(typeof headingField.renderInlineMenu).toBe("function");
      expect(typeof headingField.renderMenu).toBe("function");

      // Verificar que permite sobreescritura de opciones si se proveen
      const customHeadingField = createPuckHeadingField({
        label: "Encabezado Especial",
        visible: true,
      });
      expect(customHeadingField.label).toBe("Encabezado Especial");
      expect(customHeadingField.visible).toBe(true);
      expect(customHeadingField.contentEditable).toBe(true);

      const profile = resolveRichTextProfile("heading");
      expect(profile.features.headings).toBe(false);
      expect(profile.features.bold).toBe(true);
      expect(profile.features.italic).toBe(true);
      expect(profile.features.underline).toBe(true);
      expect(profile.features.strike).toBe(false);
      expect(profile.features.bulletList).toBe(false);
      expect(profile.features.orderedList).toBe(false);
      expect(profile.features.blockquote).toBe(false);
      expect(profile.features.textAlign).toBe(false);
      expect(profile.features.lineHeight).toBe(false);
      expect(profile.features.paragraphSpacing).toBe(false);
      expect(profile.features.textColor).toBe(true);
      expect(profile.features.textHighlight).toBe(true);
      expect(profile.features.link).toBe(true);
      expect(profile.features.clearFormat).toBe(true);
    });

    it("createPuckQuoteField produce un campo richtext configurado con el perfil 'quote'", () => {
      const quoteField = createPuckQuoteField();
      expect(quoteField.type).toBe("richtext");
      expect(quoteField.label).toBe("Texto de la cita");
      expect(quoteField.contentEditable).toBe(true);
      expect(quoteField.visible).toBe(false);
      expect(quoteField.tiptap?.extensions).toBeDefined();
      expect(typeof quoteField.renderInlineMenu).toBe("function");
      expect(typeof quoteField.renderMenu).toBe("function");

      // Verificar que permite sobreescritura de opciones si se proveen
      const customQuoteField = createPuckQuoteField({
        label: "Cita Especial",
        visible: true,
      });
      expect(customQuoteField.label).toBe("Cita Especial");
      expect(customQuoteField.visible).toBe(true);
      expect(customQuoteField.contentEditable).toBe(true);

      const profile = resolveRichTextProfile("quote");
      expect(profile.features.headings).toBe(false);
      expect(profile.features.bold).toBe(true);
      expect(profile.features.italic).toBe(true);
      expect(profile.features.underline).toBe(true);
      expect(profile.features.strike).toBe(true);
      expect(profile.features.bulletList).toBe(false);
      expect(profile.features.orderedList).toBe(false);
      expect(profile.features.blockquote).toBe(false);
      expect(profile.features.textColor).toBe(true);
      expect(profile.features.textHighlight).toBe(true);
      expect(profile.features.link).toBe(true);
      expect(profile.features.clearFormat).toBe(true);
    });

    it("createPuckRichTextBlockField produce un campo richtext configurado con el perfil 'news', contentEditable: true y visible: false", () => {
      const richTextField = createPuckRichTextBlockField();
      expect(richTextField.type).toBe("richtext");
      expect(richTextField.label).toBe("Texto enriquecido");
      expect(richTextField.contentEditable).toBe(true);
      expect(richTextField.visible).toBe(false);
      expect(richTextField.tiptap?.extensions).toBeDefined();
      expect(typeof richTextField.renderInlineMenu).toBe("function");
      expect(typeof richTextField.renderMenu).toBe("function");

      // Verificar que permite sobreescritura de opciones si se proveen
      const customRichTextField = createPuckRichTextBlockField({
        label: "Cuerpo Especial",
        visible: true,
      });
      expect(customRichTextField.label).toBe("Cuerpo Especial");
      expect(customRichTextField.visible).toBe(true);
      expect(customRichTextField.contentEditable).toBe(true);

      const profile = resolveRichTextProfile("news");
      expect(profile.features.headings).toEqual([1, 2, 3, 4, 5, 6]);
      expect(profile.features.bold).toBe(true);
      expect(profile.features.italic).toBe(true);
      expect(profile.features.underline).toBe(true);
      expect(profile.features.strike).toBe(true);
      expect(profile.features.bulletList).toBe(true);
      expect(profile.features.orderedList).toBe(true);
      expect(profile.features.blockquote).toBe(true);
      expect(profile.features.textAlign).toEqual(["left", "center", "right", "justify"]);
      expect(profile.features.lineHeight).toBe(true);
      expect(profile.features.paragraphSpacing).toBe(true);
      expect(profile.features.fontSize).toBe(true);
      expect(profile.features.textColor).toBe(true);
      expect(profile.features.textHighlight).toBe(true);
      expect(profile.features.link).toBe(true);
      expect(profile.features.clearFormat).toBe(true);
    });
  });

  describe("2. Comportamiento editorial y estructura de TipTap para Heading", () => {
    let editor: Editor;

    afterEach(() => {
      if (editor && !editor.isDestroyed) {
        editor.destroy();
      }
    });

    it("genera HTML estrictamente inline sin envoltorio <p> ni <div>", () => {
      const extensions = createRichTextExtensions("heading");
      editor = new Editor({
        extensions,
        content: "Título Principal con <strong>Negrita</strong> y <em>Cursiva</em>",
      });

      const html = editor.getHTML();
      expect(html).not.toMatch(/^<p>/);
      expect(html).not.toMatch(/<\/p>$/);
      expect(html).not.toContain("<p>");
      expect(html).not.toContain("<div>");
      expect(html).toContain("<strong>Negrita</strong>");
      expect(html).toContain("<em>Cursiva</em>");
    });

    it("unwraps etiquetas <p> de entrada histórica preservando contenido inline", () => {
      const extensions = createRichTextExtensions("heading");
      editor = new Editor({
        extensions,
        content: "<p>Texto histórico migrado</p>",
      });

      expect(editor.getHTML()).toBe("Texto histórico migrado");
    });

    it("intercepta la tecla Enter previniendo división en párrafos o creación de bloques", () => {
      const extensions = createRichTextExtensions("heading");
      editor = new Editor({
        extensions,
        content: "Título sin saltos",
      });

      const event = new KeyboardEvent("keydown", {
        key: "Enter",
        bubbles: true,
        cancelable: true,
      });
      editor.view.dom.dispatchEvent(event);

      // El evento Enter es consumido por SingleLineExtension
      expect(editor.getHTML()).toBe("Título sin saltos");
    });

    it("aplana saltos de línea al pegar texto multilínea", () => {
      const extensions = createRichTextExtensions("heading");
      editor = new Editor({
        extensions,
        content: "Inicial",
      });

      // Simular pegado a través de ProseMirror view
      const pasteEvent = new Event("paste", { bubbles: true, cancelable: true });
      Object.defineProperty(pasteEvent, "clipboardData", {
        value: {
          getData: (type: string) =>
            type === "text/plain" ? "Primera línea\nSegunda línea" : "",
        },
      });

      editor.view.dom.dispatchEvent(pasteEvent);
      // No debe contener saltos de línea crudos
      expect(editor.getHTML()).not.toContain("\n");
    });
  });

  describe("3. Comportamiento editorial y estructura de TipTap para Quote", () => {
    let editor: Editor;

    afterEach(() => {
      if (editor && !editor.isDestroyed) {
        editor.destroy();
      }
    });

    it("genera HTML inline con saltos suaves <br> sin envoltorios <p> ni <blockquote> anidados", () => {
      const extensions = createRichTextExtensions("quote");
      editor = new Editor({
        extensions,
        content: "Línea uno<br>Línea dos con <em>énfasis</em>",
      });

      const html = editor.getHTML();
      expect(html).not.toMatch(/^<p>/);
      expect(html).not.toContain("<p>");
      expect(html).not.toContain("<blockquote>");
      expect(html).toContain("<br>");
      expect(html).toContain("<em>énfasis</em>");
    });

    it("admite la inserción de saltos suaves con la tecla Enter", () => {
      const extensions = createRichTextExtensions("quote");
      editor = new Editor({
        extensions,
        content: "Primera parte",
      });

      editor.commands.focus("end");
      editor.commands.setHardBreak();
      editor.commands.insertContent("Segunda parte");

      expect(editor.getHTML()).toBe("Primera parte<br>Segunda parte");
    });
  });

  describe("4. Renderizado dual, comillas decorativas y seguridad de sanitización", () => {
    it("HeadingBlock renderiza ReactNode directamente cuando se monta en el canvas de Puck", () => {
      const inlineCanvasNode = React.createElement(
        "span",
        { "data-testid": "puck-inline-editor" },
        "Contenido Inline Puck",
      );

      const { container } = render(
        React.createElement(HeadingBlock, {
          text: inlineCanvasNode,
          level: "h1",
        }),
      );

      const h1 = container.querySelector("h1");
      expect(h1).toBeInTheDocument();
      expect(screen.getByTestId("puck-inline-editor")).toBeInTheDocument();
      expect(h1).toHaveClass("text-4xl");
    });

    it("HeadingBlock renderiza string sanitizado directamente dentro de <Tag> sin <p> ni <div>", () => {
      const { container } = render(
        React.createElement(HeadingBlock, {
          text: "Título <strong>Sanitizado</strong>",
          level: "h3",
        }),
      );

      const h3 = container.querySelector("h3");
      expect(h3).toBeInTheDocument();
      expect(h3?.querySelector("strong")).toHaveTextContent("Sanitizado");
      expect(h3?.querySelector("p")).toBeNull();
      expect(h3?.querySelector("div")).toBeNull();
    });

    it("QuoteBlock renderiza ReactNode directamente con comillas decorativas protegidas fuera del editor", () => {
      const inlineCanvasNode = React.createElement(
        "span",
        { "data-testid": "puck-quote-editor" },
        "Cita interactiva",
      );

      const { container } = render(
        React.createElement(QuoteBlock, {
          quote: inlineCanvasNode,
          author: "Sócrates",
        }),
      );

      const blockquote = container.querySelector("blockquote");
      expect(blockquote).toBeInTheDocument();
      expect(screen.getByTestId("puck-quote-editor")).toBeInTheDocument();

      // Las comillas decorativas deben tener select-none y pointer-events-none
      const quoteDecorations = blockquote?.querySelectorAll(".select-none.pointer-events-none");
      expect(quoteDecorations?.length).toBe(2);

      // El autor debe renderizarse en el footer
      expect(blockquote?.querySelector("footer")).toHaveTextContent("— Sócrates");
    });

    it("QuoteBlock omite el footer cuando author está vacío o no provisto", () => {
      const { container } = render(
        React.createElement(QuoteBlock, {
          quote: "Cita anónima",
          author: "",
        }),
      );

      const footer = container.querySelector("footer");
      expect(footer).toBeNull();
    });

    it("RichTextBlock renderiza ReactNode directamente dentro de .editorial-content", () => {
      const inlineCanvasNode = React.createElement(
        "div",
        { "data-testid": "puck-richtext-editor" },
        "Contenido interactivo en canvas",
      );

      const { container } = render(
        React.createElement(RichTextBlock, {
          text: inlineCanvasNode,
        }),
      );

      const editorialWrapper = container.querySelector(".editorial-content");
      expect(editorialWrapper).toBeInTheDocument();
      expect(screen.getByTestId("puck-richtext-editor")).toBeInTheDocument();
      // No debe envolver el editor en una etiqueta <p> que causaría errores de anidación
      expect(editorialWrapper?.querySelector("p")).toBeNull();
    });

    it("sanitizeInlineHtml bloquea scripts maliciosos, javascript: y atributos onclick", () => {
      const maliciousHtml =
        '<script>alert("xss")</script><a href="javascript:hack()" onclick="run()">Enlace</a> <strong>Válido</strong><img src="x" onerror="evil()"/>';

      const cleaned = sanitizeInlineHtml(maliciousHtml);
      expect(cleaned).not.toContain("<script>");
      expect(cleaned).not.toContain("javascript:");
      expect(cleaned).not.toContain("onclick");
      expect(cleaned).not.toContain("<img");
      expect(cleaned).toContain("<strong>Válido</strong>");
    });

    it("sanitizeInlineHtml aplana etiquetas de bloque <p> y <h1> en contenido inline", () => {
      const blockHtml = "<h1>Título Externo</h1><p>Párrafo uno</p><p>Párrafo dos</p>";
      const cleaned = sanitizeInlineHtml(blockHtml);

      expect(cleaned).not.toContain("<h1>");
      expect(cleaned).not.toContain("<p>");
      expect(cleaned).toBe("Título ExternoPárrafo unoPárrafo dos");
    });
  });

  describe("5. Compatibilidad histórica con fixtures de base de datos", () => {
    it("renderiza correctamente fixtures de Heading con texto plano histórico", () => {
      const historicalHeadingProps = {
        text: "Noticia de Apertura de Temporada 2026",
        level: "h2" as const,
      };

      const { container } = render(
        React.createElement(HeadingBlock, historicalHeadingProps),
      );

      const h2 = container.querySelector("h2");
      expect(h2).toBeInTheDocument();
      expect(h2).toHaveTextContent("Noticia de Apertura de Temporada 2026");
      expect(h2?.querySelector("p")).toBeNull();
    });

    it("renderiza correctamente fixtures de Heading nuevo con formato inline enriquecido", () => {
      const newHeadingProps = {
        text: 'Victoria de CAN en <strong style="color: #0d4eab;">Final Nacional</strong>',
        level: "h1" as const,
      };

      const { container } = render(React.createElement(HeadingBlock, newHeadingProps));

      const h1 = container.querySelector("h1");
      expect(h1).toBeInTheDocument();
      expect(h1?.querySelector("strong")).toHaveTextContent("Final Nacional");
    });

    it("renderiza correctamente fixtures de Quote históricos sin autor", () => {
      const historicalQuoteProps = {
        quote: "El compromiso de los atletas es inquebrantable.",
      };

      const { container } = render(React.createElement(QuoteBlock, historicalQuoteProps));

      expect(container.querySelector("blockquote")).toBeInTheDocument();
      expect(container.querySelector("footer")).toBeNull();
      expect(container).toHaveTextContent("El compromiso de los atletas es inquebrantable.");
    });

    it("renderiza correctamente fixtures de Quote con saltos de línea suaves <br> y autor", () => {
      const newQuoteProps = {
        quote: "Primera frase memorable.<br>Segunda frase de reflexión.",
        author: "Presidente del Club",
      };

      const { container } = render(React.createElement(QuoteBlock, newQuoteProps));

      const blockquote = container.querySelector("blockquote");
      expect(blockquote).toBeInTheDocument();
      expect(blockquote?.querySelector("br")).toBeInTheDocument();
      expect(blockquote?.querySelector("footer")).toHaveTextContent("— Presidente del Club");
    });
  });

  describe("6. Bubble Toolbar contextual en perfiles Heading y Quote", () => {
    it("muestra únicamente las herramientas permitidas para Heading (omitiendo Tachado)", () => {
      render(
        React.createElement(RichTextBubbleToolbar, {
          editor: null,
          profile: "heading",
          forceVisible: true,
        }),
      );

      // Herramientas que deben estar presentes
      expect(screen.getByTestId("rte-btn-bubble-bold")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-italic")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-underline")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-color")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-highlight")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-link")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-clear-format")).toBeInTheDocument();

      // Tachado debe estar ausente en Heading
      expect(screen.queryByTestId("rte-btn-bubble-strike")).toBeNull();
    });

    it("muestra Tachado y todas las herramientas de formato en Quote", () => {
      render(
        React.createElement(RichTextBubbleToolbar, {
          editor: null,
          profile: "quote",
          forceVisible: true,
        }),
      );

      expect(screen.getByTestId("rte-btn-bubble-bold")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-italic")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-underline")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-strike")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-color")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-highlight")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-link")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-clear-format")).toBeInTheDocument();
    });
  });
});
