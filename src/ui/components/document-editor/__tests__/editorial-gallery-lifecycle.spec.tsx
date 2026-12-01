/**
 * @jest-environment jsdom
 */

import React, { createRef } from "react";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import { AllSelection, NodeSelection } from "@tiptap/pm/state";
import { DocumentEditor } from "../DocumentEditor";
import type { DocumentEditorRef, DocumentImageUploadHandler } from "../types/editor-api";
import {
  MAX_EDITORIAL_GALLERY_IMAGES,
  type DocumentJSON,
  type EditorialGalleryNode,
} from "../types/document-schema";
import {
  documentEditorToNewsPayload,
  newsToDocumentEditorContent,
} from "@/modules/cms/news/adapters/document-news-adapter";

jest.mock("sonner", () => ({
  toast: {
    warning: jest.fn(),
    error: jest.fn(),
    success: jest.fn(),
    info: jest.fn(),
  },
}));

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
  if (typeof window !== "undefined") {
    if (!window.URL.createObjectURL) {
      window.URL.createObjectURL = jest.fn(
        (file: Blob) => `blob:http://localhost/mock-${(file as File).name || Math.random()}`,
      );
    }
    if (!window.URL.revokeObjectURL) {
      window.URL.revokeObjectURL = jest.fn();
    }
  }
});

function createMockImageFile(name: string, type = "image/png"): File {
  const bytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  return new File([bytes], name, { type });
}

function getAllNodesByType(docJson: DocumentJSON | null, type: string) {
  const found: Array<Record<string, unknown>> = [];
  const walk = (nodes?: unknown[]) => {
    if (!Array.isArray(nodes)) return;
    for (const n of nodes) {
      if (!n || typeof n !== "object") continue;
      const obj = n as { type?: string; content?: unknown[] };
      if (obj.type === type) found.push(obj as Record<string, unknown>);
      if (Array.isArray(obj.content)) walk(obj.content);
    }
  };
  walk(docJson?.doc?.content);
  return found;
}

describe("Corrección Galerías Editoriales — Ciclo de Vida Completo, Carga Múltiple y UX", () => {
  it("1. Inserta galería, sube múltiples imágenes al MISMO nodo editorialGallery y NO crea nodos documentImage sueltos", async () => {
    const editorRef = createRef<DocumentEditorRef>();
    let uploadCounter = 0;

    const onImageUpload: DocumentImageUploadHandler = jest.fn(async (file) => {
      uploadCounter += 1;
      return {
        src: `https://cdn.can.org/gallery/uploaded-${uploadCounter}-${file.name}`,
        assetId: `asset-uuid-${uploadCounter}`,
        alt: file.name.replace(/\.[^/.]+$/, ""),
      };
    });

    const { container } = render(
      <DocumentEditor
        editorRef={editorRef}
        defaultValue={{
          schemaVersion: 1,
          schemaType: "gestion360/document",
          doc: {
            type: "doc",
            content: [
              { type: "paragraph", content: [{ type: "text", text: "Texto introductorio" }] },
            ],
          },
        }}
        onImageUpload={onImageUpload}
      />,
    );

    const editor = editorRef.current?.getEditorInstance();
    expect(editor).toBeTruthy();

    // Insertar una galería vacía
    act(() => {
      editor!.commands.insertEditorialGallery({ layout: "grid", columns: 2, gap: "medium", images: [] });
    });

    // Verificar estado vacío y toolbar inmediatamente accesible tras montar el portal NodeView
    await waitFor(() => {
      expect(screen.getByTestId("editorial-gallery-toolbar")).toBeInTheDocument();
    });
    expect(screen.getByTestId("editorial-gallery-empty-state")).toBeInTheDocument();
    expect(screen.getByTestId("editorial-gallery-counter")).toHaveTextContent("0/20");

    // Seleccionar 3 archivos en una sola operación
    const fileInput = container.querySelector(
      '[data-testid="editorial-gallery-file-input"]',
    ) as HTMLInputElement;
    expect(fileInput).toBeInTheDocument();

    const files = [
      createMockImageFile("foto-1.png"),
      createMockImageFile("foto-2.png"),
      createMockImageFile("foto-3.png"),
    ];

    await act(async () => {
      fireEvent.change(fileInput, { target: { files } });
    });

    await waitFor(() => {
      expect(screen.getByTestId("editorial-gallery-counter")).toHaveTextContent("3/20");
    });

    // Esperar a que todas completen
    await waitFor(() => {
      const items = container.querySelectorAll('[data-testid="editorial-gallery-item"]');
      expect(items).toHaveLength(3);
      items.forEach((el) => {
        expect(el).toHaveAttribute("data-status", "completed");
      });
    });

    // El estado vacío debe haber desaparecido
    expect(screen.queryByTestId("editorial-gallery-empty-state")).toBeNull();

    // Verificar estructura exacta del documento:
    // - Exactamente 1 editorialGallery con las 3 imágenes completadas
    // - CERO nodos documentImage independientes
    // - Párrafo introductorio conservado intacto
    const docJson = editorRef.current!.getJSON();
    const galleries = getAllNodesByType(docJson, "editorialGallery") as unknown as EditorialGalleryNode[];
    const standaloneImages = getAllNodesByType(docJson, "documentImage");

    expect(galleries).toHaveLength(1);
    expect(standaloneImages).toHaveLength(0);
    expect(galleries[0].attrs.images).toHaveLength(3);
    expect(galleries[0].attrs.images.map((i) => i.assetId)).toEqual([
      "asset-uuid-1",
      "asset-uuid-2",
      "asset-uuid-3",
    ]);
    expect(galleries[0].attrs.images.map((i) => i.src)).toEqual([
      "https://cdn.can.org/gallery/uploaded-1-foto-1.png",
      "https://cdn.can.org/gallery/uploaded-2-foto-2.png",
      "https://cdn.can.org/gallery/uploaded-3-foto-3.png",
    ]);
    expect(editor!.getText()).toContain("Texto introductorio");
  });

  it("2. Actualización asíncrona segura: si el documento cambia de posición o se elimina la galería durante la carga, no corrompe el documento", async () => {
    const editorRef = createRef<DocumentEditorRef>();
    let resolveUpload1!: (val: { src: string; assetId: string }) => void;
    let resolveUpload2!: (val: { src: string; assetId: string }) => void;
    let callIdx = 0;

    const onImageUpload: DocumentImageUploadHandler = jest.fn(
      () =>
        new Promise((resolve) => {
          callIdx += 1;
          if (callIdx === 1) resolveUpload1 = resolve;
          else resolveUpload2 = resolve;
        }),
    );

    const { container } = render(
      <DocumentEditor
        editorRef={editorRef}
        defaultValue={{
          schemaVersion: 1,
          schemaType: "gestion360/document",
          doc: {
            type: "doc",
            content: [{ type: "paragraph", content: [{ type: "text", text: "Inicio" }] }],
          },
        }}
        onImageUpload={onImageUpload}
      />,
    );

    const editor = editorRef.current!.getEditorInstance()!;
    act(() => {
      editor.commands.insertEditorialGallery({ layout: "grid", columns: 2, gap: "medium", images: [] });
    });

    const fileInput = (await waitFor(() => {
      const el = container.querySelector('[data-testid="editorial-gallery-file-input"]');
      expect(el).toBeInTheDocument();
      return el;
    })) as HTMLInputElement;

    // Iniciar subida pendiente de 1 archivo
    act(() => {
      fireEvent.change(fileInput, { target: { files: [createMockImageFile("desplazada.png")] } });
    });

    // Mutar el documento ANTES de la galería (desplaza la posición ProseMirror de la galería)
    act(() => {
      const tr = editor.state.tr.insert(
        0,
        editor.state.schema.nodes.paragraph.create(
          null,
          editor.state.schema.text("Párrafo insertado antes mientras subía"),
        ),
      );
      editor.view.dispatch(tr);
    });

    // Resolver subida después del desplazamiento de posición
    await act(async () => {
      resolveUpload1({
        src: "https://cdn.can.org/shifted-ok.png",
        assetId: "asset-shifted",
      });
    });

    await waitFor(() => {
      const docJson = editorRef.current!.getJSON();
      const galleries = getAllNodesByType(docJson, "editorialGallery") as unknown as EditorialGalleryNode[];
      expect(galleries).toHaveLength(1);
      expect(galleries[0].attrs.images[0]?.src).toBe("https://cdn.can.org/shifted-ok.png");
      expect(galleries[0].attrs.images[0]?.assetId).toBe("asset-shifted");
      expect(getAllNodesByType(docJson, "documentImage")).toHaveLength(0);
    });

    // Ahora iniciar una segunda carga y ELIMINAR la galería antes de que resuelva
    act(() => {
      fireEvent.change(fileInput, { target: { files: [createMockImageFile("eliminada.png")] } });
    });

    act(() => {
      editor.commands.deleteEditorialGallery();
    });

    // Resolver la promesa de la galería ya eliminada
    await act(async () => {
      resolveUpload2({
        src: "https://cdn.can.org/orphan.png",
        assetId: "asset-orphan",
      });
    });

    const finalDoc = editorRef.current!.getJSON();
    expect(getAllNodesByType(finalDoc, "editorialGallery")).toHaveLength(0);
    expect(getAllNodesByType(finalDoc, "documentImage")).toHaveLength(0);
    expect(editor!.getText()).toContain("Párrafo insertado antes mientras subía");
  });

  it("3. Carga parcial con error, conservación de imágenes válidas y reintento exitoso", async () => {
    const editorRef = createRef<DocumentEditorRef>();
    let failSecondOnce = true;

    const onImageUpload: DocumentImageUploadHandler = jest.fn(async (file) => {
      if (file.name === "fallida.png" && failSecondOnce) {
        failSecondOnce = false;
        throw new Error("Error temporal de red");
      }
      return {
        src: `https://cdn.can.org/${file.name}`,
        assetId: `asset-${file.name}`,
      };
    });

    const { container } = render(
      <DocumentEditor editorRef={editorRef} onImageUpload={onImageUpload} />,
    );

    const editor = editorRef.current!.getEditorInstance()!;
    act(() => {
      editor.commands.insertEditorialGallery({ layout: "grid", columns: 3, gap: "medium", images: [] });
    });

    const fileInput = (await waitFor(() => {
      const el = container.querySelector('[data-testid="editorial-gallery-file-input"]');
      expect(el).toBeInTheDocument();
      return el;
    })) as HTMLInputElement;

    await act(async () => {
      fireEvent.change(fileInput, {
        target: {
          files: [
            createMockImageFile("ok-1.png"),
            createMockImageFile("fallida.png"),
            createMockImageFile("ok-3.png"),
          ],
        },
      });
    });

    await waitFor(() => {
      expect(screen.getByText("Error al subir")).toBeInTheDocument();
      expect(screen.getByText("1 con error")).toBeInTheDocument();
    });

    // Imágenes 1 y 3 deben conservarse completas
    let galleries = getAllNodesByType(
      editorRef.current!.getJSON(),
      "editorialGallery",
    ) as unknown as EditorialGalleryNode[];
    expect(galleries[0].attrs.images[0].status).toBe("completed");
    expect(galleries[0].attrs.images[1].status).toBe("error");
    expect(galleries[0].attrs.images[2].status).toBe("completed");

    // Reintentar la imagen fallida
    const retryBtn = screen.getByRole("button", { name: /Reintentar/i });
    await act(async () => {
      fireEvent.click(retryBtn);
    });

    await waitFor(() => {
      expect(screen.queryByText("Error al subir")).toBeNull();
    });

    galleries = getAllNodesByType(
      editorRef.current!.getJSON(),
      "editorialGallery",
    ) as unknown as EditorialGalleryNode[];
    expect(galleries[0].attrs.images).toHaveLength(3);
    expect(galleries[0].attrs.images.every((i) => i.status === "completed")).toBe(true);
    expect(galleries[0].attrs.images[1].assetId).toBe("asset-fallida.png");
  });

  it("4. Respeta estrictamente el límite de 20 imágenes (18 + 5 seleccionados solo sube 2 y deshabilita Agregar)", async () => {
    const editorRef = createRef<DocumentEditorRef>();
    const onImageUpload: DocumentImageUploadHandler = jest.fn(async (file) => ({
      src: `https://cdn.can.org/${file.name}`,
      assetId: `asset-${file.name}`,
    }));

    const existing18 = Array.from({ length: 18 }, (_, i) => ({
      id: `init-${i + 1}`,
      assetId: `asset-init-${i + 1}`,
      src: `https://cdn.can.org/init-${i + 1}.png`,
      alt: `Imagen ${i + 1}`,
      status: "completed" as const,
    }));

    const { container } = render(
      <DocumentEditor editorRef={editorRef} onImageUpload={onImageUpload} />,
    );

    const editor = editorRef.current!.getEditorInstance()!;
    act(() => {
      editor.commands.insertEditorialGallery({
        layout: "grid",
        columns: 4,
        gap: "medium",
        images: existing18,
      });
    });

    const fileInput = (await waitFor(() => {
      const el = container.querySelector('[data-testid="editorial-gallery-file-input"]');
      expect(el).toBeInTheDocument();
      return el;
    })) as HTMLInputElement;

    const fiveFiles = [
      createMockImageFile("extra-1.png"),
      createMockImageFile("extra-2.png"),
      createMockImageFile("extra-3.png"),
      createMockImageFile("extra-4.png"),
      createMockImageFile("extra-5.png"),
    ];

    await act(async () => {
      fireEvent.change(fileInput, { target: { files: fiveFiles } });
    });

    await waitFor(() => {
      expect(screen.getByTestId("editorial-gallery-counter")).toHaveTextContent(
        `${MAX_EDITORIAL_GALLERY_IMAGES}/${MAX_EDITORIAL_GALLERY_IMAGES}`,
      );
    });

    // Solo debe haberse invocado upload para los 2 cupos disponibles (NUNCA para los 3 excedentes)
    expect(onImageUpload).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("button", { name: /Agregar/i })).toBeDisabled();

    const docJson = editorRef.current!.getJSON();
    const galleries = getAllNodesByType(docJson, "editorialGallery") as unknown as EditorialGalleryNode[];
    expect(galleries[0].attrs.images).toHaveLength(20);
    expect(getAllNodesByType(docJson, "documentImage")).toHaveLength(0);
  });

  it("5. Toolbar completa (Grid/Mosaic/Strip, 2/3/4 cols, gap), reordenamiento, alt/caption, reemplazo sin imagen suelta, eliminación y Undo/Redo", async () => {
    const editorRef = createRef<DocumentEditorRef>();
    const onImageUpload: DocumentImageUploadHandler = jest.fn(async (file) => ({
      src: `https://cdn.can.org/replaced-${file.name}`,
      assetId: `asset-replaced-${file.name}`,
    }));

    const { container } = render(
      <DocumentEditor editorRef={editorRef} onImageUpload={onImageUpload} />,
    );

    const editor = editorRef.current!.getEditorInstance()!;
    act(() => {
      editor.commands.insertEditorialGallery({
        layout: "grid",
        columns: 2,
        gap: "medium",
        images: [
          {
            id: "i-1",
            assetId: "a-1",
            src: "https://cdn.can.org/1.png",
            alt: "Alt Uno",
            caption: "Pie Uno",
            status: "completed",
          },
          {
            id: "i-2",
            assetId: "a-2",
            src: "https://cdn.can.org/2.png",
            alt: "Alt Dos",
            caption: "Pie Dos",
            status: "completed",
          },
        ],
      });
    });

    // Esperar montaje del NodeView Portal
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "4 Columnas" })).toBeInTheDocument();
    });

    // Cambiar Grid 2 -> 4 cols -> Mosaic -> Strip -> gap wide
    fireEvent.click(screen.getByRole("button", { name: "4 Columnas" }));
    expect(
      (getAllNodesByType(editorRef.current!.getJSON(), "editorialGallery")[0] as unknown as EditorialGalleryNode)
        .attrs.columns,
    ).toBe(4);

    fireEvent.click(screen.getByRole("button", { name: /Mosaico/i }));
    expect(
      (getAllNodesByType(editorRef.current!.getJSON(), "editorialGallery")[0] as unknown as EditorialGalleryNode)
        .attrs.layout,
    ).toBe("mosaic");

    fireEvent.click(screen.getByRole("button", { name: /Tira/i }));
    expect(
      (getAllNodesByType(editorRef.current!.getJSON(), "editorialGallery")[0] as unknown as EditorialGalleryNode)
        .attrs.layout,
    ).toBe("strip");

    fireEvent.click(screen.getByRole("button", { name: "Amp" }));
    expect(
      (getAllNodesByType(editorRef.current!.getJSON(), "editorialGallery")[0] as unknown as EditorialGalleryNode)
        .attrs.gap,
    ).toBe("wide");

    // Reordenar primera imagen hacia adelante y esperar actualización del Portal NodeView
    const moveRightBtns = screen.getAllByRole("button", { name: "Mover imagen hacia adelante" });
    await act(async () => {
      fireEvent.click(moveRightBtns[0]);
    });
    let gallery = getAllNodesByType(
      editorRef.current!.getJSON(),
      "editorialGallery",
    )[0] as unknown as EditorialGalleryNode;
    expect(gallery.attrs.images.map((i) => i.id)).toEqual(["i-2", "i-1"]);

    await waitFor(() => {
      const imgs = container.querySelectorAll('[data-testid="editorial-gallery-item"] img');
      expect(imgs[0]).toHaveAttribute("alt", "Alt Dos");
    });

    // Editar Alt y Caption de la primera imagen actual (i-2)
    const editBtns = screen.getAllByRole("button", {
      name: "Editar texto alternativo y pie de foto",
    });
    await act(async () => {
      fireEvent.click(editBtns[0]);
    });
    fireEvent.change(screen.getByPlaceholderText("Descripción para accesibilidad..."), {
      target: { value: "Alt Editado" },
    });
    fireEvent.change(screen.getByPlaceholderText("Pie de foto visible..."), {
      target: { value: "Epígrafe Editado" },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Guardar/i }));
    });

    gallery = getAllNodesByType(
      editorRef.current!.getJSON(),
      "editorialGallery",
    )[0] as unknown as EditorialGalleryNode;
    expect(gallery.attrs.images[0].alt).toBe("Alt Editado");
    expect(gallery.attrs.images[0].caption).toBe("Epígrafe Editado");

    // Reemplazar archivo de la primera imagen (i-2) conservando alt y caption y SIN crear documentImage
    const replaceBtns = screen.getAllByRole("button", { name: "Reemplazar archivo de imagen" });
    fireEvent.click(replaceBtns[0]);
    const replaceInput = container.querySelector(
      '[data-testid="editorial-gallery-replace-input"]',
    ) as HTMLInputElement;

    await act(async () => {
      fireEvent.change(replaceInput, { target: { files: [createMockImageFile("nueva.png")] } });
    });

    await waitFor(() => {
      const g = getAllNodesByType(
        editorRef.current!.getJSON(),
        "editorialGallery",
      )[0] as unknown as EditorialGalleryNode;
      expect(g.attrs.images[0].assetId).toBe("asset-replaced-nueva.png");
      expect(g.attrs.images[0].src).toBe("https://cdn.can.org/replaced-nueva.png");
      expect(g.attrs.images[0].alt).toBe("Alt Editado");
      expect(g.attrs.images[0].caption).toBe("Epígrafe Editado");
      expect(getAllNodesByType(editorRef.current!.getJSON(), "documentImage")).toHaveLength(0);
    });

    // Eliminar 1 imagen individual no elimina la galería
    const removeImgBtns = screen.getAllByRole("button", {
      name: "Quitar esta imagen de la galería",
    });
    fireEvent.click(removeImgBtns[1]);
    gallery = getAllNodesByType(
      editorRef.current!.getJSON(),
      "editorialGallery",
    )[0] as unknown as EditorialGalleryNode;
    expect(gallery.attrs.images).toHaveLength(1);

    // Undo restaura la imagen eliminada; Redo vuelve a quitarla
    act(() => {
      editor.commands.undo();
    });
    gallery = getAllNodesByType(
      editorRef.current!.getJSON(),
      "editorialGallery",
    )[0] as unknown as EditorialGalleryNode;
    expect(gallery.attrs.images).toHaveLength(2);

    act(() => {
      editor.commands.redo();
    });
    gallery = getAllNodesByType(
      editorRef.current!.getJSON(),
      "editorialGallery",
    )[0] as unknown as EditorialGalleryNode;
    expect(gallery.attrs.images).toHaveLength(1);
  });

  it("6. Persistencia y rehidratación editable completa (DocumentEditor → Adapter → Puck Gallery → Rehidratación → Edición)", async () => {
    const editorRef1 = createRef<DocumentEditorRef>();
    let n = 0;
    const onImageUpload: DocumentImageUploadHandler = jest.fn(async (file) => {
      n += 1;
      return {
        src: `https://cdn.can.org/persisted-${n}.webp`,
        assetId: `persisted-asset-${n}`,
        alt: file.name,
      };
    });

    const { container: c1, unmount } = render(
      <DocumentEditor editorRef={editorRef1} onImageUpload={onImageUpload} />,
    );

    const ed1 = editorRef1.current!.getEditorInstance()!;
    act(() => {
      ed1.commands.insertEditorialGallery({ layout: "mosaic", columns: 2, gap: "wide", images: [] });
    });

    const input1 = (await waitFor(() => {
      const el = c1.querySelector('[data-testid="editorial-gallery-file-input"]');
      expect(el).toBeInTheDocument();
      return el;
    })) as HTMLInputElement;
    await act(async () => {
      fireEvent.change(input1, {
        target: { files: [createMockImageFile("a.png"), createMockImageFile("b.png")] },
      });
    });

    await waitFor(() => {
      const g = getAllNodesByType(
        editorRef1.current!.getJSON(),
        "editorialGallery",
      )[0] as unknown as EditorialGalleryNode;
      expect(g.attrs.images.every((i) => i.status === "completed")).toBe(true);
    });

    // Serializar hacia Puck Gallery mediante el adapter real
    const payload = documentEditorToNewsPayload({
      json: editorRef1.current!.getJSON(),
      html: editorRef1.current!.getHTML(),
    });
    expect(payload.assetIds).toEqual(["persisted-asset-1", "persisted-asset-2"]);
    const galleryBlock = payload.structuredContent.content.find((b) => b.type === "Gallery");
    expect(galleryBlock).toBeDefined();
    expect(galleryBlock?.props?.layout).toBe("mosaic");
    expect(galleryBlock?.props?.gap).toBe("wide");

    unmount();

    // Rehidratar como si viniera del GET /news/:id (sin root.props.documentJSON)
    const rehydrated = newsToDocumentEditorContent({
      contentSchemaVersion: 1,
      structuredContent: {
        root: {},
        content: payload.structuredContent.content,
      },
    });

    const editorRef2 = createRef<DocumentEditorRef>();
    const { container: c2 } = render(
      <DocumentEditor
        editorRef={editorRef2}
        defaultValue={rehydrated.initialContent}
        onImageUpload={onImageUpload}
      />,
    );

    // La galería recuperada debe ser 100% editable (toolbar visible + permitir agregar 3ra imagen)
    await waitFor(() => {
      expect(screen.getByTestId("editorial-gallery-toolbar")).toBeInTheDocument();
    });
    expect(screen.getByTestId("editorial-gallery-counter")).toHaveTextContent("2/20");

    const input2 = c2.querySelector('[data-testid="editorial-gallery-file-input"]') as HTMLInputElement;
    await act(async () => {
      fireEvent.change(input2, { target: { files: [createMockImageFile("c.png")] } });
    });

    await waitFor(() => {
      expect(screen.getByTestId("editorial-gallery-counter")).toHaveTextContent("3/20");
    });

    const finalJson = editorRef2.current!.getJSON();
    const finalGalleries = getAllNodesByType(finalJson, "editorialGallery") as unknown as EditorialGalleryNode[];
    expect(finalGalleries).toHaveLength(1);
    expect(finalGalleries[0].attrs.images).toHaveLength(3);
    expect(finalGalleries[0].attrs.images[2].assetId).toBe("persisted-asset-3");
    expect(getAllNodesByType(finalJson, "documentImage")).toHaveLength(0);
  });

  it("7. Protección AllSelection y convivencia con NodeSelection e imágenes individuales", () => {
    const editorRef = createRef<DocumentEditorRef>();
    render(
      <DocumentEditor
        editorRef={editorRef}
        defaultValue={{
          schemaVersion: 1,
          schemaType: "gestion360/document",
          doc: {
            type: "doc",
            content: [
              { type: "paragraph", content: [{ type: "text", text: "Párrafo uno" }] },
              {
                type: "documentImage",
                attrs: {
                  src: "https://cdn.can.org/solo.png",
                  assetId: "solo-1",
                  layout: "block-center",
                },
              },
              { type: "paragraph", content: [{ type: "text", text: "Párrafo final" }] },
            ],
          },
        }}
      />,
    );

    const editor = editorRef.current!.getEditorInstance()!;

    // Proteger AllSelection
    act(() => {
      const tr = editor.state.tr.setSelection(new AllSelection(editor.state.doc));
      editor.view.dispatch(tr);
    });
    expect(editor.commands.insertEditorialGallery()).toBe(false);

    // Insertar después de NodeSelection sobre la imagen individual existente
    let imgPos = -1;
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === "documentImage" && imgPos === -1) imgPos = pos;
    });
    expect(imgPos).toBeGreaterThanOrEqual(0);

    act(() => {
      const tr = editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, imgPos));
      editor.view.dispatch(tr);
      editor.commands.insertEditorialGallery({ layout: "grid", columns: 2, gap: "medium", images: [] });
    });

    const docJson = editorRef.current!.getJSON();
    expect(getAllNodesByType(docJson, "documentImage")).toHaveLength(1);
    expect(getAllNodesByType(docJson, "editorialGallery")).toHaveLength(1);
    expect(editor!.getText()).toContain("Párrafo uno");
    expect(editor!.getText()).toContain("Párrafo final");
  });
});
