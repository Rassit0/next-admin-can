/**
 * @jest-environment jsdom
 */
import React from "react";
import { render, fireEvent, waitFor } from "@testing-library/react";
import { NewsDetail } from "@/app/(web)/present/[slug]/news-detail";
import { NewsPreview } from "@/modules/cms/news/components/puck/NewsPreview";
import type { PublicNewsDetail } from "@/modules/portal/news/actions/news.action";

jest.mock(
  "@heroui/react",
  () => ({
    Button: ({
      children,
      onPress,
      ...rest
    }: {
      children?: React.ReactNode;
      onPress?: () => void;
      [key: string]: unknown;
    }) => (
      <button type="button" onClick={onPress} aria-label={rest["aria-label"] as string | undefined}>
        {children}
      </button>
    ),
  }),
  { virtual: true },
);

jest.mock("@puckeditor/core", () => ({
  Render: () => null,
}));

jest.mock("@/modules/cms/news/components/puck/config.server", () => ({
  serverConfig: {},
}));

jest.mock("next/image", () => ({
  __esModule: true,
  default: (props: React.ImgHTMLAttributes<HTMLImageElement> & { fill?: boolean; priority?: boolean; unoptimized?: boolean }) => {
    const { fill: _f, priority: _p, unoptimized: _u, ...rest } = props;
    void _f;
    void _p;
    void _u;
    // eslint-disable-next-line @next/next/no-img-element
    return <img {...rest} alt={rest.alt || ""} />;
  },
}));

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ children, href, ...rest }: { children: React.ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

jest.mock("@/modules/portal/home/components/particles-background", () => ({
  ParticlesBackground: () => null,
}));

function buildSampleArticle(gallery1Columns: number | string = "mosaic"): PublicNewsDetail {
  return {
    id: "news-lb-1",
    slug: "noticia-lightbox-test",
    title: "Noticia con Galerías Independientes",
    excerpt: "Resumen editorial de prueba.",
    content: "",
    imageUrl: "https://cdn.example.com/portada.jpg",
    category: "Institucional",
    categoryId: "cat-inst",
    authorName: "Prensa CAN",
    publishedAt: "2026-11-20T12:00:00.000Z",
    tags: ["CAN"],
    contentSchemaVersion: 1,
    structuredContent: {
      root: {},
      content: [
        {
          type: "Image",
          props: {
            id: "img-standalone-1",
            assetId: "asset-standalone-1",
            url: "https://cdn.example.com/individual.jpg",
            alt: "Foto individual del cuerpo",
            caption: "Epígrafe individual",
          },
        },
        {
          type: "Gallery",
          props: {
            id: "gallery-1",
            columns: gallery1Columns,
            images: [
              {
                assetId: "g1-a",
                url: "https://cdn.example.com/g1-a.jpg",
                alt: "Galería 1 - Foto A",
                caption: "G1 Caption A",
                alignment: "15%",
                verticalAlignment: "25%",
              },
              {
                assetId: "g1-b",
                url: "https://cdn.example.com/g1-b.jpg",
                alt: "Galería 1 - Foto B",
                caption: "G1 Caption B",
                size: "contain",
              },
              {
                assetId: "g1-c",
                url: "https://cdn.example.com/g1-c.jpg",
                alt: "Galería 1 - Foto C",
                caption: "G1 Caption C",
              },
            ],
          },
        },
        {
          type: "Gallery",
          props: {
            id: "gallery-2",
            columns: 3,
            images: [
              {
                assetId: "g2-x",
                url: "https://cdn.example.com/g2-x.jpg",
                alt: "Galería 2 - Foto X",
                caption: "G2 Caption X",
              },
              {
                assetId: "g2-y",
                url: "https://cdn.example.com/g2-y.jpg",
                alt: "Galería 2 - Foto Y",
                caption: "G2 Caption Y",
              },
            ],
          },
        },
      ],
    },
  };
}

describe("Integración ImageLightbox en CMS Noticias (NewsDetail, NewsPreview y DocumentRenderer)", () => {
  it("abre imagen individual sin agrupar bloques y mantiene aisladas dos galerías independientes en la misma noticia", async () => {
    const article = buildSampleArticle("mosaic");
    const { container, getByTestId, queryByTestId, getByLabelText } = render(
      <NewsDetail article={article} isPreview={false} />,
    );

    // 1. Verificar que los encuadres individuales de la galería se mantienen intactos
    const gallery1Figs = container.querySelectorAll(
      '[data-node="editorialGallery"]:nth-of-type(1) figure.editorial-gallery__item',
    );
    expect(gallery1Figs.length).toBe(3);
    expect(gallery1Figs[0].getAttribute("data-position-x")).toBe("15");
    expect(gallery1Figs[1].getAttribute("data-fit")).toBe("contain");

    // 2. Clic en imagen individual del cuerpo -> abre SOLO 1 imagen sin navegación
    const standaloneImg = container.querySelector(
      '[data-node="documentImage"] img',
    ) as HTMLImageElement;
    fireEvent.click(standaloneImg);

    await waitFor(() => {
      expect(getByTestId("image-lightbox-dialog")).toBeTruthy();
    });
    expect(queryByTestId("image-lightbox-counter")).toBeNull();
    expect(getByTestId("image-lightbox-caption").textContent).toBe("Epígrafe individual");
    expect((getByTestId("image-lightbox-image") as HTMLImageElement).src).toContain(
      "individual.jpg",
    );
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(queryByTestId("image-lightbox-dialog")).toBeNull());

    // 3. Clic en imagen 2 de Galería 1 -> abre en 2 / 3 y NO mezcla imágenes de Galería 2
    const galleries = container.querySelectorAll('[data-node="editorialGallery"]');
    expect(galleries.length).toBe(2);

    const g1Imgs = galleries[0].querySelectorAll("img");
    fireEvent.click(g1Imgs[1]);

    await waitFor(() => {
      expect(getByTestId("image-lightbox-counter").textContent).toBe("2 / 3");
    });
    expect(getByTestId("image-lightbox-caption").textContent).toBe("G1 Caption B");
    // En el Lightbox siempre se muestra completa con object-contain
    expect(getByTestId("image-lightbox-image").className).toContain("object-contain");

    fireEvent.click(getByLabelText("Imagen siguiente"));
    expect(getByTestId("image-lightbox-counter").textContent).toBe("3 / 3");
    expect(getByTestId("image-lightbox-caption").textContent).toBe("G1 Caption C");

    // Siguiente circular vuelve a G1 Caption A (jamás salta a Galería 2)
    fireEvent.click(getByLabelText("Imagen siguiente"));
    expect(getByTestId("image-lightbox-counter").textContent).toBe("1 / 3");
    expect(getByTestId("image-lightbox-caption").textContent).toBe("G1 Caption A");

    fireEvent.click(getByLabelText("Cerrar vista previa"));
    await waitFor(() => expect(queryByTestId("image-lightbox-dialog")).toBeNull());

    // 4. Clic en imagen 1 de Galería 2 -> abre en 1 / 2 exclusivamente con Galería 2
    const g2Imgs = galleries[1].querySelectorAll("img");
    fireEvent.click(g2Imgs[0]);

    await waitFor(() => {
      expect(getByTestId("image-lightbox-counter").textContent).toBe("1 / 2");
    });
    expect(getByTestId("image-lightbox-caption").textContent).toBe("G2 Caption X");
  });

  it.each([
    ["Grid 2", 2],
    ["Grid 3", 3],
    ["Grid 4", 4],
    ["Mosaic", "mosaic"],
    ["Mosaic Bento", "mosaic-bento"],
    ["Strip", "strip"],
  ])("funciona correctamente en composición %s", async (_label, cols) => {
    const { container, getByTestId } = render(
      <NewsDetail article={buildSampleArticle(cols)} isPreview={false} />,
    );
    const firstGalleryImg = container.querySelector(
      '[data-node="editorialGallery"] img',
    ) as HTMLImageElement;
    fireEvent.click(firstGalleryImg);

    await waitFor(() => {
      expect(getByTestId("image-lightbox-counter").textContent).toBe("1 / 3");
    });
  });

  it("en NewsPreview, presionar Escape cierra únicamente ImageLightbox sin cerrar el overlay de Vista Previa", async () => {
    const onClosePreview = jest.fn();
    const { container, getByTestId, queryByTestId } = render(
      <NewsPreview
        article={buildSampleArticle(2)}
        isDirty={false}
        onClose={onClosePreview}
      />,
    );

    // Abrir Lightbox sobre imagen individual dentro de NewsPreview
    const standaloneImg = container.querySelector(
      '[data-node="documentImage"] img',
    ) as HTMLImageElement;
    fireEvent.click(standaloneImg);

    await waitFor(() => {
      expect(getByTestId("image-lightbox-dialog")).toBeTruthy();
    });

    // Escape cierra SOLO el Lightbox; onClosePreview NO debe invocarse
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(queryByTestId("image-lightbox-dialog")).toBeNull();
    });
    expect(onClosePreview).not.toHaveBeenCalled();

    // Un segundo Escape (ya sin Lightbox abierto) sí cierra NewsPreview
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClosePreview).toHaveBeenCalledTimes(1);
  });
});
