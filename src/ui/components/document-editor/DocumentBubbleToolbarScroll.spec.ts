/**
 * @jest-environment jsdom
 */
import React from "react";
import { render, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import {
  DocumentEditor,
  type DocumentEditorRef,
} from "./index";
import { documentBubbleMenuPluginKey } from "./DocumentBubbleToolbar";

interface TestBubbleMenuPluginView {
  pluginKey?: unknown;
  updatePosition?: () => void;
}

function getBubbleView(editor: unknown): TestBubbleMenuPluginView | undefined {
  const viewWithPlugins = (editor as { view?: { pluginViews?: TestBubbleMenuPluginView[] } })?.view;
  return viewWithPlugins?.pluginViews?.find(
    (pv) => pv.pluginKey === documentBubbleMenuPluginKey,
  );
}

beforeAll(() => {
  if (!Range.prototype.getClientRects) {
    Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  }
  if (!Range.prototype.getBoundingClientRect) {
    Range.prototype.getBoundingClientRect = () =>
      ({
        bottom: 120,
        height: 20,
        left: 50,
        right: 250,
        top: 100,
        width: 200,
        x: 50,
        y: 100,
        toJSON: () => ({}),
      }) as DOMRect;
  }
});

describe("DocumentBubbleToolbar — Reposicionamiento Dinámico y Scroll", () => {
  // ==========================================================================
  // GRUPO 1: Detección y Sincronización Continua durante el Scroll
  // ==========================================================================
  describe("1. Sincronización Continua de Posición", () => {
    it("1.1 — La Bubble Toolbar está presente con plugin registrado y opciones de Floating UI", () => {
      const ref = React.createRef<DocumentEditorRef>();
      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          profile: "news",
          defaultValue: "<p>Primer párrafo de prueba para selección</p>",
        }),
      );

      const editor = ref.current?.getEditorInstance();
      expect(editor).not.toBeNull();

      // Plugin documentBubbleMenu está activo en el editor
      const bubbleView = getBubbleView(editor);
      expect(bubbleView).toBeDefined();
      expect(typeof bubbleView?.updatePosition).toBe("function");
    });

    it("1.2 — Eventos de scroll en el workbench disparan la actualización de posición vía rAF", async () => {
      const ref = React.createRef<DocumentEditorRef>();
      const { container } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          profile: "news",
          defaultValue: "<p>Texto seleccionado en el documento</p>",
        }),
      );

      const editor = ref.current?.getEditorInstance();
      act(() => {
        editor?.commands.selectAll();
      });

      const bubbleView = getBubbleView(editor);
      expect(bubbleView).toBeDefined();
      if (!bubbleView || !bubbleView.updatePosition) {
        throw new Error("bubbleView.updatePosition is not available");
      }

      const updateSpy = jest.spyOn(bubbleView, "updatePosition");

      const workbench = container.querySelector('[data-testid="document-workbench"]');
      expect(workbench).not.toBeNull();

      // Disparar evento de scroll en el contenedor desplazable
      act(() => {
        workbench?.dispatchEvent(new Event("scroll", { bubbles: false }));
      });

      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 50));
      });

      // Se ejecuta la sincronización
      expect(updateSpy).toHaveBeenCalled();
      updateSpy.mockRestore();
    });

    it("1.3 — Desplazamientos sucesivos (scroll continuo) actualizan la posición dinámicamente", async () => {
      const ref = React.createRef<DocumentEditorRef>();
      const { container } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          profile: "news",
          defaultValue: "<p>Texto con scroll continuo</p>",
        }),
      );

      const editor = ref.current?.getEditorInstance();
      act(() => {
        editor?.commands.selectAll();
      });

      const bubbleView = getBubbleView(editor);
      if (!bubbleView || !bubbleView.updatePosition) {
        throw new Error("bubbleView.updatePosition is not available");
      }
      const updateSpy = jest.spyOn(bubbleView, "updatePosition");

      const workbench = container.querySelector('[data-testid="document-workbench"]');

      // Múltiples eventos de scroll en ráfaga (simulando rueda de ratón o touchpad)
      for (let i = 0; i < 5; i++) {
        act(() => {
          workbench?.dispatchEvent(new Event("scroll", { bubbles: false }));
        });
      }

      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 50));
      });

      expect(updateSpy.mock.calls.length).toBeGreaterThanOrEqual(1);
      updateSpy.mockRestore();
    });

    it("1.4 — Cambios de tamaño de ventana (resize) actualizan la posición", async () => {
      const ref = React.createRef<DocumentEditorRef>();
      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          profile: "news",
          defaultValue: "<p>Texto con redimensionamiento</p>",
        }),
      );

      const editor = ref.current?.getEditorInstance();
      act(() => {
        editor?.commands.selectAll();
      });

      const bubbleView = getBubbleView(editor);
      if (!bubbleView || !bubbleView.updatePosition) {
        throw new Error("bubbleView.updatePosition is not available");
      }
      const updateSpy = jest.spyOn(bubbleView, "updatePosition");

      act(() => {
        window.dispatchEvent(new Event("resize"));
      });

      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 50));
      });

      expect(updateSpy).toHaveBeenCalled();
      updateSpy.mockRestore();
    });
  });

  // ==========================================================================
  // GRUPO 2: Conservación de la Selección e Inmutabilidad Editorial
  // ==========================================================================
  describe("2. Conservación de Selección y Rendimiento Editorial", () => {
    it("2.1 — El scroll no altera la selección de texto en ProseMirror", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const { container } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          profile: "news",
          defaultValue: "<p>Texto cuya selección debe persistir</p>",
        }),
      );

      const editor = ref.current?.getEditorInstance();
      act(() => {
        editor?.commands.setTextSelection({ from: 1, to: 6 });
      });

      const initialSelection = editor?.state.selection;
      expect(initialSelection?.from).toBe(1);
      expect(initialSelection?.to).toBe(6);

      const workbench = container.querySelector('[data-testid="document-workbench"]');
      act(() => {
        workbench?.dispatchEvent(new Event("scroll", { bubbles: false }));
      });

      expect(editor?.state.selection.from).toBe(1);
      expect(editor?.state.selection.to).toBe(6);
    });

    it("2.2 — El scroll no dispara eventos onChange ni genera transacciones en el documento", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const handleChange = jest.fn();

      const { container } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          profile: "news",
          defaultValue: "<p>Texto sin mutaciones</p>",
          onChange: handleChange,
        }),
      );

      const editor = ref.current?.getEditorInstance();
      act(() => {
        editor?.commands.selectAll();
      });

      const callsBeforeScroll = handleChange.mock.calls.length;

      const workbench = container.querySelector('[data-testid="document-workbench"]');
      act(() => {
        workbench?.dispatchEvent(new Event("scroll", { bubbles: false }));
        workbench?.dispatchEvent(new Event("scroll", { bubbles: false }));
      });

      // No debe haberse emitido ningún onChange por causas exclusivamente geométricas
      expect(handleChange.mock.calls.length).toBe(callsBeforeScroll);
    });
  });

  // ==========================================================================
  // GRUPO 3: Limpieza y Desmontaje sin Fugas de Memoria
  // ==========================================================================
  describe("3. Limpieza de Listeners y Ciclo de Vida", () => {
    it("3.1 — Desmontar el componente remueve los listeners de scroll y resize", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const removeEventListenerSpy = jest.spyOn(window, "removeEventListener");

      const { unmount } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          profile: "news",
          defaultValue: "<p>Texto para desmontar</p>",
        }),
      );

      unmount();

      expect(removeEventListenerSpy).toHaveBeenCalledWith(
        "scroll",
        expect.any(Function),
        expect.anything(),
      );
      expect(removeEventListenerSpy).toHaveBeenCalledWith(
        "resize",
        expect.any(Function),
      );

      removeEventListenerSpy.mockRestore();
    });
  });
});
