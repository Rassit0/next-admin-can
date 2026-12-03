/**
 * @jest-environment jsdom
 */
import React from "react";
import { render, screen, fireEvent, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import { Editor, Extension } from "@tiptap/core";
import { Document } from "@tiptap/extension-document";
import { Paragraph } from "@tiptap/extension-paragraph";
import { Text } from "@tiptap/extension-text";
import { history, undo } from "@tiptap/pm/history";
import type { ReactNodeViewProps } from "@tiptap/react";
import { DocumentImageView } from "./DocumentImageView";
import { EditorialColumnsView } from "./views/EditorialColumnsView";
import { EditorialGalleryView } from "./views/EditorialGalleryView";
import { DocumentTopRibbon } from "./DocumentTopRibbon";
import { DocumentBubbleToolbar } from "./DocumentBubbleToolbar";
import { DocumentImageExtension } from "./extensions/document-image";
import {
  EditorialColumnsExtension,
  EditorialColumnExtension,
} from "./extensions/editorial-columns";
import { createDocumentExtensions } from "./extensions";
import { moveBlockNodeStep, getBlockMoveBounds } from "./utils/move-block-node";
import type { DocumentFeatures } from "./types/editor-api";

const TEST_DOCUMENT_FEATURES: DocumentFeatures = {
  headings: [1, 2, 3, 4],
  bold: true,
  italic: true,
  underline: true,
  strike: true,
  bulletList: true,
  orderedList: true,
  blockquote: true,
  horizontalRule: true,
  link: true,
  textAlign: true,
  textColor: true,
  textHighlight: true,
  lineHeight: true,
  paragraphSpacing: true,
  indent: true,
  firstLineIndent: true,
  history: true,
  clearFormat: true,
  images: true,
  columns: true,
  gallery: true,
  bubbleMenu: true,
};
import { documentEditorToNewsPayload } from "@/modules/cms/news/adapters/document-news-adapter";
import type { DocumentJSON } from "./types/document-schema";

jest.mock("@tiptap/react", () => {
  const actual = jest.requireActual("@tiptap/react");
  return {
    ...actual,
    NodeViewWrapper: ({
      children,
      as = "div",
      ...props
    }: {
      children?: React.ReactNode;
      as?: keyof React.JSX.IntrinsicElements;
      [key: string]: unknown;
    }) => React.createElement(as, props, children),
    NodeViewContent: ({
      children,
      as = "div",
      ...props
    }: {
      children?: React.ReactNode;
      as?: keyof React.JSX.IntrinsicElements;
      [key: string]: unknown;
    }) => React.createElement(as, props, children),
  };
});

const TestHistoryExtension = Extension.create({
  name: "testHistory",
  addProseMirrorPlugins() {
    return [history()];
  },
});

function buildImageViewProps(overrides: Record<string, unknown> = {}, selected = true) {
  const updateAttributes = jest.fn();
  const deleteNode = jest.fn();
  const setNodeSelection = jest.fn();

  const props = {
    node: {
      nodeSize: 1,
      attrs: {
        src: "https://cdn.example.com/foto.jpg",
        assetId: "asset-53",
        alt: "Foto editorial",
        caption: "Pie de prueba",
        layout: "block-center",
        width: "50%",
        height: null,
        radius: "16px",
        fit: "cover",
        positionX: 50,
        positionY: 50,
        frameRatio: "16/9",
        uploadId: null,
        uploadStatus: "ready",
        uploadProgress: 100,
        uploadError: null,
        ...overrides,
      },
    },
    updateAttributes,
    deleteNode,
    selected,
    getPos: () => 0,
    editor: {
      isEditable: true,
      isDestroyed: false,
      state: {
        doc: {
          content: { size: 10 },
          resolve: () => ({
            parent: { childCount: 3 },
            depth: 0,
            index: () => 1,
          }),
        },
      },
      commands: {
        setNodeSelection,
        blur: jest.fn(),
      },
      storage: {
        documentImage: {
          uploadAssetFile: jest.fn(),
          cancelUpload: jest.fn(),
          retryUpload: jest.fn(),
        },
      },
    },
  } as unknown as ReactNodeViewProps;

  return { props, updateAttributes, deleteNode, setNodeSelection };
}

describe("Fase 5.3 — Ergonomía Avanzada, Accesibilidad y Experiencia Táctil", () => {
  // ==========================================================================
  // 1. IMÁGENES INDIVIDUALES (TOUCH, PEN, TECLADO Y CONTROLES ACCESIBLES)
  // ==========================================================================
  describe("Alcance B y C — Imágenes individuales y toolbar contextual adaptable", () => {
    it("selecciona la imagen al primer toque sin iniciar movimiento y usa touch-none en handles de mover/redimensionar", () => {
      const { props, setNodeSelection } = buildImageViewProps({}, true);
      render(<DocumentImageView {...props} />);

      // Primer toque sobre la zona de imagen selecciona el nodo
      const moveZone = screen.getByTestId("image-move-zone");
      fireEvent(
        moveZone,
        new MouseEvent("pointerdown", { bubbles: true, cancelable: true, button: 0 }),
      );
      expect(setNodeSelection).toHaveBeenCalledWith(0);

      // Handles con touch-action: none para no interferir con scroll en dispositivos táctiles
      const moveHandle = screen.getByTestId("image-move-handle");
      const resizeHandle = screen.getByTestId("image-resize-handle");
      expect(moveHandle.className).toContain("touch-none");
      expect(resizeHandle.className).toContain("touch-none");
      expect(resizeHandle).toHaveAttribute("role", "slider");
      expect(resizeHandle).toHaveAttribute("aria-valuenow", "50");

      // Toolbar contextual usa flex-wrap y límite de viewport para no desbordar en 360px
      const toolbar = screen.getByTestId("document-image-toolbar");
      expect(toolbar.className).toContain("flex-wrap");
      expect(toolbar.className).toContain("max-w-[calc(100vw-16px)]");
    });

    it("ofrece alternativas accesibles de redimensionamiento (-5%/+5% y teclado ←/→ en el handle)", () => {
      const { props, updateAttributes } = buildImageViewProps({ width: "50%" }, true);
      render(<DocumentImageView {...props} />);

      fireEvent.click(screen.getByTestId("image-btn-size-decrease"));
      expect(updateAttributes).toHaveBeenLastCalledWith({ width: "45%", height: null });

      fireEvent.click(screen.getByTestId("image-btn-size-increase"));
      expect(updateAttributes).toHaveBeenLastCalledWith({ width: "55%", height: null });

      const resizeHandle = screen.getByTestId("image-resize-handle");
      fireEvent.keyDown(resizeHandle, { key: "ArrowRight" });
      expect(updateAttributes).toHaveBeenLastCalledWith({ width: "55%", height: null });

      fireEvent.keyDown(resizeHandle, { key: "ArrowLeft" });
      expect(updateAttributes).toHaveBeenLastCalledWith({ width: "45%", height: null });
    });

    it("aplica touch-none sobre el marco durante el arrastre focal y permite cerrar con botón Deseleccionar o Escape", () => {
      const { props } = buildImageViewProps({ frameRatio: "16/9", fit: "cover" }, true);
      render(<DocumentImageView {...props} />);

      fireEvent.click(screen.getByTestId("image-btn-framing"));
      expect(screen.getByTestId("image-framing-popover")).toBeInTheDocument();

      fireEvent.click(screen.getByTestId("image-focal-drag-toggle"));
      const frameBox = screen.getByTestId("document-image-element").parentElement as HTMLElement;
      expect(frameBox.className).toContain("touch-none");

      // Escape cierra el popover de encuadre
      fireEvent.keyDown(window, { key: "Escape" });
      expect(screen.queryByTestId("image-framing-popover")).not.toBeInTheDocument();

      // Botón explícito para salir de la selección presente en la barra
      expect(screen.getByTestId("image-btn-deselect")).toBeInTheDocument();
    });

    it("mueve un bloque de imagen arriba y abajo atómicamente con moveBlockNodeStep y soporta Undo", () => {
      const editor = new Editor({
        extensions: [Document, Paragraph, Text, TestHistoryExtension, DocumentImageExtension],
        content: [
          "<p>Párrafo superior</p>",
          '<figure class="doc-image" data-node="documentImage" data-layout="block-center" data-asset-id="a-move"><img src="https://cdn.example.com/m.jpg" alt="Movible" /></figure>',
          "<p>Párrafo inferior</p>",
        ].join(""),
      });

      // Encontrar posición del nodo documentImage
      let imgPos = -1;
      editor.state.doc.descendants((n, pos) => {
        if (n.type.name === "documentImage") {
          imgPos = pos;
          return false;
        }
        return true;
      });
      expect(imgPos).toBeGreaterThan(0);

      const bounds = getBlockMoveBounds(editor, imgPos);
      expect(bounds).toEqual({ canMoveUp: true, canMoveDown: true });

      // Subir imagen antes del primer párrafo
      expect(moveBlockNodeStep(editor, imgPos, "up")).toBe(true);
      expect(editor.state.doc.child(0).type.name).toBe("documentImage");
      expect(editor.state.doc.child(1).textContent).toBe("Párrafo superior");

      // Undo revierte el movimiento atómico restaurando la posición original
      expect(undo(editor.state, editor.view.dispatch)).toBe(true);
      expect(editor.state.doc.child(0).textContent).toBe("Párrafo superior");
      expect(editor.state.doc.child(1).type.name).toBe("documentImage");

      // Bajar imagen después del párrafo inferior
      expect(moveBlockNodeStep(editor, imgPos, "down")).toBe(true);
      expect(editor.state.doc.child(2).type.name).toBe("documentImage");

      editor.destroy();
    });
  });

  // ==========================================================================
  // 2. COLUMNAS EDITORIALES (TOUCH SIN HOVER E INTERCAMBIO / REORGANIZACIÓN)
  // ==========================================================================
  describe("Alcance D — Columnas editoriales táctiles e intercambio de contenido", () => {
    it("swapEditorialColumns intercambia izquierda↔derecha en 2 cols (TextImage ↔ ImageText) y preserva round-trip", () => {
      const editor = new Editor({
        extensions: [
          Document,
          Paragraph,
          Text,
          TestHistoryExtension,
          DocumentImageExtension,
          EditorialColumnsExtension,
          EditorialColumnExtension,
        ],
        content:
          '<div data-node="editorialColumns" data-columns="2" data-ratio="60-40" data-gap="medium">' +
          '<div data-node="editorialColumn"><p>Texto principal</p></div>' +
          '<div data-node="editorialColumn"><figure class="doc-image" data-node="documentImage" data-asset-id="asset-col"><img src="https://cdn.example.com/col.jpg" alt="Col" /></figure></div>' +
          "</div>",
      });

      // Inicialmente: texto izquierda + imagen derecha => TextImage
      const beforePayload = documentEditorToNewsPayload({
        json: {
          schemaVersion: 1,
          schemaType: "gestion360/document",
          createdAt: "2026-12-02T00:00:00.000Z",
          updatedAt: "2026-12-02T00:00:00.000Z",
          doc: editor.getJSON() as DocumentJSON["doc"],
        },
        html: editor.getHTML(),
      });
      expect(beforePayload.structuredContent.content[0].type).toBe("TextImage");

      // Intercambiar columnas (0 <-> 1)
      editor.commands.setTextSelection(3);
      expect(editor.commands.swapEditorialColumns(0, 1)).toBe(true);

      // Ahora: imagen izquierda + texto derecha => ImageText
      const afterPayload = documentEditorToNewsPayload({
        json: {
          schemaVersion: 1,
          schemaType: "gestion360/document",
          createdAt: "2026-12-02T00:00:00.000Z",
          updatedAt: "2026-12-02T00:00:00.000Z",
          doc: editor.getJSON() as DocumentJSON["doc"],
        },
        html: editor.getHTML(),
      });
      expect(afterPayload.structuredContent.content[0].type).toBe("ImageText");
      expect(afterPayload.structuredContent.content[0].props).toMatchObject({
        assetId: "asset-col",
        layout: "60-40",
      });

      // Undo restaura el orden original
      expect(undo(editor.state, editor.view.dispatch)).toBe(true);
      expect(editor.state.doc.child(0).child(0).child(0).type.name).toBe("paragraph");

      editor.destroy();
    });

    it("moveEditorialColumn reorganiza columnas en 3 columnas sin perder contenido", () => {
      const editor = new Editor({
        extensions: [
          Document,
          Paragraph,
          Text,
          EditorialColumnsExtension,
          EditorialColumnExtension,
        ],
        content:
          '<div data-node="editorialColumns" data-columns="3" data-ratio="33-33-33" data-gap="medium">' +
          '<div data-node="editorialColumn"><p>Uno</p></div>' +
          '<div data-node="editorialColumn"><p>Dos</p></div>' +
          '<div data-node="editorialColumn"><p>Tres</p></div>' +
          "</div>",
      });

      editor.commands.setTextSelection(3);
      expect(editor.commands.moveEditorialColumn(0, "right")).toBe(true);

      const cols = editor.state.doc.child(0);
      expect(cols.child(0).textContent).toBe("Dos");
      expect(cols.child(1).textContent).toBe("Uno");
      expect(cols.child(2).textContent).toBe("Tres");

      editor.destroy();
    });

    it("EditorialColumnsView muestra la toolbar al enfocar texto dentro de una columna SIN hover", () => {
      const listeners: Record<string, Array<() => void>> = {};
      const swapEditorialColumns = jest.fn();

      const mockEditor = {
        isEditable: true,
        isDestroyed: false,
        state: {
          selection: { from: 5, to: 5 },
          doc: {
            content: { size: 30 },
            resolve: () => ({ parent: { childCount: 2 }, depth: 0, index: () => 0 }),
          },
        },
        on: (ev: string, fn: () => void) => {
          listeners[ev] = listeners[ev] || [];
          listeners[ev].push(fn);
        },
        off: jest.fn(),
        commands: {
          swapEditorialColumns,
          moveEditorialColumn: jest.fn(),
          updateEditorialColumns: jest.fn(),
          unsetEditorialColumns: jest.fn(),
        },
      };

      const props = {
        node: {
          nodeSize: 20,
          childCount: 2,
          child: () => ({ nodeSize: 9 }),
          descendants: jest.fn(),
          attrs: { columns: 2, ratio: "50-50", gap: "medium" },
        },
        updateAttributes: jest.fn(),
        editor: mockEditor,
        selected: false, // En TipTap, selected=false cuando el cursor está en un párrafo hijo
        getPos: () => 0,
      } as unknown as ReactNodeViewProps;

      render(<EditorialColumnsView {...props} />);

      // Disparar selectionUpdate (el usuario tocó dentro de la columna en móvil/tablet sin hover)
      act(() => {
        (listeners.selectionUpdate || []).forEach((fn) => fn());
      });

      expect(screen.getByTestId("editorial-columns-toolbar")).toBeInTheDocument();
      fireEvent.click(screen.getByTestId("columns-btn-swap"));
      expect(swapEditorialColumns).toHaveBeenCalledWith(0, 1, 0);
    });
  });

  // ==========================================================================
  // 3. GALERÍAS EDITORIALES (SELECCIÓN INDIVIDUAL TÁCTIL SIN HOVER)
  // ==========================================================================
  describe("Alcance E — Selección individual y controles táctiles en galerías", () => {
    it("tocar una imagen selecciona esa imagen individual sin reordenar y muestra sus controles sin depender de hover", () => {
      const updateAttributes = jest.fn();
      const props = {
        node: {
          attrs: {
            galleryId: "gal-53",
            layout: "grid",
            columns: 2,
            gap: "medium",
            images: [
              { id: "img-1", src: "https://cdn.example.com/1.jpg", alt: "Primera" },
              { id: "img-2", src: "https://cdn.example.com/2.jpg", alt: "Segunda" },
            ],
          },
        },
        updateAttributes,
        deleteNode: jest.fn(),
        selected: false,
        getPos: () => 0,
        editor: {
          isEditable: true,
          isDestroyed: false,
          state: {
            doc: {
              content: { size: 10 },
              descendants: jest.fn(),
              nodeAt: () => null,
            },
            schema: { nodes: { editorialGallery: { name: "editorialGallery" } } },
            selection: {},
          },
          commands: {},
          storage: { documentImage: {} },
        },
      } as unknown as ReactNodeViewProps;

      render(<EditorialGalleryView {...props} />);

      const items = screen.getAllByTestId("editorial-gallery-item");
      expect(items).toHaveLength(2);
      expect(items[0]).not.toHaveAttribute("data-selected", "true");

      // Primer toque sobre la primera imagen: solo selecciona, NO reordena ni modifica atributos
      const firstSurface = items[0].querySelector("img")?.parentElement as HTMLElement;
      fireEvent.click(firstSurface);

      expect(items[0]).toHaveAttribute("data-selected", "true");
      expect(items[1]).not.toHaveAttribute("data-selected", "true");
      expect(updateAttributes).not.toHaveBeenCalled();

      // Los controles de la imagen seleccionada son 100% visibles (opacity-100, sin sm:opacity-0)
      const controls0 = screen.getByTestId("gallery-item-controls-0");
      expect(controls0.className).toContain("opacity-100");
      expect(controls0.className).not.toContain("sm:opacity-0");

      // Botón explícito para cerrar selección de imagen individual
      fireEvent.click(screen.getByTestId("gallery-item-deselect-0"));
      expect(items[0]).not.toHaveAttribute("data-selected", "true");
    });
  });

  // ==========================================================================
  // 4. TOPRIBBON Y BUBBLE TOOLBAR (ADAPTABILIDAD MÓVIL Y VISUAL VIEWPORT)
  // ==========================================================================
  describe("Alcance C y F — TopRibbon adaptable y BubbleToolbar con visualViewport", () => {
    it("DocumentTopRibbon evita desbordamiento en tablet y ofrece toggle compacto en móvil", () => {
      const editor = new Editor({
        extensions: createDocumentExtensions({ features: TEST_DOCUMENT_FEATURES }),
        content: "<p>Contenido de prueba</p>",
      });

      render(<DocumentTopRibbon editor={editor} features={TEST_DOCUMENT_FEATURES} />);

      const toolbar = screen.getByRole("toolbar", { name: /Herramientas del documento/i });
      expect(toolbar.className).toContain("flex-wrap");
      expect(toolbar.className).not.toContain("sm:flex-nowrap");

      const moreToggle = screen.getByTestId("ribbon-mobile-more-toggle");
      expect(moreToggle).toHaveAttribute("aria-expanded", "false");
      fireEvent.click(moreToggle);
      expect(moreToggle).toHaveAttribute("aria-expanded", "true");

      editor.destroy();
    });

    it("DocumentBubbleToolbar registra y limpia listeners de visualViewport al desmontar", () => {
      const addEventListener = jest.fn();
      const removeEventListener = jest.fn();
      const originalVV = window.visualViewport;

      Object.defineProperty(window, "visualViewport", {
        configurable: true,
        value: {
          width: 390,
          height: 420,
          offsetTop: 0,
          offsetLeft: 0,
          addEventListener,
          removeEventListener,
        },
      });

      const editor = new Editor({
        extensions: createDocumentExtensions({ features: TEST_DOCUMENT_FEATURES }),
        content: "<p>Texto seleccionable</p>",
      });

      const { unmount } = render(
        <DocumentBubbleToolbar
          editor={editor}
          features={TEST_DOCUMENT_FEATURES}
          forceVisible
        />,
      );

      expect(addEventListener).toHaveBeenCalledWith("resize", expect.any(Function));
      expect(addEventListener).toHaveBeenCalledWith("scroll", expect.any(Function));

      unmount();

      expect(removeEventListener).toHaveBeenCalledWith("resize", expect.any(Function));
      expect(removeEventListener).toHaveBeenCalledWith("scroll", expect.any(Function));

      Object.defineProperty(window, "visualViewport", {
        configurable: true,
        value: originalVV,
      });
      editor.destroy();
    });
  });
});
