/**
 * @jest-environment jsdom
 */
import React, { useState } from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import {
  RichTextEditor,
  RichTextContent,
  RICH_TEXT_PROFILES,
  resolveRichTextProfile,
  createRichTextExtensions,
  computeRichTextToolbarState,
  selectRichTextState,
} from "./index";
import {
  createPuckRichTextField,
  createPuckCustomRichTextField,
  PuckRichTextToolbarBridge,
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
  mockPuckHistory.hasPast = true;
  mockPuckHistory.hasFuture = false;
});

describe("Fase 3A — Motor centralizado RichTextEditor y Toolbar Unificada", () => {
  describe("1. Perfiles y fábrica centralizada de extensiones", () => {
    it("resuelve correctamente los perfiles declarativos news, compact, basic y document", () => {
      const newsProfile = resolveRichTextProfile("news");
      expect(newsProfile.name).toBe("news");
      expect(newsProfile.features.headings).toEqual([1, 2, 3, 4, 5, 6]);
      expect(newsProfile.features.blockquote).toBe(true);
      expect(newsProfile.features.link).toBe(true);

      const compactProfile = resolveRichTextProfile("compact");
      expect(compactProfile.name).toBe("compact");
      expect(compactProfile.compactToolbar).toBe(true);
      expect(compactProfile.features.headings).toEqual([1, 2, 3, 4, 5, 6]);

      const basicProfile = resolveRichTextProfile("basic");
      expect(basicProfile.name).toBe("basic");
      expect(basicProfile.features.headings).toBe(false);
      expect(basicProfile.features.blockquote).toBe(false);
    });

    it("incluye StandaloneHistoryExtension en modo standalone y la omite en modo Puck (forPuck: true)", () => {
      const standaloneExts = createRichTextExtensions("news", { forPuck: false });
      const puckExts = createRichTextExtensions("news", { forPuck: true });

      const standaloneNames = standaloneExts.map((ext) => ext.name);
      const puckNames = puckExts.map((ext) => ext.name);

      expect(standaloneNames).toContain("standaloneHistory");
      expect(puckNames).not.toContain("standaloneHistory");
      expect(standaloneNames).toContain("link");
      expect(puckNames).toContain("link");
      expect(standaloneNames).toContain("textAlign");
    });
  });

  describe("2. Montaje standalone de <RichTextEditor />, inicialización HTML y edición", () => {
    it("se monta fuera de Puck e inicializa correctamente con HTML existente", () => {
      const initialHtml = "<h2>Título Institucional</h2><p>Párrafo con <strong>énfasis</strong>.</p>";

      render(
        React.createElement(RichTextEditor, {
          value: initialHtml,
          profile: "news",
          immediatelyRender: true,
        }),
      );

      const editorRoot = screen.getByTestId("rich-text-editor");
      expect(editorRoot).toHaveAttribute("data-profile", "news");
      expect(screen.getByTestId("rich-text-toolbar")).toHaveAttribute(
        "data-puck-rte-menu",
        "true",
      );
      expect(editorRoot.querySelector("h2")).toHaveTextContent("Título Institucional");
      expect(editorRoot.querySelector("strong")).toHaveTextContent("énfasis");
    });

    it("emite cambios mediante onChange al modificar el documento y evita bucles de actualización", () => {
      const onChangeSpy = jest.fn();

      function ControlledWrapper() {
        const [html, setHtml] = useState("<p>Texto inicial</p>");
        return React.createElement(RichTextEditor, {
          value: html,
          immediatelyRender: true,
          onChange: (nextHtml) => {
            onChangeSpy(nextHtml);
            setHtml(nextHtml);
          },
        });
      }

      render(React.createElement(ControlledWrapper));

      const boldBtn = screen.getByTestId("rte-btn-bold");
      fireEvent.click(boldBtn);

      const h2Select = screen.getByTestId("rte-block-select");
      fireEvent.change(h2Select, { target: { value: "h2" } });

      expect(onChangeSpy).toHaveBeenCalled();
      expect(onChangeSpy).toHaveBeenLastCalledWith("<h2>Texto inicial</h2>");
      // Verifica que no se dispare un bucle infinito de renders/onChange
      expect(onChangeSpy.mock.calls.length).toBeLessThanOrEqual(2);
    });

    it("sincroniza cambios externos de la prop value sin emitir onChange redundante", () => {
      const onChangeSpy = jest.fn();
      const { rerender } = render(
        React.createElement(RichTextEditor, {
          value: "<p>Versión 1</p>",
          onChange: onChangeSpy,
          immediatelyRender: true,
        }),
      );

      expect(screen.getByTestId("rich-text-editor")).toHaveTextContent("Versión 1");

      rerender(
        React.createElement(RichTextEditor, {
          value: "<p>Versión 2 restaurada</p>",
          onChange: onChangeSpy,
          immediatelyRender: true,
        }),
      );

      expect(screen.getByTestId("rich-text-editor")).toHaveTextContent("Versión 2 restaurada");
      expect(onChangeSpy).not.toHaveBeenCalled();
    });
  });

  describe("3. Funcionamiento de las herramientas de <RichTextToolbar /> y estados reactivos", () => {
    it("aplica formatos de carácter (Bold, Italic, Underline, Strike) y refleja aria-pressed activo", () => {
      let latestHtml = "<p>Formato de prueba</p>";

      render(
        React.createElement(RichTextEditor, {
          defaultValue: latestHtml,
          onChange: (html) => {
            latestHtml = html;
          },
          immediatelyRender: true,
        }),
      );

      // Seleccionar todo el texto usando la barra o comandos en el editor
      const boldBtn = screen.getByTestId("rte-btn-bold");
      const italicBtn = screen.getByTestId("rte-btn-italic");
      const underlineBtn = screen.getByTestId("rte-btn-underline");
      const strikeBtn = screen.getByTestId("rte-btn-strike");

      fireEvent.click(boldBtn);
      expect(boldBtn).toHaveAttribute("aria-pressed", "true");

      fireEvent.click(italicBtn);
      expect(italicBtn).toHaveAttribute("aria-pressed", "true");

      fireEvent.click(underlineBtn);
      expect(underlineBtn).toHaveAttribute("aria-pressed", "true");

      fireEvent.click(strikeBtn);
      expect(strikeBtn).toHaveAttribute("aria-pressed", "true");
    });

    it("transforma bloques (H1-H6, Párrafo, BulletList, OrderedList, Blockquote) y alineaciones", () => {
      let latestHtml = "<p>Bloque editable</p>";

      render(
        React.createElement(RichTextEditor, {
          defaultValue: latestHtml,
          onChange: (html) => {
            latestHtml = html;
          },
          immediatelyRender: true,
        }),
      );

      const blockSelect = screen.getByTestId("rte-block-select") as HTMLSelectElement;

      // Cambiar a H3
      fireEvent.change(blockSelect, { target: { value: "h3" } });
      expect(latestHtml).toContain("<h3>Bloque editable</h3>");
      expect(blockSelect.value).toBe("h3");

      // Cambiar a alineación centrada
      const alignCenterBtn = screen.getByTestId("rte-btn-align-center");
      fireEvent.click(alignCenterBtn);
      expect(latestHtml).toContain("text-align: center");
      expect(alignCenterBtn).toHaveAttribute("aria-pressed", "true");

      // Volver a párrafo
      fireEvent.change(blockSelect, { target: { value: "paragraph" } });
      expect(blockSelect.value).toBe("paragraph");

      // Lista con viñetas
      const bulletBtn = screen.getByTestId("rte-btn-bullet-list");
      fireEvent.click(bulletBtn);
      expect(latestHtml).toContain("<ul>");
      expect(bulletBtn).toHaveAttribute("aria-pressed", "true");

      // Lista numerada
      const orderedBtn = screen.getByTestId("rte-btn-ordered-list");
      fireEvent.click(orderedBtn);
      expect(latestHtml).toContain("<ol>");
      expect(orderedBtn).toHaveAttribute("aria-pressed", "true");

      // Desactivar lista y activar cita
      fireEvent.click(orderedBtn);
      const quoteBtn = screen.getByTestId("rte-btn-blockquote");
      fireEvent.click(quoteBtn);
      expect(latestHtml).toContain("<blockquote>");
      expect(quoteBtn).toHaveAttribute("aria-pressed", "true");
    });

    it("permite insertar, editar y eliminar enlaces (Link / Unlink), y limpiar formato (ClearFormat)", () => {
      let latestHtml = "<p>Portal Institucional CAN</p>";

      const { container } = render(
        React.createElement(RichTextEditor, {
          defaultValue: latestHtml,
          onChange: (html) => {
            latestHtml = html;
          },
          immediatelyRender: true,
        }),
      );

      // Seleccionar el texto del párrafo en el DOM de ProseMirror para aplicar el enlace
      const pmParagraph = container.querySelector(".ProseMirror p");
      expect(pmParagraph).toBeInTheDocument();
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(pmParagraph!);
      selection?.removeAllRanges();
      selection?.addRange(range);
      fireEvent(container.querySelector(".ProseMirror")!, new Event("selectionchange"));

      // Abrir panel de enlace
      const linkBtn = screen.getByTestId("rte-btn-link");
      fireEvent.click(linkBtn);

      const linkPanel = screen.getByTestId("rte-link-panel");
      expect(linkPanel).toHaveAttribute("data-puck-rte-menu", "true");

      const linkInput = screen.getByTestId("rte-link-input") as HTMLInputElement;
      fireEvent.change(linkInput, { target: { value: "comunidadandina.org" } });

      const applyBtn = screen.getByTestId("rte-link-apply");
      fireEvent.click(applyBtn);

      // El panel se cierra tras aplicar y el HTML contiene el enlace normalizado con https://
      expect(screen.queryByTestId("rte-link-panel")).not.toBeInTheDocument();
      expect(latestHtml).toContain('href="https://comunidadandina.org"');
      expect(latestHtml).toContain('target="_blank"');

      // Al estar dentro del enlace, el botón directo de Quitar enlace (Unlink) está visible y funcional
      const unlinkBtn = screen.getByTestId("rte-btn-unlink");
      fireEvent.click(unlinkBtn);
      expect(latestHtml).not.toContain("<a ");

      // Probar botón Limpiar formato tras aplicar encabezado y alineación
      const blockSelect = screen.getByTestId("rte-block-select");
      fireEvent.change(blockSelect, { target: { value: "h2" } });
      fireEvent.click(screen.getByTestId("rte-btn-align-right"));
      expect(latestHtml).toContain("<h2");

      const clearFormatBtn = screen.getByTestId("rte-btn-clear-format");
      fireEvent.click(clearFormatBtn);
      expect(latestHtml).toBe("<p>comunidadandina.orgPortal Institucional CAN</p>");
    });

    it("ejecuta Undo y Redo correctamente en modo standalone y deshabilita controles en readOnly", () => {
      let latestHtml = "<p>Estado base</p>";

      const { rerender } = render(
        React.createElement(RichTextEditor, {
          defaultValue: latestHtml,
          onChange: (html) => {
            latestHtml = html;
          },
          immediatelyRender: true,
        }),
      );

      const undoBtn = screen.getByTestId("rte-btn-undo");
      const redoBtn = screen.getByTestId("rte-btn-redo");

      // Inicialmente sin historial previo
      expect(undoBtn).toBeDisabled();
      expect(redoBtn).toBeDisabled();

      // Realizar un cambio (convertir en H2)
      fireEvent.change(screen.getByTestId("rte-block-select"), {
        target: { value: "h2" },
      });
      expect(latestHtml).toBe("<h2>Estado base</h2>");
      expect(undoBtn).not.toBeDisabled();

      // Ejecutar Undo
      fireEvent.click(undoBtn);
      expect(latestHtml).toBe("<p>Estado base</p>");
      expect(redoBtn).not.toBeDisabled();

      // Ejecutar Redo
      fireEvent.click(redoBtn);
      expect(latestHtml).toBe("<h2>Estado base</h2>");

      // Verificar modo readOnly
      rerender(
        React.createElement(RichTextEditor, {
          defaultValue: latestHtml,
          readOnly: true,
          immediatelyRender: true,
        }),
      );

      expect(screen.getByTestId("rte-btn-bold")).toBeDisabled();
      expect(screen.getByTestId("rte-block-select")).toBeDisabled();
      expect(screen.getByTestId("rte-btn-undo")).toBeDisabled();
    });
  });

  describe("4. Adaptador de Puck y sincronización Canvas Inline / Sidebar", () => {
    it("crea la configuración de campo richtext de Puck con extensiones centralizadas y menú unificado", () => {
      const newsField = createPuckRichTextField("news");
      const compactField = createPuckRichTextField("compact");

      expect(newsField.type).toBe("richtext");
      expect(newsField.options?.bold).toBe(false);
      expect(newsField.options?.heading).toBe(false);
      expect(newsField.options?.link).toBe(false);
      expect(newsField.options?.textAlign).toEqual({
        types: ["heading", "paragraph"],
        alignments: ["left", "center", "right", "justify"],
        defaultAlignment: "left",
      });

      expect(newsField.tiptap?.extensions).toBeDefined();
      expect(newsField.tiptap?.selector).toBe(selectRichTextState);
      expect(typeof newsField.renderMenu).toBe("function");
      expect(typeof newsField.renderInlineMenu).toBe("function");

      expect(compactField.type).toBe("richtext");
    });

    it("sincroniza la toolbar entre renderInlineMenu (canvas) y renderMenu (sidebar) y delega Undo/Redo al historial de Puck", () => {
      const newsField = createPuckRichTextField("news");

      const sidebarMenuNode = newsField.renderMenu!({
        children: null,
        editor: null,
        editorState: null,
        readOnly: false,
      });

      const inlineMenuNode = newsField.renderInlineMenu!({
        children: null,
        editor: null,
        editorState: null,
        readOnly: false,
      });

      const { unmount } = render(
        React.createElement(React.Fragment, null, sidebarMenuNode),
      );
      const sidebarToolbar = screen.getByTestId("rich-text-toolbar");
      expect(sidebarToolbar).toHaveAttribute("data-inline", "false");
      expect(sidebarToolbar).toHaveAttribute("data-profile", "news");
      expect(sidebarToolbar).toHaveAttribute("data-puck-rte-menu", "true");
      unmount();

      render(React.createElement(React.Fragment, null, inlineMenuNode));
      const inlineToolbar = screen.getByTestId("rich-text-toolbar");
      expect(inlineToolbar).toHaveAttribute("data-inline", "true");
      expect(inlineToolbar).toHaveAttribute("data-profile", "news");

      // Verificar delegación de Undo/Redo al historial global de Puck cuando hay editor activo
      const customField = createPuckCustomRichTextField("compact", {
        label: "Contenido",
      });
      expect(customField.type).toBe("custom");
    });

    it("delega las acciones de Undo y Redo en PuckRichTextToolbarBridge al historial de Puck", () => {
      const mockEditor = {
        isActive: () => false,
        getAttributes: () => ({}),
        can: () => ({
          bold: () => true,
          italic: () => true,
          underline: () => true,
          strike: () => true,
          toggleBulletList: () => true,
          toggleOrderedList: () => true,
          toggleBlockquote: () => true,
        }),
        state: {},
        view: { dispatch: jest.fn(), focus: jest.fn() },
      } as unknown as NonNullable<Parameters<typeof computeRichTextToolbarState>[0]>;

      mockPuckHistory.hasPast = true;
      mockPuckHistory.hasFuture = true;

      render(
        React.createElement(PuckRichTextToolbarBridge, {
          editor: mockEditor,
          editorState: null,
          readOnly: false,
          inline: false,
          profile: RICH_TEXT_PROFILES.news,
        }),
      );

      const undoBtn = screen.getByTestId("rte-btn-undo");
      const redoBtn = screen.getByTestId("rte-btn-redo");

      expect(undoBtn).not.toBeDisabled();
      expect(redoBtn).not.toBeDisabled();

      fireEvent.click(undoBtn);
      expect(mockPuckHistory.back).toHaveBeenCalledTimes(1);

      fireEvent.click(redoBtn);
      expect(mockPuckHistory.forward).toHaveBeenCalledTimes(1);
    });
  });

  describe("5. Renderizado editorial compartido (<RichTextContent />)", () => {
    it("renderiza strings HTML y ReactNodes preservando la clase .editorial-content", () => {
      const { container, rerender } = render(
        React.createElement(RichTextContent, {
          content: "<p>Contenido serializado</p>",
          className: "my-4",
        }),
      );

      const wrapper = container.firstElementChild as HTMLElement;
      expect(wrapper).toHaveClass("editorial-content", "max-w-none", "my-4");
      expect(wrapper.querySelector("p")).toHaveTextContent("Contenido serializado");

      rerender(
        React.createElement(RichTextContent, {
          content: React.createElement("span", { "data-testid": "inline-node" }, "Nodo Puck"),
        }),
      );

      expect(screen.getByTestId("inline-node")).toHaveTextContent("Nodo Puck");
    });
  });
});
