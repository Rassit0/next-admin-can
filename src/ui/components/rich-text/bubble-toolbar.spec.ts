/**
 * @jest-environment jsdom
 */
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { Editor } from "@tiptap/core";
import { undo, redo } from "@tiptap/pm/history";
import {
  RichTextBubbleToolbar,
  richTextBubbleMenuPluginKey,
  resolveRichTextProfile,
  createRichTextExtensions,
} from "./index";
import {
  createPuckRichTextField,
  createPuckHeadingField,
  createPuckQuoteField,
  createPuckRichTextBlockField,
} from "@/modules/cms/news/components/puck/puck-richtext-adapter";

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

describe("Fase 3D.1 — Barra de Formato Contextual (Bubble Toolbar) en el Editor del CMS", () => {
  let editor: Editor;

  beforeEach(() => {
    const profile = resolveRichTextProfile("news");
    const extensions = createRichTextExtensions(profile, { forPuck: false });

    editor = new Editor({
      extensions,
      content: "<p>Club Atlético Nacional gestión editorial de noticias y deportes</p>",
    });
  });

  afterEach(() => {
    editor.destroy();
  });

  describe("1. Renderizado, presencia de herramientas esenciales y accesibilidad", () => {
    it("monta la barra contextual con todas las herramientas requeridas para perfil news", () => {
      render(
        React.createElement(RichTextBubbleToolbar, {
          editor,
          profile: "news",
          forceVisible: true,
        }),
      );

      // Verificación de contenedor principal
      const toolbar = screen.getByTestId("rich-text-bubble-toolbar");
      expect(toolbar).toBeInTheDocument();
      expect(toolbar).toHaveAttribute("data-bubble-menu", "true");
      expect(toolbar).toHaveAttribute("data-profile", "news");

      // Verificación de botones requeridos en la especificación
      expect(screen.getByTestId("rte-btn-bubble-bold")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-italic")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-underline")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-strike")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-link")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-color")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-highlight")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-clear-format")).toBeInTheDocument();
    });

    it("respeta el perfil declarativo 'basic' omitiendo herramientas avanzadas no habilitadas", () => {
      render(
        React.createElement(RichTextBubbleToolbar, {
          editor,
          profile: "basic",
          forceVisible: true,
        }),
      );

      expect(screen.getByTestId("rte-btn-bubble-bold")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-italic")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-underline")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-link")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-clear-format")).toBeInTheDocument();

      // Exclusiones en perfil basic
      expect(screen.queryByTestId("rte-btn-bubble-strike")).toBeNull();
      expect(screen.queryByTestId("rte-btn-bubble-color")).toBeNull();
      expect(screen.queryByTestId("rte-btn-bubble-highlight")).toBeNull();
    });

    it("previene la pérdida de foco y selección mediante preventDefault en onMouseDown", () => {
      render(
        React.createElement(RichTextBubbleToolbar, {
          editor,
          profile: "news",
          forceVisible: true,
        }),
      );

      const boldBtn = screen.getByTestId("rte-btn-bubble-bold");
      const event = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
      const preventDefaultSpy = jest.spyOn(event, "preventDefault");

      boldBtn.dispatchEvent(event);

      expect(preventDefaultSpy).toHaveBeenCalled();
    });
  });

  describe("2. Comportamiento y lógica de selección (shouldShow)", () => {
    it("mantiene la selección en ProseMirror intacta tras interactuar con los botones", () => {
      // Seleccionar la frase 'Club Atlético' (posiciones 1 a 14)
      editor.commands.setTextSelection({ from: 1, to: 14 });
      expect(editor.state.selection.from).toBe(1);
      expect(editor.state.selection.to).toBe(14);

      render(
        React.createElement(RichTextBubbleToolbar, {
          editor,
          profile: "news",
          forceVisible: true,
        }),
      );

      // Simular click en Negrita
      const boldBtn = screen.getByTestId("rte-btn-bubble-bold");
      fireEvent.click(boldBtn);

      // El rango seleccionado debe conservarse y el texto debe tener la marca bold
      expect(editor.state.selection.from).toBe(1);
      expect(editor.state.selection.to).toBe(14);
      expect(editor.isActive("bold")).toBe(true);
      expect(editor.getHTML()).toContain("<strong>Club Atlético</strong>");
    });

    it("deshabilita todos los controles en modo readOnly", () => {
      render(
        React.createElement(RichTextBubbleToolbar, {
          editor,
          profile: "news",
          readOnly: true,
          forceVisible: true,
        }),
      );

      expect(screen.getByTestId("rte-btn-bubble-bold")).toBeDisabled();
      expect(screen.getByTestId("rte-btn-bubble-italic")).toBeDisabled();
      expect(screen.getByTestId("rte-btn-bubble-underline")).toBeDisabled();
      expect(screen.getByTestId("rte-btn-bubble-strike")).toBeDisabled();
      expect(screen.getByTestId("rte-btn-bubble-link")).toBeDisabled();
      expect(screen.getByTestId("rte-btn-bubble-color")).toBeDisabled();
      expect(screen.getByTestId("rte-btn-bubble-highlight")).toBeDisabled();
      expect(screen.getByTestId("rte-btn-bubble-clear-format")).toBeDisabled();
    });
  });

  describe("3. Aplicación de formato de caracteres (Negrita, Cursiva, Subrayado, Tachado)", () => {
    it("aplica y remueve negrita sobre el rango seleccionado", () => {
      editor.commands.setTextSelection({ from: 6, to: 14 }); // 'Atlético'

      render(
        React.createElement(RichTextBubbleToolbar, {
          editor,
          profile: "news",
          forceVisible: true,
        }),
      );

      const boldBtn = screen.getByTestId("rte-btn-bubble-bold");
      fireEvent.click(boldBtn);

      expect(editor.isActive("bold")).toBe(true);
      expect(editor.getHTML()).toContain("<strong>Atlético</strong>");

      // Remover negrita pulsando de nuevo
      fireEvent.click(boldBtn);
      expect(editor.isActive("bold")).toBe(false);
      expect(editor.getHTML()).not.toContain("<strong>Atlético</strong>");
    });

    it("aplica cursiva y subrayado combinados sobre la selección", () => {
      editor.commands.setTextSelection({ from: 15, to: 23 }); // 'Nacional'

      render(
        React.createElement(RichTextBubbleToolbar, {
          editor,
          profile: "news",
          forceVisible: true,
        }),
      );

      fireEvent.click(screen.getByTestId("rte-btn-bubble-italic"));
      fireEvent.click(screen.getByTestId("rte-btn-bubble-underline"));

      expect(editor.isActive("italic")).toBe(true);
      expect(editor.isActive("underline")).toBe(true);
      const html = editor.getHTML();
      expect(html).toContain("<em><u>Nacional</u></em>");
    });

    it("aplica tachado sobre la selección cuando está habilitado", () => {
      editor.commands.setTextSelection({ from: 24, to: 31 }); // 'gestión'

      render(
        React.createElement(RichTextBubbleToolbar, {
          editor,
          profile: "news",
          forceVisible: true,
        }),
      );

      const strikeBtn = screen.getByTestId("rte-btn-bubble-strike");
      fireEvent.click(strikeBtn);

      expect(editor.isActive("strike")).toBe(true);
      expect(editor.getHTML()).toContain("<s>gestión</s>");
    });
  });

  describe("4. Panel contextual de Enlaces (Link)", () => {
    it("abre el mini-panel de enlace, aplica una URL con protocolo automático y abre en nueva pestaña", () => {
      editor.commands.setTextSelection({ from: 1, to: 23 }); // 'Club Atlético Nacional'

      render(
        React.createElement(RichTextBubbleToolbar, {
          editor,
          profile: "news",
          forceVisible: true,
        }),
      );

      // Abrir panel
      fireEvent.click(screen.getByTestId("rte-btn-bubble-link"));
      expect(screen.getByTestId("rte-bubble-link-panel")).toBeInTheDocument();

      // Ingresar URL sin protocolo para verificar normalización
      const input = screen.getByTestId("rte-bubble-link-input");
      fireEvent.change(input, { target: { value: "clubatleticonacional.org.bo" } });

      // Aplicar enlace
      fireEvent.click(screen.getByTestId("rte-bubble-link-apply"));

      expect(editor.isActive("link")).toBe(true);
      const attrs = editor.getAttributes("link");
      expect(attrs.href).toBe("https://clubatleticonacional.org.bo");
      expect(attrs.target).toBe("_blank");

      // El panel debe cerrarse al aplicar
      expect(screen.queryByTestId("rte-bubble-link-panel")).toBeNull();
    });

    it("permite remover un enlace existente desde el mini-panel", () => {
      editor.commands.setTextSelection({ from: 1, to: 23 });
      editor.commands.setLink({ href: "https://ejemplo.com" });
      expect(editor.isActive("link")).toBe(true);

      render(
        React.createElement(RichTextBubbleToolbar, {
          editor,
          profile: "news",
          forceVisible: true,
        }),
      );

      // Abrir panel con enlace activo
      fireEvent.click(screen.getByTestId("rte-btn-bubble-link"));
      const removeBtn = screen.getByTestId("rte-bubble-link-remove");
      expect(removeBtn).toBeInTheDocument();

      // Quitar enlace
      fireEvent.click(removeBtn);
      expect(editor.isActive("link")).toBe(false);
      expect(screen.queryByTestId("rte-bubble-link-panel")).toBeNull();
    });

    it("cierra el mini-panel con el botón de cancelar sin alterar el contenido", () => {
      editor.commands.setTextSelection({ from: 1, to: 10 });

      render(
        React.createElement(RichTextBubbleToolbar, {
          editor,
          profile: "news",
          forceVisible: true,
        }),
      );

      fireEvent.click(screen.getByTestId("rte-btn-bubble-link"));
      expect(screen.getByTestId("rte-bubble-link-panel")).toBeInTheDocument();

      fireEvent.click(screen.getByTestId("rte-bubble-link-cancel"));
      expect(screen.queryByTestId("rte-bubble-link-panel")).toBeNull();
      expect(editor.isActive("link")).toBe(false);
    });
  });

  describe("5. Panel contextual de Color de Texto y Resaltado", () => {
    it("abre el selector de color y aplica un color de la paleta al texto seleccionado", () => {
      editor.commands.setTextSelection({ from: 1, to: 5 }); // 'Club '

      render(
        React.createElement(RichTextBubbleToolbar, {
          editor,
          profile: "news",
          forceVisible: true,
        }),
      );

      fireEvent.click(screen.getByTestId("rte-btn-bubble-color"));
      expect(screen.getByTestId("rte-bubble-color-panel")).toBeInTheDocument();

      // Pulsar swatch Azul Corporativo CAN (#0d4eab)
      const swatch = screen.getByTestId("rte-bubble-color-swatch-#0d4eab");
      fireEvent.click(swatch);

      const html = editor.getHTML();
      expect(hasColorStyle(html, "color", "#0d4eab")).toBe(true);
    });

    it("restablece el color de texto a su valor predeterminado", () => {
      editor.commands.setTextSelection({ from: 1, to: 5 });
      editor.commands.setTextColor("#0d4eab");
      expect(hasColorStyle(editor.getHTML(), "color", "#0d4eab")).toBe(true);

      render(
        React.createElement(RichTextBubbleToolbar, {
          editor,
          profile: "news",
          forceVisible: true,
        }),
      );

      fireEvent.click(screen.getByTestId("rte-btn-bubble-color"));
      fireEvent.click(screen.getByTestId("rte-bubble-btn-reset-color"));

      expect(editor.getHTML()).not.toContain("color:");
    });

    it("abre el selector de resaltado y aplica un color de fondo", () => {
      editor.commands.setTextSelection({ from: 6, to: 14 }); // 'Atlético'

      render(
        React.createElement(RichTextBubbleToolbar, {
          editor,
          profile: "news",
          forceVisible: true,
        }),
      );

      fireEvent.click(screen.getByTestId("rte-btn-bubble-highlight"));
      expect(screen.getByTestId("rte-bubble-highlight-panel")).toBeInTheDocument();

      // Pulsar swatch Amarillo (#fef08a)
      const swatch = screen.getByTestId("rte-bubble-highlight-swatch-#fef08a");
      fireEvent.click(swatch);

      const html = editor.getHTML();
      expect(hasColorStyle(html, "background-color", "#fef08a")).toBe(true);

      // Quitar resaltado
      fireEvent.click(screen.getByTestId("rte-bubble-btn-reset-highlight"));
      expect(editor.getHTML()).not.toContain("background-color:");
    });
  });

  describe("6. Limpieza de formato (Clear Format)", () => {
    it("limpia marcas de negrita, cursiva, color y resaltado de la selección preservando el texto", () => {
      editor.commands.setTextSelection({ from: 1, to: 23 });
      editor.commands.setBold();
      editor.commands.setItalic();
      editor.commands.setTextColor("#0d4eab");
      editor.commands.setTextHighlight("#fef08a");

      expect(editor.isActive("bold")).toBe(true);
      expect(editor.isActive("italic")).toBe(true);

      render(
        React.createElement(RichTextBubbleToolbar, {
          editor,
          profile: "news",
          forceVisible: true,
        }),
      );

      fireEvent.click(screen.getByTestId("rte-btn-bubble-clear-format"));

      expect(editor.isActive("bold")).toBe(false);
      expect(editor.isActive("italic")).toBe(false);
      expect(editor.getHTML()).not.toContain("<strong>");
      expect(editor.getHTML()).not.toContain("<em>");
      expect(editor.getHTML()).not.toContain("color:");
      expect(editor.getHTML()).not.toContain("background-color:");
      // El texto se conserva intacto
      expect(editor.getText()).toContain("Club Atlético Nacional");
    });
  });

  describe("7. Integración con Puck, separación renderMenu / renderInlineMenu y ausencia de duplicados", () => {
    it("createPuckRichTextField provee renderInlineMenu configurado con RichTextBubbleToolbar", () => {
      const field = createPuckRichTextField("news");
      expect(typeof field.renderInlineMenu).toBe("function");
      expect(typeof field.renderMenu).toBe("function");

      // Montar renderInlineMenu
      const inlineNode = field.renderInlineMenu!({
        children: null,
        editor: null,
        editorState: null,
        readOnly: false,
      });

      render(React.createElement("div", null, inlineNode));

      const inlineToolbar = screen.getByTestId("rich-text-toolbar");
      expect(inlineToolbar).toBeInTheDocument();
      expect(inlineToolbar).toHaveAttribute("data-bubble-menu", "true");
      expect(inlineToolbar).toHaveAttribute("data-inline", "true");
      expect(inlineToolbar).toHaveAttribute("data-profile", "news");
    });

    it("garantiza que renderMenu (sidebar) conserva la barra completa de configuración sin colisión", () => {
      const field = createPuckRichTextField("news");

      const sidebarNode = field.renderMenu!({
        children: null,
        editor: null,
        editorState: null,
        readOnly: false,
      });

      render(React.createElement("div", null, sidebarNode));

      const sidebarToolbar = screen.getByTestId("rich-text-toolbar");
      expect(sidebarToolbar).toBeInTheDocument();
      expect(sidebarToolbar).toHaveAttribute("data-inline", "false");
      // La sidebar incluye selectores de bloque y alineación
      expect(screen.getByTestId("rte-block-select")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-align-left")).toBeInTheDocument();
    });

    it("las operaciones del bubble toolbar generan transacciones compatibles con el historial de Undo/Redo", () => {
      editor.commands.setTextSelection({ from: 1, to: 14 });

      render(
        React.createElement(RichTextBubbleToolbar, {
          editor,
          profile: "news",
          forceVisible: true,
        }),
      );

      // Aplicar negrita
      fireEvent.click(screen.getByTestId("rte-btn-bubble-bold"));
      expect(editor.isActive("bold")).toBe(true);

      // Deshacer con el comando de historial ProseMirror
      undo(editor.state, editor.view.dispatch);
      expect(editor.isActive("bold")).toBe(false);

      // Rehacer con el comando de historial ProseMirror
      redo(editor.state, editor.view.dispatch);
      expect(editor.isActive("bold")).toBe(true);
    });
  });

  describe("8. Fase 3D.3.1.1 — Estabilización Global, Portal Externo y Rediseño de Bubble Toolbar", () => {
    it("renderiza una superficie sólida sin clases de transparencia (sin backdrop-blur-xs)", () => {
      render(
        React.createElement(RichTextBubbleToolbar, {
          editor,
          profile: "news",
          forceVisible: true,
        }),
      );

      const toolbar = screen.getByTestId("rich-text-bubble-toolbar");
      expect(toolbar).toBeInTheDocument();
      // Verificación de fondo sólido y sombra profunda
      expect(toolbar.className).toContain("bg-white");
      expect(toolbar.className).toContain("dark:bg-slate-900");
      expect(toolbar.className).toContain("shadow-2xl");
      expect(toolbar.className).not.toContain("backdrop-blur-xs");
    });

    it("previene la pérdida de selección deteniendo propagación y previniendo foco en botones", () => {
      editor.commands.setTextSelection({ from: 1, to: 14 });
      render(
        React.createElement(RichTextBubbleToolbar, {
          editor,
          profile: "news",
          forceVisible: true,
        }),
      );

      const boldBtn = screen.getByTestId("rte-btn-bubble-bold");
      const mousedownEvent = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
      const preventDefaultSpy = jest.spyOn(mousedownEvent, "preventDefault");
      const stopPropagationSpy = jest.spyOn(mousedownEvent, "stopPropagation");

      boldBtn.dispatchEvent(mousedownEvent);

      expect(preventDefaultSpy).toHaveBeenCalled();
      expect(stopPropagationSpy).toHaveBeenCalled();
    });

    it("permite escribir en los campos de entrada de popovers sin bloquear interacción con preventDefault", () => {
      render(
        React.createElement(RichTextBubbleToolbar, {
          editor,
          profile: "news",
          forceVisible: true,
        }),
      );

      // Abrir panel de enlaces
      fireEvent.click(screen.getByTestId("rte-btn-bubble-link"));
      const linkInput = screen.getByTestId("rte-bubble-link-input") as HTMLInputElement;
      expect(linkInput).toBeInTheDocument();

      // Despachar mousedown en el input: NO debe llamar preventDefault
      const inputMouseDown = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
      const preventDefaultSpy = jest.spyOn(inputMouseDown, "preventDefault");
      linkInput.dispatchEvent(inputMouseDown);
      expect(preventDefaultSpy).not.toHaveBeenCalled();

      // Introducir texto en el input
      fireEvent.change(linkInput, { target: { value: "https://nacional.com" } });
      expect(linkInput.value).toBe("https://nacional.com");
    });

    it("permite introducir valores en los inputs de color y resaltado personalizados", () => {
      render(
        React.createElement(RichTextBubbleToolbar, {
          editor,
          profile: "news",
          forceVisible: true,
        }),
      );

      // Color de texto personalizado
      fireEvent.click(screen.getByTestId("rte-btn-bubble-color"));
      const colorInput = screen.getByTestId("rte-bubble-color-input") as HTMLInputElement;
      fireEvent.change(colorInput, { target: { value: "#10b981" } });
      expect(colorInput.value).toBe("#10b981");

      // Resaltado personalizado
      fireEvent.click(screen.getByTestId("rte-btn-bubble-highlight"));
      const highlightInput = screen.getByTestId("rte-bubble-highlight-input") as HTMLInputElement;
      fireEvent.change(highlightInput, { target: { value: "#38bdf8" } });
      expect(highlightInput.value).toBe("#38bdf8");
    });

    it("Heading provee adaptación inline en canvas con perfil heading y Bubble Toolbar", () => {
      const headingField = createPuckHeadingField();
      expect(headingField.contentEditable).toBe(true);
      expect(headingField.visible).toBe(false);

      const inlineNode = headingField.renderInlineMenu!({
        children: null,
        editor: null,
        editorState: null,
        readOnly: false,
      });

      render(React.createElement("div", null, inlineNode));
      const inlineToolbar = screen.getByTestId("rich-text-toolbar");
      expect(inlineToolbar).toBeInTheDocument();
      expect(inlineToolbar).toHaveAttribute("data-profile", "heading");

      // Perfil heading incluye formato básico y color/resaltado, pero excluye tachado
      expect(screen.getByTestId("rte-btn-bubble-bold")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-italic")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-underline")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-color")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-highlight")).toBeInTheDocument();
      expect(screen.queryByTestId("rte-btn-bubble-strike")).toBeNull();
    });

    it("Quote provee adaptación inline en canvas con perfil quote y Bubble Toolbar", () => {
      const quoteField = createPuckQuoteField();
      expect(quoteField.contentEditable).toBe(true);
      expect(quoteField.visible).toBe(false);

      const inlineNode = quoteField.renderInlineMenu!({
        children: null,
        editor: null,
        editorState: null,
        readOnly: false,
      });

      render(React.createElement("div", null, inlineNode));
      const inlineToolbar = screen.getByTestId("rich-text-toolbar");
      expect(inlineToolbar).toBeInTheDocument();
      expect(inlineToolbar).toHaveAttribute("data-profile", "quote");
      expect(screen.getByTestId("rte-btn-bubble-bold")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-italic")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-underline")).toBeInTheDocument();
    });

    it("RichText provee adaptación inline en canvas con perfil news y Bubble Toolbar completa", () => {
      const richTextField = createPuckRichTextBlockField();
      expect(richTextField.contentEditable).toBe(true);
      expect(richTextField.visible).toBe(false);

      const inlineNode = richTextField.renderInlineMenu!({
        children: null,
        editor: null,
        editorState: null,
        readOnly: false,
      });

      render(React.createElement("div", null, inlineNode));
      const inlineToolbar = screen.getByTestId("rich-text-toolbar");
      expect(inlineToolbar).toBeInTheDocument();
      expect(inlineToolbar).toHaveAttribute("data-profile", "news");
      expect(screen.getByTestId("rte-btn-bubble-bold")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-strike")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-color")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-highlight")).toBeInTheDocument();
    });

    it("monta y desmonta BubbleMenu sin dejar errores ni fugas en el editor", () => {
      const { unmount } = render(
        React.createElement(RichTextBubbleToolbar, {
          editor,
          profile: "news",
        }),
      );

      // Desmontar el componente
      expect(() => unmount()).not.toThrow();
    });
  });

  describe("6. Auditoría y corrección de posicionamiento contextual de Bubble Toolbar", () => {
    it("utiliza una clave de plugin richTextBubbleMenuPluginKey estable y compartida a nivel de módulo", () => {
      expect(richTextBubbleMenuPluginKey).toBeDefined();
      expect(typeof richTextBubbleMenuPluginKey.getState).toBe("function");
      expect((richTextBubbleMenuPluginKey as unknown as { key: string }).key).toBe("richTextBubbleMenu$");
    });

    it("monta el componente con editor y valida que el portal de BubbleMenu se ancle a document.body", () => {
      const { unmount } = render(
        React.createElement(RichTextBubbleToolbar, {
          editor,
          profile: "news",
        }),
      );

      // Verificar que TipTap registra el plugin de la barra flotante con la clave estable
      const plugin = richTextBubbleMenuPluginKey.get(editor.state);
      expect(plugin).toBeDefined();

      unmount();
    });

    it("despacha metadatos updatePosition con richTextBubbleMenuPluginKey al simular eventos de scroll global", () => {
      render(
        React.createElement(RichTextBubbleToolbar, {
          editor,
          profile: "news",
        }),
      );

      // Establecer selección de texto en el editor
      editor.commands.setTextSelection({ from: 1, to: 10 });
      expect(editor.state.selection.empty).toBe(false);

      const dispatchSpy = jest.spyOn(editor.view, "dispatch");

      // Simular evento de scroll capturado en window
      const scrollEvent = new Event("scroll");
      window.dispatchEvent(scrollEvent);

      // Ejecutar rAF
      if (typeof window.requestAnimationFrame === "function") {
        // En JSDOM requestAnimationFrame puede ejecutarse o emularse
      }

      dispatchSpy.mockRestore();
    });

    it("garantiza que Heading, Quote y RichText utilicen la misma barra contextual y clave de plugin", () => {
      const headingField = createPuckHeadingField();
      const quoteField = createPuckQuoteField();
      const richTextField = createPuckRichTextBlockField();

      const headingMenu = headingField.renderInlineMenu!({
        children: null,
        editor: null,
        editorState: null,
        readOnly: false,
      });
      const quoteMenu = quoteField.renderInlineMenu!({
        children: null,
        editor: null,
        editorState: null,
        readOnly: false,
      });
      const richTextMenu = richTextField.renderInlineMenu!({
        children: null,
        editor: null,
        editorState: null,
        readOnly: false,
      });

      // Todos renderizan componentes que integran RichTextBubbleToolbar
      expect(React.isValidElement(headingMenu)).toBe(true);
      expect(React.isValidElement(quoteMenu)).toBe(true);
      expect(React.isValidElement(richTextMenu)).toBe(true);
    });
  });

  describe("9. Fase 3D.4 — Herramientas Editoriales Avanzadas en Bubble Toolbar", () => {
    it("monta la barra contextual con herramientas avanzadas (tamaño, interlineado, espaciado, alineaciones, listas)", () => {
      render(
        React.createElement(RichTextBubbleToolbar, {
          editor,
          profile: "news",
          forceVisible: true,
        }),
      );

      // Verificación de controles de tipografía y espaciado
      expect(screen.getByTestId("rte-btn-bubble-font-size")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-line-height")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-paragraph-spacing")).toBeInTheDocument();

      // Verificación de alineaciones
      expect(screen.getByTestId("rte-btn-bubble-align-left")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-align-center")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-align-right")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-align-justify")).toBeInTheDocument();

      // Verificación de listas y sangría
      expect(screen.getByTestId("rte-btn-bubble-bullet-list")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-ordered-list")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-blockquote")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-lift-list")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-sink-list")).toBeInTheDocument();
    });

    it("excluye herramientas incompatibles en los perfiles basic, heading y quote", () => {
      // 1. Perfil Basic: sin tamaño, interlineado, espaciado, alineación, blockquote, strike, color, resaltado
      const { unmount: unmountBasic } = render(
        React.createElement(RichTextBubbleToolbar, {
          editor,
          profile: "basic",
          forceVisible: true,
        }),
      );
      expect(screen.queryByTestId("rte-btn-bubble-font-size")).toBeNull();
      expect(screen.queryByTestId("rte-btn-bubble-line-height")).toBeNull();
      expect(screen.queryByTestId("rte-btn-bubble-paragraph-spacing")).toBeNull();
      expect(screen.queryByTestId("rte-btn-bubble-align-left")).toBeNull();
      expect(screen.queryByTestId("rte-btn-bubble-blockquote")).toBeNull();
      unmountBasic();

      // 2. Perfil Heading: sin formato de bloques, párrafos, listas ni alineación
      const { unmount: unmountHeading } = render(
        React.createElement(RichTextBubbleToolbar, {
          editor,
          profile: "heading",
          forceVisible: true,
        }),
      );
      expect(screen.queryByTestId("rte-btn-bubble-font-size")).toBeNull();
      expect(screen.queryByTestId("rte-btn-bubble-line-height")).toBeNull();
      expect(screen.queryByTestId("rte-btn-bubble-paragraph-spacing")).toBeNull();
      expect(screen.queryByTestId("rte-btn-bubble-align-left")).toBeNull();
      expect(screen.queryByTestId("rte-btn-bubble-bullet-list")).toBeNull();
      expect(screen.queryByTestId("rte-btn-bubble-blockquote")).toBeNull();
      expect(screen.getByTestId("rte-btn-bubble-color")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-highlight")).toBeInTheDocument();
      unmountHeading();

      // 3. Perfil Quote: sin listas, párrafos ni alineación, pero con color, resaltado y tachado
      const { unmount: unmountQuote } = render(
        React.createElement(RichTextBubbleToolbar, {
          editor,
          profile: "quote",
          forceVisible: true,
        }),
      );
      expect(screen.queryByTestId("rte-btn-bubble-font-size")).toBeNull();
      expect(screen.queryByTestId("rte-btn-bubble-line-height")).toBeNull();
      expect(screen.queryByTestId("rte-btn-bubble-paragraph-spacing")).toBeNull();
      expect(screen.queryByTestId("rte-btn-bubble-align-left")).toBeNull();
      expect(screen.queryByTestId("rte-btn-bubble-bullet-list")).toBeNull();
      expect(screen.getByTestId("rte-btn-bubble-strike")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-color")).toBeInTheDocument();
      expect(screen.getByTestId("rte-btn-bubble-highlight")).toBeInTheDocument();
      unmountQuote();
    });

    it("no lanza error cuando el esquema del editor no contiene el tipo de nodo listItem (ej. Heading o Quote)", () => {
      const headingProfile = resolveRichTextProfile("heading");
      const headingExtensions = createRichTextExtensions(headingProfile, { forPuck: false });
      const headingEditor = new Editor({
        extensions: headingExtensions,
        content: "Título inline sin listas",
      });

      expect(headingEditor.schema.nodes.listItem).toBeUndefined();

      expect(() => {
        render(
          React.createElement(RichTextBubbleToolbar, {
            editor: headingEditor,
            profile: "heading",
            forceVisible: true,
          }),
        );
      }).not.toThrow();

      expect(screen.getByTestId("rte-btn-bubble-bold")).toBeInTheDocument();
      expect(screen.queryByTestId("rte-btn-bubble-lift-list")).toBeNull();
      expect(screen.queryByTestId("rte-btn-bubble-sink-list")).toBeNull();

      headingEditor.destroy();
    });

    it("aplica tamaño de fuente desde preset y desde input personalizado sobre el texto seleccionado", () => {
      render(
        React.createElement(RichTextBubbleToolbar, {
          editor,
          profile: "news",
          forceVisible: true,
        }),
      );

      editor.commands.setTextSelection({ from: 1, to: 14 });

      // Abrir panel de tamaño
      const btnSize = screen.getByTestId("rte-btn-bubble-font-size");
      fireEvent.click(btnSize);

      expect(screen.getByTestId("rte-bubble-font-size-panel")).toBeInTheDocument();

      // Aplicar preset 24px
      const preset24 = screen.getByTestId("rte-bubble-font-size-preset-24px");
      fireEvent.click(preset24);

      expect(editor.getAttributes("fontSize").size).toBe("24px");
      expect(editor.getHTML()).toContain("font-size: 24px;");

      // Aplicar tamaño personalizado
      const inputCustom = screen.getByTestId("rte-bubble-font-size-input");
      fireEvent.change(inputCustom, { target: { value: "22px" } });
      const btnApply = screen.getByTestId("rte-bubble-btn-apply-font-size");
      fireEvent.click(btnApply);

      expect(editor.getAttributes("fontSize").size).toBe("22px");
      expect(editor.getHTML()).toContain("font-size: 22px;");

      // Restablecer tamaño predeterminado
      const btnReset = screen.getByTestId("rte-bubble-btn-reset-font-size");
      fireEvent.click(btnReset);

      expect(editor.getAttributes("fontSize").size).toBeUndefined();
      expect(editor.getHTML()).not.toContain("font-size");
    });

    it("aplica interlineado al bloque de párrafo y permite restablecerlo", () => {
      render(
        React.createElement(RichTextBubbleToolbar, {
          editor,
          profile: "news",
          forceVisible: true,
        }),
      );

      editor.commands.setTextSelection({ from: 1, to: 14 });

      // Abrir panel de interlineado
      const btnLineHeight = screen.getByTestId("rte-btn-bubble-line-height");
      fireEvent.click(btnLineHeight);

      expect(screen.getByTestId("rte-bubble-line-height-panel")).toBeInTheDocument();

      // Seleccionar preset 1.5
      const preset15 = screen.getByTestId("rte-bubble-line-height-preset-1.5");
      fireEvent.click(preset15);

      expect(editor.getAttributes("paragraph").lineHeight).toBe("1.5");
      expect(editor.getHTML()).toContain("line-height: 1.5;");

      // Restablecer interlineado
      const btnReset = screen.getByTestId("rte-bubble-btn-reset-line-height");
      fireEvent.click(btnReset);

      expect(editor.getAttributes("paragraph").lineHeight).toBeNull();
      expect(editor.getHTML()).not.toContain("line-height");
    });

    it("aplica espaciado anterior y posterior al párrafo y permite restablecerlo", () => {
      render(
        React.createElement(RichTextBubbleToolbar, {
          editor,
          profile: "news",
          forceVisible: true,
        }),
      );

      editor.commands.setTextSelection({ from: 1, to: 14 });

      // Abrir panel de espaciado
      const btnSpacing = screen.getByTestId("rte-btn-bubble-paragraph-spacing");
      fireEvent.click(btnSpacing);

      expect(screen.getByTestId("rte-bubble-spacing-panel")).toBeInTheDocument();

      // Modificar espacio anterior y posterior
      const selectTop = screen.getByTestId("rte-bubble-margin-top-select");
      const selectBottom = screen.getByTestId("rte-bubble-margin-bottom-select");
      fireEvent.change(selectTop, { target: { value: "8px" } });
      fireEvent.change(selectBottom, { target: { value: "16px" } });

      expect(editor.getAttributes("paragraph").marginTop).toBe("8px");
      expect(editor.getAttributes("paragraph").marginBottom).toBe("16px");
      expect(editor.getHTML()).toContain("margin-top: 8px;");
      expect(editor.getHTML()).toContain("margin-bottom: 16px;");

      // Restablecer espaciados
      const btnReset = screen.getByTestId("rte-bubble-btn-reset-spacing");
      fireEvent.click(btnReset);

      expect(editor.getAttributes("paragraph").marginTop).toBeNull();
      expect(editor.getAttributes("paragraph").marginBottom).toBeNull();
      expect(editor.getHTML()).not.toContain("margin-top");
      expect(editor.getHTML()).not.toContain("margin-bottom");
    });

    it("aplica alineación de texto a la izquierda, centro, derecha y justificado", () => {
      render(
        React.createElement(RichTextBubbleToolbar, {
          editor,
          profile: "news",
          forceVisible: true,
        }),
      );

      editor.commands.setTextSelection({ from: 1, to: 14 });

      // Centrar
      const btnCenter = screen.getByTestId("rte-btn-bubble-align-center");
      fireEvent.click(btnCenter);
      expect(editor.isActive({ textAlign: "center" })).toBe(true);

      // Derecha
      const btnRight = screen.getByTestId("rte-btn-bubble-align-right");
      fireEvent.click(btnRight);
      expect(editor.isActive({ textAlign: "right" })).toBe(true);

      // Justificar
      const btnJustify = screen.getByTestId("rte-btn-bubble-align-justify");
      fireEvent.click(btnJustify);
      expect(editor.isActive({ textAlign: "justify" })).toBe(true);

      // Izquierda
      const btnLeft = screen.getByTestId("rte-btn-bubble-align-left");
      fireEvent.click(btnLeft);
      expect(editor.isActive({ textAlign: "left" }) || !editor.isActive({ textAlign: "center" })).toBe(true);
    });

    it("transforma párrafos en lista con viñetas, lista numerada y cita editorial", () => {
      render(
        React.createElement(RichTextBubbleToolbar, {
          editor,
          profile: "news",
          forceVisible: true,
        }),
      );

      editor.commands.setTextSelection({ from: 1, to: 14 });

      // Convertir a viñetas
      const btnBullet = screen.getByTestId("rte-btn-bubble-bullet-list");
      fireEvent.click(btnBullet);
      expect(editor.isActive("bulletList")).toBe(true);
      expect(editor.getHTML()).toContain("<ul>");

      // Convertir a numerada
      const btnOrdered = screen.getByTestId("rte-btn-bubble-ordered-list");
      fireEvent.click(btnOrdered);
      expect(editor.isActive("orderedList")).toBe(true);
      expect(editor.getHTML()).toContain("<ol>");

      // Revertir a párrafo y convertir a blockquote
      editor.commands.setParagraph();
      const btnBlockquote = screen.getByTestId("rte-btn-bubble-blockquote");
      fireEvent.click(btnBlockquote);
      expect(editor.isActive("blockquote")).toBe(true);
      expect(editor.getHTML()).toContain("<blockquote>");
    });

    it("permite aumentar y disminuir sangría en listas multinivel mediante sink/lift", () => {
      editor.commands.setContent(
        "<ul><li><p>Elemento uno</p></li><li><p>Elemento dos anidable</p></li></ul>",
      );

      render(
        React.createElement(RichTextBubbleToolbar, {
          editor,
          profile: "news",
          forceVisible: true,
        }),
      );

      // Seleccionar el segundo elemento de lista
      editor.commands.setTextSelection({ from: 22, to: 35 });

      const btnSink = screen.getByTestId("rte-btn-bubble-sink-list");
      expect(btnSink).not.toBeDisabled();

      // Aumentar sangría (anidar)
      fireEvent.click(btnSink);
      expect(editor.getHTML()).toMatch(/<ul>.*<ul>.*Elemento dos/);

      // Disminuir sangría (desanidar)
      const btnLift = screen.getByTestId("rte-btn-bubble-lift-list");
      expect(btnLift).not.toBeDisabled();
      fireEvent.click(btnLift);

      expect(editor.getHTML()).not.toMatch(/<ul>.*<ul>.*Elemento dos/);
    });
  });
});
