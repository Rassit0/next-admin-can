/**
 * @jest-environment jsdom
 */
import React from "react";
import { render, fireEvent, waitFor, act } from "@testing-library/react";
import { DocumentEditor } from "../DocumentEditor";
import { DocumentRenderer } from "../renderer/DocumentRenderer";
import type { DocumentEditorRef } from "../types/editor-api";
import type { EditorialGalleryItem } from "../types/document-schema";
import {
  DEFAULT_GALLERY_IMAGE_PRESENTATION,
  clampFocalPercent,
  parseGalleryImageFit,
  parseFocalAxisValue,
  resolveGalleryImagePresentation,
  isDefaultGalleryImagePresentation,
  getActiveFocalPreset,
  serializePresentationToPuckFields,
  getGalleryImageVisualStyles,
  evaluatePresentationAfterReplace,
} from "../utils/gallery-image-presentation";
import {
  documentEditorToNewsPayload,
  newsToDocumentEditorContent,
} from "@/modules/cms/news/adapters/document-news-adapter";
import { GalleryBlock } from "@/modules/cms/news/components/puck/shared-blocks";

jest.mock("sonner", () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
    warning: jest.fn(),
    info: jest.fn(),
  },
}));

/**
 * Simula exactamente la sanitización del backend READ-ONLY (`nest-gestion360/src/news/utils/structured-content.validator.ts`)
 * e hidratación de URLs (`news.service.ts#hydrateStructuredContentAssets`) para probar persistencia real sin mocks optimistas.
 */
function simulateBackendSanitizeAndHydrate(
  structuredContent: { root: Record<string, unknown>; content: Array<{ type: string; props?: Record<string, unknown> }> },
  urlByAssetId: Record<string, string>,
) {
  const sanitizedContent = structuredContent.content.map((block) => {
    if (block.type !== "Gallery" || !block.props) return block;
    const rawImages = Array.isArray(block.props.images)
      ? (block.props.images as Array<Record<string, unknown>>)
      : [];
    const sanitizedProps: Record<string, unknown> = {
      id: block.props.id,
    };
    if (block.props.columns) sanitizedProps.columns = block.props.columns;
    sanitizedProps.images = rawImages.map((img) => {
      const sanitizedImg: Record<string, unknown> = {
        assetId: img.assetId,
        alt: typeof img.alt === "string" ? img.alt : "",
        caption: typeof img.caption === "string" ? img.caption : undefined,
      };
      if (img.size) sanitizedImg.size = img.size;
      if (img.alignment) sanitizedImg.alignment = img.alignment;
      if (img.verticalAlignment) sanitizedImg.verticalAlignment = img.verticalAlignment;
      if (img.radius) sanitizedImg.radius = img.radius;
      // Hidratación de URL en GET
      sanitizedImg.url = urlByAssetId[String(img.assetId)] || "";
      return sanitizedImg;
    });
    return { type: "Gallery", props: sanitizedProps };
  });

  return {
    root: {}, // Backend fuerza root mínimo {}
    content: sanitizedContent,
  };
}

describe("Abstracción compartida: gallery-image-presentation", () => {
  it("normaliza fit, ejes 0..100, presets y retrocompatibilidad con valores legacy de Puck", () => {
    expect(clampFocalPercent(-25)).toBe(0);
    expect(clampFocalPercent(140)).toBe(100);
    expect(clampFocalPercent("37.6%")).toBe(38);
    expect(clampFocalPercent(Number.NaN)).toBe(50);

    expect(parseGalleryImageFit("contain")).toBe("contain");
    expect(parseGalleryImageFit("COVER")).toBe("cover");
    expect(parseGalleryImageFit("100%")).toBe("cover"); // legacy Puck size
    expect(parseGalleryImageFit("50%")).toBe("cover");

    expect(parseFocalAxisValue("left", "x")).toBe(0);
    expect(parseFocalAxisValue("right", "x")).toBe(100);
    expect(parseFocalAxisValue("top", "y")).toBe(0);
    expect(parseFocalAxisValue("bottom", "y")).toBe(100);
    expect(parseFocalAxisValue("0%", "x")).toBe(0);
    expect(parseFocalAxisValue("0%", "y")).toBe(0);
    expect(parseFocalAxisValue("82%", "y")).toBe(82);

    expect(getActiveFocalPreset(50, 50)).toBe("center");
    expect(getActiveFocalPreset(50, 0)).toBe("top");
    expect(getActiveFocalPreset(50, 100)).toBe("bottom");
    expect(getActiveFocalPreset(0, 50)).toBe("left");
    expect(getActiveFocalPreset(100, 50)).toBe("right");
    expect(getActiveFocalPreset(23, 77)).toBeNull();
  });

  it("serializa valores hacia campos backend truthy (incluyendo extremos 0%) y omite defaults limpios", () => {
    expect(
      serializePresentationToPuckFields(DEFAULT_GALLERY_IMAGE_PRESENTATION),
    ).toEqual({});

    const topLeftContain = serializePresentationToPuckFields({
      fit: "contain",
      positionX: 0,
      positionY: 0,
    });
    expect(topLeftContain).toEqual({
      size: "contain",
      alignment: "0%",
      verticalAlignment: "0%",
    });
    // Todos los valores serializados deben ser truthy para sobrevivir `if (img.alignment)` en backend
    expect(Boolean(topLeftContain.size)).toBe(true);
    expect(Boolean(topLeftContain.alignment)).toBe(true);
    expect(Boolean(topLeftContain.verticalAlignment)).toBe(true);

    const restored = resolveGalleryImagePresentation(topLeftContain);
    expect(restored).toEqual({ fit: "contain", positionX: 0, positionY: 0 });
    expect(isDefaultGalleryImagePresentation(restored)).toBe(false);
  });

  it("genera estilos CSS consistentes para cover y contain sin deformar proporciones", () => {
    const coverStyles = getGalleryImageVisualStyles({
      fit: "cover",
      positionX: 15,
      positionY: 85,
    });
    expect(coverStyles.imgClassName).toBe("object-cover");
    expect(coverStyles.imgStyle).toEqual({
      objectFit: "cover",
      objectPosition: "15% 85%",
    });

    const containStyles = getGalleryImageVisualStyles({
      fit: "contain",
      positionX: 50,
      positionY: 0,
    });
    expect(containStyles.imgClassName).toBe("object-contain");
    expect(containStyles.imgStyle).toEqual({
      objectFit: "contain",
      objectPosition: "50% 0%",
    });
    expect(containStyles.frameClassName).toContain("var(--surface-secondary)");
  });

  it("evalúa inteligentemente el encuadre al reemplazar archivos según cambio de proporción", () => {
    const custom = { fit: "cover" as const, positionX: 20, positionY: 80 };

    // Proporción compatible (16:9 -> 16:10) conserva el encuadre
    const compatible = evaluatePresentationAfterReplace({
      previousPresentation: custom,
      previousWidth: 1600,
      previousHeight: 900,
      nextWidth: 1600,
      nextHeight: 1000,
    });
    expect(compatible.wasReset).toBe(false);
    expect(compatible.presentation).toEqual(custom);

    // Cambio de orientación drástico (panorámica 16:9 -> vertical 3:4) restablece el encuadre
    const flipped = evaluatePresentationAfterReplace({
      previousPresentation: custom,
      previousWidth: 1600,
      previousHeight: 900,
      nextWidth: 600,
      nextHeight: 800,
    });
    expect(flipped.wasReset).toBe(true);
    expect(flipped.presentation).toEqual(DEFAULT_GALLERY_IMAGE_PRESENTATION);
  });
});

describe("Edición interactiva, independencia por composición y persistencia de encuadre", () => {
  const SAMPLE_IMAGES: EditorialGalleryItem[] = [
    {
      id: "img-a",
      assetId: "asset-a",
      src: "https://cdn.example.com/panoramica.png",
      alt: "Panorámica",
      caption: "Foto 1",
      naturalWidth: 1600,
      naturalHeight: 900,
      status: "completed",
    },
    {
      id: "img-b",
      assetId: "asset-b",
      src: "https://cdn.example.com/vertical.png",
      alt: "Vertical",
      caption: "Foto 2",
      naturalWidth: 600,
      naturalHeight: 900,
      status: "completed",
    },
    {
      id: "img-c",
      assetId: "asset-c",
      src: "https://cdn.example.com/producto.png",
      alt: "Producto PNG",
      caption: "Foto 3",
      naturalWidth: 1000,
      naturalHeight: 1000,
      status: "completed",
    },
  ];

  it("permite configurar cover/contain, presets, sliders, arrastre, cancelar y restablecer de forma independiente", async () => {
    const editorRef = React.createRef<DocumentEditorRef>();
    const { container, getAllByLabelText, getByTestId, queryByTestId, getByRole } = render(
      <DocumentEditor
        editorRef={editorRef}
        profile="news"
        value="<p>Inicio</p>"
      />,
    );

    await waitFor(() => expect(editorRef.current?.getEditorInstance()).toBeTruthy());
    const editor = editorRef.current!.getEditorInstance()!;

    act(() => {
      editor.commands.insertEditorialGallery({
        layout: "grid",
        columns: 2,
        gap: "medium",
        images: SAMPLE_IMAGES,
      });
    });

    await waitFor(() => {
      expect(container.querySelectorAll('[data-testid="editorial-gallery-item"]').length).toBe(3);
    });

    // 1. Abrir editor de encuadre en la imagen 1 únicamente
    const frameButtons = getAllByLabelText("Editar encuadre");
    fireEvent.click(frameButtons[0]);

    await waitFor(() => {
      expect(getByTestId("editorial-gallery-framing-panel")).toBeTruthy();
    });

    // Cambiar a Contener + preset Arriba + ajustar slider horizontal a 18% y vertical a 82%
    fireEvent.click(getByRole("button", { name: "Contener" }));
    fireEvent.click(getByRole("button", { name: "Arriba" }));
    fireEvent.change(getAllByLabelText("Posición horizontal")[0], { target: { value: "18" } });
    fireEvent.change(getAllByLabelText("Posición vertical")[0], { target: { value: "82" } });

    // Vista previa en tiempo real sobre la imagen 1 antes de confirmar
    const firstImg = container.querySelectorAll('[data-testid="editorial-gallery-item"] img')[0] as HTMLImageElement;
    expect(firstImg.style.objectFit).toBe("contain");
    expect(firstImg.style.objectPosition).toBe("18% 82%");

    // Confirmar
    fireEvent.click(getByRole("button", { name: "Confirmar" }));

    await waitFor(() => {
      expect(queryByTestId("editorial-gallery-framing-panel")).toBeNull();
    });

    // Verificar independencia: imagen 1 guardó contain 18% 82%, imágenes 2 y 3 siguen en cover 50% 50%
    const itemsAfterImg1 = container.querySelectorAll('[data-testid="editorial-gallery-item"]');
    expect(itemsAfterImg1[0].getAttribute("data-fit")).toBe("contain");
    expect(itemsAfterImg1[0].getAttribute("data-position-x")).toBe("18");
    expect(itemsAfterImg1[0].getAttribute("data-position-y")).toBe("82");
    expect(itemsAfterImg1[1].getAttribute("data-fit")).toBe("cover");
    expect(itemsAfterImg1[1].getAttribute("data-position-x")).toBe("50");
    expect(itemsAfterImg1[1].getAttribute("data-position-y")).toBe("50");
    expect(itemsAfterImg1[2].getAttribute("data-fit")).toBe("cover");

    // 2. Probar arrastre directo y Cancelar en imagen 2
    fireEvent.click(getAllByLabelText("Editar encuadre")[1]);
    await waitFor(() => expect(getByTestId("editorial-gallery-framing-panel")).toBeTruthy());

    const dragSurface = container.querySelector('[data-gallery-framing-surface="true"]') as HTMLDivElement;
    jest.spyOn(dragSurface, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      right: 200,
      bottom: 200,
      width: 200,
      height: 200,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    const pointerDownEvt = Object.assign(
      new MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: 100, clientY: 100 }),
      { pointerId: 1, pointerType: "mouse" },
    );
    const pointerMoveEvt = Object.assign(
      new MouseEvent("pointermove", { bubbles: true, clientX: 200, clientY: 0 }),
      { pointerId: 1, pointerType: "mouse" },
    );
    const pointerUpEvt = Object.assign(
      new MouseEvent("pointerup", { bubbles: true, clientX: 200, clientY: 0 }),
      { pointerId: 1, pointerType: "mouse" },
    );

    fireEvent(dragSurface, pointerDownEvt);
    fireEvent(dragSurface, pointerMoveEvt);
    fireEvent(dragSurface, pointerUpEvt);

    // En cover: arrastrar +100px X (50%) reduce posX de 50 a 0; arrastrar -100px Y (-50%) aumenta posY de 50 a 100
    const secondImgDraft = container.querySelectorAll('[data-testid="editorial-gallery-item"] img')[1] as HTMLImageElement;
    expect(secondImgDraft.style.objectPosition).toBe("0% 100%");

    // Cancelar debe descartar el borrador
    fireEvent.click(getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(queryByTestId("editorial-gallery-framing-panel")).toBeNull());
    const itemsAfterCancel = container.querySelectorAll('[data-testid="editorial-gallery-item"]');
    expect(itemsAfterCancel[1].getAttribute("data-position-x")).toBe("50");
    expect(itemsAfterCancel[1].getAttribute("data-position-y")).toBe("50");

    // 3. Configurar imagen 2 en Izquierda (0% 50%) y confirmar; luego probar Restablecer en imagen 1 preservando Alt/Caption
    fireEvent.click(getAllByLabelText("Editar encuadre")[1]);
    await waitFor(() => expect(getByTestId("editorial-gallery-framing-panel")).toBeTruthy());
    fireEvent.click(getByRole("button", { name: "Izquierda" }));
    fireEvent.click(getByRole("button", { name: "Confirmar" }));
    await waitFor(() => expect(queryByTestId("editorial-gallery-framing-panel")).toBeNull());

    // Verificar que al cambiar entre Grid 2, Grid 3, Grid 4, Mosaic y Strip se preservan todos los encuadres
    for (const cfg of [
      { layout: "grid" as const, columns: 3 as const },
      { layout: "grid" as const, columns: 4 as const },
      { layout: "mosaic" as const, columns: 2 as const },
      { layout: "strip" as const, columns: 2 as const },
      { layout: "grid" as const, columns: 2 as const },
    ]) {
      act(() => {
        editor.commands.updateEditorialGallery(cfg);
      });
      await waitFor(() => {
        const items = container.querySelectorAll('[data-testid="editorial-gallery-item"]');
        expect(items[0].getAttribute("data-fit")).toBe("contain");
        expect(items[0].getAttribute("data-position-x")).toBe("18");
        expect(items[0].getAttribute("data-position-y")).toBe("82");
        expect(items[1].getAttribute("data-fit")).toBe("cover");
        expect(items[1].getAttribute("data-position-x")).toBe("0");
        expect(items[1].getAttribute("data-position-y")).toBe("50");
      });
    }

    // 4. Restablecer imagen 1 sin perder Alt, Caption, assetId ni orden ni alterar imagen 2
    fireEvent.click(getAllByLabelText("Editar encuadre")[0]);
    await waitFor(() => expect(getByTestId("editorial-gallery-framing-panel")).toBeTruthy());
    fireEvent.click(getByRole("button", { name: "Restablecer" }));
    fireEvent.click(getByRole("button", { name: "Confirmar" }));

    await waitFor(() => expect(queryByTestId("editorial-gallery-framing-panel")).toBeNull());

    const json = editorRef.current!.getJSON();
    const galNode = (json.doc.content || []).find(
      (n: { type?: string }) => n.type === "editorialGallery",
    ) as unknown as {
      attrs: { images: EditorialGalleryItem[] };
    };
    expect(galNode.attrs.images[0]).toMatchObject({
      id: "img-a",
      assetId: "asset-a",
      alt: "Panorámica",
      caption: "Foto 1",
      fit: "cover",
      positionX: 50,
      positionY: 50,
    });
    expect(galNode.attrs.images[1]).toMatchObject({
      id: "img-b",
      assetId: "asset-b",
      fit: "cover",
      positionX: 0,
      positionY: 50,
    });
  }, 15000);

  it("persiste todos los encuadres a través del contrato real del backend y los renderiza idénticos en DocumentEditor, DocumentRenderer y GalleryBlock", async () => {
    const editorRef = React.createRef<DocumentEditorRef>();
    render(
      <DocumentEditor
        editorRef={editorRef}
        profile="news"
        value="<p>Artículo</p>"
      />,
    );

    await waitFor(() => expect(editorRef.current?.getEditorInstance()).toBeTruthy());
    const editor = editorRef.current!.getEditorInstance()!;

    act(() => {
      editor.commands.insertEditorialGallery({
        layout: "mosaic",
        columns: 2,
        gap: "medium",
        images: [
          { ...SAMPLE_IMAGES[0], fit: "cover", positionX: 0, positionY: 15 },
          { ...SAMPLE_IMAGES[1], fit: "contain", positionX: 50, positionY: 0 },
          { ...SAMPLE_IMAGES[2], fit: "cover", positionX: 100, positionY: 85 },
        ],
      });
    });

    const json = editorRef.current!.getJSON();
    const html = editorRef.current!.getHTML();

    // 1. Adaptar a payload Puck/Backend
    const payload = documentEditorToNewsPayload({ json, html });
    const galleryBlock = payload.structuredContent.content.find((b) => b.type === "Gallery");
    expect(galleryBlock).toBeTruthy();

    // 2. Pasar por el simulador EXACTO de sanitización + hidratación del backend READ-ONLY
    const persistedFromDb = simulateBackendSanitizeAndHydrate(
      payload.structuredContent,
      {
        "asset-a": "https://cdn.example.com/panoramica.png",
        "asset-b": "https://cdn.example.com/vertical.png",
        "asset-c": "https://cdn.example.com/producto.png",
      },
    );

    // 3. Rehidratar en DocumentEditor y verificar que cada imagen conserva su encuadre exacto
    const rehydrated = newsToDocumentEditorContent({
      structuredContent: persistedFromDb,
      contentSchemaVersion: 1,
    });

    const editorRef2 = React.createRef<DocumentEditorRef>();
    const rehydratedView = render(
      <DocumentEditor
        editorRef={editorRef2}
        profile="news"
        value={rehydrated.initialContent}
      />,
    );

    await waitFor(() => {
      const items = rehydratedView.container.querySelectorAll('[data-testid="editorial-gallery-item"]');
      expect(items.length).toBe(3);
      expect(items[0].getAttribute("data-fit")).toBe("cover");
      expect(items[0].getAttribute("data-position-x")).toBe("0");
      expect(items[0].getAttribute("data-position-y")).toBe("15");

      expect(items[1].getAttribute("data-fit")).toBe("contain");
      expect(items[1].getAttribute("data-position-x")).toBe("50");
      expect(items[1].getAttribute("data-position-y")).toBe("0");

      expect(items[2].getAttribute("data-fit")).toBe("cover");
      expect(items[2].getAttribute("data-position-x")).toBe("100");
      expect(items[2].getAttribute("data-position-y")).toBe("85");
    });

    // 4. Verificar DocumentRenderer (NewsPreview / NewsDetail / Portal público)
    const rendererView = render(
      <DocumentRenderer
        source={{
          structuredContent: persistedFromDb,
          contentSchemaVersion: 1,
        }}
      />,
    );

    const renderedImgs = rendererView.container.querySelectorAll(
      '[data-node="editorialGallery"] img',
    ) as NodeListOf<HTMLImageElement>;
    expect(renderedImgs.length).toBe(3);
    expect(renderedImgs[0].style.objectFit).toBe("cover");
    expect(renderedImgs[0].style.objectPosition).toBe("0% 15%");
    expect(renderedImgs[1].style.objectFit).toBe("contain");
    expect(renderedImgs[1].style.objectPosition).toBe("50% 0%");
    expect(renderedImgs[2].style.objectFit).toBe("cover");
    expect(renderedImgs[2].style.objectPosition).toBe("100% 85%");

    // 5. Verificar también GalleryBlock (fallback Puck) con exactamente las mismas reglas
    const persistedGalleryBlock = persistedFromDb.content.find(
      (b) => b.type === "Gallery",
    );
    const puckGalleryProps = persistedGalleryBlock?.props as {
      columns: string;
      images: Array<{ url: string; alt?: string; caption?: string; size?: string; alignment?: string; verticalAlignment?: string }>;
    };
    const fallbackView = render(
      <GalleryBlock
        columns={puckGalleryProps.columns}
        images={puckGalleryProps.images}
      />,
    );
    const fallbackImgs = fallbackView.container.querySelectorAll("img");
    expect(fallbackImgs[0].style.objectFit).toBe("cover");
    expect(fallbackImgs[0].style.objectPosition).toBe("0% 15%");
    expect(fallbackImgs[1].style.objectFit).toBe("contain");
    expect(fallbackImgs[1].style.objectPosition).toBe("50% 0%");
    expect(fallbackImgs[2].style.objectFit).toBe("cover");
    expect(fallbackImgs[2].style.objectPosition).toBe("100% 85%");
  });
});
