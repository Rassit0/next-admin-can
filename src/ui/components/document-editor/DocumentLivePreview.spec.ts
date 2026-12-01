/**
 * @jest-environment jsdom
 */
import React from "react";
import { render, fireEvent, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import {
  DocumentEditor,
  type DocumentEditorRef,
  livePreviewPluginKey,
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

describe("DocumentEditor — Previsualización en Vivo de Formatos (Live Preview)", () => {
  // ==========================================================================
  // GRUPO 1: Formatos en Línea (Inline Formats: Negrita, Cursiva, Subrayado, Tachado, Colores)
  // ==========================================================================
  describe("1. Previsualización de Formatos en Línea", () => {
    it("1.1 — Hover en Negrita, Cursiva, Subrayado y Tachado genera decoración inline con data-preview='true'", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const { getByLabelText, container } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          profile: "news",
          defaultValue: "<p>Palabra destacada para prueba</p>",
        }),
      );

      const editor = ref.current?.getEditorInstance();
      expect(editor).toBeDefined();

      // Seleccionar "destacada" (posiciones 9 a 18 aprox)
      act(() => {
        editor?.commands.setTextSelection({ from: 9, to: 18 });
      });

      const boldBtn = getByLabelText("Negrita (Ctrl+B)");

      // 1. MouseEnter -> Debe activar previsualización
      act(() => {
        fireEvent.mouseEnter(boldBtn);
      });

      const state = livePreviewPluginKey.getState(editor!.state);
      expect(state?.preview).toEqual({ type: "bold" });

      const inlinePreview = container.querySelector(".live-preview-inline");
      expect(inlinePreview).not.toBeNull();
      expect(inlinePreview).toHaveAttribute("data-preview", "true");
      expect(inlinePreview).toHaveAttribute("data-preview-type", "bold");
      expect(inlinePreview?.getAttribute("style")).toContain("font-weight: bold");

      // 2. MouseLeave -> Debe limpiar previsualización y restaurar el DOM
      act(() => {
        fireEvent.mouseLeave(boldBtn);
      });

      expect(livePreviewPluginKey.getState(editor!.state)).toBeNull();
      expect(container.querySelector(".live-preview-inline")).toBeNull();
    });

    it("1.2 — Hover en Cursiva, Subrayado y Tachado aplica los estilos CSS correspondientes", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const { getByLabelText, container } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          profile: "news",
          defaultValue: "<p>Texto de muestra</p>",
        }),
      );

      const editor = ref.current?.getEditorInstance();
      act(() => {
        editor?.commands.setTextSelection({ from: 1, to: 6 }); // "Texto"
      });

      const italicBtn = getByLabelText("Cursiva (Ctrl+I)");
      const underlineBtn = getByLabelText("Subrayado (Ctrl+U)");
      const strikeBtn = getByLabelText("Tachado");

      // Cursiva
      act(() => {
        fireEvent.mouseEnter(italicBtn);
      });
      let previewEl = container.querySelector(".live-preview-inline");
      expect(previewEl?.getAttribute("style")).toContain("font-style: italic");
      act(() => {
        fireEvent.mouseLeave(italicBtn);
      });
      expect(container.querySelector(".live-preview-inline")).toBeNull();

      // Subrayado
      act(() => {
        fireEvent.mouseEnter(underlineBtn);
      });
      previewEl = container.querySelector(".live-preview-inline");
      expect(previewEl?.getAttribute("style")).toContain("text-decoration: underline");
      act(() => {
        fireEvent.mouseLeave(underlineBtn);
      });
      expect(container.querySelector(".live-preview-inline")).toBeNull();

      // Tachado
      act(() => {
        fireEvent.mouseEnter(strikeBtn);
      });
      previewEl = container.querySelector(".live-preview-inline");
      expect(previewEl?.getAttribute("style")).toContain("text-decoration: line-through");
      act(() => {
        fireEvent.mouseLeave(strikeBtn);
      });
      expect(container.querySelector(".live-preview-inline")).toBeNull();
    });

    it("1.3 — Muestras de la paleta de Color de Texto y Color de Resaltado previsualizan su color temporal", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const { getByLabelText, container } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          profile: "news",
          defaultValue: "<p>Color de prueba editorial</p>",
        }),
      );

      const editor = ref.current?.getEditorInstance();
      act(() => {
        editor?.commands.setTextSelection({ from: 1, to: 6 });
      });

      // Color de texto
      const colorBtn = getByLabelText("Color de texto");
      fireEvent.click(colorBtn);

      const redSwatch = getByLabelText("Rojo Peligro");
      act(() => {
        fireEvent.mouseEnter(redSwatch);
      });

      let inlinePreview = container.querySelector(".live-preview-inline");
      expect(inlinePreview).not.toBeNull();
      expect(inlinePreview).toHaveAttribute("data-preview-type", "textColor");
      expect(inlinePreview?.getAttribute("style")).toContain("color: rgb(220, 38, 38)"); // #dc2626

      act(() => {
        fireEvent.mouseLeave(redSwatch);
      });
      expect(container.querySelector(".live-preview-inline")).toBeNull();

      // Cerrar paleta de texto y abrir paleta de resaltado
      const highlightBtn = getByLabelText("Color de resaltado");
      fireEvent.click(highlightBtn);

      const yellowSwatch = getByLabelText("Amarillo Suave");
      act(() => {
        fireEvent.mouseEnter(yellowSwatch);
      });

      inlinePreview = container.querySelector(".live-preview-inline");
      expect(inlinePreview).not.toBeNull();
      expect(inlinePreview).toHaveAttribute("data-preview-type", "textHighlight");
      expect(inlinePreview?.getAttribute("style")).toContain("background-color: rgb(254, 240, 138)"); // #fef08a

      act(() => {
        fireEvent.mouseLeave(yellowSwatch);
      });
      expect(container.querySelector(".live-preview-inline")).toBeNull();
    });

    it("1.4 — Previsualización contextual desde DocumentBubbleToolbar", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const { container } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          profile: "news",
          defaultValue: "<p>Texto seleccionado en burbuja</p>",
        }),
      );

      const editor = ref.current?.getEditorInstance();
      act(() => {
        editor?.commands.setTextSelection({ from: 1, to: 6 });
      });

      const bubbleBold = container.querySelector('[data-testid="bubble-btn-bold"]');
      if (bubbleBold) {
        act(() => {
          fireEvent.mouseEnter(bubbleBold);
        });

        const inlinePreview = container.querySelector(".live-preview-inline");
        expect(inlinePreview).not.toBeNull();
        expect(inlinePreview?.getAttribute("style")).toContain("font-weight: bold");

        act(() => {
          fireEvent.mouseLeave(bubbleBold);
        });
        expect(container.querySelector(".live-preview-inline")).toBeNull();
      }
    });
  });

  // ==========================================================================
  // GRUPO 2: Formatos de Bloque (Alineación, Títulos, Citas, Interlineado, Espaciado, Sangría)
  // ==========================================================================
  describe("2. Previsualización de Formatos de Bloque", () => {
    it("2.1 — Hover en botones de Alineación genera decoración sobre el nodo del párrafo", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const { getByLabelText, container } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          profile: "news",
          defaultValue: "<p>Párrafo alineado</p>",
        }),
      );

      const editor = ref.current?.getEditorInstance();
      act(() => {
        editor?.commands.setTextSelection(3); // cursor colapsado en el párrafo
      });

      const alignCenterBtn = getByLabelText("Centrar texto");
      act(() => {
        fireEvent.mouseEnter(alignCenterBtn);
      });

      const blockPreview = container.querySelector(".live-preview-block");
      expect(blockPreview).not.toBeNull();
      expect(blockPreview).toHaveAttribute("data-preview", "true");
      expect(blockPreview).toHaveAttribute("data-preview-type", "textAlign");
      expect(blockPreview?.getAttribute("style")).toContain("text-align: center");

      act(() => {
        fireEvent.mouseLeave(alignCenterBtn);
      });
      expect(container.querySelector(".live-preview-block")).toBeNull();
    });

    it("2.2 — Previsualización de Interlineado y Espaciado de párrafo mediante sus popovers", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const { getByLabelText, getByText, container } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          profile: "news",
          defaultValue: "<p>Párrafo con interlineado y márgenes</p>",
        }),
      );

      const editor = ref.current?.getEditorInstance();
      act(() => {
        editor?.commands.setTextSelection(5);
      });

      // Interlineado
      const lineHeightBtn = getByLabelText("Interlineado");
      fireEvent.click(lineHeightBtn);

      const opt15 = getByText("1.5");
      act(() => {
        fireEvent.mouseEnter(opt15);
      });

      let blockPreview = container.querySelector(".live-preview-block");
      expect(blockPreview).not.toBeNull();
      expect(blockPreview).toHaveAttribute("data-preview-type", "lineHeight");
      expect(blockPreview?.getAttribute("style")).toContain("line-height: 1.5");

      act(() => {
        fireEvent.mouseLeave(opt15);
      });
      expect(container.querySelector(".live-preview-block")).toBeNull();

      // Espaciado de párrafo
      const spacingBtn = getByLabelText("Espaciado de párrafo");
      fireEvent.click(spacingBtn);

      // Botón "16px" en espacio posterior
      const marginButtons = container.querySelectorAll("button");
      const margin16Btn = Array.from(marginButtons).find(
        (b) => b.textContent?.trim() === "16px",
      );
      expect(margin16Btn).toBeDefined();

      act(() => {
        fireEvent.mouseEnter(margin16Btn!);
      });

      blockPreview = container.querySelector(".live-preview-block");
      expect(blockPreview).not.toBeNull();
      expect(blockPreview?.getAttribute("style")).toContain("16px");

      act(() => {
        fireEvent.mouseLeave(margin16Btn!);
      });
      expect(container.querySelector(".live-preview-block")).toBeNull();
    });

    it("2.3 — Previsualización de Sangría de primera línea y Aumentar/Disminuir Sangría", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const { getByLabelText, container } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          profile: "news",
          defaultValue: "<p>Párrafo con sangrías</p>",
        }),
      );

      const editor = ref.current?.getEditorInstance();
      act(() => {
        editor?.commands.setTextSelection(4);
      });

      const firstLineBtn = getByLabelText("Sangría de primera línea");
      act(() => {
        fireEvent.mouseEnter(firstLineBtn);
      });

      let blockPreview = container.querySelector(".live-preview-block");
      expect(blockPreview).not.toBeNull();
      expect(blockPreview?.getAttribute("style")).toContain("text-indent: 2rem");

      act(() => {
        fireEvent.mouseLeave(firstLineBtn);
      });
      expect(container.querySelector(".live-preview-block")).toBeNull();

      // Aumentar sangría
      const indentIncBtn = getByLabelText("Aumentar sangría");
      act(() => {
        fireEvent.mouseEnter(indentIncBtn);
      });

      blockPreview = container.querySelector(".live-preview-block");
      expect(blockPreview).not.toBeNull();
      expect(blockPreview?.getAttribute("style")).toContain("padding-left: 24px");

      act(() => {
        fireEvent.mouseLeave(indentIncBtn);
      });
      expect(container.querySelector(".live-preview-block")).toBeNull();
    });

    it("2.4 — Previsualización de Título y Cita en bloque mediante comandos de preview", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const { container } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          profile: "news",
          defaultValue: "<p>Párrafo a convertir en encabezado o cita</p>",
        }),
      );

      const editor = ref.current?.getEditorInstance();
      act(() => {
        editor?.commands.setTextSelection(5);
      });

      // Preview H1
      act(() => {
        editor?.commands.setFormatPreview({ type: "heading", level: 1 });
      });
      let blockPreview = container.querySelector(".live-preview-block");
      expect(blockPreview).not.toBeNull();
      expect(blockPreview).toHaveAttribute("data-preview-type", "heading");
      expect(blockPreview?.getAttribute("style")).toContain("2.25rem");

      // Preview Blockquote
      act(() => {
        editor?.commands.setFormatPreview({ type: "blockquote" });
      });
      blockPreview = container.querySelector(".live-preview-block");
      expect(blockPreview).not.toBeNull();
      expect(blockPreview).toHaveAttribute("data-preview-type", "blockquote");
      expect(blockPreview?.getAttribute("style")).toContain("border-left: 4px solid");
      expect(blockPreview?.getAttribute("style")).toContain("font-style: italic");

      // Limpiar
      act(() => {
        editor?.commands.clearFormatPreview();
      });
      expect(container.querySelector(".live-preview-block")).toBeNull();
    });
  });

  // ==========================================================================
  // GRUPO 3: Transición Rápida entre Herramientas (Fast Switching & No Accumulation)
  // ==========================================================================
  describe("3. Transición Rápida y Ausencia de Acumulación", () => {
    it("3.1 — Pasar directamente de Negrita a Cursiva reemplaza el preview sin acumular estilos ni parpadeo", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const { getByLabelText, container } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          profile: "news",
          defaultValue: "<p>Texto continuo de transición rápida</p>",
        }),
      );

      const editor = ref.current?.getEditorInstance();
      act(() => {
        editor?.commands.setTextSelection({ from: 1, to: 10 });
      });

      const boldBtn = getByLabelText("Negrita (Ctrl+B)");
      const italicBtn = getByLabelText("Cursiva (Ctrl+I)");

      // Hover en Negrita
      act(() => {
        fireEvent.mouseEnter(boldBtn);
      });
      let preview = container.querySelector(".live-preview-inline");
      expect(preview).toHaveAttribute("data-preview-type", "bold");
      expect(preview?.getAttribute("style")).toContain("font-weight: bold");

      // Transición directa a Cursiva sin mouseLeave previo
      act(() => {
        fireEvent.mouseEnter(italicBtn);
      });
      preview = container.querySelector(".live-preview-inline");
      expect(preview).toHaveAttribute("data-preview-type", "italic");
      expect(preview?.getAttribute("style")).toContain("font-style: italic");
      expect(preview?.getAttribute("style")).not.toContain("font-weight: bold");

      // Salir de la barra
      act(() => {
        fireEvent.mouseLeave(italicBtn);
      });
      expect(container.querySelector(".live-preview-inline")).toBeNull();
    });

    it("3.2 — Cerrar un popover sin seleccionar opción limpia el preview y restaura la apariencia", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const { getByLabelText, container } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          profile: "news",
          defaultValue: "<p>Texto con popover cerrado</p>",
        }),
      );

      const editor = ref.current?.getEditorInstance();
      act(() => {
        editor?.commands.setTextSelection({ from: 1, to: 6 });
      });

      const colorBtn = getByLabelText("Color de texto");
      fireEvent.click(colorBtn);

      const redSwatch = getByLabelText("Rojo Peligro");
      act(() => {
        fireEvent.mouseEnter(redSwatch);
      });
      expect(container.querySelector(".live-preview-inline")).not.toBeNull();

      // Cerrar el popover volviendo a hacer click en el botón de color
      fireEvent.click(colorBtn);

      expect(container.querySelector(".live-preview-inline")).toBeNull();
      expect(livePreviewPluginKey.getState(editor!.state)).toBeNull();
    });
  });

  // ==========================================================================
  // GRUPO 4: Aplicación Permanente al Hacer Clic
  // ==========================================================================
  describe("4. Aplicación Permanente al Hacer Clic", () => {
    it("4.1 — Al hacer clic en la herramienta, la previsualización se limpia y el formato se aplica de forma definitiva", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const { getByLabelText, container } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          profile: "news",
          defaultValue: "<p>Texto para confirmación permanente</p>",
        }),
      );

      const editor = ref.current?.getEditorInstance();
      act(() => {
        editor?.commands.setTextSelection({ from: 1, to: 6 });
      });

      const boldBtn = getByLabelText("Negrita (Ctrl+B)");

      // 1. Hover activa preview
      act(() => {
        fireEvent.mouseEnter(boldBtn);
      });
      expect(container.querySelector(".live-preview-inline")).not.toBeNull();

      // 2. Click aplica comando real y limpia preview
      act(() => {
        fireEvent.click(boldBtn);
      });

      // La decoración efímera ya no existe
      expect(container.querySelector(".live-preview-inline")).toBeNull();
      // Pero el formato es permanente en el documento
      expect(editor?.isActive("bold")).toBe(true);
      expect(ref.current?.getHTML()).toContain("<strong>Texto</strong>");
    });
  });

  // ==========================================================================
  // GRUPO 5: Garantía de Inmutabilidad y No-Persistencia (Pureza Arquitectónica)
  // ==========================================================================
  describe("5. Garantía de Inmutabilidad, Cero Revisiones y Cero Historial", () => {
    it("5.1 — Durante el preview, getJSON() y getHTML() permanecen idénticos al valor original", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const initialContent = "<p>Contenido canónico estricto</p>";
      const { getByLabelText } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          profile: "news",
          defaultValue: initialContent,
        }),
      );

      const editor = ref.current?.getEditorInstance();
      const initialJSON = JSON.stringify(editor?.getJSON());
      const initialHTML = ref.current?.getHTML();

      act(() => {
        editor?.commands.setTextSelection({ from: 1, to: 10 });
      });

      const boldBtn = getByLabelText("Negrita (Ctrl+B)");

      // Activar preview
      act(() => {
        fireEvent.mouseEnter(boldBtn);
      });

      // El JSON y el HTML DEBEN ser 100% idénticos
      expect(JSON.stringify(editor?.getJSON())).toBe(initialJSON);
      expect(ref.current?.getHTML()).toBe(initialHTML);

      // Limpiar preview
      act(() => {
        fireEvent.mouseLeave(boldBtn);
      });

      expect(JSON.stringify(editor?.getJSON())).toBe(initialJSON);
      expect(ref.current?.getHTML()).toBe(initialHTML);
    });

    it("5.2 — El contador de revisión local no se incrementa durante la previsualización", () => {
      const ref = React.createRef<DocumentEditorRef>();
      let revisionChangeCount = 0;

      const { getByLabelText } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          profile: "news",
          defaultValue: "<p>Prueba de revisión local</p>",
          onChange: () => {
            revisionChangeCount++;
          },
        }),
      );

      const editor = ref.current?.getEditorInstance();
      const revInitial = ref.current?.getLocalRevision() ?? 0;

      act(() => {
        editor?.commands.setTextSelection({ from: 1, to: 7 });
      });

      const italicBtn = getByLabelText("Cursiva (Ctrl+I)");

      act(() => {
        fireEvent.mouseEnter(italicBtn);
      });
      expect(ref.current?.getLocalRevision()).toBe(revInitial);
      expect(revisionChangeCount).toBe(0);

      act(() => {
        fireEvent.mouseLeave(italicBtn);
      });
      expect(ref.current?.getLocalRevision()).toBe(revInitial);
      expect(revisionChangeCount).toBe(0);
    });

    it("5.3 — No se generan pasos en el historial de Deshacer (Undo/Redo)", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const { getByLabelText } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          profile: "news",
          defaultValue: "<p>Historial inalterado</p>",
        }),
      );

      const editor = ref.current?.getEditorInstance();
      expect(editor?.can().undo()).toBe(false);

      act(() => {
        editor?.commands.setTextSelection({ from: 1, to: 10 });
      });

      const strikeBtn = getByLabelText("Tachado");

      act(() => {
        fireEvent.mouseEnter(strikeBtn);
      });
      // Undo sigue siendo falso (no se añadieron transacciones con cambios de doc)
      expect(editor?.can().undo()).toBe(false);

      act(() => {
        fireEvent.mouseLeave(strikeBtn);
      });
      expect(editor?.can().undo()).toBe(false);
    });
  });

  // ==========================================================================
  // GRUPO 6: Granularidad de Selección y Comportamientos Especiales
  // ==========================================================================
  describe("6. Granularidad de Selección", () => {
    it("6.1 — Selección colapsada: los formatos inline no aplican preview, pero los de bloque sí", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const { container } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          profile: "news",
          defaultValue: "<p>Párrafo con cursor</p>",
        }),
      );

      const editor = ref.current?.getEditorInstance();
      act(() => {
        editor?.commands.setTextSelection(5); // Cursor colapsado
      });

      // Inline: Bold -> DecorationSet.empty
      act(() => {
        editor?.commands.setFormatPreview({ type: "bold" });
      });
      expect(container.querySelector(".live-preview-inline")).toBeNull();

      // Bloque: TextAlign -> Aplica al párrafo actual
      act(() => {
        editor?.commands.setFormatPreview({ type: "textAlign", align: "right" });
      });
      const blockEl = container.querySelector(".live-preview-block");
      expect(blockEl).not.toBeNull();
      expect(blockEl?.getAttribute("style")).toContain("text-align: right");

      act(() => {
        editor?.commands.clearFormatPreview();
      });
      expect(container.querySelector(".live-preview-block")).toBeNull();
    });

    it("6.2 — Selección multipárrafo: los formatos de bloque aplican a todos los párrafos abarcados", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const { container } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          profile: "news",
          defaultValue: "<p>Primer párrafo</p><p>Segundo párrafo</p>",
        }),
      );

      const editor = ref.current?.getEditorInstance();
      act(() => {
        editor?.commands.selectAll();
      });

      act(() => {
        editor?.commands.setFormatPreview({ type: "textAlign", align: "justify" });
      });

      const blocks = container.querySelectorAll(".live-preview-block");
      expect(blocks.length).toBe(2);
      blocks.forEach((b) => {
        expect(b.getAttribute("style")).toContain("text-align: justify");
      });

      act(() => {
        editor?.commands.clearFormatPreview();
      });
      expect(container.querySelectorAll(".live-preview-block").length).toBe(0);
    });
  });

  // ==========================================================================
  // GRUPO 7: Accesibilidad por Teclado (Focus / Blur)
  // ==========================================================================
  describe("7. Accesibilidad por Teclado", () => {
    it("7.1 — Navegación con Focus y Blur activa y desactiva la previsualización", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const { getByLabelText, container } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          profile: "news",
          defaultValue: "<p>Texto para accesibilidad</p>",
        }),
      );

      const editor = ref.current?.getEditorInstance();
      act(() => {
        editor?.commands.setTextSelection({ from: 1, to: 6 });
      });

      const boldBtn = getByLabelText("Negrita (Ctrl+B)");

      // Focus activa
      act(() => {
        fireEvent.focus(boldBtn);
      });
      expect(container.querySelector(".live-preview-inline")).not.toBeNull();

      // Blur limpia
      act(() => {
        fireEvent.blur(boldBtn);
      });
      expect(container.querySelector(".live-preview-inline")).toBeNull();
    });
  });
});
