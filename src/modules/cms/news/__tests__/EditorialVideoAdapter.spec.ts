/** @jest-environment jsdom */
import sanitizeHtml from "sanitize-html";
import { Editor } from "@tiptap/core";
import {
  documentEditorToNewsPayload,
  newsToDocumentEditorContent,
  type NormalizedStructuredContent,
} from "../adapters/document-news-adapter";
import { createDocumentExtensions } from "@/ui/components/document-editor/extensions";
import {
  resolveDocumentProfile,
  normalizeDocumentSource,
  type DocumentJSON,
} from "@/ui/components/document-editor";

/**
 * Simulación fiel del validador del backend (`nest-gestion360/src/news/utils/structured-content.validator.ts`)
 * sin modificar el backend: aplica EXACTAMENTE las mismas listas blancas de bloques, etiquetas y atributos,
 * y sobrescribe `root` a `{}` tal como lo hace el servidor al persistir en PostgreSQL.
 */
const BACKEND_ALLOWED_BLOCKS = new Set([
  "Heading",
  "RichText",
  "Image",
  "TextImage",
  "ImageText",
  "Quote",
  "Gallery",
  "Divider",
]);

const BACKEND_ALLOWED_HTML_TAGS = [
  "p",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "ul",
  "ol",
  "li",
  "blockquote",
  "a",
  "br",
  "span",
  "div",
];

const BACKEND_ALLOWED_HTML_ATTRIBUTES: Record<string, string[]> = {
  "*": ["style", "class"],
  a: ["href", "target", "rel"],
};

function simulateBackendStructuredContentValidation(
  raw: NormalizedStructuredContent,
): NormalizedStructuredContent {
  const sanitizedBlocks = raw.content.map((block) => {
    if (!BACKEND_ALLOWED_BLOCKS.has(block.type)) {
      throw new Error(`Unknown block type: ${block.type}`);
    }
    if (block.type === "RichText") {
      const text = typeof block.props?.text === "string" ? block.props.text : "";
      const cleanHtml = sanitizeHtml(text, {
        allowedTags: BACKEND_ALLOWED_HTML_TAGS,
        allowedAttributes: BACKEND_ALLOWED_HTML_ATTRIBUTES,
        allowedSchemes: ["http", "https", "mailto"],
      });
      return {
        type: "RichText",
        props: {
          id: block.props?.id,
          text: cleanHtml,
        },
      };
    }
    return block;
  });

  return {
    root: {},
    content: sanitizedBlocks,
    zones: {},
  };
}

const SAMPLE_YT_ID = "dQw4w9WgXcQ";
const SAMPLE_TT_ID = "6718335390845095173";
const SAMPLE_IG_CODE = "fA9uwTtkSN";
const SAMPLE_FB_ID = "10153231379946729";

describe("Fase 5.5.1 — Persistencia multiplataforma en document-news-adapter", () => {
  test("round-trip completo para YouTube, TikTok, Instagram y Facebook en el mismo artículo", () => {
    const docJson: DocumentJSON = {
      schemaVersion: 1,
      schemaType: "gestion360/document",
      doc: {
        type: "doc",
        content: [
          {
            type: "heading",
            attrs: { level: 2 },
            content: [{ type: "text", text: "Cobertura multiplataforma" }],
          },
          {
            type: "editorialVideo",
            attrs: {
              provider: "youtube",
              videoId: SAMPLE_YT_ID,
              url: `https://www.youtube.com/watch?v=${SAMPLE_YT_ID}`,
              caption: "Resumen YouTube",
              aspectRatio: "16/9",
            },
          },
          {
            type: "editorialVideo",
            attrs: {
              provider: "tiktok",
              videoId: SAMPLE_TT_ID,
              url: `https://www.tiktok.com/@scout2015/video/${SAMPLE_TT_ID}`,
              caption: "Clip TikTok",
              aspectRatio: "9/16",
            },
          },
          {
            type: "editorialVideo",
            attrs: {
              provider: "instagram",
              videoId: SAMPLE_IG_CODE,
              url: `https://www.instagram.com/p/${SAMPLE_IG_CODE}/`,
              caption: "Post Instagram",
              aspectRatio: "4/5",
            },
          },
          {
            type: "editorialVideo",
            attrs: {
              provider: "facebook",
              videoId: SAMPLE_FB_ID,
              url: `https://www.facebook.com/facebook/videos/${SAMPLE_FB_ID}/`,
              caption: "Video Facebook",
              aspectRatio: "16/9",
            },
          },
          {
            type: "paragraph",
            content: [{ type: "text", text: "Cierre de la nota." }],
          },
        ],
      },
    };

    const payload = documentEditorToNewsPayload({ json: docJson, html: "" });
    expect(payload.structuredContent.content.map((b) => b.type)).toEqual([
      "Heading",
      "RichText",
      "RichText",
      "RichText",
      "RichText",
      "RichText",
    ]);

    const persisted = simulateBackendStructuredContentValidation(
      payload.structuredContent,
    );
    expect(persisted.root).toEqual({});

    // Reapertura en DocumentEditor desde lo persistido en BD
    const reopened = newsToDocumentEditorContent({
      structuredContent: persisted,
      contentSchemaVersion: 1,
    });
    const editor = new Editor({
      extensions: createDocumentExtensions({ features: resolveDocumentProfile("news") }),
      content: reopened.initialContent as string,
    });

    const reopenedNodes = editor.getJSON().content ?? [];
    expect(reopenedNodes.map((n) => n.type)).toEqual([
      "heading",
      "editorialVideo",
      "editorialVideo",
      "editorialVideo",
      "editorialVideo",
      "paragraph",
    ]);

    expect(reopenedNodes[1].attrs).toMatchObject({
      provider: "youtube",
      videoId: SAMPLE_YT_ID,
      aspectRatio: "16/9",
      caption: "Resumen YouTube",
    });
    expect(reopenedNodes[2].attrs).toMatchObject({
      provider: "tiktok",
      videoId: SAMPLE_TT_ID,
      url: `https://www.tiktok.com/@scout2015/video/${SAMPLE_TT_ID}`,
      aspectRatio: "9/16",
      caption: "Clip TikTok",
    });
    expect(reopenedNodes[3].attrs).toMatchObject({
      provider: "instagram",
      videoId: SAMPLE_IG_CODE,
      url: `https://www.instagram.com/p/${SAMPLE_IG_CODE}/`,
      aspectRatio: "4/5",
      caption: "Post Instagram",
    });
    expect(reopenedNodes[4].attrs).toMatchObject({
      provider: "facebook",
      videoId: SAMPLE_FB_ID,
      url: `https://www.facebook.com/facebook/videos/${SAMPLE_FB_ID}/`,
      aspectRatio: "16/9",
      caption: "Video Facebook",
    });

    editor.destroy();

    // Normalización para Portal Público y NewsPreview
    const portalTree = normalizeDocumentSource({
      title: "Cobertura",
      structuredContent: persisted,
      contentSchemaVersion: 1,
    });
    expect(portalTree.metadata.hasVideos).toBe(true);
    expect(portalTree.nodes.map((n) => n.type)).toEqual([
      "heading",
      "video",
      "video",
      "video",
      "video",
      "paragraph",
    ]);
  });

  test("compatibilidad retroactiva: noticias históricas HTML y Puck v1 sin videos siguen intactas", () => {
    const legacyHtmlNews = {
      title: "Noticia histórica",
      content: "<h2>Título antiguo</h2><p>Contenido histórico sin structuredContent.</p>",
      structuredContent: null,
    };
    const normalizedLegacy = normalizeDocumentSource(legacyHtmlNews);
    expect(normalizedLegacy.metadata.hasVideos).toBe(false);
    expect(normalizedLegacy.nodes.map((n) => n.type)).toEqual(["heading", "paragraph"]);
  });
});

describe("Fase 5.5.2 — Edge cases multiplataforma, entidades en captions y regresión histórica", () => {
  test("captions con comillas, &, tildes, Unicode y truncamiento a 300 chars sobreviven el ciclo completo con backend", () => {
    const specialCaption = 'Resumen "CAN" & Selección — \'Campeón\' 2026 🏆 ñandú';
    const longRawCaption = `${specialCaption} ${"X".repeat(320)}`;

    const docJson: DocumentJSON = {
      schemaVersion: 1,
      schemaType: "gestion360/document",
      doc: {
        type: "doc",
        content: [
          {
            type: "editorialVideo",
            attrs: {
              provider: "tiktok",
              videoId: SAMPLE_TT_ID,
              url: `https://www.tiktok.com/@scout2015/video/${SAMPLE_TT_ID}`,
              caption: specialCaption,
              aspectRatio: "9/16",
            },
          },
          {
            type: "editorialVideo",
            attrs: {
              provider: "facebook",
              videoId: SAMPLE_FB_ID,
              url: `https://www.facebook.com/facebook/videos/${SAMPLE_FB_ID}/`,
              caption: longRawCaption,
              aspectRatio: "16/9",
            },
          },
          {
            type: "editorialVideo",
            attrs: {
              provider: "instagram",
              videoId: SAMPLE_IG_CODE,
              url: `https://www.instagram.com/p/${SAMPLE_IG_CODE}/`,
              caption: null,
              aspectRatio: "4/5",
            },
          },
        ],
      },
    };

    const payload = documentEditorToNewsPayload({ json: docJson, html: "" });
    const persisted = simulateBackendStructuredContentValidation(
      payload.structuredContent as NormalizedStructuredContent,
    );

    expect(payload.derivedPlainText).toContain(specialCaption);
    expect(payload.derivedPlainText).toContain("Ver video en Instagram");

    const portalTree = normalizeDocumentSource({
      title: "Especial",
      structuredContent: persisted,
      contentSchemaVersion: 1,
    });

    expect(portalTree.nodes).toHaveLength(3);
    if (portalTree.nodes[0].type === "video") {
      expect(portalTree.nodes[0].attrs.caption).toBe(specialCaption);
    }
    if (portalTree.nodes[1].type === "video") {
      expect(portalTree.nodes[1].attrs.caption?.length).toBe(300);
      expect(portalTree.nodes[1].attrs.caption?.startsWith(specialCaption)).toBe(true);
    }
  });

  test("convivencia intacta entre videos multiplataforma y galerías/imágenes/citas en el mismo artículo", () => {
    const mixedDoc: DocumentJSON = {
      schemaVersion: 1,
      schemaType: "gestion360/document",
      doc: {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "Introducción" }],
          },
          {
            type: "editorialVideo",
            attrs: {
              provider: "instagram",
              videoId: SAMPLE_IG_CODE,
              url: `https://www.instagram.com/p/${SAMPLE_IG_CODE}/`,
              caption: "Reel oficial",
              aspectRatio: "4/5",
            },
          },
          {
            type: "blockquote",
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: "Declaración oficial" }],
              },
            ],
          },
          {
            type: "documentImage",
            attrs: {
              assetId: "asset-img-1",
              src: "https://images.unsplash.com/photo-1546519638-68e109498ffc?w=800",
              alt: "Cancha",
              caption: "Foto",
              layout: "block-center",
              textWrap: "below",
              frameRatio: "auto",
              radius: "md",
            },
          },
          {
            type: "editorialGallery",
            attrs: {
              layout: "grid",
              columns: 2,
              gap: "medium",
              images: [
                {
                  id: "gal-1",
                  assetId: "asset-gal-1",
                  src: "https://images.unsplash.com/photo-1546519638-68e109498ffc?w=600",
                  alt: "Gal 1",
                },
                {
                  id: "gal-2",
                  assetId: "asset-gal-2",
                  src: "https://images.unsplash.com/photo-1519861531473-9200262188bf?w=600",
                  alt: "Gal 2",
                },
              ],
            },
          },
        ],
      },
    };

    const payload = documentEditorToNewsPayload({ json: mixedDoc, html: "" });
    const persisted = simulateBackendStructuredContentValidation(
      payload.structuredContent as NormalizedStructuredContent,
    );
    const tree = normalizeDocumentSource({
      title: "Mixto",
      structuredContent: persisted,
      contentSchemaVersion: 1,
    });

    expect(tree.nodes.map((n) => n.type)).toEqual([
      "paragraph",
      "video",
      "quote",
      "image",
      "gallery",
    ]);
  });
});
