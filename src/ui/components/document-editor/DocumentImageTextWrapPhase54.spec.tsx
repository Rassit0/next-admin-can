/**
 * @jest-environment jsdom
 */
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { Editor } from "@tiptap/core";
import { Document } from "@tiptap/extension-document";
import { Paragraph } from "@tiptap/extension-paragraph";
import { Text } from "@tiptap/extension-text";
import type { ReactNodeViewProps } from "@tiptap/react";
import { DocumentImageView } from "./DocumentImageView";
import { DocumentImageExtension } from "./extensions/document-image";
import {
  normalizeDocumentSource,
  DocumentRenderer,
  serializeImagePresentationToVerticalAlignment,
  parseImagePresentationFromVerticalAlignment,
  sanitizeDocumentHtml,
  type DocumentImageLayout,
  type DocumentImageTextWrap,
  type DocumentJSON,
} from "./index";
import { ImageBlock } from "@/modules/cms/news/components/puck/shared-blocks";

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

function buildImageProps(
  layout: DocumentImageLayout = "block-center",
  textWrap: DocumentImageTextWrap = "wrap",
  extra: Record<string, unknown> = {},
) {
  const updateAttributes = jest.fn();
  const props = {
    node: {
      nodeSize: 1,
      attrs: {
        src: "https://cdn.can.org/editorial.jpg",
        assetId: "asset-54",
        alt: "Fotografía editorial",
        caption: "Pie de foto",
        layout,
        textWrap,
        width: "50%",
        height: null,
        radius: "16px",
        fit: "cover",
        positionX: 50,
        positionY: 50,
        frameRatio: "auto",
        uploadId: null,
        ...extra,
      },
    },
    updateAttributes,
    deleteNode: jest.fn(),
    selected: true,
    getPos: () => 0,
    editor: {
      isEditable: true,
      isDestroyed: false,
      commands: { setNodeSelection: jest.fn(), blur: jest.fn() },
      storage: { documentImage: {} },
    },
  } as unknown as ReactNodeViewProps;

  return { props, updateAttributes };
}

describe("Fase 5.4 — Control Independiente de Ajuste del Texto alrededor de Imágenes", () => {
  describe("A. Independencia entre alineación y ajuste del texto en DocumentImageView", () => {
    it("cambiar la alineación NO modifica textWrap y cambiar textWrap NO modifica la alineación", () => {
      const { props, updateAttributes } = buildImageProps("float-left", "below");
      render(<DocumentImageView {...props} />);

      const wrapAroundBtn = screen.getByTestId("image-btn-wrap-around");
      const wrapBelowBtn = screen.getByTestId("image-btn-wrap-below");

      expect(wrapBelowBtn).toHaveAttribute("aria-pressed", "true");
      expect(wrapAroundBtn).toHaveAttribute("aria-pressed", "false");

      // Cambiar alineación a derecha -> solo actualiza layout
      fireEvent.click(screen.getByTestId("image-btn-float-right"));
      expect(updateAttributes).toHaveBeenLastCalledWith({ layout: "float-right" });

      // Cambiar ajuste a Rodear -> solo actualiza textWrap
      fireEvent.click(wrapAroundBtn);
      expect(updateAttributes).toHaveBeenLastCalledWith({ textWrap: "wrap" });

      // Cambiar ajuste a Debajo -> solo actualiza textWrap
      fireEvent.click(wrapBelowBtn);
      expect(updateAttributes).toHaveBeenLastCalledWith({ textWrap: "below" });
    });

    it("oculta los botones 'Rodear' y 'Debajo' cuando la imagen está centrada o en ancho completo, y los muestra en alineación izquierda o derecha", () => {
      const { props: centerProps } = buildImageProps("block-center", "below");
      const { rerender } = render(<DocumentImageView {...centerProps} />);
      expect(screen.queryByTestId("image-btn-wrap-around")).not.toBeInTheDocument();
      expect(screen.queryByTestId("image-btn-wrap-below")).not.toBeInTheDocument();

      const { props: fullProps } = buildImageProps("full-width", "wrap");
      rerender(<DocumentImageView {...fullProps} />);
      expect(screen.queryByTestId("image-btn-wrap-around")).not.toBeInTheDocument();
      expect(screen.queryByTestId("image-btn-wrap-below")).not.toBeInTheDocument();

      const { props: leftProps } = buildImageProps("float-left", "below");
      rerender(<DocumentImageView {...leftProps} />);
      expect(screen.getByTestId("image-btn-wrap-around")).toBeInTheDocument();
      expect(screen.getByTestId("image-btn-wrap-below")).toHaveAttribute("aria-pressed", "true");

      const { props: rightProps } = buildImageProps("float-right", "wrap");
      rerender(<DocumentImageView {...rightProps} />);
      expect(screen.getByTestId("image-btn-wrap-around")).toHaveAttribute("aria-pressed", "true");
      expect(screen.getByTestId("image-btn-wrap-below")).toBeInTheDocument();
    });

    it.each<
      [DocumentImageLayout, DocumentImageTextWrap, { hasFloat: boolean; alignClass: string }]
    >([
      ["float-left", "wrap", { hasFloat: true, alignClass: "float-left" }],
      ["float-left", "below", { hasFloat: false, alignClass: "ml-0 mr-auto" }],
      ["block-center", "wrap", { hasFloat: false, alignClass: "mx-auto" }],
      ["block-center", "below", { hasFloat: false, alignClass: "mx-auto" }],
      ["float-right", "wrap", { hasFloat: true, alignClass: "float-right" }],
      ["float-right", "below", { hasFloat: false, alignClass: "ml-auto mr-0" }],
    ])(
      "renderiza en el editor la combinación layout=%s + textWrap=%s con comportamiento visual correcto",
      (layout, textWrap, expected) => {
        const { props } = buildImageProps(layout, textWrap);
        const { container } = render(<DocumentImageView {...props} />);
        const figure = container.querySelector('figure[data-node="documentImage"]') as HTMLElement;

        expect(figure).not.toBeNull();
        expect(figure).toHaveAttribute("data-layout", layout);
        expect(figure).toHaveAttribute("data-text-wrap", textWrap);
        expect(figure.className).toContain(expected.alignClass);

        if (expected.hasFloat) {
          expect(figure.className).not.toContain("doc-image--wrap-below");
          expect(figure.className).not.toContain("float-none");
        } else {
          expect(figure.className).toContain("clear-both");
          if (textWrap === "below") {
            expect(figure.className).toContain("doc-image--wrap-below");
          }
        }
      },
    );
  });

  describe("B. Renderizado consistente de las 6 combinaciones en DocumentRenderer y ImageBlock", () => {
    it.each<
      [DocumentImageLayout, DocumentImageTextWrap, { expectFloat: boolean; expectMargin: string }]
    >([
      ["float-left", "wrap", { expectFloat: true, expectMargin: "sm:float-left" }],
      ["float-left", "below", { expectFloat: false, expectMargin: "ml-0 mr-auto" }],
      ["block-center", "wrap", { expectFloat: false, expectMargin: "mx-auto" }],
      ["block-center", "below", { expectFloat: false, expectMargin: "mx-auto" }],
      ["float-right", "wrap", { expectFloat: true, expectMargin: "sm:float-right" }],
      ["float-right", "below", { expectFloat: false, expectMargin: "ml-auto mr-0" }],
    ])(
      "DocumentRenderer renderiza fielmente layout=%s + textWrap=%s",
      (layout, textWrap, expected) => {
        const doc: DocumentJSON = {
          schemaVersion: 1,
          schemaType: "gestion360/document",
          createdAt: "2026-12-02T00:00:00.000Z",
          updatedAt: "2026-12-02T00:00:00.000Z",
          doc: {
            type: "doc",
            content: [
              {
                type: "documentImage",
                attrs: {
                  src: "https://cdn.can.org/combo.jpg",
                  assetId: "asset-combo",
                  alt: "Combo",
                  layout,
                  textWrap,
                  width: "50%",
                },
              },
              {
                type: "paragraph",
                content: [{ type: "text", text: "Texto siguiente al bloque de imagen." }],
              },
            ],
          },
        };

        const tree = normalizeDocumentSource(doc);
        const { container } = render(<DocumentRenderer tree={tree} />);
        const figure = container.querySelector('figure[data-node="documentImage"]') as HTMLElement;

        expect(figure).toHaveAttribute("data-layout", layout);
        expect(figure).toHaveAttribute("data-text-wrap", textWrap);
        expect(figure.className).toContain(expected.expectMargin);

        if (expected.expectFloat) {
          expect(figure.className).not.toContain("doc-image--wrap-below");
        } else {
          expect(figure.className).toContain("clear-both");
          if (textWrap === "below") {
            expect(figure.className).toContain("doc-image--wrap-below");
          }
        }
      },
    );

    it("ImageBlock (Puck fallback) respeta wrap:below en verticalAlignment sin flotar", () => {
      const { container } = render(
        <ImageBlock
          url="https://cdn.can.org/puck-below.jpg"
          alt="Puck below"
          alignment="flex-start"
          verticalAlignment="wrap:below"
          size="50%"
        />,
      );
      const figure = container.querySelector('figure[data-node="documentImage"]') as HTMLElement;
      expect(figure).toHaveAttribute("data-layout", "float-left");
      expect(figure).toHaveAttribute("data-text-wrap", "below");
      expect(figure.className).toContain("doc-image--wrap-below");
      expect(figure.className).toContain("clear-both");
      expect(figure.className).toContain("ml-0 mr-auto");
    });

    it("regresión Fase 5.4.1: block-center con width='50%' no duplica el 50% en <img> ni <figcaption> en DocumentRenderer ni ImageBlock", () => {
      const doc: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        createdAt: "2026-12-02T00:00:00.000Z",
        updatedAt: "2026-12-02T00:00:00.000Z",
        doc: {
          type: "doc",
          content: [
            {
              type: "documentImage",
              attrs: {
                src: "https://cdn.can.org/center-50.jpg",
                assetId: "asset-c50",
                alt: "Centrada 50%",
                caption: "Pie de foto centrado",
                layout: "block-center",
                textWrap: "wrap",
                width: "50%",
              },
            },
          ],
        },
      };

      const tree = normalizeDocumentSource(doc);
      const { container } = render(<DocumentRenderer tree={tree} />);
      const figure = container.querySelector('figure[data-node="documentImage"]') as HTMLElement;
      const img = figure.querySelector("img") as HTMLImageElement;
      const caption = figure.querySelector("figcaption") as HTMLElement;

      expect(figure.style.width).toBe("50%");
      expect(img.className).toContain("w-full");
      expect(img.style.width).toBe("");
      expect(caption.style.width).toBe("");

      const { container: puckContainer } = render(
        <ImageBlock
          url="https://cdn.can.org/center-50.jpg"
          alt="Centrada Puck 50%"
          caption="Pie Puck centrado"
          alignment="center"
          size="50%"
        />,
      );
      const puckFigure = puckContainer.querySelector('figure[data-node="documentImage"]') as HTMLElement;
      const puckImg = puckFigure.querySelector("img") as HTMLImageElement;
      const puckCaption = puckFigure.querySelector("figcaption") as HTMLElement;

      expect(puckFigure.style.width).toBe("50%");
      expect(puckImg.className).toContain("w-full");
      expect(puckImg.style.width).toBe("");
      expect(puckCaption.style.width).toBe("");
    });
  });

  describe("C. Extensión TipTap, Sanitizador, Serialización y Compatibilidad Histórica", () => {
    it("DocumentImageExtension parsea y renderiza data-text-wrap manteniendo independencia con layout y default histórico 'wrap'", () => {
      const editor = new Editor({
        extensions: [Document, Paragraph, Text, DocumentImageExtension],
        content: [
          '<figure class="doc-image doc-image--float-left doc-image--wrap-below" data-node="documentImage" data-layout="float-left" data-text-wrap="below" data-asset-id="a-1" data-width="50%"><img src="https://cdn.can.org/1.jpg" alt="Uno" /></figure>',
          '<figure class="doc-image doc-image--float-right" data-node="documentImage" data-layout="float-right" data-asset-id="a-2" data-width="40%"><img src="https://cdn.can.org/2.jpg" alt="Dos histórico" /></figure>',
        ].join(""),
      });

      const json = editor.getJSON();
      expect(json.content?.[0]?.attrs).toMatchObject({
        layout: "float-left",
        textWrap: "below",
      });
      // Imagen histórica sin data-text-wrap => default "wrap"
      expect(json.content?.[1]?.attrs).toMatchObject({
        layout: "float-right",
        textWrap: "wrap",
      });

      const html = editor.getHTML();
      expect(html).toContain('data-text-wrap="below"');
      expect(html).toContain("doc-image--wrap-below");

      // Actualizar textWrap mediante updateDocumentImage sin tocar layout
      editor.commands.setNodeSelection(0);
      editor.commands.updateDocumentImage({ textWrap: "wrap" });
      expect(editor.getJSON().content?.[0]?.attrs).toMatchObject({
        layout: "float-left",
        textWrap: "wrap",
      });

      editor.destroy();
    });

    it("serializa y restaura wrap:below en verticalAlignment combinable con full-width y encuadre sin alterar payloads históricos", () => {
      // Histórico default => undefined (0 cambios en noticias existentes)
      expect(
        serializeImagePresentationToVerticalAlignment({
          isFullWidth: false,
          textWrap: "wrap",
        }),
      ).toBeUndefined();

      // Solo below
      const onlyBelow = serializeImagePresentationToVerticalAlignment({
        isFullWidth: false,
        textWrap: "below",
      });
      expect(onlyBelow).toBe("wrap:below");
      expect(parseImagePresentationFromVerticalAlignment(onlyBelow)).toMatchObject({
        isFullWidth: false,
        textWrap: "below",
        hasCustomPresentation: false,
      });

      // Combinado con encuadre focal y proporción 16/9
      const combined = serializeImagePresentationToVerticalAlignment({
        isFullWidth: false,
        textWrap: "below",
        fit: "cover",
        positionX: 30,
        positionY: 70,
        frameRatio: "16/9",
      });
      expect(combined).toBe("wrap:below|frame:cover:30:70:16/9");
      expect(parseImagePresentationFromVerticalAlignment(combined)).toMatchObject({
        isFullWidth: false,
        textWrap: "below",
        fit: "cover",
        positionX: 30,
        positionY: 70,
        frameRatio: "16/9",
        hasCustomPresentation: true,
      });

      // Valor histórico Puck v1 sin token wrap => default "wrap"
      expect(parseImagePresentationFromVerticalAlignment("center").textWrap).toBe("wrap");
      expect(parseImagePresentationFromVerticalAlignment(undefined).textWrap).toBe("wrap");
    });

    it("sanitizeDocumentHtml preserva data-text-wrap mientras neutraliza vectores XSS", () => {
      const dirtyHtml =
        '<figure class="doc-image doc-image--float-left doc-image--wrap-below" data-node="documentImage" data-layout="float-left" data-text-wrap="below" onclick="alert(1)"><img src="https://cdn.can.org/safe.jpg" alt="Segura" onerror="alert(2)" /><script>alert(3)</script></figure>';
      const clean = sanitizeDocumentHtml(dirtyHtml);
      expect(clean).toContain('data-text-wrap="below"');
      expect(clean).not.toContain("onclick");
      expect(clean).not.toContain("onerror");
      expect(clean).not.toContain("<script>");
    });

    it("DocumentImageView y DocumentImageExtension impiden que ProseMirror intercepte clics sobre los hijos internos de 'Debajo' y 'Rodear'", () => {
      const { props, updateAttributes } = buildImageProps("float-left", "wrap");
      render(<DocumentImageView {...props} />);

      const toolbar = screen.getByTestId("document-image-toolbar");
      expect(toolbar).toHaveAttribute("draggable", "false");

      const wrapBelowBtn = screen.getByTestId("image-btn-wrap-below");
      const belowLabel = wrapBelowBtn.querySelector("span") as HTMLElement;
      const belowIcon = wrapBelowBtn.querySelector("svg") as SVGSVGElement;

      expect(belowLabel.className).toContain("pointer-events-none");
      expect(belowIcon.getAttribute("class")).toContain("pointer-events-none");

      // Simular mousedown + click directamente sobre el texto interno "Debajo"
      fireEvent.mouseDown(belowLabel);
      fireEvent.click(belowLabel);
      expect(updateAttributes).toHaveBeenLastCalledWith({ textWrap: "below" });

      // Verificar stopEvent configurado en DocumentImageExtension.addNodeView
      const editor = new Editor({
        extensions: [Document, Paragraph, Text, DocumentImageExtension],
        content:
          '<figure class="doc-image doc-image--float-left" data-node="documentImage" data-layout="float-left"><img src="https://cdn.can.org/1.jpg" alt="Uno" /></figure>',
      });

      const nodeViewFn = DocumentImageExtension.config.addNodeView?.call({
        name: "documentImage",
        options: DocumentImageExtension.options,
        storage: {},
        editor,
        type: editor.schema.nodes.documentImage,
        parent: null,
      } as never);

      expect(typeof nodeViewFn).toBe("function");

      // Comprobar que el listener real de stopEvent detiene mousedown sobre <span> o <svg> dentro del botón "Debajo"
      const fakeEditorWithContent = Object.assign(Object.create(Object.getPrototypeOf(editor)), editor, {
        contentComponent: { setRenderer: jest.fn(), removeRenderer: jest.fn() },
      });
      const nodeView = nodeViewFn?.({
        node: editor.state.doc.firstChild!,
        view: editor.view,
        getPos: () => 0,
        decorations: [],
        innerDecorations: {} as never,
        editor: fakeEditorWithContent,
        extension: DocumentImageExtension,
        HTMLAttributes: {},
      } as never) as { stopEvent?: (ev: Event) => boolean; destroy?: () => void } | undefined;

      if (nodeView?.stopEvent) {
        const spanMouseDown = new MouseEvent("mousedown", { bubbles: true });
        Object.defineProperty(spanMouseDown, "target", { value: belowLabel });
        expect(nodeView.stopEvent(spanMouseDown)).toBe(true);

        const svgMouseDown = new MouseEvent("mousedown", { bubbles: true });
        Object.defineProperty(svgMouseDown, "target", { value: belowIcon });
        expect(nodeView.stopEvent(svgMouseDown)).toBe(true);

        const imgEl = screen.getByTestId("document-image-element");
        const imgMouseDown = new MouseEvent("mousedown", { bubbles: true });
        Object.defineProperty(imgMouseDown, "target", { value: imgEl });
        expect(nodeView.stopEvent(imgMouseDown)).toBe(false);
      }

      nodeView?.destroy?.();
      editor.destroy();
    });
  });
});
