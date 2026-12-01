/**
 * @jest-environment jsdom
 */

import {
  serializeNodesToHtml,
  documentEditorToNewsPayload,
  newsToDocumentEditorContent,
} from "../adapters/document-news-adapter";
import {
  type DocumentJSON,
  MAX_EDITORIAL_GALLERY_IMAGES,
} from "@/ui/components/document-editor";

describe("Fase 4.3: Adaptador Editorial y Persistencia de Galerías (document-news-adapter)", () => {
  describe("1. serializeNodesToHtml con Galerías Editoriales", () => {
    it("serializa un nodo editorialGallery a HTML semántico completo", () => {
      const nodes = [
        {
          type: "paragraph",
          content: [{ type: "text", text: "Introducción a la galería" }],
        },
        {
          type: "editorialGallery",
          attrs: {
            layout: "grid",
            columns: 2,
            gap: "medium",
            images: [
              {
                id: "img-1",
                assetId: "ast-001",
                src: "https://storage.googleapis.com/can-bucket/news/photo1.jpg",
                alt: "Vista aérea",
                caption: "Foto tomada con dron",
              },
              {
                id: "img-2",
                assetId: "ast-002",
                src: "https://storage.googleapis.com/can-bucket/news/photo2.jpg",
                alt: "Edificio principal",
                caption: "Entrada restaurada",
              },
            ],
          },
        },
        {
          type: "paragraph",
          content: [{ type: "text", text: "Conclusión posterior" }],
        },
      ];

      const html = serializeNodesToHtml(nodes);

      expect(html).toContain("<p>Introducción a la galería</p>");
      expect(html).toContain('class="editorial-gallery editorial-gallery--grid editorial-gallery--cols-2 editorial-gallery--gap-medium"');
      expect(html).toContain('data-node="editorialGallery"');
      expect(html).toContain('data-layout="grid"');
      expect(html).toContain('data-columns="2"');
      expect(html).toContain('data-asset-id="ast-001"');
      expect(html).toContain('alt="Vista aérea"');
      expect(html).toContain("<figcaption>Foto tomada con dron</figcaption>");
      expect(html).toContain('data-asset-id="ast-002"');
      expect(html).toContain("<figcaption>Entrada restaurada</figcaption>");
      expect(html).toContain("<p>Conclusión posterior</p>");
    });
  });

  describe("2. documentEditorToNewsPayload (Guardado hacia Contrato Puck y Backend)", () => {
    it("transforma un editorialGallery en un bloque Puck de tipo Gallery compatible con NestJS", () => {
      const canonicalDoc: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        doc: {
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Párrafo previo" }],
            },
            {
              type: "editorialGallery",
              attrs: {
                layout: "grid",
                columns: 3,
                gap: "wide",
                images: [
                  {
                    id: "g1",
                    assetId: "uuid-asset-1",
                    src: "https://storage.googleapis.com/can/pic1.jpg",
                    alt: "Imagen 1",
                    caption: "Epígrafe 1",
                  },
                  {
                    id: "g2",
                    assetId: "uuid-asset-2",
                    src: "https://storage.googleapis.com/can/pic2.jpg",
                    alt: "Imagen 2",
                    caption: "Epígrafe 2",
                  },
                ],
              },
            },
            {
              type: "paragraph",
              content: [{ type: "text", text: "Párrafo siguiente" }],
            },
          ],
        },
      };

      const payload = documentEditorToNewsPayload({
        json: canonicalDoc,
        html: "<p>rendered</p>",
      });

      // Bloques Puck resultantes: RichText -> Gallery -> RichText
      expect(payload.structuredContent.content).toHaveLength(3);

      const galleryBlock = payload.structuredContent.content[1]!;
      expect(galleryBlock.type).toBe("Gallery");
      expect(galleryBlock.props?.id).toMatch(/^gallery-/);
      expect(galleryBlock.props?.columns).toBe(3);
      expect(galleryBlock.props?.layout).toBe("grid");
      expect(galleryBlock.props?.gap).toBe("wide");

      const images = galleryBlock.props?.images as Array<Record<string, unknown>>;
      expect(images).toHaveLength(2);
      expect(images[0]).toEqual({
        assetId: "uuid-asset-1",
        url: "https://storage.googleapis.com/can/pic1.jpg",
        alt: "Imagen 1",
        caption: "Epígrafe 1",
      });
      expect(images[1]).toEqual({
        assetId: "uuid-asset-2",
        url: "https://storage.googleapis.com/can/pic2.jpg",
        alt: "Imagen 2",
        caption: "Epígrafe 2",
      });

      // Registro de assetIds para NestJS NewsService
      expect(payload.assetIds).toContain("uuid-asset-1");
      expect(payload.assetIds).toContain("uuid-asset-2");

      // Extracción a derivedPlainText para búsqueda y SEO
      expect(payload.derivedPlainText).toContain("Epígrafe 1");
      expect(payload.derivedPlainText).toContain("Epígrafe 2");
    });

    it("maneja layouts de Mosaico y Tira asignando el valor adecuado a columns", () => {
      const mosaicDoc: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        doc: {
          type: "doc",
          content: [
            {
              type: "editorialGallery",
              attrs: {
                layout: "mosaic",
                columns: 3,
                gap: "medium",
                images: [
                  { id: "m1", assetId: "ast-m1", src: "https://can/m1.jpg", alt: "Mosaico 1" },
                  { id: "m2", assetId: "ast-m2", src: "https://can/m2.jpg", alt: "Mosaico 2" },
                ],
              },
            },
          ],
        },
      };

      const payload = documentEditorToNewsPayload({
        json: mosaicDoc,
        html: "<p>rendered</p>",
      });
      const block0 = payload.structuredContent.content[0]!;
      expect(block0.type).toBe("Gallery");
      expect(block0.props?.columns).toBe("mosaic");
      expect(block0.props?.layout).toBe("mosaic");
    });

    it("omite imágenes sin assetId persistible o con blob: / data: temporales", () => {
      const docWithInvalid: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        doc: {
          type: "doc",
          content: [
            {
              type: "editorialGallery",
              attrs: {
                layout: "grid",
                columns: 2,
                gap: "medium",
                images: [
                  { id: "valid", assetId: "ast-valid", src: "https://can/valid.jpg", alt: "Válida" },
                  { id: "blob", assetId: "ast-blob", src: "blob:http://localhost/123", alt: "Blob" },
                  { id: "no-asset", assetId: "", src: "https://can/external.jpg", alt: "Sin Asset" },
                ],
              },
            },
          ],
        },
      };

      const payload = documentEditorToNewsPayload({
        json: docWithInvalid,
        html: "<p>rendered</p>",
      });
      const galleryBlock = payload.structuredContent.content[0]!;
      const images = galleryBlock.props?.images as Array<Record<string, unknown>>;
      expect(images).toHaveLength(1);
      expect(images[0]?.assetId).toBe("ast-valid");
      expect(payload.assetIds).toEqual(["ast-valid"]);
    });

    it("omite galerías vacías para no generar bloques huérfanos o inválidos", () => {
      const emptyDoc: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        doc: {
          type: "doc",
          content: [
            {
              type: "editorialGallery",
              attrs: {
                layout: "grid",
                columns: 2,
                gap: "medium",
                images: [],
              },
            },
          ],
        },
      };

      const payload = documentEditorToNewsPayload({
        json: emptyDoc,
        html: "<p>rendered</p>",
      });
      // Como no hay imágenes ni contenido textual, se deja el bloque fallback RichText vacío
      const fallbackBlock = payload.structuredContent.content[0]!;
      expect(fallbackBlock.type).toBe("RichText");
      expect(fallbackBlock.props?.text).toBe("");
      expect(payload.assetIds).toHaveLength(0);
    });
  });

  describe("3. newsToDocumentEditorContent (Recuperación y Rehidratación en DocumentEditor)", () => {
    it("reconstruye una galería editorial como nodo cohesivo sin descomponer en figuras individuales", () => {
      const puckPayload = {
        structuredContent: {
          content: [
            {
              type: "RichText",
              props: {
                id: "text-1",
                text: "<p>Primer párrafo</p>",
              },
            },
            {
              type: "Gallery",
              props: {
                id: "gallery-123",
                columns: 3,
                layout: "grid",
                gap: "wide",
                images: [
                  {
                    assetId: "ast-10",
                    url: "https://cdn/pic10.jpg",
                    alt: "Foto 10",
                    caption: "Texto 10",
                  },
                  {
                    assetId: "ast-20",
                    url: "https://cdn/pic20.jpg",
                    alt: "Foto 20",
                    caption: "Texto 20",
                  },
                ],
              },
            },
            {
              type: "RichText",
              props: {
                id: "text-2",
                text: "<p>Segundo párrafo</p>",
              },
            },
          ],
          root: { props: { title: "Noticia de prueba" } },
        },
      };

      const result = newsToDocumentEditorContent(puckPayload);
      expect(typeof result.initialContent).toBe("string");
      const htmlContent = result.initialContent as string;

      expect(htmlContent).toContain("<p>Primer párrafo</p>");
      expect(htmlContent).toContain('data-node="editorialGallery"');
      expect(htmlContent).toContain('data-layout="grid"');
      expect(htmlContent).toContain('data-columns="3"');
      expect(htmlContent).toContain('data-gap="wide"');
      expect(htmlContent).toContain('data-asset-id="ast-10"');
      expect(htmlContent).toContain('data-asset-id="ast-20"');
      expect(htmlContent).toContain("<figcaption>Texto 10</figcaption>");
      expect(htmlContent).toContain("<figcaption>Texto 20</figcaption>");
      expect(htmlContent).toContain("<p>Segundo párrafo</p>");
    });

    it("interpreta columns = 'mosaic' y columns = 'strip' adecuadamente", () => {
      const mosaicPuck = {
        structuredContent: {
          content: [
            {
              type: "Gallery",
              props: {
                id: "gallery-mosaic",
                columns: "mosaic",
                images: [
                  { assetId: "m-1", url: "https://cdn/m1.jpg", alt: "M1" },
                ],
              },
            },
          ],
          root: { props: { title: "Mosaico" } },
        },
      };

      const result = newsToDocumentEditorContent(mosaicPuck);
      expect(typeof result.initialContent).toBe("string");
      const html = result.initialContent as string;
      expect(html).toContain('data-layout="mosaic"');
    });
  });

  describe("4. Fidelidad Bidireccional de Guardado y Rehidratación (Roundtrip)", () => {
    it("preserva todas las propiedades de la galería tras el ciclo de guardado y recarga", () => {
      // 1. Entrada original en DocumentEditor
      const initialDoc: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        doc: {
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Texto inicial" }],
            },
            {
              type: "editorialGallery",
              attrs: {
                layout: "mosaic",
                columns: 3,
                gap: "compact",
                images: [
                  {
                    id: "item-1",
                    assetId: "ast-01",
                    src: "https://can.org/img1.jpg",
                    alt: "Alt 1",
                    caption: "Cap 1",
                  },
                  {
                    id: "item-2",
                    assetId: "ast-02",
                    src: "https://can.org/img2.jpg",
                    alt: "Alt 2",
                    caption: "Cap 2",
                  },
                ],
              },
            },
          ],
        },
      };

      // 2. Guardado -> Genera payload Puck
      const newsPayload = documentEditorToNewsPayload({
        json: initialDoc,
        html: "<p>rendered</p>",
      });

      // 3. Simulación de recuperación de backend desde bloques Puck (omitiendo documentJSON de root para probar adapter puro)
      const puckOnlyPayload = {
        structuredContent: {
          content: newsPayload.structuredContent.content,
          root: { props: {} },
        },
      };
      const result = newsToDocumentEditorContent(puckOnlyPayload);
      expect(typeof result.initialContent).toBe("string");
      const reloadedHtml = result.initialContent as string;

      // 4. Verificación de integridad en HTML rehidratado
      expect(reloadedHtml).toContain('data-node="editorialGallery"');
      expect(reloadedHtml).toContain('data-layout="mosaic"');
      expect(reloadedHtml).toContain('data-gap="compact"');
      expect(reloadedHtml).toContain('data-asset-id="ast-01"');
      expect(reloadedHtml).toContain('data-asset-id="ast-02"');
      expect(reloadedHtml).toContain("<figcaption>Cap 1</figcaption>");
      expect(reloadedHtml).toContain("<figcaption>Cap 2</figcaption>");
    });
  });

  describe("5. Protección del Límite Máximo de 20 Imágenes en Adaptador (Fase 4.3.1)", () => {
    function generateDocWithImages(imageCount: number): DocumentJSON {
      return {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        doc: {
          type: "doc",
          content: [
            {
              type: "editorialGallery",
              attrs: {
                layout: "grid",
                columns: 2,
                gap: "medium",
                images: Array.from({ length: imageCount }, (_, i) => ({
                  id: `img-${i + 1}`,
                  assetId: `ast-${i + 1}`,
                  src: `https://can.org/img-${i + 1}.jpg`,
                  alt: `Foto ${i + 1}`,
                  caption: `Epígrafe ${i + 1}`,
                })),
              },
            },
          ],
        },
      };
    }

    it("Adaptador recibe 20 imágenes: Serialización válida sin truncamiento", () => {
      const doc20 = generateDocWithImages(MAX_EDITORIAL_GALLERY_IMAGES);
      const payload = documentEditorToNewsPayload({
        json: doc20,
        html: "<p>html</p>",
      });

      expect(payload.structuredContent.content).toHaveLength(1);
      const galleryBlock = payload.structuredContent.content[0]!;
      expect(galleryBlock.type).toBe("Gallery");

      const images = galleryBlock.props?.images as Array<Record<string, unknown>>;
      expect(images).toHaveLength(20);
      expect(payload.assetIds).toHaveLength(20);
    });

    it("Adaptador recibe 21 imágenes: Rechaza y reporta la entrada inválida con error explícito", () => {
      const doc21 = generateDocWithImages(21);
      expect(() =>
        documentEditorToNewsPayload({
          json: doc21,
          html: "<p>html</p>",
        }),
      ).toThrow(
        /Galería editorial inválida: contiene 21 imágenes, superando el límite máximo permitido de 20 imágenes por galería/,
      );
    });
  });

  describe("6. Fase 4.3.2: Consolidación de Galerías - 4 Columnas, Strip y Mosaic", () => {
    it("serializa editorialGallery con 4 columnas a HTML semántico", () => {
      const nodes = [
        {
          type: "editorialGallery",
          attrs: {
            layout: "grid",
            columns: 4,
            gap: "compact",
            images: [
              {
                id: "img-1",
                assetId: "ast-4col-1",
                src: "https://can.org/img1.jpg",
                alt: "Foto 1",
                caption: "Cap 1",
              },
            ],
          },
        },
      ];

      const html = serializeNodesToHtml(nodes);
      expect(html).toContain('class="editorial-gallery editorial-gallery--grid editorial-gallery--cols-4 editorial-gallery--gap-compact"');
      expect(html).toContain('data-columns="4"');
      expect(html).toContain('data-layout="grid"');
      expect(html).toContain('data-gap="compact"');
    });

    it("transforma editorialGallery de 4 columnas a bloque Puck Gallery con columns: 4", () => {
      const doc: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        doc: {
          type: "doc",
          content: [
            {
              type: "editorialGallery",
              attrs: {
                layout: "grid",
                columns: 4,
                gap: "wide",
                images: [
                  {
                    id: "item-1",
                    assetId: "asset-4-1",
                    src: "https://can.org/col4.jpg",
                    alt: "Foto columna 4",
                  },
                ],
              },
            },
          ],
        },
      };

      const payload = documentEditorToNewsPayload({
        json: doc,
        html: "<p>html</p>",
      });

      const block = payload.structuredContent.content[0]!;
      expect(block.type).toBe("Gallery");
      expect(block.props?.columns).toBe(4);
      expect(block.props?.layout).toBe("grid");
      expect(block.props?.gap).toBe("wide");
    });

    it("recupera bloque Puck Gallery con 4 columnas hacia DocumentEditor preservando columns: 4", () => {
      const puckPayload = {
        title: "Noticia con galería de 4 columnas",
        slug: "noticia-galeria-4-columnas",
        status: "DRAFT" as const,
        structuredContent: {
          content: [
            {
              type: "Gallery" as const,
              props: {
                id: "gal-4cols",
                columns: 4,
                layout: "grid",
                gap: "compact",
                images: [
                  {
                    assetId: "ast-rec-1",
                    url: "https://can.org/recovered1.jpg",
                    alt: "Recuperada 1",
                    caption: "Pie 1",
                  },
                ],
              },
            },
          ],
          root: {},
        },
      };

      const { initialContent } = newsToDocumentEditorContent(puckPayload);
      const reloadedHtml = initialContent as string;
      expect(reloadedHtml).toContain('class="editorial-gallery editorial-gallery--grid editorial-gallery--cols-4 editorial-gallery--gap-compact"');
      expect(reloadedHtml).toContain('data-columns="4"');
      expect(reloadedHtml).toContain('data-layout="grid"');
    });

    it("recupera bloque Puck Gallery con layout Strip hacia DocumentEditor", () => {
      const puckPayload = {
        title: "Noticia Strip",
        slug: "noticia-strip",
        status: "DRAFT" as const,
        structuredContent: {
          content: [
            {
              type: "Gallery" as const,
              props: {
                id: "gal-strip",
                columns: "strip",
                layout: "strip",
                gap: "medium",
                images: [
                  {
                    assetId: "ast-strip-1",
                    url: "https://can.org/strip1.jpg",
                    alt: "Strip 1",
                  },
                ],
              },
            },
          ],
          root: {},
        },
      };

      const { initialContent } = newsToDocumentEditorContent(puckPayload);
      const reloadedHtml = initialContent as string;
      expect(reloadedHtml).toContain('class="editorial-gallery editorial-gallery--strip editorial-gallery--cols-2 editorial-gallery--gap-medium"');
      expect(reloadedHtml).toContain('data-layout="strip"');
    });
  });
});
