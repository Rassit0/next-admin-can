/**
 * @jest-environment jsdom
 */

import {
  generateBlockId,
  extractPlainTextFromNode,
  serializeNodesToHtml,
  newsToDocumentEditorContent,
  documentEditorToNewsPayload,
} from "../adapters/document-news-adapter";
import type { DocumentJSON } from "@/ui/components/document-editor/types/document-schema";

describe("document-news-adapter", () => {
  describe("generateBlockId", () => {
    it("generates unique ids with prefix", () => {
      const id1 = generateBlockId("heading");
      const id2 = generateBlockId("heading");
      expect(id1).toMatch(/^heading-/);
      expect(id2).toMatch(/^heading-/);
      expect(id1).not.toBe(id2);
    });
  });

  describe("extractPlainTextFromNode and serializeNodesToHtml", () => {
    it("extracts plain text from nested nodes", () => {
      const node = {
        type: "paragraph",
        content: [
          { type: "text", text: "Hola " },
          { type: "text", text: "Mundo", marks: [{ type: "bold" }] },
        ],
      };
      expect(extractPlainTextFromNode(node)).toBe("Hola Mundo");
    });

    it("serializes formatted nodes to HTML safely", () => {
      const nodes = [
        {
          type: "paragraph",
          attrs: { textAlign: "center" },
          content: [
            { type: "text", text: "Texto con " },
            { type: "text", text: "negrita", marks: [{ type: "bold" }] },
            {
              type: "text",
              text: " y enlace",
              marks: [{ type: "link", attrs: { href: "https://ejemplo.com" } }],
            },
          ],
        },
        {
          type: "bulletList",
          content: [
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "Elemento 1" }],
                },
              ],
            },
          ],
        },
      ];

      const html = serializeNodesToHtml(nodes);
      expect(html).toContain('style="text-align: center"');
      expect(html).toContain("<strong>negrita</strong>");
      expect(html).toContain('<a href="https://ejemplo.com"> y enlace</a>');
      expect(html).toContain("<ul><li><p>Elemento 1</p></li></ul>");
    });

    it("serializa estilos de espaciado marginTop y marginBottom en el atributo style inline", () => {
      const nodes = [
        {
          type: "paragraph",
          attrs: { marginTop: "16px", marginBottom: "24px" },
          content: [{ type: "text", text: "Párrafo con espaciado vertical" }],
        },
        {
          type: "paragraph",
          attrs: { marginTop: "0px", marginBottom: "0" },
          content: [{ type: "text", text: "Párrafo con espaciado nulo" }],
        },
      ];

      const html = serializeNodesToHtml(nodes);
      expect(html).toContain('style="margin-top: 16px; margin-bottom: 24px"');
      // No debe emitir margin-top ni margin-bottom con 0px / 0
      expect(html).toContain("<p>Párrafo con espaciado nulo</p>");
    });

    it("serializa indentación indentLeft, indentRight y firstLineIndent con estilos y data-attributes canónicos", () => {
      const nodes = [
        {
          type: "paragraph",
          attrs: {
            indentLeft: 2,
            indentRight: 1,
            firstLineIndent: 1,
          },
          content: [{ type: "text", text: "Párrafo con sangría completa" }],
        },
        {
          type: "paragraph",
          attrs: {
            firstLineIndent: "32px",
          },
          content: [{ type: "text", text: "Párrafo con sangría primera línea en px" }],
        },
      ];

      const html = serializeNodesToHtml(nodes);
      // Nivel 2 * 24px = 48px, Nivel 1 * 24px = 24px, firstLineIndent 1 * 24px = 24px
      expect(html).toContain('margin-left: 48px');
      expect(html).toContain('margin-right: 24px');
      expect(html).toContain('text-indent: 24px');
      expect(html).toContain('data-indent-left="2"');
      expect(html).toContain('data-indent-right="1"');
      expect(html).toContain('data-first-line-indent="24px"');

      // firstLineIndent string "32px"
      expect(html).toContain('text-indent: 32px');
      expect(html).toContain('data-first-line-indent="32px"');
    });

    it("combina alineación, interlineado, márgenes e indentación de forma segura", () => {
      const nodes = [
        {
          type: "paragraph",
          attrs: {
            textAlign: "justify",
            lineHeight: "1.75",
            marginTop: "12px",
            marginBottom: "18px",
            indentLeft: 1,
          },
          content: [{ type: "text", text: "Párrafo con estilo compuesto" }],
        },
      ];

      const html = serializeNodesToHtml(nodes);
      expect(html).toContain(
        'style="text-align: justify; line-height: 1.75; margin-top: 12px; margin-bottom: 18px; margin-left: 24px"',
      );
      expect(html).toContain('data-indent-left="1"');
    });
  });

  describe("newsToDocumentEditorContent", () => {
    it("returns empty content if news is empty or undefined", () => {
      expect(newsToDocumentEditorContent(null)).toEqual({
        initialContent: "",
        isStructured: false,
      });
      expect(newsToDocumentEditorContent({})).toEqual({
        initialContent: "",
        isStructured: false,
      });
    });

    it("restores DocumentJSON directly when root.props.documentJSON exists", () => {
      const canonicalDoc: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        doc: {
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Contenido directo" }],
            },
          ],
        },
      };

      const result = newsToDocumentEditorContent({
        structuredContent: {
          root: {
            props: {
              documentJSON: canonicalDoc,
            },
          },
          content: [],
        },
      });

      expect(result.isStructured).toBe(true);
      expect(result.initialContent).toEqual(canonicalDoc);
    });

    it("transforms Puck v1 blocks to HTML with appropriate markup and attributes", () => {
      const puckContent = [
        {
          type: "Heading",
          props: { id: "h-1", text: "Título Noticia", level: "h2" },
        },
        {
          type: "RichText",
          props: { id: "r-1", text: "<p>Primer párrafo de prueba.</p>" },
        },
        {
          type: "Image",
          props: {
            id: "img-1",
            assetId: "asset-123",
            url: "https://ejemplo.com/foto.jpg",
            alt: "Foto del partido",
            caption: "Estadio lleno",
            alignment: "center",
            size: "80%",
          },
        },
        {
          type: "Quote",
          props: { id: "q-1", quote: "Gran victoria", author: "El DT" },
        },
        {
          type: "Divider",
          props: { id: "d-1" },
        },
      ];

      const result = newsToDocumentEditorContent({
        structuredContent: {
          root: { props: {} },
          content: puckContent,
        },
      });

      expect(result.isStructured).toBe(true);
      const html = result.initialContent as string;
      expect(html).toContain("<h2>Título Noticia</h2>");
      expect(html).toContain("<p>Primer párrafo de prueba.</p>");
      expect(html).toContain('data-node="documentImage"');
      expect(html).toContain('data-asset-id="asset-123"');
      expect(html).toContain('src="https://ejemplo.com/foto.jpg"');
      expect(html).toContain("<figcaption>Estadio lleno</figcaption>");
      expect(html).toContain('<blockquote data-author="El DT"><p>Gran victoria</p></blockquote>');
      expect(html).toContain("<hr />");
    });

    it("preserves historical legacy HTML if no structuredContent is present", () => {
      const legacyHtml = "<p>Noticia antigua redactada en HTML clásico.</p>";
      const result = newsToDocumentEditorContent({
        content: legacyHtml,
      });

      expect(result.isStructured).toBe(false);
      expect(result.initialContent).toBe(legacyHtml);
    });

    it("restaura citas multipárrafo desde bloques Quote con saltos de línea \\n\\n a párrafos <p> estructurados", () => {
      const result = newsToDocumentEditorContent({
        structuredContent: {
          root: { props: {} },
          content: [
            {
              type: "Quote",
              props: {
                id: "q-multi",
                quote: "Primer párrafo de la cita.\n\nSegundo párrafo con más profundidad.",
                author: "Marcelo Bielsa",
              },
            },
          ],
        },
      });

      expect(result.isStructured).toBe(true);
      const html = result.initialContent as string;
      expect(html).toContain(
        '<blockquote data-author="Marcelo Bielsa"><p>Primer párrafo de la cita.</p><p>Segundo párrafo con más profundidad.</p></blockquote>',
      );
    });
  });

  describe("documentEditorToNewsPayload", () => {
    it("converts DocumentEditor state into backend-compatible structured content", () => {
      const canonicalDoc: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        doc: {
          type: "doc",
          content: [
            {
              type: "heading",
              attrs: { level: 2 },
              content: [{ type: "text", text: "Noticia de Impacto" }],
            },
            {
              type: "paragraph",
              content: [
                { type: "text", text: "El equipo ganó " },
                { type: "text", text: "3-0", marks: [{ type: "bold" }] },
                { type: "text", text: "." },
              ],
            },
            {
              type: "documentImage",
              attrs: {
                src: "https://storage.gestion360.com/news/gol.webp",
                assetId: "asset-gol-99",
                alt: "Celebración del gol",
                caption: "Minuto 85",
                layout: "block-center",
                width: "75%",
              },
            },
            {
              type: "blockquote",
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "Jugamos con el corazón." }],
                },
              ],
            },
            {
              type: "horizontalRule",
            },
          ],
        },
      };

      const payload = documentEditorToNewsPayload({
        json: canonicalDoc,
        html: "<p>rendered</p>",
      });

      expect(payload.contentSchemaVersion).toBe(1);
      expect(payload.assetIds).toEqual(["asset-gol-99"]);

      const blocks = payload.structuredContent.content;
      expect(blocks.length).toBe(5);

      // 1. Heading
      expect(blocks[0].type).toBe("Heading");
      expect(blocks[0].props?.text).toBe("Noticia de Impacto");
      expect(blocks[0].props?.level).toBe("h2");
      expect(blocks[0].props?.id).toMatch(/^heading-/);

      // 2. RichText
      expect(blocks[1].type).toBe("RichText");
      expect(blocks[1].props?.text).toContain("<p>El equipo ganó <strong>3-0</strong>.</p>");

      // 3. Image
      expect(blocks[2].type).toBe("Image");
      expect(blocks[2].props?.assetId).toBe("asset-gol-99");
      expect(blocks[2].props?.alt).toBe("Celebración del gol");
      expect(blocks[2].props?.caption).toBe("Minuto 85");
      expect(blocks[2].props?.alignment).toBe("center");
      expect(blocks[2].props?.size).toBe("75%");

      // 4. Quote
      expect(blocks[3].type).toBe("Quote");
      expect(blocks[3].props?.quote).toBe("Jugamos con el corazón.");

      // 5. Divider
      expect(blocks[4].type).toBe("Divider");

      // Root preserves documentJSON
      expect(payload.structuredContent.root.props?.documentJSON).toEqual(canonicalDoc);
    });

    it("preserva saltos de párrafo en citas (blockquote) uniéndolos con \\n\\n sin etiquetas HTML", () => {
      const docWithMultiQuote: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        doc: {
          type: "doc",
          content: [
            {
              type: "blockquote",
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "El éxito no es definitivo." }],
                },
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "El fracaso no es fatal: lo que cuenta es el valor de continuar." }],
                },
              ],
            },
          ],
        },
      };

      const payload = documentEditorToNewsPayload({
        json: docWithMultiQuote,
        html: "<blockquote><p>El éxito no es definitivo.</p><p>El fracaso no es fatal.</p></blockquote>",
      });

      const quoteBlock = payload.structuredContent.content[0];
      expect(quoteBlock.type).toBe("Quote");
      expect(quoteBlock.props?.quote).toBe(
        "El éxito no es definitivo.\n\nEl fracaso no es fatal: lo que cuenta es el valor de continuar.",
      );
      // El texto plano derivado no debe contener etiquetas HTML
      expect(quoteBlock.props?.quote).not.toContain("<p>");
      expect(quoteBlock.props?.quote).not.toContain("</p>");
      expect(payload.derivedPlainText).toContain(
        '"El éxito no es definitivo.\n\nEl fracaso no es fatal: lo que cuenta es el valor de continuar."',
      );
    });

    it("filtra y omite imágenes transitorias, con error o sin assetId persistente", () => {
      const docWithMixedImages: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        doc: {
          type: "doc",
          content: [
            {
              type: "documentImage",
              attrs: {
                src: "https://storage.gestion360.com/uploaded-valid.webp",
                assetId: "asset-valido-100",
                alt: "Imagen persistida",
                caption: "Foto oficial",
                layout: "block-center",
              },
            },
            {
              // Imagen transitoria con URL blob local
              type: "documentImage",
              attrs: {
                src: "blob:http://localhost:3000/temp-uuid-1",
                assetId: "",
                alt: "Imagen en subida",
              },
            },
            {
              // Imagen con URL data:base64
              type: "documentImage",
              attrs: {
                src: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
                assetId: "",
              },
            },
            {
              // Imagen con uploadId activo en curso
              type: "documentImage",
              attrs: {
                src: "https://storage.gestion360.com/pending.jpg",
                uploadId: "upload-en-progreso-1",
                assetId: "asset-pending-1",
              },
            },
            {
              // Imagen con displaySrc en estado de error
              type: "documentImage",
              attrs: {
                src: "blob:http://localhost:3000/err-blob",
                displaySrc: "blob:http://localhost:3000/err-blob",
                assetId: "",
              },
            },
            {
              // Imagen sin assetId (huérfana o externa no aprobada)
              type: "documentImage",
              attrs: {
                src: "https://externo.com/foto.jpg",
                assetId: "",
              },
            },
          ],
        },
      };

      const payload = documentEditorToNewsPayload({
        json: docWithMixedImages,
        html: "<p>preview</p>",
      });

      // Solo la imagen válida persistida debe registrarse en los bloques Puck y assetIds
      expect(payload.assetIds).toEqual(["asset-valido-100"]);
      expect(payload.structuredContent.content.length).toBe(1);

      const validBlock = payload.structuredContent.content[0];
      expect(validBlock.type).toBe("Image");
      expect(validBlock.props?.assetId).toBe("asset-valido-100");
      expect(validBlock.props?.url).toBe("https://storage.gestion360.com/uploaded-valid.webp");
    });
  });
});
