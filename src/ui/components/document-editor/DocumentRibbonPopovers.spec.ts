/**
 * @jest-environment jsdom
 */
import React from "react";
import { render, fireEvent, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import {
  DocumentEditor,
  type DocumentEditorRef,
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

describe("DocumentEditor — Popovers del Ribbon y Capas Editoriales", () => {
  // ==========================================================================
  // GRUPO 1: Apertura y Renderizado de Popovers
  // ==========================================================================
  describe("1. Apertura y Renderizado de Popovers", () => {
    it("1.1 — Abre y renderiza la paleta de colores de texto con role='dialog'", () => {
      const { getByLabelText, getByRole } = render(
        React.createElement(DocumentEditor, {
          profile: "news",
          defaultValue: "<p>Texto de prueba</p>",
        }),
      );

      const colorBtn = getByLabelText("Color de texto");
      expect(colorBtn).toHaveAttribute("aria-expanded", "false");

      fireEvent.click(colorBtn);
      expect(colorBtn).toHaveAttribute("aria-expanded", "true");

      const dialog = getByRole("dialog", { name: "Paleta de colores de texto" });
      expect(dialog).toBeInTheDocument();
      expect(dialog.classList.contains("z-50")).toBe(true);
    });

    it("1.2 — Abre y renderiza la paleta de resaltado con role='dialog'", () => {
      const { getByLabelText, getByRole } = render(
        React.createElement(DocumentEditor, {
          profile: "news",
          defaultValue: "<p>Texto de prueba</p>",
        }),
      );

      const highlightBtn = getByLabelText("Color de resaltado");
      fireEvent.click(highlightBtn);

      const dialog = getByRole("dialog", { name: "Paleta de resaltado" });
      expect(dialog).toBeInTheDocument();
      expect(dialog.classList.contains("z-50")).toBe(true);
    });

    it("1.3 — Abre y renderiza el popover de interlineado", () => {
      const { getByLabelText, getByRole, getByText } = render(
        React.createElement(DocumentEditor, {
          profile: "news",
          defaultValue: "<p>Texto de prueba</p>",
        }),
      );

      const lineHeightBtn = getByLabelText("Interlineado");
      fireEvent.click(lineHeightBtn);

      const dialog = getByRole("dialog", { name: "Opciones de interlineado" });
      expect(dialog).toBeInTheDocument();
      expect(getByText("1.5")).toBeInTheDocument();
      expect(getByText("2.0 (Doble)")).toBeInTheDocument();
    });

    it("1.4 — Abre y renderiza el popover de espaciado de párrafo", () => {
      const { getByLabelText, getByRole, getByText } = render(
        React.createElement(DocumentEditor, {
          profile: "news",
          defaultValue: "<p>Texto de prueba</p>",
        }),
      );

      const spacingBtn = getByLabelText("Espaciado de párrafo");
      fireEvent.click(spacingBtn);

      const dialog = getByRole("dialog", { name: "Opciones de espaciado" });
      expect(dialog).toBeInTheDocument();
      expect(getByText(/Espacio anterior/i)).toBeInTheDocument();
      expect(getByText(/Espacio posterior/i)).toBeInTheDocument();
    });

    it("1.5 — Abre y renderiza el popover de enlace en pestaña Inicio", () => {
      const { getByLabelText, getByRole, getByPlaceholderText } = render(
        React.createElement(DocumentEditor, {
          profile: "news",
          defaultValue: "<p>Texto de prueba</p>",
        }),
      );

      const linkBtn = getByLabelText("Insertar o editar enlace");
      fireEvent.click(linkBtn);

      const dialog = getByRole("dialog", { name: "Configuración de enlace" });
      expect(dialog).toBeInTheDocument();
      expect(getByPlaceholderText("https://ejemplo.com o /ruta")).toBeInTheDocument();
    });

    it("1.6 — Abre y renderiza el popover de enlace en pestaña Insertar", () => {
      const { getByRole, getByPlaceholderText } = render(
        React.createElement(DocumentEditor, {
          profile: "news",
          defaultValue: "<p>Texto de prueba</p>",
        }),
      );

      // Cambiar a pestaña Insertar
      const tabInsertar = getByRole("tab", { name: "Pestaña Insertar" });
      fireEvent.click(tabInsertar);

      const linkBtn = getByRole("button", { name: "Insertar o editar enlace" });
      fireEvent.click(linkBtn);

      const dialog = getByRole("dialog", { name: "Configuración de enlace" });
      expect(dialog).toBeInTheDocument();
      expect(getByPlaceholderText("https://ejemplo.com o /ruta")).toBeInTheDocument();
    });
  });

  // ==========================================================================
  // GRUPO 2: Interacción con Controles Internos
  // ==========================================================================
  describe("2. Interacción con Controles Internos", () => {
    it("2.1 — Seleccionar un color de texto aplica el formato y cierra el popover", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const { getByLabelText, getByRole, queryByRole } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          profile: "news",
          defaultValue: "<p>Texto para colorear</p>",
        }),
      );

      // Seleccionar el texto para aplicar la marca de color
      act(() => {
        ref.current?.getEditorInstance()?.commands.selectAll();
      });

      const colorBtn = getByLabelText("Color de texto");
      fireEvent.click(colorBtn);

      const swatch = getByRole("button", { name: "Rojo Peligro" });
      fireEvent.click(swatch);

      // El popover se cierra automáticamente tras seleccionar
      expect(queryByRole("dialog", { name: "Paleta de colores de texto" })).toBeNull();
      expect(ref.current?.getHTML()).toMatch(/color:\s*(#dc2626|rgb\(220,\s*38,\s*38\))/);
    });

    it("2.2 — Seleccionar una opción de interlineado aplica el formato y cierra el popover", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const { getByLabelText, getByRole, queryByRole } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          profile: "news",
          defaultValue: "<p>Texto con interlineado</p>",
        }),
      );

      const lineHeightBtn = getByLabelText("Interlineado");
      fireEvent.click(lineHeightBtn);

      const opt15 = getByRole("button", { name: "1.5" });
      fireEvent.click(opt15);

      expect(queryByRole("dialog", { name: "Opciones de interlineado" })).toBeNull();
      expect(ref.current?.getHTML()).toContain('line-height: 1.5');
    });

    it("2.3 — Enviar el formulario de enlace aplica el enlace al texto", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const { getByLabelText, getByRole, getByPlaceholderText, queryByRole } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          profile: "news",
          defaultValue: "<p>Visitar CAN</p>",
        }),
      );

      const linkBtn = getByLabelText("Insertar o editar enlace");
      fireEvent.click(linkBtn);

      const urlInput = getByPlaceholderText("https://ejemplo.com o /ruta");
      fireEvent.change(urlInput, { target: { value: "https://can.org.bo" } });

      const applyBtn = getByRole("button", { name: "Aplicar" });
      fireEvent.click(applyBtn);

      expect(queryByRole("dialog", { name: "Configuración de enlace" })).toBeNull();
      expect(ref.current?.getHTML()).toContain('href="https://can.org.bo"');
    });
  });

  // ==========================================================================
  // GRUPO 3: Cierre y Exclusión Mutua
  // ==========================================================================
  describe("3. Comportamiento de Cierre y Exclusión Mutua", () => {
    it("3.1 — Presionar la tecla Escape cierra el popover activo", () => {
      const { getByLabelText, getByRole, queryByRole } = render(
        React.createElement(DocumentEditor, {
          profile: "news",
          defaultValue: "<p>Texto de prueba</p>",
        }),
      );

      const colorBtn = getByLabelText("Color de texto");
      fireEvent.click(colorBtn);
      expect(getByRole("dialog", { name: "Paleta de colores de texto" })).toBeInTheDocument();

      fireEvent.keyDown(document, { key: "Escape" });
      expect(queryByRole("dialog", { name: "Paleta de colores de texto" })).toBeNull();
    });

    it("3.2 — Hacer clic fuera del popover lo cierra", () => {
      const { getByLabelText, getByRole, queryByRole, container } = render(
        React.createElement(DocumentEditor, {
          profile: "news",
          defaultValue: "<p>Texto de prueba</p>",
        }),
      );

      const spacingBtn = getByLabelText("Espaciado de párrafo");
      fireEvent.click(spacingBtn);
      expect(getByRole("dialog", { name: "Opciones de espaciado" })).toBeInTheDocument();

      // Clic fuera (en el body / workbench)
      fireEvent.mouseDown(container);
      expect(queryByRole("dialog", { name: "Opciones de espaciado" })).toBeNull();
    });

    it("3.3 — Abrir un popover cierra cualquier otro popover que estuviera abierto", () => {
      const { getByLabelText, getByRole, queryByRole } = render(
        React.createElement(DocumentEditor, {
          profile: "news",
          defaultValue: "<p>Texto de prueba</p>",
        }),
      );

      // Abrir color de texto
      const colorBtn = getByLabelText("Color de texto");
      fireEvent.click(colorBtn);
      expect(getByRole("dialog", { name: "Paleta de colores de texto" })).toBeInTheDocument();

      // Abrir interlineado -> debe cerrar color de texto
      const lineHeightBtn = getByLabelText("Interlineado");
      fireEvent.click(lineHeightBtn);

      expect(queryByRole("dialog", { name: "Paleta de colores de texto" })).toBeNull();
      expect(getByRole("dialog", { name: "Opciones de interlineado" })).toBeInTheDocument();
    });

    it("3.4 — Cambiar de pestaña en el Ribbon cierra los popovers activos", () => {
      const { getByLabelText, getByRole, queryByRole } = render(
        React.createElement(DocumentEditor, {
          profile: "news",
          defaultValue: "<p>Texto de prueba</p>",
        }),
      );

      const colorBtn = getByLabelText("Color de texto");
      fireEvent.click(colorBtn);
      expect(getByRole("dialog", { name: "Paleta de colores de texto" })).toBeInTheDocument();

      const tabDisposicion = getByRole("tab", { name: "Pestaña Disposición" });
      fireEvent.click(tabDisposicion);

      expect(queryByRole("dialog", { name: "Paleta de colores de texto" })).toBeNull();
    });
  });

  // ==========================================================================
  // GRUPO 4: Jerarquía de Capas y Estructura Visual
  // ==========================================================================
  describe("4. Jerarquía de Capas y Estructura Visual", () => {
    it("4.1 — Ribbon posee elevación z-40 y barra de herramientas con overflow-visible", () => {
      const { container } = render(
        React.createElement(DocumentEditor, {
          profile: "news",
          defaultValue: "<p>Texto de prueba</p>",
        }),
      );

      const ribbon = container.querySelector(".document-top-ribbon");
      expect(ribbon).not.toBeNull();
      expect(ribbon?.classList.contains("z-40")).toBe(true);

      const toolbar = container.querySelector('[role="toolbar"]');
      expect(toolbar).not.toBeNull();
      expect(toolbar?.classList.contains("overflow-visible")).toBe(true);
      expect(toolbar?.classList.contains("overflow-x-auto")).toBe(false);
    });

    it("4.2 — Workbench y Canvas Sheet permanecen accesibles con scroll independiente", () => {
      const { container } = render(
        React.createElement(DocumentEditor, {
          profile: "news",
          defaultValue: "<p>Texto de prueba</p>",
        }),
      );

      const workbench = container.querySelector('[data-testid="document-workbench"]');
      expect(workbench).not.toBeNull();
      expect(workbench?.classList.contains("overflow-y-auto")).toBe(true);

      const canvasSheet = container.querySelector('[data-testid="document-canvas-sheet"]');
      expect(canvasSheet).not.toBeNull();
    });
  });
});
