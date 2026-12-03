/**
 * @jest-environment jsdom
 */
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { Editor } from "@tiptap/core";
import { Document } from "@tiptap/extension-document";
import { Paragraph } from "@tiptap/extension-paragraph";
import { Text } from "@tiptap/extension-text";
import type { ReactNodeViewProps } from "@tiptap/react";
import { DocumentImageView } from "./DocumentImageView";
import { EditorialBlockquoteView } from "./views/EditorialBlockquoteView";
import { EditorialBlockquoteExtension } from "./extensions/editorial-blockquote";
import { DocumentImageExtension } from "./extensions/document-image";
import {
  normalizeDocumentSource,
  DocumentRenderer,
  parseImagePresentationFromVerticalAlignment,
  serializeImagePresentationToVerticalAlignment,
  type DocumentJSON,
} from "./index";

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

function buildImageNodeViewProps(
  attrsOverrides: Record<string, unknown> = {},
  storageOverrides: Record<string, unknown> = {},
  selected = true,
) {
  const updateAttributes = jest.fn();
  const deleteNode = jest.fn();

  const props = {
    node: {
      attrs: {
        src: "https://cdn.example.com/original.jpg",
        assetId: "asset-orig",
        alt: "Foto original",
        caption: "Pie de foto original",
        layout: "block-center",
        width: "75%",
        height: null,
        radius: "16px",
        fit: "cover",
        positionX: 50,
        positionY: 50,
        frameRatio: "auto",
        uploadId: null,
        uploadStatus: "ready",
        uploadProgress: 100,
        uploadError: null,
        ...attrsOverrides,
      },
    },
    updateAttributes,
    deleteNode,
    selected,
    getPos: () => 0,
    editor: {
      isEditable: true,
      storage: {
        documentImage: {
          uploadAssetFile: undefined,
          cancelUpload: jest.fn(),
          retryUpload: jest.fn(),
          ...storageOverrides,
        },
      },
    },
  } as unknown as ReactNodeViewProps;

  return { props, updateAttributes, deleteNode };
}

function buildBlockquoteNodeViewProps(
  author: string | null = null,
  selected = true,
  isEditable = true,
) {
  const updateAttributes = jest.fn();

  const props = {
    node: {
      attrs: {
        author,
      },
    },
    updateAttributes,
    selected,
    editor: {
      isEditable,
    },
  } as unknown as ReactNodeViewProps;

  return { props, updateAttributes };
}

describe("Fase 5.2 — Imágenes Individuales y Citas Editoriales", () => {
  const originalCreateObjectURL = window.URL.createObjectURL;
  const originalRevokeObjectURL = window.URL.revokeObjectURL;

  beforeEach(() => {
    window.URL.createObjectURL = jest.fn(() => "blob:mock-preview-url");
    window.URL.revokeObjectURL = jest.fn();
  });

  afterEach(() => {
    window.URL.createObjectURL = originalCreateObjectURL;
    window.URL.revokeObjectURL = originalRevokeObjectURL;
    jest.restoreAllMocks();
  });

  // ==========================================================================
  // 5.2.1 REEMPLAZO DE IMÁGENES INDIVIDUALES
  // ==========================================================================
  describe("5.2.1 Reemplazo directo de imágenes individuales", () => {
    it("reemplaza una imagen reutilizando uploadAssetFile y conserva layout, width, radius, alt, caption y encuadre", async () => {
      const uploadAssetFile = jest.fn(async (_file, opts) => {
        opts?.onProgress?.(60);
        return {
          assetId: "asset-new-99",
          src: "https://cdn.example.com/reemplazo.jpg",
        };
      });

      const { props, updateAttributes } = buildImageNodeViewProps(
        {
          layout: "float-right",
          width: "50%",
          radius: "24px",
          alt: "Jugadores entrenando",
          caption: "Entrenamiento matutino",
          fit: "cover",
          positionX: 30,
          positionY: 20,
          frameRatio: "16/9",
        },
        { uploadAssetFile },
      );

      render(<DocumentImageView {...props} />);

      expect(screen.getByTestId("image-btn-replace")).toBeInTheDocument();

      const input = screen.getByTestId("image-replace-input") as HTMLInputElement;
      const newFile = new File(["image-bytes"], "nueva.jpg", { type: "image/jpeg" });

      fireEvent.change(input, { target: { files: [newFile] } });

      await waitFor(() => {
        expect(uploadAssetFile).toHaveBeenCalledTimes(1);
        expect(updateAttributes).toHaveBeenCalled();
      });

      const calledPayload = updateAttributes.mock.calls[0][0];
      expect(calledPayload).toMatchObject({
        src: "https://cdn.example.com/reemplazo.jpg",
        assetId: "asset-new-99",
        fit: "cover",
        positionX: 30,
        positionY: 20,
      });
      // No sobrescribe ni borra atributos previos preservados por merge de TipTap
      expect(calledPayload.layout).toBeUndefined();
      expect(calledPayload.width).toBeUndefined();
      expect(calledPayload.radius).toBeUndefined();
      expect(calledPayload.alt).toBeUndefined();
      expect(calledPayload.caption).toBeUndefined();
      expect(calledPayload.frameRatio).toBeUndefined();
      expect(window.URL.revokeObjectURL).toHaveBeenCalledWith("blob:mock-preview-url");
    });

    it("mantiene intacta la imagen anterior si falla el reemplazo y permite reintentar o descartar", async () => {
      let attempt = 0;
      const uploadAssetFile = jest.fn(async () => {
        attempt += 1;
        if (attempt === 1) {
          throw new Error("Fallo de red al subir");
        }
        return {
          assetId: "asset-retry-ok",
          src: "https://cdn.example.com/retry-ok.jpg",
        };
      });

      const { props, updateAttributes } = buildImageNodeViewProps({}, { uploadAssetFile });

      render(<DocumentImageView {...props} />);

      const input = screen.getByTestId("image-replace-input") as HTMLInputElement;
      const file = new File(["img"], "fallo.jpg", { type: "image/jpeg" });

      fireEvent.change(input, { target: { files: [file] } });

      await waitFor(() => {
        expect(screen.getByTestId("image-replace-error")).toBeInTheDocument();
      });

      // Imagen original sigue visible y updateAttributes NO fue llamado
      expect(updateAttributes).not.toHaveBeenCalled();
      expect(screen.getByTestId("document-image-element")).toHaveAttribute(
        "src",
        "https://cdn.example.com/original.jpg",
      );
      expect(screen.getByText(/Fallo de red al subir/i)).toBeInTheDocument();

      // Reintentar con éxito
      fireEvent.click(screen.getByTestId("image-replace-retry-btn"));

      await waitFor(() => {
        expect(updateAttributes).toHaveBeenCalledWith(
          expect.objectContaining({
            src: "https://cdn.example.com/retry-ok.jpg",
            assetId: "asset-retry-ok",
          }),
        );
      });
    });

    it("permite cancelar un reemplazo en curso sin perder la imagen anterior y libera el objectURL", async () => {
      let capturedSignal: AbortSignal | undefined;
      const uploadAssetFile = jest.fn(
        (_file: File, options?: { signal?: AbortSignal }) =>
          new Promise<{ assetId: string; src: string }>((_resolve, reject) => {
            capturedSignal = options?.signal;
            options?.signal?.addEventListener("abort", () => {
              const err = new Error("Aborted");
              err.name = "AbortError";
              reject(err);
            });
          }),
      );

      const { props, updateAttributes } = buildImageNodeViewProps({}, { uploadAssetFile });

      render(<DocumentImageView {...props} />);

      const input = screen.getByTestId("image-replace-input") as HTMLInputElement;
      const file = new File(["img"], "lenta.jpg", { type: "image/jpeg" });
      fireEvent.change(input, { target: { files: [file] } });

      await waitFor(() => {
        expect(screen.getByTestId("image-replace-uploading")).toBeInTheDocument();
      });

      fireEvent.click(screen.getByTestId("image-replace-cancel-btn"));

      await waitFor(() => {
        expect(screen.queryByTestId("image-replace-uploading")).not.toBeInTheDocument();
      });

      expect(capturedSignal?.aborted).toBe(true);
      expect(updateAttributes).not.toHaveBeenCalled();
      expect(window.URL.revokeObjectURL).toHaveBeenCalledWith("blob:mock-preview-url");
      expect(screen.getByTestId("document-image-element")).toHaveAttribute(
        "src",
        "https://cdn.example.com/original.jpg",
      );
    });
  });

  // ==========================================================================
  // 5.2.2 ENCUADRE Y 5.2.3 RADIO DE BORDE EN IMÁGENES INDIVIDUALES
  // ==========================================================================
  describe("5.2.2 y 5.2.3 Encuadre, punto focal y presets de radio de borde", () => {
    it("permite seleccionar presets de radio de borde (0px, 8px, 16px, 24px)", () => {
      const { props, updateAttributes } = buildImageNodeViewProps({ radius: null });

      render(<DocumentImageView {...props} />);
      fireEvent.click(screen.getByTestId("image-btn-framing"));

      expect(screen.getByTestId("image-framing-popover")).toBeInTheDocument();

      fireEvent.click(screen.getByTestId("image-radius-0px"));
      expect(updateAttributes).toHaveBeenLastCalledWith({ radius: "0px" });

      fireEvent.click(screen.getByTestId("image-radius-8px"));
      expect(updateAttributes).toHaveBeenLastCalledWith({ radius: "8px" });

      fireEvent.click(screen.getByTestId("image-radius-16px"));
      expect(updateAttributes).toHaveBeenLastCalledWith({ radius: "16px" });

      fireEvent.click(screen.getByTestId("image-radius-24px"));
      expect(updateAttributes).toHaveBeenLastCalledWith({ radius: "24px" });
    });

    it("permite cambiar proporción de marco, alternar cover/contain, usar presets y sliders focales y restablecer", () => {
      const { props, updateAttributes } = buildImageNodeViewProps({
        frameRatio: "16/9",
        fit: "cover",
        positionX: 50,
        positionY: 50,
      });

      render(<DocumentImageView {...props} />);
      fireEvent.click(screen.getByTestId("image-btn-framing"));

      // Cambiar proporción a 4:3
      fireEvent.click(screen.getByTestId("image-ratio-4/3"));
      expect(updateAttributes).toHaveBeenLastCalledWith({ frameRatio: "4/3" });

      // Cambiar ajuste a contain
      fireEvent.click(screen.getByTestId("image-fit-contain"));
      expect(updateAttributes).toHaveBeenLastCalledWith({ fit: "contain" });

      // Preset focal "Superior" (50, 0)
      fireEvent.click(screen.getByTestId("image-focal-preset-top"));
      expect(updateAttributes).toHaveBeenLastCalledWith({ positionX: 50, positionY: 0 });

      // Verificar que los sliders permiten arrastre nativo con mouse (sin preventDefault bloqueante)
      const xSlider = screen.getByTestId("image-focal-x-slider");
      const ySlider = screen.getByTestId("image-focal-y-slider");
      const mouseDownX = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
      const mouseDownY = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
      xSlider.dispatchEvent(mouseDownX);
      ySlider.dispatchEvent(mouseDownY);
      expect(mouseDownX.defaultPrevented).toBe(false);
      expect(mouseDownY.defaultPrevented).toBe(false);

      // Sliders X e Y
      fireEvent.change(xSlider, {
        target: { value: "72" },
      });
      expect(updateAttributes).toHaveBeenLastCalledWith({ positionX: 72, positionY: 50 });

      fireEvent.change(ySlider, {
        target: { value: "28" },
      });
      expect(updateAttributes).toHaveBeenLastCalledWith({ positionX: 50, positionY: 28 });

      // Restablecer encuadre
      fireEvent.click(screen.getByTestId("image-framing-reset"));
      expect(updateAttributes).toHaveBeenLastCalledWith({
        fit: "cover",
        positionX: 50,
        positionY: 50,
        frameRatio: "auto",
      });
    });

    it("no colapsa el contenedor al activar una proporción de marco (16/9, 4/3, 1/1, 3/4) incluso sin ancho explícito", () => {
      const { props } = buildImageNodeViewProps({
        width: null,
        frameRatio: "16/9",
        fit: "cover",
      });

      render(<DocumentImageView {...props} />);

      const moveZone = screen.getByTestId("image-move-zone");
      expect(moveZone.className).toContain("block w-full");
      expect(moveZone.className).not.toContain("inline-block");

      const imgEl = screen.getByTestId("document-image-element");
      const frameBox = imgEl.parentElement as HTMLElement;
      expect(frameBox.style.aspectRatio).toBe("16/9");
    });

    it("permite ajustar el punto focal arrastrando con puntero cuando el modo Arrastrar foto está activo", () => {
      const { props, updateAttributes } = buildImageNodeViewProps({
        frameRatio: "16/9",
        fit: "cover",
        positionX: 50,
        positionY: 50,
      });

      render(<DocumentImageView {...props} />);
      fireEvent.click(screen.getByTestId("image-btn-framing"));
      fireEvent.click(screen.getByTestId("image-focal-drag-toggle"));

      expect(screen.getByTestId("image-focal-drag-hint")).toBeInTheDocument();

      const imgEl = screen.getByTestId("document-image-element");
      const frameBox = imgEl.parentElement as HTMLDivElement;
      jest.spyOn(frameBox, "getBoundingClientRect").mockReturnValue({
        width: 200,
        height: 100,
        top: 0,
        left: 0,
        right: 200,
        bottom: 100,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      });

      fireEvent(
        frameBox,
        new MouseEvent("pointerdown", {
          bubbles: true,
          cancelable: true,
          button: 0,
          clientX: 100,
          clientY: 50,
        }),
      );
      fireEvent(
        window,
        new MouseEvent("pointermove", {
          bubbles: true,
          cancelable: true,
          clientX: 140,
          clientY: 30,
        }),
      );
      fireEvent(window, new MouseEvent("pointerup", { bubbles: true }));

      // dx = +40 sobre 200px => +20% => nextX = 50 - 20 = 30
      // dy = -20 sobre 100px => -20% => nextY = 50 - (-20) = 70
      expect(updateAttributes).toHaveBeenCalledWith({
        positionX: 30,
        positionY: 70,
      });
    });

    it("serializa y restaura de forma determinista el encuadre en verticalAlignment manteniendo compatibilidad histórica", () => {
      // Caso 1: Imagen normal sin encuadre => undefined
      expect(
        serializeImagePresentationToVerticalAlignment({
          isFullWidth: false,
          fit: "cover",
          positionX: 50,
          positionY: 50,
          frameRatio: "auto",
        }),
      ).toBeUndefined();

      // Caso 2: Full-width sin encuadre => "stretch" (idéntico a Fase 5.1)
      expect(
        serializeImagePresentationToVerticalAlignment({
          isFullWidth: true,
          fit: "cover",
          positionX: 50,
          positionY: 50,
          frameRatio: "auto",
        }),
      ).toBe("stretch");

      // Caso 3: Full-width + encuadre personalizado
      const encoded = serializeImagePresentationToVerticalAlignment({
        isFullWidth: true,
        fit: "cover",
        positionX: 25,
        positionY: 80,
        frameRatio: "16/9",
      });
      expect(encoded).toBe("stretch|frame:cover:25:80:16/9");

      const parsed = parseImagePresentationFromVerticalAlignment(encoded);
      expect(parsed).toEqual({
        isFullWidth: true,
        textWrap: "wrap",
        baseVerticalAlignment: "stretch",
        fit: "cover",
        positionX: 25,
        positionY: 80,
        frameRatio: "16/9",
        hasCustomPresentation: true,
      });

      // Caso 4: Valor histórico Puck v1 ("flex-start")
      const historical = parseImagePresentationFromVerticalAlignment("flex-start");
      expect(historical.isFullWidth).toBe(false);
      expect(historical.baseVerticalAlignment).toBe("flex-start");
      expect(historical.hasCustomPresentation).toBe(false);
    });
  });

  // ==========================================================================
  // 5.2.5 CITAS EDITORIALES CON AUTOR EDITABLE
  // ==========================================================================
  describe("5.2.5 Edición editorial de citas (Quote.author)", () => {
    it("permite agregar, guardar y limpiar el autor sin afectar el contenido de la cita", () => {
      const { props, updateAttributes } = buildBlockquoteNodeViewProps(null, true, true);

      render(<EditorialBlockquoteView {...props} />);

      // Botón contextual para añadir autor
      fireEvent.click(screen.getByTestId("blockquote-author-add-btn"));
      const input = screen.getByTestId("blockquote-author-input") as HTMLInputElement;
      fireEvent.change(input, { target: { value: "  Elena Morales  " } });
      fireEvent.keyDown(input, { key: "Enter" });

      expect(updateAttributes).toHaveBeenCalledWith({ author: "Elena Morales" });
    });

    it("permite limpiar un autor existente dejándolo vacío sin errores", () => {
      const { props, updateAttributes } = buildBlockquoteNodeViewProps(
        "Comité Técnico",
        true,
        true,
      );

      render(<EditorialBlockquoteView {...props} />);

      expect(screen.getByTestId("blockquote-author-display")).toHaveTextContent(
        "Comité Técnico",
      );

      fireEvent.click(screen.getByTestId("blockquote-author-remove-btn"));
      expect(updateAttributes).toHaveBeenCalledWith({ author: null });
    });

    it("EditorialBlockquoteExtension parsea data-author y <cite> legado, ejecuta setBlockquoteAuthor y renderiza data-author", () => {
      const editor = new Editor({
        extensions: [Document, Paragraph, Text, EditorialBlockquoteExtension],
        content: '<blockquote data-author="Dir. Deportivo"><p>El esfuerzo define al equipo.</p></blockquote>',
      });

      const json = editor.getJSON();
      expect(json.content?.[0]?.type).toBe("blockquote");
      expect(json.content?.[0]?.attrs?.author).toBe("Dir. Deportivo");
      expect(editor.getText().trim()).toBe("El esfuerzo define al equipo.");

      // Actualizar autor mediante comando sin tocar texto
      editor.commands.setTextSelection(2);
      editor.commands.setBlockquoteAuthor("Presidencia CAN");
      expect(editor.getJSON().content?.[0]?.attrs?.author).toBe("Presidencia CAN");
      expect(editor.getText().trim()).toBe("El esfuerzo define al equipo.");
      expect(editor.getHTML()).toContain('data-author="Presidencia CAN"');

      // Limpiar autor
      editor.commands.setBlockquoteAuthor("");
      expect(editor.getJSON().content?.[0]?.attrs?.author).toBeNull();
      expect(editor.getHTML()).not.toContain("data-author=");

      // Compatibilidad con <cite> legado sin contaminar párrafos
      editor.commands.setContent(
        "<blockquote><p>Cita histórica.</p><cite>Autor Histórico</cite></blockquote>",
      );
      expect(editor.getJSON().content?.[0]?.attrs?.author).toBe("Autor Histórico");

      editor.destroy();
    });

    it("DocumentImageExtension preserva radius, fit, positionX, positionY y frameRatio en round-trip HTML/JSON", () => {
      const editor = new Editor({
        extensions: [Document, Paragraph, Text, DocumentImageExtension],
        content:
          '<figure class="doc-image doc-image--block-center" data-node="documentImage" data-layout="block-center" data-asset-id="a-1" data-width="75%" data-radius="24px" data-fit="cover" data-position-x="20" data-position-y="80" data-frame-ratio="4/3"><img src="https://cdn.example.com/f.jpg" alt="Alt" /></figure>',
      });

      const imgNode = editor.getJSON().content?.[0];
      expect(imgNode?.type).toBe("documentImage");
      expect(imgNode?.attrs).toMatchObject({
        src: "https://cdn.example.com/f.jpg",
        assetId: "a-1",
        width: "75%",
        radius: "24px",
        fit: "cover",
        positionX: 20,
        positionY: 80,
        frameRatio: "4/3",
      });

      const html = editor.getHTML();
      expect(html).toContain('data-radius="24px"');
      expect(html).toContain('data-frame-ratio="4/3"');
      expect(html).toContain('data-position-x="20"');
      expect(html).toContain('data-position-y="80"');

      editor.destroy();
    });

    it("DocumentRenderer renderiza citas con autor y omite footer cuando el autor está vacío", () => {
      const docWithAndWithoutAuthor: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        createdAt: "2026-12-02T00:00:00.000Z",
        updatedAt: "2026-12-02T00:00:00.000Z",
        doc: {
          type: "doc",
          content: [
            {
              type: "blockquote",
              attrs: { author: "Ana Pérez" },
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "Primera cita con firma." }],
                },
              ],
            },
            {
              type: "blockquote",
              attrs: { author: null },
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "Segunda cita anónima." }],
                },
              ],
            },
          ],
        },
      };

      const tree = normalizeDocumentSource(docWithAndWithoutAuthor);
      const { container } = render(<DocumentRenderer tree={tree} />);

      const quotes = container.querySelectorAll("blockquote");
      expect(quotes).toHaveLength(2);
      expect(quotes[0].textContent).toContain("Primera cita con firma.");
      expect(quotes[0].querySelector("footer")?.textContent).toContain("Ana Pérez");
      expect(quotes[1].textContent).toContain("Segunda cita anónima.");
      expect(quotes[1].querySelector("footer")).toBeNull();
    });
  });
});
