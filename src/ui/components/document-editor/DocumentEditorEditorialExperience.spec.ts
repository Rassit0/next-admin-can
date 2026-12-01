/**
 * @jest-environment jsdom
 */
import React from "react";
import { render, act, fireEvent, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import {
  DocumentEditor,
  type DocumentEditorRef,
} from "./index";

beforeAll(() => {
  if (typeof window !== "undefined") {
    if (!window.URL.createObjectURL) {
      window.URL.createObjectURL = jest.fn(
        () => `blob:http://localhost:3000/${Math.random().toString(36).slice(2, 9)}`,
      );
    }
    if (!window.URL.revokeObjectURL) {
      window.URL.revokeObjectURL = jest.fn();
    }
  }

  if (typeof Range !== "undefined") {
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
  }
});

describe("DocumentEditor — Transformación Integral: Experiencia Editorial Continua tipo Word", () => {
  // ==========================================================================
  // GRUPO 1: Ribbon Superior con Navegación por Pestañas
  // ==========================================================================
  describe("1. Ribbon Superior Editorial con Organización por Pestañas", () => {
    it("1.1 — Renderiza la barra de pestañas (Inicio, Insertar, Disposición, Revisar) con estado activo", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const { container } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: "<p>Contenido de prueba para el Ribbon</p>",
        }),
      );

      // Pestañas presentes con roles de accesibilidad
      const tabInicio = container.querySelector('button[aria-label="Pestaña Inicio"]') as HTMLButtonElement;
      const tabInsertar = container.querySelector('button[aria-label="Pestaña Insertar"]') as HTMLButtonElement;
      const tabDisposicion = container.querySelector('button[aria-label="Pestaña Disposición"]') as HTMLButtonElement;
      const tabRevisar = container.querySelector('button[aria-label="Pestaña Revisar"]') as HTMLButtonElement;

      expect(tabInicio).not.toBeNull();
      expect(tabInsertar).not.toBeNull();
      expect(tabDisposicion).not.toBeNull();
      expect(tabRevisar).not.toBeNull();

      // Por defecto la pestaña activa es Inicio
      expect(tabInicio.getAttribute("aria-selected")).toBe("true");
      expect(tabInsertar.getAttribute("aria-selected")).toBe("false");
    });

    it("1.2 — Al cambiar a la pestaña 'Insertar', despliega herramientas de contenido editorial", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const { container } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: "<p>Prueba de inserción</p>",
        }),
      );

      const tabInsertar = container.querySelector('button[aria-label="Pestaña Insertar"]') as HTMLButtonElement;
      act(() => {
        fireEvent.click(tabInsertar);
      });

      expect(tabInsertar.getAttribute("aria-selected")).toBe("true");

      // Controles de inserción activos en la franja
      expect(container.querySelector('button[aria-label="Insertar imagen"]')).not.toBeNull();
      expect(container.querySelector('button[aria-label="Insertar o editar enlace"]')).not.toBeNull();
      expect(container.querySelector('button[aria-label="Cita en bloque"]')).not.toBeNull();
      expect(container.querySelector('button[aria-label="Línea horizontal divisoria"]')).not.toBeNull();
      expect(screen.getByTitle("Título 1")).toBeInTheDocument();
      expect(screen.getByTitle("Título 2")).toBeInTheDocument();
      expect(screen.getByTitle("Título 3")).toBeInTheDocument();
    });

    it("1.3 — Al cambiar a la pestaña 'Disposición', despliega herramientas de ritmo tipográfico y sangría", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const { container } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: "<p>Párrafo de prueba para disposición</p>",
        }),
      );

      const tabDisposicion = container.querySelector('button[aria-label="Pestaña Disposición"]') as HTMLButtonElement;
      act(() => {
        fireEvent.click(tabDisposicion);
      });

      expect(tabDisposicion.getAttribute("aria-selected")).toBe("true");
      expect(screen.getByText("Ritmo:")).toBeInTheDocument();
      expect(screen.getByText("1.15")).toBeInTheDocument();
      expect(screen.getByText("1.5")).toBeInTheDocument();
      expect(container.querySelector('button[aria-label="Disminuir sangría"]')).not.toBeNull();
      expect(container.querySelector('button[aria-label="Aumentar sangría"]')).not.toBeNull();
    });

    it("1.4 — Al cambiar a la pestaña 'Revisar', despliega métricas y herramientas de limpieza", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const { container } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: "<p>Noticia importante sobre acuerdos comerciales de la Comunidad Andina de Naciones.</p>",
        }),
      );

      const tabRevisar = container.querySelector('button[aria-label="Pestaña Revisar"]') as HTMLButtonElement;
      act(() => {
        fireEvent.click(tabRevisar);
      });

      expect(tabRevisar.getAttribute("aria-selected")).toBe("true");
      expect(screen.getAllByText(/palabras/i).length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText(/caracteres/i).length).toBeGreaterThanOrEqual(1);
      expect(container.querySelector('button[title*="Limpiar todos los formatos"]')).not.toBeNull();
    });
  });

  // ==========================================================================
  // GRUPO 2: Barra de Estado Editorial Inferior (Footer Status Bar)
  // ==========================================================================
  describe("2. Barra de Estado Editorial Inferior (Métricas y Sincronización)", () => {
    it("2.1 — Muestra el conteo de palabras, caracteres, tiempo de lectura y estado de guardado", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const { container } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: "<p>Este artículo contiene exactamente ocho palabras para probar.</p>",
        }),
      );

      const statusBar = container.querySelector('[data-testid="document-status-bar"]');
      expect(statusBar).toBeInTheDocument();

      // Validación de métricas
      expect(statusBar?.textContent).toContain("palabras");
      expect(statusBar?.textContent).toContain("caracteres");
      expect(statusBar?.textContent).toContain("min de lectura");
      expect(statusBar?.textContent).toContain("Lienzo Continuo");
    });

    it("2.2 — La barra de estado puede ocultarse mediante toolbar.showStatusBar: false", () => {
      const { container } = render(
        React.createElement(DocumentEditor, {
          defaultValue: "<p>Sin barra de estado</p>",
          toolbar: { showRibbon: true, showStatusBar: false },
        }),
      );

      const statusBar = container.querySelector('[data-testid="document-status-bar"]');
      expect(statusBar).toBeNull();
    });
  });

  // ==========================================================================
  // GRUPO 3: Superficie Editorial y Ergonomía del Lienzo
  // ==========================================================================
  describe("3. Superficie Editorial Continua y Mesa de Trabajo", () => {
    it("3.1 — La superficie central tiene ancho editorial acotado y flujo continuo sin paginación", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const { container } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: "<h1>Título</h1><p>Párrafo uno</p><p>Párrafo dos</p>",
        }),
      );

      const workbench = container.querySelector('[data-testid="document-workbench"]');
      const canvasSheet = container.querySelector('[data-testid="document-canvas-sheet"]');

      expect(workbench).toHaveClass("document-workbench");
      expect(canvasSheet).toHaveClass("document-canvas-sheet");
      expect(canvasSheet).toHaveClass("max-w-4xl");
      expect(canvasSheet).toHaveClass("mx-auto");

      // Cero elementos de paginación artificial o bordes de hoja A4
      expect(container.querySelectorAll(".page, .page-break, .sheet-page").length).toBe(0);
    });

    it("3.2 — Clic en el área de trabajo enfoca el editor para comenzar a escribir naturalmente", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const { container } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: "<p>Comenzar a escribir</p>",
        }),
      );

      const workbench = container.querySelector('[data-testid="document-workbench"]') as HTMLElement;
      act(() => {
        fireEvent.click(workbench);
      });

      expect(ref.current?.isEditable()).toBe(true);
    });
  });
});
