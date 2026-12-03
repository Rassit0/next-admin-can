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

  // El backend siempre persiste root: {} (descartando root.props.documentJSON)
  return {
    root: {},
    content: sanitizedBlocks,
    zones: {},
  };
}

const SAMPLE_YT_ID = "dQw4w9WgXcQ";

describe("Fase 5.5 — Persistencia y compatibilidad de Videos en document-news-adapter", () => {
  test("round-trip completo: DocumentEditor -> Adapter -> Backend Sanitizer -> PostgreSQL -> Reapertura -> DocumentEditor y Portal Público", () => {
    const docJson: DocumentJSON = {
      schemaVersion: 1,
      schemaType: "gestion360/document",
      doc: {
        type: "doc",
        content: [
          {
            type: "heading",
            attrs: { level: 2 },
            content: [{ type: "text", text: "Resumen audiovisual de la fecha" }],
          },
          {
            type: "paragraph",
            content: [{ type: "text", text: "Párrafo introductorio antes del video." }],
          },
          {
            type: "editorialVideo",
            attrs: {
              provider: "youtube",
              videoId: SAMPLE_YT_ID,
              url: `https://www.youtube.com/watch?v=${SAMPLE_YT_ID}`,
              caption: "Goles destacados del encuentro",
              aspectRatio: "16/9",
            },
          },
          {
            type: "paragraph",
            content: [{ type: "text", text: "Párrafo posterior al video." }],
          },
        ],
      },
    };

    // 1. Serialización al payload esperado por backend
    const payload = documentEditorToNewsPayload({
      json: docJson,
      html: "",
    });

    expect(payload.contentSchemaVersion).toBe(1);
    expect(payload.structuredContent.content.map((b) => b.type)).toEqual([
      "Heading",
      "RichText",
      "RichText",
      "RichText",
    ]);
    expect(payload.derivedPlainText).toContain("Goles destacados del encuentro");

    // 2. Validación y sanitización estricta idéntica al backend real
    const persistedInDb = simulateBackendStructuredContentValidation(
      payload.structuredContent,
    );
    expect(persistedInDb.root).toEqual({});

    const videoBlockHtml = String(persistedInDb.content[2].props?.text ?? "");
    expect(videoBlockHtml).toContain("editorial-video");
    expect(videoBlockHtml).toContain(`https://www.youtube.com/watch?v=${SAMPLE_YT_ID}`);
    expect(videoBlockHtml).toContain("Goles destacados del encuentro");
    expect(videoBlockHtml).not.toContain("<iframe");

    // 3. Reapertura en DocumentEditor desde el registro persistido
    const reopened = newsToDocumentEditorContent({
      structuredContent: persistedInDb,
      contentSchemaVersion: 1,
    });
    expect(reopened.isStructured).toBe(true);
    expect(typeof reopened.initialContent).toBe("string");

    const editor = new Editor({
      extensions: createDocumentExtensions({ features: resolveDocumentProfile("news") }),
      content: reopened.initialContent as string,
    });

    const reopenedNodes = editor.getJSON().content ?? [];
    expect(reopenedNodes.map((n) => n.type)).toEqual([
      "heading",
      "paragraph",
      "editorialVideo",
      "paragraph",
    ]);
    expect(reopenedNodes[2].attrs).toMatchObject({
      provider: "youtube",
      videoId: SAMPLE_YT_ID,
      url: `https://www.youtube.com/watch?v=${SAMPLE_YT_ID}`,
      caption: "Goles destacados del encuentro",
      aspectRatio: "16/9",
    });
    editor.destroy();

    // 4. Normalización en Portal Público / NewsPreview desde el registro persistido
    const normalizedForPortal = normalizeDocumentSource({
      title: "Noticia con video",
      structuredContent: persistedInDb,
      contentSchemaVersion: 1,
    });
    expect(normalizedForPortal.metadata.hasVideos).toBe(true);
    expect(normalizedForPortal.nodes.map((n) => n.type)).toEqual([
      "heading",
      "paragraph",
      "video",
      "paragraph",
    ]);
    expect(normalizedForPortal.nodes[2]).toMatchObject({
      type: "video",
      attrs: {
        provider: "youtube",
        videoId: SAMPLE_YT_ID,
        url: `https://www.youtube.com/watch?v=${SAMPLE_YT_ID}`,
        embedUrl: `https://www.youtube-nocookie.com/embed/${SAMPLE_YT_ID}?rel=0`,
        caption: "Goles destacados del encuentro",
        aspectRatio: "16/9",
      },
    });
  });

  test("noticia solo con video (sin párrafos adicionales) persiste y renderiza correctamente", () => {
    const docJson: DocumentJSON = {
      schemaVersion: 1,
      schemaType: "gestion360/document",
      doc: {
        type: "doc",
        content: [
          {
            type: "editorialVideo",
            attrs: {
              provider: "youtube",
              videoId: SAMPLE_YT_ID,
              url: `https://www.youtube.com/watch?v=${SAMPLE_YT_ID}`,
              caption: null,
              aspectRatio: "16/9",
            },
          },
        ],
      },
    };

    const payload = documentEditorToNewsPayload({ json: docJson, html: "" });
    const persisted = simulateBackendStructuredContentValidation(payload.structuredContent);
    const tree = normalizeDocumentSource({
      structuredContent: persisted,
      contentSchemaVersion: 1,
    });

    expect(payload.derivedPlainText).toContain(SAMPLE_YT_ID);
    expect(tree.nodes).toHaveLength(1);
    expect(tree.nodes[0].type).toBe("video");
    expect(tree.metadata.hasVideos).toBe(true);
  });

  test("compatibilidad retroactiva: noticias históricas legacy HTML y Puck v1 sin videos no sufren regresión", () => {
    const legacyHtmlNews = {
      title: "Noticia histórica",
      content: "<h2>Título antiguo</h2><p>Contenido histórico sin structuredContent.</p>",
      structuredContent: null,
    };

    const reopenedLegacy = newsToDocumentEditorContent(legacyHtmlNews);
    expect(reopenedLegacy.isStructured).toBe(false);
    expect(reopenedLegacy.initialContent).toContain("Contenido histórico");

    const normalizedLegacy = normalizeDocumentSource(legacyHtmlNews);
    expect(normalizedLegacy.metadata.hasVideos).toBe(false);
    expect(normalizedLegacy.nodes.map((n) => n.type)).toEqual(["heading", "paragraph"]);

    const puckV1News = {
      title: "Noticia Puck v1",
      structuredContent: {
        root: {},
        content: [
          { type: "Heading", props: { id: "h1", text: "Crónica", level: "h2" } },
          { type: "RichText", props: { id: "rt1", text: "<p>Texto clásico</p>" } },
          {
            type: "Quote",
            props: { id: "q1", quote: "Gran triunfo del equipo", author: "DT" },
          },
          { type: "Divider", props: { id: "d1" } },
        ],
        zones: {},
      },
      contentSchemaVersion: 1,
    };

    const normalizedPuck = normalizeDocumentSource(puckV1News);
    expect(normalizedPuck.metadata.hasVideos).toBe(false);
    expect(normalizedPuck.nodes.map((n) => n.type)).toEqual([
      "heading",
      "paragraph",
      "quote",
      "divider",
    ]);
  });
});
