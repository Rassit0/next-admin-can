/**
 * @jest-environment jsdom
 */
import React from "react";
import { render, act, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import {
  DocumentEditor,
  type DocumentEditorRef,
} from "./index";
import { DocumentImageView } from "./DocumentImageView";
import { findImageDropTarget, calculateAutoScrollSpeed } from "./utils/image-dnd";
import {
  documentEditorToNewsPayload,
  newsToDocumentEditorContent,
} from "../../../modules/cms/news/adapters/document-news-adapter";

beforeAll(() => {
  if (!Range.prototype.getClientRects) {
    Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  }
  if (!Range.prototype.getBoundingClientRect) {
    Range.prototype.getBoundingClientRect = () =>
      ({
        bottom: 100,
        height: 20,
        left: 0,
        right: 200,
        top: 80,
        width: 200,
        x: 0,
        y: 80,
        toJSON: () => ({}),
      }) as DOMRect;
  }
});

describe("DocumentEditor — Movimiento Interactivo de Imágenes (Drag & Drop)", () => {
  // ==========================================================================
  // GRUPO 1: Separación de Selección y Movimiento (Bloque A)
  // ==========================================================================
  describe("1. Separación de Selección y Movimiento", () => {
    it("1.1 — El contenedor de imagen presenta cursor-default/pointer y el tirador dedicado image-move-handle presenta cursor-move", () => {
      const mockNode = {
        attrs: {
          src: "https://cdn.gestion360.com/foto.jpg",
          alt: "Foto de prueba",
          layout: "block-center" as const,
        },
      };

      const { getByTestId, rerender } = render(
        React.createElement(DocumentImageView, {
          editor: { storage: {} } as unknown as import("@tiptap/core").Editor,
          node: mockNode as unknown as import("@tiptap/pm/model").Node,
          updateAttributes: jest.fn(),
          deleteNode: jest.fn(),
          selected: true,
          getPos: () => 5,
        } as unknown as import("@tiptap/react").ReactNodeViewProps),
      );

      const moveZone = getByTestId("image-move-zone");
      expect(moveZone).toBeInTheDocument();
      // Cuando la imagen está seleccionada, la superficie tiene cursor-default (no cursor-move)
      expect(moveZone.className).toContain("cursor-default");
      expect(moveZone.className).not.toContain("cursor-move");

      const moveHandle = getByTestId("image-move-handle");
      expect(moveHandle).toBeInTheDocument();
      // El tirador dedicado tiene cursor-move
      expect(moveHandle.className).toContain("cursor-move");

      // Cuando la imagen no está seleccionada, presenta cursor-pointer para invitar a la selección
      rerender(
        React.createElement(DocumentImageView, {
          editor: { storage: {} } as unknown as import("@tiptap/core").Editor,
          node: mockNode as unknown as import("@tiptap/pm/model").Node,
          updateAttributes: jest.fn(),
          deleteNode: jest.fn(),
          selected: false,
          getPos: () => 5,
        } as unknown as import("@tiptap/react").ReactNodeViewProps),
      );
      expect(moveZone.className).toContain("cursor-pointer");
    });

    it("1.2 — Clic o pointerdown sobre la superficie de la imagen selecciona el nodo y no inicia movimiento", () => {
      const mockSelect = jest.fn();
      const mockEditor = {
        commands: {
          setNodeSelection: mockSelect,
          moveDocumentImage: jest.fn(),
        },
        storage: {},
      };

      const mockNode = {
        attrs: {
          src: "https://cdn.gestion360.com/foto.jpg",
          layout: "block-center" as const,
        },
      };

      const { getByTestId } = render(
        React.createElement(DocumentImageView, {
          editor: mockEditor as unknown as import("@tiptap/core").Editor,
          node: mockNode as unknown as import("@tiptap/pm/model").Node,
          updateAttributes: jest.fn(),
          deleteNode: jest.fn(),
          selected: false,
          getPos: () => 10,
        } as unknown as import("@tiptap/react").ReactNodeViewProps),
      );

      const moveZone = getByTestId("image-move-zone");

      // Clic simple en la superficie de la imagen
      act(() => {
        moveZone.dispatchEvent(
          new MouseEvent("pointerdown", {
            bubbles: true,
            clientX: 100,
            clientY: 100,
            button: 0,
          }),
        );
      });

      // Selecciona el nodo en ProseMirror
      expect(mockSelect).toHaveBeenCalledWith(10);
      // No inicia arrastre ni monta el ghost
      expect(document.querySelector('[data-testid="document-image-drag-ghost"]')).toBeNull();
    });

    it("1.3 — Mover el puntero sobre la superficie de la imagen después de hacer clic no inicia drag & drop", () => {
      const mockEditor = {
        commands: {
          setNodeSelection: jest.fn(),
          moveDocumentImage: jest.fn(),
        },
        storage: {},
      };

      const mockNode = {
        attrs: {
          src: "https://cdn.gestion360.com/foto.jpg",
          layout: "block-center" as const,
        },
      };

      const { getByTestId } = render(
        React.createElement(DocumentImageView, {
          editor: mockEditor as unknown as import("@tiptap/core").Editor,
          node: mockNode as unknown as import("@tiptap/pm/model").Node,
          updateAttributes: jest.fn(),
          deleteNode: jest.fn(),
          selected: true,
          getPos: () => 10,
        } as unknown as import("@tiptap/react").ReactNodeViewProps),
      );

      const moveZone = getByTestId("image-move-zone");

      act(() => {
        moveZone.dispatchEvent(
          new MouseEvent("pointerdown", {
            bubbles: true,
            clientX: 100,
            clientY: 100,
            button: 0,
          }),
        );
      });

      // Mover el puntero 50px sobre el documento
      act(() => {
        window.dispatchEvent(
          new MouseEvent("pointermove", {
            bubbles: true,
            clientX: 150,
            clientY: 150,
          }),
        );
      });

      // No se monta ghost porque el arrastre sólo se inicia desde image-move-handle
      expect(document.querySelector('[data-testid="document-image-drag-ghost"]')).toBeNull();
    });

    it("1.4 — El tirador de redimensionamiento conserva su cursor de resize y no interfiere con el movimiento", () => {
      const mockNode = {
        attrs: {
          src: "https://cdn.gestion360.com/foto.jpg",
          layout: "block-center" as const,
        },
      };

      const { getByTestId } = render(
        React.createElement(DocumentImageView, {
          editor: { storage: {} } as unknown as import("@tiptap/core").Editor,
          node: mockNode as unknown as import("@tiptap/pm/model").Node,
          updateAttributes: jest.fn(),
          deleteNode: jest.fn(),
          selected: true,
          getPos: () => 5,
        } as unknown as import("@tiptap/react").ReactNodeViewProps),
      );

      const resizeHandle = getByTestId("image-resize-handle");
      expect(resizeHandle).toBeInTheDocument();
      expect(resizeHandle.className).toContain("cursor-se-resize");
    });

    it("1.5 — Los controles de la barra de imagen conservan sus funciones y no inician arrastre", () => {
      const mockNode = {
        attrs: {
          src: "https://cdn.gestion360.com/foto.jpg",
          layout: "block-center" as const,
        },
      };
      const mockUpdate = jest.fn();

      const { getByTestId, getByLabelText } = render(
        React.createElement(DocumentImageView, {
          editor: { storage: {} } as unknown as import("@tiptap/core").Editor,
          node: mockNode as unknown as import("@tiptap/pm/model").Node,
          updateAttributes: mockUpdate,
          deleteNode: jest.fn(),
          selected: true,
          getPos: () => 5,
        } as unknown as import("@tiptap/react").ReactNodeViewProps),
      );

      const toolbar = getByTestId("document-image-toolbar");
      expect(toolbar).toBeInTheDocument();

      const leftBtn = getByLabelText("Alinear a la izquierda");
      act(() => {
        fireEvent.click(leftBtn);
      });
      expect(mockUpdate).toHaveBeenCalledWith({ layout: "float-left" });
    });
  });

  // ==========================================================================
  // GRUPO 2: Utilidades de Cálculo de Destino y Auto-Scroll (image-dnd.ts)
  // ==========================================================================
  describe("2. Utilidades de Detección de Destino y Auto-Scroll", () => {
    it("2.1 — calculateAutoScrollSpeed detecta proximidad a los bordes superior e inferior", () => {
      const dummyWorkbench = document.createElement("div");
      jest.spyOn(dummyWorkbench, "getBoundingClientRect").mockReturnValue({
        top: 100,
        bottom: 600,
        left: 0,
        right: 800,
        height: 500,
        width: 800,
        x: 0,
        y: 100,
        toJSON: () => ({}),
      });

      // Cerca del borde superior (clientY = 110 => dentro del margen de 60px)
      const topSpeed = calculateAutoScrollSpeed(110, dummyWorkbench);
      expect(topSpeed).toBeLessThan(0);

      // Cerca del borde inferior (clientY = 580 => dentro del margen de 60px)
      const bottomSpeed = calculateAutoScrollSpeed(580, dummyWorkbench);
      expect(bottomSpeed).toBeGreaterThan(0);

      // Zona central neutra (clientY = 350)
      const neutralSpeed = calculateAutoScrollSpeed(350, dummyWorkbench);
      expect(neutralSpeed).toBe(0);
    });

    it("2.2 — findImageDropTarget rechaza posiciones fuera del lienzo horizontal", () => {
      const dummyCanvas = document.createElement("div");
      jest.spyOn(dummyCanvas, "getBoundingClientRect").mockReturnValue({
        top: 100,
        bottom: 800,
        left: 200,
        right: 800,
        height: 700,
        width: 600,
        x: 200,
        y: 100,
        toJSON: () => ({}),
      });

      const mockEditor = {
        view: { nodeDOM: jest.fn() },
        state: { doc: { nodeAt: jest.fn(), forEach: jest.fn(), content: { size: 10 } } },
      } as unknown as import("@tiptap/core").Editor;

      // Puntero muy a la izquierda del lienzo (clientX = 50 vs left = 200)
      const result = findImageDropTarget(mockEditor, 50, 200, 2, dummyCanvas);
      expect(result).not.toBeNull();
      expect(result?.isValid).toBe(false);
      expect(result?.targetPos).toBe(-1);
    });
  });

  // ==========================================================================
  // GRUPO 3: Comando moveDocumentImage e Integridad de Atributos
  // ==========================================================================
  describe("3. Comando ProseMirror moveDocumentImage y Preservación de Atributos", () => {
    it("3.1 — Ejecutar moveDocumentImage mueve el nodo y preserva todos sus atributos", () => {
      const ref = React.createRef<DocumentEditorRef>();
      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: `
            <p>Párrafo uno</p>
            <figure data-node="documentImage" data-layout="float-right" data-asset-id="ast-42" data-width="50%" data-caption="Leyenda de prueba">
              <img src="https://cdn.gestion360.com/imagen.jpg" alt="Texto alt original" />
              <figcaption>Leyenda de prueba</figcaption>
            </figure>
            <p>Párrafo dos</p>
          `,
        }),
      );

      const editor = ref.current?.getEditorInstance();
      expect(editor).not.toBeNull();

      // Encontrar la posición actual de la imagen
      let imagePos = -1;
      editor?.state.doc.descendants((node, pos) => {
        if (node.type.name === "documentImage") {
          imagePos = pos;
          return false;
        }
        return true;
      });
      expect(imagePos).toBeGreaterThanOrEqual(0);

      // Mover la imagen al inicio del documento (posición 0)
      act(() => {
        const moved = editor?.commands.moveDocumentImage(imagePos, 0);
        expect(moved).toBe(true);
      });

      // El primer nodo del documento ahora debe ser la imagen
      const firstChild = editor?.state.doc.child(0);
      expect(firstChild?.type.name).toBe("documentImage");
      expect(firstChild?.attrs.src).toBe("https://cdn.gestion360.com/imagen.jpg");
      expect(firstChild?.attrs.alt).toBe("Texto alt original");
      expect(firstChild?.attrs.caption).toBe("Leyenda de prueba");
      expect(firstChild?.attrs.layout).toBe("float-right");
      expect(firstChild?.attrs.assetId).toBe("ast-42");
      expect(firstChild?.attrs.width).toBe("50%");
    });

    it("3.2 — El movimiento genera un único paso en el historial Undo/Redo", () => {
      const ref = React.createRef<DocumentEditorRef>();
      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: `
            <p>Párrafo alfa</p>
            <figure data-node="documentImage" data-layout="block-center">
              <img src="https://cdn.gestion360.com/imagen.jpg" alt="Foto" />
            </figure>
            <p>Párrafo beta</p>
          `,
        }),
      );

      const editor = ref.current?.getEditorInstance();

      let originalPos = -1;
      editor?.state.doc.descendants((node, pos) => {
        if (node.type.name === "documentImage") {
          originalPos = pos;
          return false;
        }
        return true;
      });

      // Mover al inicio (0)
      act(() => {
        editor?.commands.moveDocumentImage(originalPos, 0);
      });
      expect(editor?.state.doc.child(0).type.name).toBe("documentImage");

      // Deshacer (Undo) en 1 paso
      act(() => {
        editor?.commands.undo();
      });
      expect(editor?.state.doc.child(0).type.name).toBe("paragraph");
      expect(editor?.state.doc.child(1).type.name).toBe("documentImage");

      // Rehacer (Redo) en 1 paso
      act(() => {
        editor?.commands.redo();
      });
      expect(editor?.state.doc.child(0).type.name).toBe("documentImage");
    });

    it("3.3 — Mover la imagen al final del documento añade un párrafo de continuidad", () => {
      const ref = React.createRef<DocumentEditorRef>();
      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: `
            <figure data-node="documentImage" data-layout="block-center">
              <img src="https://cdn.gestion360.com/imagen.jpg" alt="Foto" />
            </figure>
            <p>Párrafo intermedio</p>
          `,
        }),
      );

      const editor = ref.current?.getEditorInstance();
      const docEnd = editor?.state.doc.content.size || 0;

      act(() => {
        editor?.commands.moveDocumentImage(0, docEnd);
      });

      // El último nodo del documento debe ser un párrafo para permitir escribir
      const lastChild = editor?.state.doc.child(editor.state.doc.childCount - 1);
      expect(lastChild?.type.name).toBe("paragraph");
    });

    it("3.4 — Mover una imagen en estado transitorio preserva displaySrc y uploadId sin relanzar uploads", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const uploadMock = jest.fn();

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: `
            <p>Inicio de redacción</p>
            <p>Fin de redacción</p>
          `,
          onImageUpload: uploadMock,
        }),
      );

      const editor = ref.current?.getEditorInstance();
      act(() => {
        editor?.commands.insertTransientDocumentImage({
          uploadId: "transient-99",
          displaySrc: "blob:http://localhost/test.jpg",
          alt: "Subiendo...",
          layout: "block-center",
        });
      });

      let transientPos = -1;
      editor?.state.doc.descendants((node, pos) => {
        if (node.type.name === "documentImage" && node.attrs.uploadId === "transient-99") {
          transientPos = pos;
          return false;
        }
        return true;
      });
      expect(transientPos).toBeGreaterThanOrEqual(0);

      // Mover la imagen transitoria al inicio (0)
      act(() => {
        editor?.commands.moveDocumentImage(transientPos, 0);
      });

      const movedNode = editor?.state.doc.child(0);
      expect(movedNode?.attrs.uploadId).toBe("transient-99");
      expect(movedNode?.attrs.displaySrc).toBe("blob:http://localhost/test.jpg");
      // No debe haberse invocado ninguna nueva acción de upload
      expect(uploadMock).not.toHaveBeenCalled();
    });
  });

  // ==========================================================================
  // GRUPO 4: Interacción con Puntero, Cancelación y Limpieza desde image-move-handle
  // ==========================================================================
  describe("4. Interacción con Puntero, Cancelación y Limpieza desde image-move-handle", () => {
    it("4.1 — Cancelar con Escape aborta el movimiento iniciado desde image-move-handle y no modifica el documento", () => {
      const mockMove = jest.fn();
      const mockEditor = {
        commands: {
          moveDocumentImage: mockMove,
          setNodeSelection: jest.fn(),
        },
        storage: {},
      };

      const mockNode = {
        attrs: {
          src: "https://cdn.gestion360.com/imagen.jpg",
          layout: "block-center" as const,
        },
      };

      const { getByTestId } = render(
        React.createElement(DocumentImageView, {
          editor: mockEditor as unknown as import("@tiptap/core").Editor,
          node: mockNode as unknown as import("@tiptap/pm/model").Node,
          updateAttributes: jest.fn(),
          deleteNode: jest.fn(),
          selected: true,
          getPos: () => 5,
        } as unknown as import("@tiptap/react").ReactNodeViewProps),
      );

      const moveHandle = getByTestId("image-move-handle");
      expect(moveHandle).toBeInTheDocument();

      // Iniciar pointerdown en el tirador de movimiento dedicado
      act(() => {
        moveHandle.dispatchEvent(
          new MouseEvent("pointerdown", {
            bubbles: true,
            clientX: 100,
            clientY: 100,
            button: 0,
          }),
        );
      });

      // Mover más de 4px para iniciar arrastre
      act(() => {
        window.dispatchEvent(
          new MouseEvent("pointermove", {
            bubbles: true,
            clientX: 120,
            clientY: 120,
          }),
        );
      });

      // Se muestran los elementos visuales de arrastre (Ghost en body)
      expect(document.querySelector('[data-testid="document-image-drag-ghost"]')).toBeInTheDocument();

      // Cancelar con tecla Escape
      act(() => {
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      });

      // El ghost desaparece y no se despachó ninguna mutación
      expect(document.querySelector('[data-testid="document-image-drag-ghost"]')).toBeNull();
      expect(mockMove).not.toHaveBeenCalled();
    });

    it("4.2 — Pointer cancel aborta el movimiento iniciado desde image-move-handle y limpia el estado", () => {
      const mockMove = jest.fn();
      const mockEditor = {
        commands: {
          moveDocumentImage: mockMove,
          setNodeSelection: jest.fn(),
        },
        storage: {},
      };

      const mockNode = {
        attrs: {
          src: "https://cdn.gestion360.com/imagen.jpg",
          layout: "block-center" as const,
        },
      };

      const { getByTestId } = render(
        React.createElement(DocumentImageView, {
          editor: mockEditor as unknown as import("@tiptap/core").Editor,
          node: mockNode as unknown as import("@tiptap/pm/model").Node,
          updateAttributes: jest.fn(),
          deleteNode: jest.fn(),
          selected: true,
          getPos: () => 5,
        } as unknown as import("@tiptap/react").ReactNodeViewProps),
      );

      const moveHandle = getByTestId("image-move-handle");

      act(() => {
        moveHandle.dispatchEvent(
          new MouseEvent("pointerdown", {
            bubbles: true,
            clientX: 50,
            clientY: 50,
            button: 0,
          }),
        );
        window.dispatchEvent(
          new MouseEvent("pointermove", {
            bubbles: true,
            clientX: 80,
            clientY: 80,
          }),
        );
      });

      expect(document.querySelector('[data-testid="document-image-drag-ghost"]')).toBeInTheDocument();

      act(() => {
        window.dispatchEvent(new Event("pointercancel"));
      });

      expect(document.querySelector('[data-testid="document-image-drag-ghost"]')).toBeNull();
      expect(mockMove).not.toHaveBeenCalled();
    });
  });

  // ==========================================================================
  // GRUPO 5: Redimensionamiento Libre con Puntero e Indicador Dinámico (Bloques B & C)
  // ==========================================================================
  describe("5. Redimensionamiento Libre con Puntero y Presets Rápidos", () => {
    it("5.1 — Arrastrar image-resize-handle muestra el badge flotante image-resize-badge con el porcentaje en tiempo real", () => {
      const mockUpdate = jest.fn();
      const mockNode = {
        attrs: {
          src: "https://cdn.gestion360.com/imagen.jpg",
          width: "50%",
          layout: "block-center" as const,
        },
      };

      const { getByTestId } = render(
        React.createElement(DocumentImageView, {
          editor: { storage: {} } as unknown as import("@tiptap/core").Editor,
          node: mockNode as unknown as import("@tiptap/pm/model").Node,
          updateAttributes: mockUpdate,
          deleteNode: jest.fn(),
          selected: true,
          getPos: () => 5,
        } as unknown as import("@tiptap/react").ReactNodeViewProps),
      );

      const resizeHandle = getByTestId("image-resize-handle");
      expect(resizeHandle).toBeInTheDocument();

      // Iniciar resize
      act(() => {
        resizeHandle.dispatchEvent(
          new MouseEvent("pointerdown", {
            bubbles: true,
            clientX: 400,
            clientY: 300,
            button: 0,
          }),
        );
      });

      // El badge de redimensionamiento aparece inmediatamente
      const badge = getByTestId("image-resize-badge");
      expect(badge).toBeInTheDocument();

      // Mover el puntero para ampliar
      act(() => {
        window.dispatchEvent(
          new MouseEvent("pointermove", {
            bubbles: true,
            clientX: 464,
            clientY: 300,
          }),
        );
      });

      expect(badge).toBeInTheDocument();
      expect(badge.textContent).toMatch(/\d+%/);

      // Soltar puntero para consolidar
      act(() => {
        window.dispatchEvent(new MouseEvent("pointerup"));
      });

      // El badge desaparece y updateAttributes fue invocado con formato porcentaje relativo
      expect(document.querySelector('[data-testid="image-resize-badge"]')).toBeNull();
      expect(mockUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          width: expect.stringMatching(/^\d+%$/),
          height: null,
        }),
      );
    });

    it("5.2 — Cancelar con tecla Escape durante el resize no actualiza atributos y restaura el tamaño original", () => {
      const mockUpdate = jest.fn();
      const mockNode = {
        attrs: {
          src: "https://cdn.gestion360.com/imagen.jpg",
          width: "50%",
          layout: "block-center" as const,
        },
      };

      const { getByTestId } = render(
        React.createElement(DocumentImageView, {
          editor: { storage: {} } as unknown as import("@tiptap/core").Editor,
          node: mockNode as unknown as import("@tiptap/pm/model").Node,
          updateAttributes: mockUpdate,
          deleteNode: jest.fn(),
          selected: true,
          getPos: () => 5,
        } as unknown as import("@tiptap/react").ReactNodeViewProps),
      );

      const resizeHandle = getByTestId("image-resize-handle");

      act(() => {
        resizeHandle.dispatchEvent(
          new MouseEvent("pointerdown", {
            bubbles: true,
            clientX: 400,
            clientY: 300,
            button: 0,
          }),
        );
        window.dispatchEvent(
          new MouseEvent("pointermove", {
            bubbles: true,
            clientX: 500,
            clientY: 300,
          }),
        );
      });

      expect(getByTestId("image-resize-badge")).toBeInTheDocument();

      // Presionar Escape
      act(() => {
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      });

      // El badge desaparece y updateAttributes NO se ejecutó
      expect(document.querySelector('[data-testid="image-resize-badge"]')).toBeNull();
      expect(mockUpdate).not.toHaveBeenCalled();
    });

    it("5.3 — Los cuatro presets rápidos (25%, 50%, 75%, 100%) actualizan el ancho inmediatamente", () => {
      const mockUpdate = jest.fn();
      const mockNode = {
        attrs: {
          src: "https://cdn.gestion360.com/imagen.jpg",
          width: "50%",
          layout: "block-center" as const,
        },
      };

      const { getByTestId } = render(
        React.createElement(DocumentImageView, {
          editor: { storage: {} } as unknown as import("@tiptap/core").Editor,
          node: mockNode as unknown as import("@tiptap/pm/model").Node,
          updateAttributes: mockUpdate,
          deleteNode: jest.fn(),
          selected: true,
          getPos: () => 5,
        } as unknown as import("@tiptap/react").ReactNodeViewProps),
      );

      const btn75 = getByTestId("image-btn-size-75%");
      act(() => {
        fireEvent.click(btn75);
      });

      expect(mockUpdate).toHaveBeenCalledWith({ width: "75%", height: null });
    });

    it("5.4 — Un tamaño personalizado intermedio (ej. 58%) muestra el indicador de tamaño personalizado y no activa falsamente ningún preset", () => {
      const mockNode = {
        attrs: {
          src: "https://cdn.gestion360.com/imagen.jpg",
          width: "58%",
          layout: "block-center" as const,
        },
      };

      const { getByTestId } = render(
        React.createElement(DocumentImageView, {
          editor: { storage: {} } as unknown as import("@tiptap/core").Editor,
          node: mockNode as unknown as import("@tiptap/pm/model").Node,
          updateAttributes: jest.fn(),
          deleteNode: jest.fn(),
          selected: true,
          getPos: () => 5,
        } as unknown as import("@tiptap/react").ReactNodeViewProps),
      );

      // Ningún preset debe tener la clase activa
      const btn25 = getByTestId("image-btn-size-25%");
      const btn50 = getByTestId("image-btn-size-50%");
      const btn75 = getByTestId("image-btn-size-75%");
      const btn100 = getByTestId("image-btn-size-100%");

      expect(btn25.className).not.toContain("bg-primary text-primary-foreground font-semibold");
      expect(btn50.className).not.toContain("bg-primary text-primary-foreground font-semibold");
      expect(btn75.className).not.toContain("bg-primary text-primary-foreground font-semibold");
      expect(btn100.className).not.toContain("bg-primary text-primary-foreground font-semibold");

      // Debe mostrarse el indicador personalizado con "58%"
      const customIndicator = getByTestId("image-custom-size-indicator");
      expect(customIndicator).toBeInTheDocument();
      expect(customIndicator.textContent).toBe("58%");
    });

    it("5.5 — Persistencia en DocumentJSON y HTML: Una imagen con porcentaje libre (58%) conserva exactamente su tamaño en getJSON() y getHTML()", () => {
      const ref = React.createRef<DocumentEditorRef>();
      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: `
            <figure data-node="documentImage" data-layout="block-center" data-asset-id="ast-58" data-width="58%" style="width: 58%">
              <img src="https://cdn.gestion360.com/paisaje.jpg" alt="Paisaje" />
            </figure>
          `,
        }),
      );

      const json = ref.current?.getJSON();
      expect(json).toBeDefined();
      const imgNode = json?.doc.content[0] as { type: string; attrs: { width?: string } } | undefined;
      expect(imgNode?.type).toBe("documentImage");
      expect(imgNode?.attrs?.width).toBe("58%");

      const html = ref.current?.getHTML();
      expect(html).toContain('data-width="58%"');
      expect(html).toMatch(/style="width:\s*58%[;]?"/);
    });

    it("5.6 — Historial Undo/Redo: Actualizar el ancho produce una única operación en el historial", () => {
      const ref = React.createRef<DocumentEditorRef>();
      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: `
            <figure data-node="documentImage" data-layout="block-center" data-width="50%">
              <img src="https://cdn.gestion360.com/paisaje.jpg" alt="Paisaje" />
            </figure>
          `,
        }),
      );

      const editor = ref.current?.getEditorInstance();
      expect(editor).not.toBeNull();

      // Seleccionar el nodo imagen
      act(() => {
        editor?.commands.setNodeSelection(0);
      });
      expect(editor?.state.doc.child(0).attrs.width).toBe("50%");

      // Modificar tamaño a 58%
      act(() => {
        editor?.commands.updateDocumentImage({ width: "58%" });
      });
      expect(editor?.state.doc.child(0).attrs.width).toBe("58%");

      // 1 paso de Undo restaura el tamaño original (50%)
      act(() => {
        editor?.commands.undo();
      });
      expect(editor?.state.doc.child(0).attrs.width).toBe("50%");

      // 1 paso de Redo reaplica el nuevo tamaño (58%)
      act(() => {
        editor?.commands.redo();
      });
      expect(editor?.state.doc.child(0).attrs.width).toBe("58%");
    });

    it("5.7 — Compatibilidad con Adaptador CMS Noticias: documentEditorToNewsPayload y newsToDocumentEditorContent conservan dimensiones personalizadas", () => {
      const ref = React.createRef<DocumentEditorRef>();
      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: `
            <figure data-node="documentImage" data-layout="block-center" data-asset-id="ast-editorial" data-width="63%" style="width: 63%">
              <img src="https://cdn.gestion360.com/reportaje.jpg" alt="Reportaje gráfico" />
            </figure>
          `,
        }),
      );

      const json = ref.current?.getJSON();
      const html = ref.current?.getHTML();
      expect(json).toBeDefined();
      expect(html).toBeDefined();

      // Convertir a payload para el backend de Noticias
      const payload = documentEditorToNewsPayload({ json: json!, html: html! });
      const imageBlock = payload.structuredContent.content.find((b) => b.type === "Image");
      expect(imageBlock).toBeDefined();
      expect(imageBlock?.props?.size).toBe("63%");

      // Reconstruir contenido desde la Noticia guardada
      const restored = newsToDocumentEditorContent({
        structuredContent: payload.structuredContent,
      });
      expect(restored.isStructured).toBe(true);
      // Debe retornar el AST canónico exacto con width = 63%
      if (typeof restored.initialContent === "object") {
        const firstNode = restored.initialContent.doc.content[0] as { attrs?: { width?: string } };
        expect(firstNode.attrs?.width).toBe("63%");
      }
    });

    it("5.8 — Compatibilidad histórica: Adaptador maneja bloques legacy con tamaño numérico sin corromperse", () => {
      const legacyNews = {
        structuredContent: {
          root: { props: {} },
          content: [
            {
              type: "Image",
              props: {
                id: "img-legacy-1",
                assetId: "ast-hist-99",
                url: "https://cdn.gestion360.com/archivo.jpg",
                alt: "Foto de archivo",
                size: 650, // número en lugar de string
                alignment: "center",
              },
            },
          ],
        },
      };

      const restored = newsToDocumentEditorContent(legacyNews as unknown as Parameters<typeof newsToDocumentEditorContent>[0]);
      expect(restored.isStructured).toBe(true);
      expect(typeof restored.initialContent === "string").toBe(true);
      if (typeof restored.initialContent === "string") {
        expect(restored.initialContent).toContain('data-width="650px"');
        expect(restored.initialContent).toContain('style="width: 650px"');
      }
    });
  });

  // ==========================================================================
  // GRUPO 6: Previsualización WYSIWYG del Movimiento y Destino de Imágenes
  // ==========================================================================
  describe("6. Previsualización WYSIWYG del Movimiento y Destino (Drag & Drop)", () => {
    it("6.1 — Drag Ghost WYSIWYG completo: Proporcional, con escala, opacidad, badge de layout y caption", () => {
      const mockEditor = {
        commands: {
          setNodeSelection: jest.fn(),
          moveDocumentImage: jest.fn(),
        },
        storage: {},
      };

      const mockNode = {
        attrs: {
          src: "https://cdn.gestion360.com/foto-completa.jpg",
          alt: "Foto descriptiva",
          caption: "Pie de foto editorial informativo",
          layout: "float-left" as const,
          width: "50%",
        },
      };

      const { getByTestId } = render(
        React.createElement(DocumentImageView, {
          editor: mockEditor as unknown as import("@tiptap/core").Editor,
          node: mockNode as unknown as import("@tiptap/pm/model").Node,
          updateAttributes: jest.fn(),
          deleteNode: jest.fn(),
          selected: true,
          getPos: () => 5,
        } as unknown as import("@tiptap/react").ReactNodeViewProps),
      );

      const moveHandle = getByTestId("image-move-handle");

      // Iniciar arrastre desde el tirador
      act(() => {
        moveHandle.dispatchEvent(
          new MouseEvent("pointerdown", {
            bubbles: true,
            clientX: 100,
            clientY: 100,
            button: 0,
          }),
        );
        window.dispatchEvent(
          new MouseEvent("pointermove", {
            bubbles: true,
            clientX: 150,
            clientY: 150,
          }),
        );
      });

      const ghost = document.querySelector('[data-testid="document-image-drag-ghost"]') as HTMLElement;
      expect(ghost).toBeInTheDocument();
      expect(ghost.getAttribute("data-layout")).toBe("float-left");
      expect(ghost.className).toContain("opacity-90");
      expect(ghost.className).toContain("scale-[1.02]");
      expect(ghost.className).toContain("pointer-events-none");

      // Imagen completa dentro del ghost
      const ghostImg = ghost.querySelector("img");
      expect(ghostImg).toBeInTheDocument();
      expect(ghostImg?.src).toBe("https://cdn.gestion360.com/foto-completa.jpg");

      // Badge de layout y pie de foto informativo
      expect(ghost.textContent).toContain("Mover imagen");
      expect(ghost.textContent).toContain("float-left");
      expect(ghost.textContent).toContain("Pie de foto editorial informativo");
    });

    it("6.2 — Previsualización WYSIWYG de destino (drop-preview) con silueta, badge y línea drop-indicator", () => {
      const canvasEl = document.createElement("div");
      canvasEl.className = "document-canvas-sheet";
      jest.spyOn(canvasEl, "getBoundingClientRect").mockReturnValue({
        top: 0,
        bottom: 1000,
        left: 0,
        right: 800,
        width: 800,
        height: 1000,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      });
      Object.defineProperty(canvasEl, "clientWidth", { value: 800, configurable: true });
      document.body.appendChild(canvasEl);

      const paragraphEl = document.createElement("p");
      paragraphEl.textContent = "Párrafo editorial previo";
      jest.spyOn(paragraphEl, "getBoundingClientRect").mockReturnValue({
        top: 100,
        bottom: 150,
        left: 50,
        right: 750,
        width: 700,
        height: 50,
        x: 50,
        y: 100,
        toJSON: () => ({}),
      });

      const mockEditor = {
        commands: {
          setNodeSelection: jest.fn(),
          moveDocumentImage: jest.fn(),
        },
        view: {
          nodeDOM: jest.fn().mockReturnValue(paragraphEl),
        },
        state: {
          doc: {
            nodeAt: jest.fn().mockReturnValue({ nodeSize: 1 }),
            forEach: jest.fn((callback) => {
              callback({ nodeSize: 10, type: { name: "paragraph" } }, 0);
            }),
            content: { size: 30 },
          },
        },
        storage: {},
      };

      const mockNode = {
        attrs: {
          src: "https://cdn.gestion360.com/foto-wysiwyg.jpg",
          layout: "block-center" as const,
          width: "75%",
        },
      };

      const { getByTestId } = render(
        React.createElement(DocumentImageView, {
          editor: mockEditor as unknown as import("@tiptap/core").Editor,
          node: mockNode as unknown as import("@tiptap/pm/model").Node,
          updateAttributes: jest.fn(),
          deleteNode: jest.fn(),
          selected: true,
          getPos: () => 15,
        } as unknown as import("@tiptap/react").ReactNodeViewProps),
        { container: canvasEl },
      );

      const moveHandle = getByTestId("image-move-handle");

      // Arrastrar cerca del párrafo
      act(() => {
        moveHandle.dispatchEvent(
          new MouseEvent("pointerdown", {
            bubbles: true,
            clientX: 200,
            clientY: 100,
            button: 0,
          }),
        );
        window.dispatchEvent(
          new MouseEvent("pointermove", {
            bubbles: true,
            clientX: 200,
            clientY: 120, // clientY cerca de top (100) => insertSide "before"
          }),
        );
      });

      const dropPreview = canvasEl.querySelector('[data-testid="document-image-drop-preview"]') as HTMLElement;
      expect(dropPreview).toBeInTheDocument();
      expect(dropPreview.getAttribute("data-layout")).toBe("block-center");
      expect(dropPreview.getAttribute("data-insert-side")).toBe("before");

      // Línea indicadora precisa anidada (dropIndicator)
      const dropIndicator = dropPreview.querySelector('[data-testid="document-image-drop-indicator"]');
      expect(dropIndicator).toBeInTheDocument();

      // Silueta/Watermark de la imagen dentro de la ranura de destino
      const watermarkImg = dropPreview.querySelector("img");
      expect(watermarkImg).toBeInTheDocument();
      expect(watermarkImg?.src).toBe("https://cdn.gestion360.com/foto-wysiwyg.jpg");

      // Badge informativo de destino
      expect(dropPreview.textContent).toContain("Destino: Centrado");
      expect(dropPreview.textContent).toContain("75%");

      document.body.removeChild(canvasEl);
    });

    it("6.3 — Layouts flotantes (float-left y float-right) muestran guías de flujo de texto", () => {
      const canvasEl = document.createElement("div");
      canvasEl.className = "document-canvas-sheet";
      jest.spyOn(canvasEl, "getBoundingClientRect").mockReturnValue({
        top: 0,
        bottom: 1000,
        left: 0,
        right: 800,
        width: 800,
        height: 1000,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      });
      Object.defineProperty(canvasEl, "clientWidth", { value: 800, configurable: true });
      document.body.appendChild(canvasEl);

      const paragraphEl = document.createElement("p");
      jest.spyOn(paragraphEl, "getBoundingClientRect").mockReturnValue({
        top: 200,
        bottom: 260,
        left: 50,
        right: 750,
        width: 700,
        height: 60,
        x: 50,
        y: 200,
        toJSON: () => ({}),
      });

      const mockEditor = {
        commands: {
          setNodeSelection: jest.fn(),
          moveDocumentImage: jest.fn(),
        },
        view: {
          nodeDOM: jest.fn().mockReturnValue(paragraphEl),
        },
        state: {
          doc: {
            nodeAt: jest.fn().mockReturnValue({ nodeSize: 1 }),
            forEach: jest.fn((callback) => {
              callback({ nodeSize: 12, type: { name: "paragraph" } }, 0);
            }),
            content: { size: 30 },
          },
        },
        storage: {},
      };

      const mockNode = {
        attrs: {
          src: "https://cdn.gestion360.com/foto-flotante.jpg",
          layout: "float-left" as const,
          width: "50%",
        },
      };

      const { getByTestId, rerender } = render(
        React.createElement(DocumentImageView, {
          editor: mockEditor as unknown as import("@tiptap/core").Editor,
          node: mockNode as unknown as import("@tiptap/pm/model").Node,
          updateAttributes: jest.fn(),
          deleteNode: jest.fn(),
          selected: true,
          getPos: () => 15,
        } as unknown as import("@tiptap/react").ReactNodeViewProps),
        { container: canvasEl },
      );

      const moveHandle = getByTestId("image-move-handle");

      // Arrastrar para activar float-left
      act(() => {
        moveHandle.dispatchEvent(
          new MouseEvent("pointerdown", {
            bubbles: true,
            clientX: 200,
            clientY: 200,
            button: 0,
          }),
        );
        window.dispatchEvent(
          new MouseEvent("pointermove", {
            bubbles: true,
            clientX: 200,
            clientY: 240,
          }),
        );
      });

      let dropPreview = canvasEl.querySelector('[data-testid="document-image-drop-preview"]') as HTMLElement;
      expect(dropPreview).toBeInTheDocument();
      expect(dropPreview.getAttribute("data-layout")).toBe("float-left");

      // Guía visual de flujo de texto
      let wrapGuide = dropPreview.querySelector('[data-testid="drop-preview-text-wrapping-guide"]');
      expect(wrapGuide).toBeInTheDocument();

      // Cancelar con Escape
      act(() => {
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      });

      // Ahora probar con float-right
      const mockNodeRight = {
        ...mockNode,
        attrs: {
          ...mockNode.attrs,
          layout: "float-right" as const,
        },
      };

      rerender(
        React.createElement(DocumentImageView, {
          editor: mockEditor as unknown as import("@tiptap/core").Editor,
          node: mockNodeRight as unknown as import("@tiptap/pm/model").Node,
          updateAttributes: jest.fn(),
          deleteNode: jest.fn(),
          selected: true,
          getPos: () => 15,
        } as unknown as import("@tiptap/react").ReactNodeViewProps),
      );

      const moveHandleRight = getByTestId("image-move-handle");
      act(() => {
        moveHandleRight.dispatchEvent(
          new MouseEvent("pointerdown", {
            bubbles: true,
            clientX: 200,
            clientY: 200,
            button: 0,
          }),
        );
        window.dispatchEvent(
          new MouseEvent("pointermove", {
            bubbles: true,
            clientX: 200,
            clientY: 240,
          }),
        );
      });

      dropPreview = canvasEl.querySelector('[data-testid="document-image-drop-preview"]') as HTMLElement;
      expect(dropPreview).toBeInTheDocument();
      expect(dropPreview.getAttribute("data-layout")).toBe("float-right");

      wrapGuide = dropPreview.querySelector('[data-testid="drop-preview-text-wrapping-guide"]');
      expect(wrapGuide).toBeInTheDocument();

      document.body.removeChild(canvasEl);
    });

    it("6.4 — En layout full-width, drop-preview abarca todo el ancho del contenedor editorial", () => {
      const canvasEl = document.createElement("div");
      canvasEl.className = "document-canvas-sheet";
      jest.spyOn(canvasEl, "getBoundingClientRect").mockReturnValue({
        top: 0,
        bottom: 1000,
        left: 0,
        right: 800,
        width: 800,
        height: 1000,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      });
      Object.defineProperty(canvasEl, "clientWidth", { value: 800, configurable: true });
      document.body.appendChild(canvasEl);

      const paragraphEl = document.createElement("p");
      jest.spyOn(paragraphEl, "getBoundingClientRect").mockReturnValue({
        top: 100,
        bottom: 140,
        left: 0,
        right: 800,
        width: 800,
        height: 40,
        x: 0,
        y: 100,
        toJSON: () => ({}),
      });

      const mockEditor = {
        commands: {
          setNodeSelection: jest.fn(),
          moveDocumentImage: jest.fn(),
        },
        view: {
          nodeDOM: jest.fn().mockReturnValue(paragraphEl),
        },
        state: {
          doc: {
            nodeAt: jest.fn().mockReturnValue({ nodeSize: 1 }),
            forEach: jest.fn((callback) => {
              callback({ nodeSize: 10, type: { name: "paragraph" } }, 0);
            }),
            content: { size: 30 },
          },
        },
        storage: {},
      };

      const mockNode = {
        attrs: {
          src: "https://cdn.gestion360.com/foto-panoramica.jpg",
          layout: "full-width" as const,
        },
      };

      const { getByTestId } = render(
        React.createElement(DocumentImageView, {
          editor: mockEditor as unknown as import("@tiptap/core").Editor,
          node: mockNode as unknown as import("@tiptap/pm/model").Node,
          updateAttributes: jest.fn(),
          deleteNode: jest.fn(),
          selected: true,
          getPos: () => 15,
        } as unknown as import("@tiptap/react").ReactNodeViewProps),
        { container: canvasEl },
      );

      const moveHandle = getByTestId("image-move-handle");

      act(() => {
        moveHandle.dispatchEvent(
          new MouseEvent("pointerdown", {
            bubbles: true,
            clientX: 200,
            clientY: 100,
            button: 0,
          }),
        );
        window.dispatchEvent(
          new MouseEvent("pointermove", {
            bubbles: true,
            clientX: 200,
            clientY: 120,
          }),
        );
      });

      const dropPreview = canvasEl.querySelector('[data-testid="document-image-drop-preview"]') as HTMLElement;
      expect(dropPreview).toBeInTheDocument();
      expect(dropPreview.getAttribute("data-layout")).toBe("full-width");
      expect(dropPreview.className).toContain("w-full");
      expect(dropPreview.textContent).toContain("Destino: Ancho completo");

      document.body.removeChild(canvasEl);
    });

    it("6.5 — El scroll en la ventana durante el arrastre actualiza dinámicamente la posición del drop-preview", () => {
      const canvasEl = document.createElement("div");
      canvasEl.className = "document-canvas-sheet";
      jest.spyOn(canvasEl, "getBoundingClientRect").mockReturnValue({
        top: 0,
        bottom: 1000,
        left: 0,
        right: 800,
        width: 800,
        height: 1000,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      });
      Object.defineProperty(canvasEl, "clientWidth", { value: 800, configurable: true });
      document.body.appendChild(canvasEl);

      const paragraphEl = document.createElement("p");
      const rectSpy = jest.spyOn(paragraphEl, "getBoundingClientRect").mockReturnValue({
        top: 100,
        bottom: 140,
        left: 0,
        right: 800,
        width: 800,
        height: 40,
        x: 0,
        y: 100,
        toJSON: () => ({}),
      });

      const mockEditor = {
        commands: {
          setNodeSelection: jest.fn(),
          moveDocumentImage: jest.fn(),
        },
        view: {
          nodeDOM: jest.fn().mockReturnValue(paragraphEl),
        },
        state: {
          doc: {
            nodeAt: jest.fn().mockReturnValue({ nodeSize: 1 }),
            forEach: jest.fn((callback) => {
              callback({ nodeSize: 10, type: { name: "paragraph" } }, 0);
            }),
            content: { size: 30 },
          },
        },
        storage: {},
      };

      const mockNode = {
        attrs: {
          src: "https://cdn.gestion360.com/foto-scroll.jpg",
          layout: "block-center" as const,
        },
      };

      const { getByTestId } = render(
        React.createElement(DocumentImageView, {
          editor: mockEditor as unknown as import("@tiptap/core").Editor,
          node: mockNode as unknown as import("@tiptap/pm/model").Node,
          updateAttributes: jest.fn(),
          deleteNode: jest.fn(),
          selected: true,
          getPos: () => 15,
        } as unknown as import("@tiptap/react").ReactNodeViewProps),
        { container: canvasEl },
      );

      const moveHandle = getByTestId("image-move-handle");

      act(() => {
        moveHandle.dispatchEvent(
          new MouseEvent("pointerdown", {
            bubbles: true,
            clientX: 200,
            clientY: 100,
            button: 0,
          }),
        );
        window.dispatchEvent(
          new MouseEvent("pointermove", {
            bubbles: true,
            clientX: 200,
            clientY: 120,
          }),
        );
      });

      expect(canvasEl.querySelector('[data-testid="document-image-drop-preview"]')).toBeInTheDocument();

      // Simular cambio de posición geométrica por scroll
      rectSpy.mockReturnValue({
        top: 60,
        bottom: 100,
        left: 0,
        right: 800,
        width: 800,
        height: 40,
        x: 0,
        y: 60,
        toJSON: () => ({}),
      });

      act(() => {
        window.dispatchEvent(new Event("scroll"));
      });

      // El drop preview sigue activo y adaptado
      expect(canvasEl.querySelector('[data-testid="document-image-drop-preview"]')).toBeInTheDocument();

      document.body.removeChild(canvasEl);
    });

    it("6.6 — Soltar el puntero sobre una posición válida ejecuta moveDocumentImage y desmonta drop-preview y ghost", () => {
      const canvasEl = document.createElement("div");
      canvasEl.className = "document-canvas-sheet";
      jest.spyOn(canvasEl, "getBoundingClientRect").mockReturnValue({
        top: 0,
        bottom: 1000,
        left: 0,
        right: 800,
        width: 800,
        height: 1000,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      });
      Object.defineProperty(canvasEl, "clientWidth", { value: 800, configurable: true });
      document.body.appendChild(canvasEl);

      const paragraphEl = document.createElement("p");
      jest.spyOn(paragraphEl, "getBoundingClientRect").mockReturnValue({
        top: 100,
        bottom: 150,
        left: 50,
        right: 750,
        width: 700,
        height: 50,
        x: 50,
        y: 100,
        toJSON: () => ({}),
      });

      const mockMove = jest.fn();
      const mockEditor = {
        commands: {
          setNodeSelection: jest.fn(),
          moveDocumentImage: mockMove,
        },
        view: {
          nodeDOM: jest.fn().mockReturnValue(paragraphEl),
        },
        state: {
          doc: {
            nodeAt: jest.fn().mockReturnValue({ nodeSize: 1 }),
            forEach: jest.fn((callback) => {
              callback({ nodeSize: 10, type: { name: "paragraph" } }, 0);
            }),
            content: { size: 30 },
          },
        },
        storage: {},
      };

      const mockNode = {
        attrs: {
          src: "https://cdn.gestion360.com/foto-drop.jpg",
          layout: "block-center" as const,
        },
      };

      const { getByTestId } = render(
        React.createElement(DocumentImageView, {
          editor: mockEditor as unknown as import("@tiptap/core").Editor,
          node: mockNode as unknown as import("@tiptap/pm/model").Node,
          updateAttributes: jest.fn(),
          deleteNode: jest.fn(),
          selected: true,
          getPos: () => 15,
        } as unknown as import("@tiptap/react").ReactNodeViewProps),
        { container: canvasEl },
      );

      const moveHandle = getByTestId("image-move-handle");

      act(() => {
        moveHandle.dispatchEvent(
          new MouseEvent("pointerdown", {
            bubbles: true,
            clientX: 200,
            clientY: 100,
            button: 0,
          }),
        );
        window.dispatchEvent(
          new MouseEvent("pointermove", {
            bubbles: true,
            clientX: 200,
            clientY: 120,
          }),
        );
      });

      expect(canvasEl.querySelector('[data-testid="document-image-drop-preview"]')).toBeInTheDocument();
      expect(document.querySelector('[data-testid="document-image-drag-ghost"]')).toBeInTheDocument();

      // Soltar puntero (pointerup)
      act(() => {
        window.dispatchEvent(
          new MouseEvent("pointerup", {
            bubbles: true,
            clientX: 200,
            clientY: 120,
          }),
        );
      });

      // moveDocumentImage fue invocado con la posición calculada
      expect(mockMove).toHaveBeenCalledWith(15, 0);

      // Los elementos visuales se desmontan limpiamente
      expect(canvasEl.querySelector('[data-testid="document-image-drop-preview"]')).toBeNull();
      expect(document.querySelector('[data-testid="document-image-drag-ghost"]')).toBeNull();

      document.body.removeChild(canvasEl);
    });

    it("6.7 — Presionar Escape cancela el arrastre y limpia tanto el drag-ghost como el drop-preview sin mutaciones", () => {
      const canvasEl = document.createElement("div");
      canvasEl.className = "document-canvas-sheet";
      jest.spyOn(canvasEl, "getBoundingClientRect").mockReturnValue({
        top: 0,
        bottom: 1000,
        left: 0,
        right: 800,
        width: 800,
        height: 1000,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      });
      Object.defineProperty(canvasEl, "clientWidth", { value: 800, configurable: true });
      document.body.appendChild(canvasEl);

      const paragraphEl = document.createElement("p");
      jest.spyOn(paragraphEl, "getBoundingClientRect").mockReturnValue({
        top: 100,
        bottom: 150,
        left: 50,
        right: 750,
        width: 700,
        height: 50,
        x: 50,
        y: 100,
        toJSON: () => ({}),
      });

      const mockMove = jest.fn();
      const mockEditor = {
        commands: {
          setNodeSelection: jest.fn(),
          moveDocumentImage: mockMove,
        },
        view: {
          nodeDOM: jest.fn().mockReturnValue(paragraphEl),
        },
        state: {
          doc: {
            nodeAt: jest.fn().mockReturnValue({ nodeSize: 1 }),
            forEach: jest.fn((callback) => {
              callback({ nodeSize: 10, type: { name: "paragraph" } }, 0);
            }),
            content: { size: 30 },
          },
        },
        storage: {},
      };

      const mockNode = {
        attrs: {
          src: "https://cdn.gestion360.com/foto-escape.jpg",
          layout: "block-center" as const,
        },
      };

      const { getByTestId } = render(
        React.createElement(DocumentImageView, {
          editor: mockEditor as unknown as import("@tiptap/core").Editor,
          node: mockNode as unknown as import("@tiptap/pm/model").Node,
          updateAttributes: jest.fn(),
          deleteNode: jest.fn(),
          selected: true,
          getPos: () => 15,
        } as unknown as import("@tiptap/react").ReactNodeViewProps),
        { container: canvasEl },
      );

      const moveHandle = getByTestId("image-move-handle");

      act(() => {
        moveHandle.dispatchEvent(
          new MouseEvent("pointerdown", {
            bubbles: true,
            clientX: 200,
            clientY: 100,
            button: 0,
          }),
        );
        window.dispatchEvent(
          new MouseEvent("pointermove", {
            bubbles: true,
            clientX: 200,
            clientY: 120,
          }),
        );
      });

      expect(canvasEl.querySelector('[data-testid="document-image-drop-preview"]')).toBeInTheDocument();
      expect(document.querySelector('[data-testid="document-image-drag-ghost"]')).toBeInTheDocument();

      // Cancelar con Escape
      act(() => {
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      });

      // No hubo mutación del documento y todo se desmontó
      expect(mockMove).not.toHaveBeenCalled();
      expect(canvasEl.querySelector('[data-testid="document-image-drop-preview"]')).toBeNull();
      expect(document.querySelector('[data-testid="document-image-drag-ghost"]')).toBeNull();

      document.body.removeChild(canvasEl);
    });
  });
});
