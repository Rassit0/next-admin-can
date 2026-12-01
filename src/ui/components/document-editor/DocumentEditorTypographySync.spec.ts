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

describe("DocumentEditor — Fase 1: Sincronización Tipográfica y Sistema Visual del Lienzo", () => {
  // ==========================================================================
  // GRUPO 1: Sincronización Tipográfica de Encabezados (H1 - H6)
  // ==========================================================================
  describe("1. Sincronización Tipográfica de Encabezados", () => {
    it("1.1 — El contenedor editorial inyecta las clases tipográficas institucionales font-heading, uppercase y break-words", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const { container } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          profile: "news",
          defaultValue: "<h1>Título de Noticia Deportiva</h1><h2>Subtítulo de Sección</h2>",
        }),
      );

      const prosemirror = container.querySelector(".ProseMirror");
      expect(prosemirror).not.toBeNull();
      const classAttr = prosemirror?.getAttribute("class") || "";

      // Verifica inyección de font-heading, uppercase, tracking y break-words en H1
      expect(classAttr).toContain("[&_h1]:font-heading");
      expect(classAttr).toContain("[&_h1]:font-bold");
      expect(classAttr).toContain("[&_h1]:uppercase");
      expect(classAttr).toContain("[&_h1]:tracking-tight");
      expect(classAttr).toContain("[&_h1]:break-words");

      // Verifica H2
      expect(classAttr).toContain("[&_h2]:font-heading");
      expect(classAttr).toContain("[&_h2]:font-bold");
      expect(classAttr).toContain("[&_h2]:uppercase");
      expect(classAttr).toContain("[&_h2]:break-words");

      // Verifica H3 a H6
      expect(classAttr).toContain("[&_h3]:font-heading");
      expect(classAttr).toContain("[&_h4]:font-heading");
      expect(classAttr).toContain("[&_h5]:font-heading");
      expect(classAttr).toContain("[&_h6]:font-heading");
    });

    it("1.2 — El texto del encabezado conserva su caso original en el AST canónico de DocumentJSON", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const rawText = "campeonato nacional de baloncesto can 2026";

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          profile: "news",
          defaultValue: `<h1>${rawText}</h1>`,
        }),
      );

      const json = ref.current?.getJSON();
      expect(json).toBeDefined();

      const h1Node = json?.doc?.content?.[0] as { type?: string; content?: Array<{ text?: string }> };
      expect(h1Node?.type).toBe("heading");
      // La transformación a mayúsculas es visual (CSS text-transform: uppercase), el AST almacena el texto original
      expect(h1Node?.content?.[0]?.text).toBe(rawText);
    });
  });

  // ==========================================================================
  // GRUPO 2: Unificación Visual de Citas (Blockquote)
  // ==========================================================================
  describe("2. Unificación Visual de Citas Editoriales", () => {
    it("2.1 — El contenedor editorial inyecta el borde neón institucional y fondo sutil en citas", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const { container } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          profile: "news",
          defaultValue: "<blockquote><p>El esfuerzo constante es la base de todo triunfo.</p></blockquote>",
        }),
      );

      const prosemirror = container.querySelector(".ProseMirror");
      const classAttr = prosemirror?.getAttribute("class") || "";

      // Verifica borde neón, padding, fondo sutil y radio
      expect(classAttr).toContain("[&_blockquote]:border-l-4");
      expect(classAttr).toContain("[&_blockquote]:border-neon");
      expect(classAttr).toContain("[&_blockquote]:italic");
      expect(classAttr).toContain("[&_blockquote]:bg-neon/5");
      expect(classAttr).toContain("[&_blockquote]:rounded-r-xl");
    });
  });

  // ==========================================================================
  // GRUPO 3: Optimización del Ancho Efectivo de Lectura
  // ==========================================================================
  describe("3. Optimización del Ancho Efectivo de Lectura", () => {
    it("3.1 — La hoja central conserva max-w-4xl mientras el padding ajustado produce ~704px de ancho de lectura", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const { container } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          profile: "news",
          defaultValue: "<p>Párrafo de prueba de ancho de lectura.</p>",
        }),
      );

      const canvasSheet = container.querySelector('[data-testid="document-canvas-sheet"]');
      expect(canvasSheet).not.toBeNull();
      // Contenedor principal con max-w-4xl (896px)
      expect(canvasSheet?.classList.contains("max-w-4xl")).toBe(true);

      const prosemirror = container.querySelector(".ProseMirror");
      const classAttr = prosemirror?.getAttribute("class") || "";

      // Padding horizontal en escritorio: md:px-24 (96px a cada lado = 192px total)
      // 896px - 192px = 704px de lectura efectiva (rango objetivo 680-720px)
      expect(classAttr).toContain("md:px-24");
      expect(classAttr).toContain("sm:px-12");
      expect(classAttr).toContain("px-6");
    });
  });

  // ==========================================================================
  // GRUPO 4: Coherencia con Live Preview
  // ==========================================================================
  describe("4. Coherencia con Live Preview", () => {
    it("4.1 — Live Preview aplica font-heading y uppercase en encabezados y borde neón en citas", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const { container } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          profile: "news",
          defaultValue: "<p>Texto para previsualizar</p>",
        }),
      );

      const editor = ref.current?.getEditorInstance();
      act(() => {
        editor?.commands.setTextSelection(4);
      });

      // Preview Heading 1
      act(() => {
        editor?.commands.setFormatPreview({ type: "heading", level: 1 });
      });

      let blockEl = container.querySelector(".live-preview-block");
      expect(blockEl).not.toBeNull();
      expect(blockEl?.getAttribute("style")).toContain("var(--font-heading)");
      expect(blockEl?.getAttribute("style")).toContain("uppercase");

      // Preview Cita
      act(() => {
        editor?.commands.setFormatPreview({ type: "blockquote" });
      });

      blockEl = container.querySelector(".live-preview-block");
      expect(blockEl).not.toBeNull();
      expect(blockEl?.getAttribute("style")).toContain("border-left: 4px solid");
      expect(blockEl?.getAttribute("style")).toContain("font-style: italic");

      act(() => {
        editor?.commands.clearFormatPreview();
      });
      expect(container.querySelector(".live-preview-block")).toBeNull();
    });
  });
});
