/**
 * @jest-environment jsdom
 */
import React from "react";
import { render, fireEvent, waitFor } from "@testing-library/react";
import {
  ImageLightbox,
  useImageLightbox,
  normalizeLightboxImages,
  resolveInitialLightboxIndex,
  getNextLightboxIndex,
  shouldUseUnoptimizedImage,
  type LightboxImageItem,
} from "../index";

jest.mock("next/image", () => ({
  __esModule: true,
  default: React.forwardRef(function MockNextImage(
    props: React.ImgHTMLAttributes<HTMLImageElement> & {
      fill?: boolean;
      priority?: boolean;
      unoptimized?: boolean;
      sizes?: string;
    },
    ref: React.ForwardedRef<HTMLImageElement>,
  ) {
    const { fill, priority, unoptimized, sizes, ...rest } = props;
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        ref={ref}
        {...rest}
        alt={rest.alt || ""}
        data-next-image="true"
        data-fill={fill ? "true" : undefined}
        data-priority={priority ? "true" : undefined}
        data-unoptimized={unoptimized ? "true" : "false"}
        sizes={sizes}
      />
    );
  }),
}));

describe("ImageLightbox — Utilidades puras de normalización y navegación", () => {
  it("normaliza imagen individual y colecciones filtrando entradas inválidas", () => {
    expect(normalizeLightboxImages({ src: "https://cdn.example.com/a.jpg", alt: "Foto A" })).toEqual([
      { id: undefined, src: "https://cdn.example.com/a.jpg", alt: "Foto A", caption: undefined },
    ]);

    expect(
      normalizeLightboxImages(null, [
        { id: "1", src: "https://cdn.example.com/1.jpg", alt: "Uno", caption: "  Pie 1  " },
        { id: "bad", src: "   " },
        { id: "2", src: "https://cdn.example.com/2.jpg" },
      ]),
    ).toEqual([
      { id: "1", src: "https://cdn.example.com/1.jpg", alt: "Uno", caption: "Pie 1" },
      { id: "2", src: "https://cdn.example.com/2.jpg", alt: "", caption: undefined },
    ]);
  });

  it("resuelve índice inicial por ID o índice acotado y navega circular o acotadamente", () => {
    const list: LightboxImageItem[] = [
      { id: "a", src: "/a.jpg" },
      { id: "b", src: "/b.jpg" },
      { id: "c", src: "/c.jpg" },
    ];
    expect(resolveInitialLightboxIndex(list, 0, "c")).toBe(2);
    expect(resolveInitialLightboxIndex(list, 99)).toBe(2);
    expect(resolveInitialLightboxIndex(list, -3)).toBe(0);

    expect(getNextLightboxIndex(2, 1, 3, true)).toBe(0);
    expect(getNextLightboxIndex(0, -1, 3, true)).toBe(2);
    expect(getNextLightboxIndex(2, 1, 3, false)).toBe(2);
    expect(getNextLightboxIndex(0, -1, 3, false)).toBe(0);
  });

  it("decide correctamente cuándo activar optimización de next/image y cuándo usar unoptimized", () => {
    // Dominios autorizados de Gestión360 (Cloudflare R2, localhost, rutas relativas) -> OPTIMIZADOS
    expect(
      shouldUseUnoptimizedImage(
        "https://pub-38a41e7136394ef3bc6fbee7f3f957b7.r2.dev/news/abc.jpg",
      ),
    ).toBe(false);
    expect(shouldUseUnoptimizedImage("/images/crest.png")).toBe(false);
    expect(shouldUseUnoptimizedImage("http://localhost:3001/uploads/a.png")).toBe(false);

    // Previsualizaciones locales en memoria -> unoptimized
    expect(shouldUseUnoptimizedImage("blob:http://localhost:3000/1234")).toBe(true);
    expect(shouldUseUnoptimizedImage("data:image/png;base64,iVBORw0KGgo=")).toBe(true);

    // URLs firmadas / tokens temporales -> unoptimized
    expect(
      shouldUseUnoptimizedImage(
        "https://bucket.example.com/private/doc.png?X-Amz-Signature=abc123",
      ),
    ).toBe(true);
    expect(
      shouldUseUnoptimizedImage("https://api.example.com/file.png?token=xyz"),
    ).toBe(true);

    // Override explícito del consumidor
    expect(
      shouldUseUnoptimizedImage(
        "https://pub-38a41e7136394ef3bc6fbee7f3f957b7.r2.dev/news/abc.jpg",
        true,
      ),
    ).toBe(true);
  });
});

describe("ImageLightbox — Componente independiente y reutilizable (sin dependencias del CMS)", () => {
  const PHOTOS: LightboxImageItem[] = [
    { id: "p1", src: "https://cdn.example.com/p1.png", alt: "Foto 1", caption: "Primer epígrafe" },
    { id: "p2", src: "https://cdn.example.com/p2.png", alt: "Foto 2", caption: "Segundo epígrafe" },
    { id: "p3", src: "https://cdn.example.com/p3.png", alt: "Foto 3" },
  ];

  it("abre una imagen individual sin controles de colección, muestra caption, y no cierra al hacer clic en la imagen", () => {
    const onClose = jest.fn();
    const { getByTestId, queryByTestId, queryByLabelText, getByLabelText } = render(
      <ImageLightbox
        isOpen={true}
        onClose={onClose}
        image={{ src: "https://cdn.example.com/avatar.png", alt: "Socio CAN", caption: "Foto de perfil" }}
      />,
    );

    const dialog = getByTestId("image-lightbox-dialog");
    expect(dialog.getAttribute("role")).toBe("dialog");
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(queryByTestId("image-lightbox-counter")).toBeNull();
    expect(queryByLabelText("Imagen anterior")).toBeNull();
    expect(queryByLabelText("Imagen siguiente")).toBeNull();
    expect(getByTestId("image-lightbox-caption").textContent).toBe("Foto de perfil");

    const img = getByTestId("image-lightbox-image") as HTMLImageElement;
    expect(img.getAttribute("data-next-image")).toBe("true");
    expect(img.getAttribute("data-fill")).toBe("true");
    expect(img.getAttribute("data-unoptimized")).toBe("false");
    expect(img.getAttribute("sizes")).toContain("86vw");
    expect(img.className).toContain("object-contain");
    expect(img.alt).toBe("Socio CAN");

    // Clic sobre la imagen o el escenario NO debe cerrar
    fireEvent.click(img);
    fireEvent.click(getByTestId("image-lightbox-stage"));
    expect(onClose).not.toHaveBeenCalled();

    // Clic sobre el botón cerrar SÍ cierra
    fireEvent.click(getByLabelText("Cerrar visualizador"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("cierra al hacer clic en el fondo oscuro exterior y con Escape sin disparar Escape del contenedor padre", () => {
    const parentEscHandler = jest.fn();
    window.addEventListener("keydown", parentEscHandler);

    const onClose = jest.fn();
    const { getByTestId } = render(
      <ImageLightbox
        isOpen={true}
        onClose={onClose}
        images={PHOTOS}
        initialIndex={0}
      />,
    );

    // Escape en fase de captura cierra el Lightbox y evita propagación al padre
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(parentEscHandler).not.toHaveBeenCalled();

    // Clic en fondo exterior también cierra
    fireEvent.click(getByTestId("image-lightbox-dialog"));
    expect(onClose).toHaveBeenCalledTimes(2);

    window.removeEventListener("keydown", parentEscHandler);
  });

  it("permite navegación anterior/siguiente, circular, por teclado y por gestos táctiles", () => {
    const onIndexChange = jest.fn();
    const { getByTestId, getByLabelText, queryByTestId } = render(
      <ImageLightbox
        isOpen={true}
        onClose={jest.fn()}
        images={PHOTOS}
        initialImageId="p2"
        onIndexChange={onIndexChange}
      />,
    );

    expect(getByTestId("image-lightbox-counter").textContent).toBe("2 / 3");
    expect(getByTestId("image-lightbox-caption").textContent).toBe("Segundo epígrafe");

    // Botón siguiente -> 3 / 3 (sin caption)
    fireEvent.click(getByLabelText("Imagen siguiente"));
    expect(getByTestId("image-lightbox-counter").textContent).toBe("3 / 3");
    expect(queryByTestId("image-lightbox-caption")).toBeNull();

    // Circular con teclado ArrowRight -> 1 / 3
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(getByTestId("image-lightbox-counter").textContent).toBe("1 / 3");
    expect(getByTestId("image-lightbox-caption").textContent).toBe("Primer epígrafe");

    // Circular hacia atrás con ArrowLeft -> 3 / 3
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(getByTestId("image-lightbox-counter").textContent).toBe("3 / 3");

    // Gesto táctil swipe hacia la izquierda -> avanza a 1 / 3
    const stageWrapper = getByTestId("image-lightbox-stage").parentElement!;
    fireEvent.touchStart(stageWrapper, { touches: [{ clientX: 300, clientY: 200 }] });
    fireEvent.touchEnd(stageWrapper, { changedTouches: [{ clientX: 180, clientY: 205 }] });
    expect(getByTestId("image-lightbox-counter").textContent).toBe("1 / 3");

    // Gesto táctil swipe hacia la derecha -> retrocede a 3 / 3
    fireEvent.touchStart(stageWrapper, { touches: [{ clientX: 100, clientY: 200 }] });
    fireEvent.touchEnd(stageWrapper, { changedTouches: [{ clientX: 240, clientY: 198 }] });
    expect(getByTestId("image-lightbox-counter").textContent).toBe("3 / 3");
    expect(onIndexChange).toHaveBeenCalled();
  });

  it("gestiona estados de carga, error y recuperación mediante Reintentar", () => {
    const { getByTestId, queryByTestId, getByRole } = render(
      <ImageLightbox
        isOpen={true}
        onClose={jest.fn()}
        image={{ src: "https://cdn.example.com/broken.png", alt: "Rota" }}
      />,
    );

    // Estado inicial cargando
    expect(getByTestId("image-lightbox-loading")).toBeTruthy();

    // Error de carga
    fireEvent.error(getByTestId("image-lightbox-image"));
    expect(getByTestId("image-lightbox-error")).toBeTruthy();
    expect(queryByTestId("image-lightbox-loading")).toBeNull();

    // Reintentar vuelve a montar <img> y completar onLoad
    fireEvent.click(getByRole("button", { name: "Reintentar" }));
    const retriedImg = getByTestId("image-lightbox-image");
    fireEvent.load(retriedImg);
    expect(queryByTestId("image-lightbox-loading")).toBeNull();
    expect(queryByTestId("image-lightbox-error")).toBeNull();
    expect(retriedImg.className).toContain("opacity-100");
  });

  it("funciona mediante el hook useImageLightbox y restaura el foco al botón activador al cerrar", async () => {
    function GenericModuleConsumer() {
      const lightbox = useImageLightbox();
      return (
        <div>
          <button
            type="button"
            data-testid="open-single-btn"
            onClick={() =>
              lightbox.openImage({ src: "https://cdn.example.com/doc.png", alt: "Documento" })
            }
          >
            Ver documento
          </button>
          <button
            type="button"
            data-testid="open-gallery-btn"
            onClick={() => lightbox.openGallery(PHOTOS, "p3")}
          >
            Ver colección
          </button>
          <ImageLightbox {...lightbox.lightboxProps} />
        </div>
      );
    }

    const { getByTestId, queryByTestId } = render(<GenericModuleConsumer />);
    const triggerBtn = getByTestId("open-gallery-btn");
    triggerBtn.focus();
    expect(document.activeElement).toBe(triggerBtn);

    fireEvent.click(triggerBtn);
    await waitFor(() => {
      expect(getByTestId("image-lightbox-counter").textContent).toBe("3 / 3");
    });

    // Cerrar con Escape debe restaurar foco al botón activador
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(queryByTestId("image-lightbox-dialog")).toBeNull();
      expect(document.activeElement).toBe(triggerBtn);
    });
  });
});
