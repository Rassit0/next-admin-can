/**
 * @jest-environment jsdom
 */
import React from "react";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import sanitizeHtml from "sanitize-html";
import { Editor } from "@tiptap/core";
import { Document } from "@tiptap/extension-document";
import { Paragraph } from "@tiptap/extension-paragraph";
import { Text } from "@tiptap/extension-text";
import {
  normalizeDocumentSource,
  DocumentRenderer,
  type DocumentJSON,
} from "@/ui/components/document-editor";
import { INDENT_STEP_PX } from "@/ui/components/document-editor/extensions/indentation";
import {
  EditorialColumnsExtension,
  EditorialColumnExtension,
} from "@/ui/components/document-editor/extensions/editorial-columns";
import { DocumentImageExtension } from "@/ui/components/document-editor/extensions/document-image";
import { EditorialBlockquoteExtension } from "@/ui/components/document-editor/extensions/editorial-blockquote";
import { EditorialColumnsView } from "@/ui/components/document-editor/views/EditorialColumnsView";
import {
  documentEditorToNewsPayload,
  newsToDocumentEditorContent,
  type NormalizedStructuredContent,
} from "../adapters/document-news-adapter";
import { NewsDetail } from "@/app/(web)/present/[slug]/news-detail";
import type { PublicNews, PublicNewsDetail } from "@/modules/portal/news/actions/news.action";

jest.mock("@puckeditor/core", () => ({
  Render: () => React.createElement("div", { "data-testid": "puck-render" }),
}));

jest.mock("next/font/google", () => ({
  Geist: () => ({ variable: "--font-geist-sans", className: "mock-geist" }),
  Geist_Mono: () => ({ variable: "--font-geist-mono", className: "mock-geist-mono" }),
  Oswald: () => ({ variable: "--font-oswald", className: "mock-oswald" }),
}));

// ============================================================================
// SIMULADOR FIEL DEL VALIDADOR E HIDRATADOR BACKEND (nest-gestion360)
// Replica exactamente:
// - nest-gestion360/src/news/utils/structured-content.validator.ts
// - nest-gestion360/src/news/news.service.ts#hydrateStructuredContentAssets
// ============================================================================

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

const BACKEND_ALLOWED_HTML_SCHEMES = ["http", "https", "mailto"];

function simulateBackendPersistAndReload(
  structuredContent: NormalizedStructuredContent,
  assetUrlMap: Record<string, string>,
): NormalizedStructuredContent {
  if (!structuredContent || typeof structuredContent !== "object") {
    throw new Error("structuredContent must be a valid JSON object");
  }
  if (!Array.isArray(structuredContent.content)) {
    throw new Error("structuredContent.content must be an array");
  }

  const seenIds = new Set<string>();
  const sanitizedContent: Array<{ type: string; props: Record<string, unknown> }> = [];

  for (const block of structuredContent.content) {
    const type = block.type;
    if (!BACKEND_ALLOWED_BLOCKS.has(type)) {
      throw new Error(`Unknown block type: ${type}`);
    }

    const props = block.props || {};
    const { id, ...restProps } = props;
    if (typeof id !== "string" || !id.trim()) {
      throw new Error(`Block ${type} missing valid id`);
    }
    if (seenIds.has(id)) {
      throw new Error(`Duplicate component id: ${id}`);
    }
    seenIds.add(id);

    const sanitizedProps: Record<string, unknown> = { id };

    switch (type) {
      case "Heading":
        if (typeof restProps.text !== "string") {
          throw new Error(`Heading ${id} missing text`);
        }
        sanitizedProps.text = restProps.text;
        sanitizedProps.level = restProps.level || "h2";
        break;

      case "RichText":
        if (typeof restProps.text !== "string") {
          throw new Error(`RichText ${id} missing text`);
        }
        sanitizedProps.text = sanitizeHtml(restProps.text, {
          allowedTags: BACKEND_ALLOWED_HTML_TAGS,
          allowedAttributes: BACKEND_ALLOWED_HTML_ATTRIBUTES,
          allowedSchemes: BACKEND_ALLOWED_HTML_SCHEMES,
        });
        break;

      case "Image":
        if (typeof restProps.assetId !== "string") {
          throw new Error(`Image ${id} missing assetId`);
        }
        sanitizedProps.assetId = restProps.assetId;
        sanitizedProps.alt = typeof restProps.alt === "string" ? restProps.alt : "";
        sanitizedProps.caption =
          typeof restProps.caption === "string" ? restProps.caption : undefined;
        if (restProps.size) sanitizedProps.size = restProps.size;
        if (restProps.alignment) sanitizedProps.alignment = restProps.alignment;
        if (restProps.verticalAlignment) {
          sanitizedProps.verticalAlignment = restProps.verticalAlignment;
        }
        if (restProps.radius) sanitizedProps.radius = restProps.radius;
        // NOTA FIEL AL BACKEND: `layout` y `url` son descartados por el validador
        break;

      case "TextImage":
      case "ImageText":
        if (typeof restProps.assetId !== "string") {
          throw new Error(`${type} ${id} missing assetId`);
        }
        if (typeof restProps.text !== "string") {
          throw new Error(`${type} ${id} missing text`);
        }
        if (
          restProps.layout &&
          !["50-50", "60-40"].includes(String(restProps.layout))
        ) {
          throw new Error(`${type} ${id} invalid layout`);
        }
        sanitizedProps.assetId = restProps.assetId;
        sanitizedProps.text = sanitizeHtml(restProps.text, {
          allowedTags: BACKEND_ALLOWED_HTML_TAGS,
          allowedAttributes: BACKEND_ALLOWED_HTML_ATTRIBUTES,
          allowedSchemes: BACKEND_ALLOWED_HTML_SCHEMES,
        });
        sanitizedProps.layout = restProps.layout || "50-50";
        sanitizedProps.alt = typeof restProps.alt === "string" ? restProps.alt : "";
        sanitizedProps.caption =
          typeof restProps.caption === "string" ? restProps.caption : undefined;
        if (restProps.imageSize) sanitizedProps.imageSize = restProps.imageSize;
        if (restProps.imageAlignment) {
          sanitizedProps.imageAlignment = restProps.imageAlignment;
        }
        if (restProps.imageVerticalAlignment) {
          sanitizedProps.imageVerticalAlignment = restProps.imageVerticalAlignment;
        }
        if (restProps.imageRadius) sanitizedProps.imageRadius = restProps.imageRadius;
        break;

      case "Quote":
        if (typeof restProps.quote !== "string") {
          throw new Error(`Quote ${id} missing quote`);
        }
        sanitizedProps.quote = sanitizeHtml(restProps.quote, { allowedTags: [] });
        sanitizedProps.author =
          typeof restProps.author === "string"
            ? sanitizeHtml(restProps.author, { allowedTags: [] })
            : undefined;
        break;

      case "Gallery": {
        if (!Array.isArray(restProps.images)) {
          throw new Error(`Gallery ${id} images must be an array`);
        }
        if (restProps.images.length > 20) {
          throw new Error(`Gallery ${id} images exceed maximum limit (20)`);
        }
        if (restProps.columns) sanitizedProps.columns = restProps.columns;
        sanitizedProps.images = (
          restProps.images as Array<Record<string, unknown>>
        ).map((img, idx) => {
          if (!img || typeof img.assetId !== "string") {
            throw new Error(`Gallery ${id} image at index ${idx} missing valid assetId`);
          }
          const cleanImg: Record<string, unknown> = {
            assetId: img.assetId,
            alt: typeof img.alt === "string" ? img.alt : "",
            caption: typeof img.caption === "string" ? img.caption : undefined,
          };
          if (img.size) cleanImg.size = img.size;
          if (img.alignment) cleanImg.alignment = img.alignment;
          if (img.verticalAlignment) cleanImg.verticalAlignment = img.verticalAlignment;
          if (img.radius) cleanImg.radius = img.radius;
          return cleanImg;
        });
        break;
      }

      case "Divider":
        break;
    }

    sanitizedContent.push({ type, props: sanitizedProps });
  }

  // Persistencia JSON en PostgreSQL (root queda estrictamente {} como en structured-content.validator.ts:197)
  const persisted = JSON.parse(
    JSON.stringify({
      root: {},
      content: sanitizedContent,
    }),
  ) as NormalizedStructuredContent;

  // Hidratación de URLs desde news_assets (replica NewsService.hydrateStructuredContentAssets)
  for (const block of persisted.content) {
    if (!block.props) continue;
    if (
      block.type === "Image" ||
      block.type === "TextImage" ||
      block.type === "ImageText"
    ) {
      const assetId = block.props.assetId as string | undefined;
      if (assetId && assetUrlMap[assetId]) {
        block.props.url = assetUrlMap[assetId];
      }
    } else if (block.type === "Gallery" && Array.isArray(block.props.images)) {
      for (const img of block.props.images as Array<Record<string, unknown>>) {
        const assetId = img.assetId as string | undefined;
        if (assetId && assetUrlMap[assetId]) {
          img.url = assetUrlMap[assetId];
        }
      }
    }
  }

  return persisted;
}

function wrapDoc(content: unknown[]): DocumentJSON {
  return {
    schemaVersion: 1,
    schemaType: "gestion360/document",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    doc: {
      type: "doc",
      content: content as DocumentJSON["doc"]["content"],
    },
  };
}

describe("Fase 5.1 — Integridad Editorial Round-Trip (Contrato Real Backend)", () => {
  const ASSET_URL_MAP: Record<string, string> = {
    "asset-fw-1": "https://pub-d9fd1557230b4f54993890de726c12af.r2.dev/news/full-width.jpg",
    "asset-center-1": "https://pub-d9fd1557230b4f54993890de726c12af.r2.dev/news/centered.jpg",
    "asset-fl-1": "https://pub-d9fd1557230b4f54993890de726c12af.r2.dev/news/float-left.jpg",
    "asset-fr-1": "https://pub-d9fd1557230b4f54993890de726c12af.r2.dev/news/float-right.jpg",
    "asset-col-1": "https://pub-d9fd1557230b4f54993890de726c12af.r2.dev/news/col-img.jpg",
  };

  // ==========================================================================
  // 1. PERSISTENCIA ROUND-TRIP DE IMÁGENES FULL WIDTH Y LAYOUTS COMPATIBLES
  // ==========================================================================
  describe("3.2. Persistencia de imagen Full Width y layouts compatibles", () => {
    it("preserva layout='full-width' tras atravesar el validador backend (root:{} y descarte de props.layout)", () => {
      const docJson = wrapDoc([
        {
          type: "documentImage",
          attrs: {
            src: ASSET_URL_MAP["asset-fw-1"],
            assetId: "asset-fw-1",
            alt: "Panorámica del estadio",
            caption: "Estadio colmado en la final",
            layout: "full-width",
            width: "50%", // Incluso si había un ancho previo residual, full-width debe imponerse al 100%
          },
        },
      ]);

      const payload = documentEditorToNewsPayload({ json: docJson, html: "" });
      const imageBlock = payload.structuredContent.content[0];
      expect(imageBlock.type).toBe("Image");
      expect(imageBlock.props?.size).toBe("100%");
      expect(imageBlock.props?.alignment).toBe("center");
      expect(imageBlock.props?.verticalAlignment).toBe("stretch");

      // Atraviesa validador backend real (borra root.props.documentJSON y props.layout)
      const reloadedFromApi = simulateBackendPersistAndReload(
        payload.structuredContent,
        ASSET_URL_MAP,
      );
      expect(reloadedFromApi.root).toEqual({});
      expect(reloadedFromApi.content[0].props?.layout).toBeUndefined();
      expect(reloadedFromApi.content[0].props?.verticalAlignment).toBe("stretch");
      expect(reloadedFromApi.content[0].props?.size).toBe("100%");

      // 1) Rehidratación hacia DocumentEditor
      const editorRestore = newsToDocumentEditorContent({
        structuredContent: reloadedFromApi,
        contentSchemaVersion: 1,
      });
      expect(typeof editorRestore.initialContent).toBe("string");
      expect(editorRestore.initialContent).toContain('data-layout="full-width"');
      expect(editorRestore.initialContent).toContain("doc-image--full-width");

      // 2) Normalización y renderizado público en DocumentRenderer
      const tree = normalizeDocumentSource({
        structuredContent: reloadedFromApi,
        contentSchemaVersion: 1,
      });
      expect(tree.nodes).toHaveLength(1);
      expect(tree.nodes[0].type).toBe("image");
      if (tree.nodes[0].type === "image") {
        expect(tree.nodes[0].attrs.layout).toBe("full-width");
        expect(tree.nodes[0].attrs.width).toBe("100%");
      }

      const { container } = render(<DocumentRenderer tree={tree} />);
      const figure = container.querySelector('figure[data-node="documentImage"]');
      expect(figure).toHaveAttribute("data-layout", "full-width");
      expect(figure).toHaveClass("doc-image--full-width", "w-full");
      expect(figure).not.toHaveClass("max-w-3xl");
    });

    it("mantiene block-center, float-left y float-right sin falsos positivos de full-width (incluyendo histórico Puck v1)", () => {
      const docJson = wrapDoc([
        {
          type: "documentImage",
          attrs: {
            src: ASSET_URL_MAP["asset-center-1"],
            assetId: "asset-center-1",
            alt: "Imagen centrada 100%",
            layout: "block-center",
            width: "100%",
          },
        },
        {
          type: "documentImage",
          attrs: {
            src: ASSET_URL_MAP["asset-fl-1"],
            assetId: "asset-fl-1",
            alt: "Flotante izquierda",
            layout: "float-left",
            width: "40%",
          },
        },
        {
          type: "documentImage",
          attrs: {
            src: ASSET_URL_MAP["asset-fr-1"],
            assetId: "asset-fr-1",
            alt: "Flotante derecha",
            layout: "float-right",
            width: "35%",
          },
        },
      ]);

      const payload = documentEditorToNewsPayload({ json: docJson, html: "" });
      const reloaded = simulateBackendPersistAndReload(
        payload.structuredContent,
        ASSET_URL_MAP,
      );

      // Agregar una imagen histórica Puck v1 clásica con verticalAlignment: "center" y size: "100%"
      reloaded.content.push({
        type: "Image",
        props: {
          id: "legacy-puck-img",
          assetId: "asset-center-1",
          url: ASSET_URL_MAP["asset-center-1"],
          alt: "Histórica Puck",
          size: "100%",
          alignment: "center",
          verticalAlignment: "center",
        },
      });

      const tree = normalizeDocumentSource({
        structuredContent: reloaded,
        contentSchemaVersion: 1,
      });

      expect(tree.nodes).toHaveLength(4);
      const layouts = tree.nodes.map((n) => (n.type === "image" ? n.attrs.layout : null));
      expect(layouts).toEqual(["block-center", "float-left", "float-right", "block-center"]);
    });
  });

  // ==========================================================================
  // 2. COMPATIBILIDAD DE PROPORCIONES EN TextImage, ImageText Y 2 COLUMNAS
  // ==========================================================================
  describe("3.3. Compatibilidad de proporciones 50/50, 60/40 y restricción honesta de 40/60", () => {
    it("conserva 50-50 y 60-40 en bloques TextImage e ImageText tras round-trip real con backend", () => {
      const docJson = wrapDoc([
        {
          type: "editorialColumns",
          attrs: { columns: 2, ratio: "60-40", gap: "medium" },
          content: [
            {
              type: "editorialColumn",
              content: [{ type: "paragraph", content: [{ type: "text", text: "Crónica principal" }] }],
            },
            {
              type: "editorialColumn",
              content: [
                {
                  type: "documentImage",
                  attrs: {
                    src: ASSET_URL_MAP["asset-col-1"],
                    assetId: "asset-col-1",
                    alt: "Foto lateral",
                    layout: "block-center",
                  },
                },
              ],
            },
          ],
        },
        {
          type: "editorialColumns",
          attrs: { columns: 2, ratio: "50-50", gap: "medium" },
          content: [
            {
              type: "editorialColumn",
              content: [
                {
                  type: "documentImage",
                  attrs: {
                    src: ASSET_URL_MAP["asset-col-1"],
                    assetId: "asset-col-1",
                    alt: "Foto izquierda",
                    layout: "block-center",
                  },
                },
              ],
            },
            {
              type: "editorialColumn",
              content: [{ type: "paragraph", content: [{ type: "text", text: "Detalle derecho" }] }],
            },
          ],
        },
      ]);

      const payload = documentEditorToNewsPayload({ json: docJson, html: "" });
      expect(payload.structuredContent.content.map((b) => b.type)).toEqual([
        "TextImage",
        "ImageText",
      ]);
      expect(payload.structuredContent.content[0].props?.layout).toBe("60-40");
      expect(payload.structuredContent.content[1].props?.layout).toBe("50-50");

      const reloaded = simulateBackendPersistAndReload(
        payload.structuredContent,
        ASSET_URL_MAP,
      );
      const tree = normalizeDocumentSource({
        structuredContent: reloaded,
        contentSchemaVersion: 1,
      });

      expect(tree.nodes).toHaveLength(2);
      expect(tree.nodes[0].type).toBe("columns");
      expect(tree.nodes[1].type).toBe("columns");
      if (tree.nodes[0].type === "columns" && tree.nodes[1].type === "columns") {
        expect(tree.nodes[0].attrs.ratio).toBe("60-40");
        expect(tree.nodes[0].columns[0].content[0].type).toBe("paragraph");
        expect(tree.nodes[0].columns[1].content[0].type).toBe("image");

        expect(tree.nodes[1].attrs.ratio).toBe("50-50");
        expect(tree.nodes[1].columns[0].content[0].type).toBe("image");
        expect(tree.nodes[1].columns[1].content[0].type).toBe("paragraph");
      }
    });

    it("preserva 40-60 únicamente en 2 columnas de solo texto tras round-trip real (vía class en RichText)", () => {
      const docJson = wrapDoc([
        {
          type: "editorialColumns",
          attrs: { columns: 2, ratio: "40-60", gap: "wide" },
          content: [
            {
              type: "editorialColumn",
              content: [{ type: "paragraph", content: [{ type: "text", text: "Columna 40%" }] }],
            },
            {
              type: "editorialColumn",
              content: [{ type: "paragraph", content: [{ type: "text", text: "Columna 60%" }] }],
            },
          ],
        },
      ]);

      const payload = documentEditorToNewsPayload({ json: docJson, html: "" });
      expect(payload.structuredContent.content[0].type).toBe("RichText");

      const reloaded = simulateBackendPersistAndReload(
        payload.structuredContent,
        ASSET_URL_MAP,
      );
      // Verificar que backend eliminó data-ratio pero preservó class="...editorial-grid--40-60..."
      const htmlPersisted = String(reloaded.content[0].props?.text || "");
      expect(htmlPersisted).not.toContain("data-ratio=");
      expect(htmlPersisted).toContain("editorial-grid--40-60");

      const tree = normalizeDocumentSource({
        structuredContent: reloaded,
        contentSchemaVersion: 1,
      });
      expect(tree.nodes).toHaveLength(1);
      expect(tree.nodes[0].type).toBe("columns");
      if (tree.nodes[0].type === "columns") {
        expect(tree.nodes[0].attrs.ratio).toBe("40-60");
        expect(tree.nodes[0].attrs.gap).toBe("wide");
      }
    });

    it("bloquea en comando updateEditorialColumns aplicar 40-60 cuando el bloque contiene una imagen", () => {
      const editor = new Editor({
        extensions: [
          Document,
          Paragraph,
          Text,
          EditorialColumnsExtension,
          EditorialColumnExtension,
          DocumentImageExtension,
        ],
        content: {
          type: "doc",
          content: [
            {
              type: "editorialColumns",
              attrs: { columns: 2, ratio: "50-50", gap: "medium" },
              content: [
                {
                  type: "editorialColumn",
                  content: [{ type: "paragraph", content: [{ type: "text", text: "Texto" }] }],
                },
                {
                  type: "editorialColumn",
                  content: [
                    {
                      type: "documentImage",
                      attrs: {
                        src: ASSET_URL_MAP["asset-col-1"],
                        assetId: "asset-col-1",
                        layout: "block-center",
                      },
                    },
                  ],
                },
              ],
            },
          ],
        },
      });

      editor.commands.setTextSelection(3);
      const changedTo4060 = editor.commands.updateEditorialColumns({ ratio: "40-60" });
      expect(changedTo4060).toBe(false);
      expect(editor.getJSON().content?.[0].attrs?.ratio).toBe("50-50");

      const changedTo6040 = editor.commands.updateEditorialColumns({ ratio: "60-40" });
      expect(changedTo6040).toBe(true);
      expect(editor.getJSON().content?.[0].attrs?.ratio).toBe("60-40");

      editor.destroy();
    });

    it("deshabilita el botón 40/60 y muestra alerta si una composición Imagen+Texto tiene ratio 40-60", () => {
      const mockUpdateAttributes = jest.fn();
      const fakeNode = {
        attrs: { columns: 2, ratio: "40-60", gap: "medium" },
        descendants: (cb: (child: { type?: { name?: string } }) => void) => {
          cb({ type: { name: "documentImage" } });
        },
      };
      const fakeEditor = {
        isEditable: true,
        commands: {},
      };

      render(
        <EditorialColumnsView
          node={fakeNode as never}
          updateAttributes={mockUpdateAttributes}
          editor={fakeEditor as never}
          selected={true}
          getPos={() => 0}
          decorations={[] as never}
          innerDecorations={[] as never}
          deleteNode={jest.fn()}
          extension={{} as never}
          HTMLAttributes={{}}
          view={{} as never}
        />,
      );

      const ratio4060Btn = screen.getByRole("button", { name: "40 / 60" });
      expect(ratio4060Btn).toBeDisabled();
      expect(
        screen.getByText(/admiten únicamente las proporciones 50\/50 y 60\/40/i),
      ).toBeInTheDocument();
    });
  });

  // ==========================================================================
  // 3. CONSISTENCIA DE INDENTACIÓN (24px EN EDITOR, ADAPTADOR Y RENDERER)
  // ==========================================================================
  describe("3.4. Consistencia de indentación (24px) en todo el pipeline", () => {
    it("conserva exactamente 24px por nivel de indentLeft e indentRight tras sanitización backend y renderizado", () => {
      expect(INDENT_STEP_PX).toBe(24);

      const docJson = wrapDoc([
        {
          type: "paragraph",
          attrs: {
            indentLeft: 2,
            indentRight: 1,
            firstLineIndent: "24px",
          },
          content: [{ type: "text", text: "Párrafo con sangría editorial consistente" }],
        },
      ]);

      const payload = documentEditorToNewsPayload({ json: docJson, html: "" });
      const richTextHtml = String(payload.structuredContent.content[0].props?.text || "");
      expect(richTextHtml).toContain("margin-left: 48px");
      expect(richTextHtml).toContain("margin-right: 24px");
      expect(richTextHtml).toContain("text-indent: 24px");

      // El backend descarta data-indent-left pero conserva style="margin-left: 48px; ..."
      const reloaded = simulateBackendPersistAndReload(
        payload.structuredContent,
        ASSET_URL_MAP,
      );
      const persistedHtml = String(reloaded.content[0].props?.text || "");
      expect(persistedHtml).not.toContain("data-indent-left");
      expect(persistedHtml).toContain("margin-left:48px");

      const tree = normalizeDocumentSource({
        structuredContent: reloaded,
        contentSchemaVersion: 1,
      });
      expect(tree.nodes).toHaveLength(1);
      expect(tree.nodes[0].type).toBe("paragraph");
      if (tree.nodes[0].type === "paragraph") {
        expect(tree.nodes[0].attrs.indentLeft).toBe(2);
        expect(tree.nodes[0].attrs.indentRight).toBe(1);
        expect(tree.nodes[0].attrs.firstLineIndent).toBe("24px");
      }

      const { container } = render(<DocumentRenderer tree={tree} />);
      const paragraph = container.querySelector("p.editorial-paragraph") as HTMLElement | null;
      expect(paragraph).not.toBeNull();
      expect(paragraph?.style.marginLeft).toBe("48px");
      expect(paragraph?.style.marginRight).toBe("24px");
      expect(paragraph?.style.textIndent).toBe("24px");
      expect(paragraph?.style.paddingLeft).toBe("");
    });
  });

  // ==========================================================================
  // 4. ENLACES DE NOTICIAS RELACIONADAS EN NewsDetail
  // ==========================================================================
  describe("3.1. Enlaces válidos de noticias relacionadas en NewsDetail", () => {
    it("genera href limpio /present/<slug> sin espacios ni barras duplicadas", () => {
      const article: PublicNewsDetail = {
        id: "news-main",
        slug: "noticia-principal",
        title: "Noticia Principal",
        excerpt: "Extracto principal",
        imageUrl: null,
        category: "Institucional",
        categoryId: "cat-1",
        publishedAt: "2026-12-01T12:00:00.000Z",
        content: "<p>Contenido principal</p>",
        tags: [],
        authorName: "Prensa CAN",
        contentSchemaVersion: 1,
        structuredContent: {
          root: {},
          content: [{ type: "RichText", props: { id: "rt-1", text: "<p>Contenido</p>" } }],
        },
      };

      const related: PublicNews[] = [
        {
          id: "rel-a",
          slug: "nuevo-refuerzo-temporada",
          title: "Nuevo refuerzo confirmado",
          excerpt: "Resumen A",
          imageUrl: null,
          category: "Fútbol",
          categoryId: "cat-1",
          publishedAt: "2026-11-30T10:00:00.000Z",
        },
        {
          id: "rel-b",
          slug: " /renovacion-estadio-can ",
          title: "Renovación del estadio",
          excerpt: "Resumen B",
          imageUrl: null,
          category: "Institucional",
          categoryId: "cat-1",
          publishedAt: "2026-11-29T10:00:00.000Z",
        },
      ];

      render(<NewsDetail article={article} relatedNews={related} />);

      const linkA = screen.getByRole("link", { name: /Nuevo refuerzo confirmado/i });
      const linkB = screen.getByRole("link", { name: /Renovación del estadio/i });

      expect(linkA).toHaveAttribute("href", "/present/nuevo-refuerzo-temporada");
      expect(linkB).toHaveAttribute("href", "/present/renovacion-estadio-can");
      expect(linkA.getAttribute("href")).not.toMatch(/\s/);
      expect(linkB.getAttribute("href")).not.toMatch(/\/\//);
    });
  });

  // ==========================================================================
  // 5. FASE 5.2 — IMÁGENES INDIVIDUALES, TextImage/ImageText Y CITAS CON AUTOR
  // ==========================================================================
  describe("Fase 5.2 — Round-trip de imágenes individuales, TextImage/ImageText y citas editoriales", () => {
    it("preserva radio de borde, encuadre focal, proporción y full-width de imagen individual en ciclo completo + Lightbox", () => {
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
                src: "https://cdn.can.org/hero.jpg",
                assetId: "asset-hero-52",
                alt: "Portada panorámica",
                caption: "Vista del estadio",
                layout: "full-width",
                width: "100%",
                radius: "24px",
                fit: "cover",
                positionX: 25,
                positionY: 75,
                frameRatio: "16/9",
              },
            },
            {
              type: "documentImage",
              attrs: {
                src: "https://cdn.can.org/cuadrada.jpg",
                assetId: "asset-square-52",
                alt: "Escudo oficial",
                caption: null,
                layout: "block-center",
                width: "50%",
                radius: "0px",
                fit: "contain",
                positionX: 50,
                positionY: 50,
                frameRatio: "1/1",
              },
            },
          ],
        },
      };

      const payload = documentEditorToNewsPayload({ json: doc, html: "" });
      expect(payload.structuredContent.content).toHaveLength(2);
      expect(payload.structuredContent.content[0].props).toMatchObject({
        assetId: "asset-hero-52",
        radius: "24px",
        verticalAlignment: "stretch|frame:cover:25:75:16/9",
      });
      expect(payload.structuredContent.content[1].props).toMatchObject({
        assetId: "asset-square-52",
        radius: "0px",
        size: "50%",
        verticalAlignment: "frame:contain:50:50:1/1",
      });

      // Paso por validador estricto backend + rehidratación de assets
      const persisted = simulateBackendPersistAndReload(payload.structuredContent, {
        "asset-hero-52": "https://cdn.can.org/hero.jpg",
        "asset-square-52": "https://cdn.can.org/cuadrada.jpg",
      });

      // 1. Recarga en editor
      const reloaded = newsToDocumentEditorContent({ structuredContent: persisted });
      const html = reloaded.initialContent as string;
      expect(html).toContain('data-layout="full-width"');
      expect(html).toContain('data-radius="24px"');
      expect(html).toContain('data-frame-ratio="16/9"');
      expect(html).toContain('data-position-x="25"');
      expect(html).toContain('data-position-y="75"');
      expect(html).toContain('data-radius="0px"');
      expect(html).toContain('data-fit="contain"');
      expect(html).toContain('data-frame-ratio="1/1"');

      // 2. Renderizado público / vista previa (DocumentRenderer + Lightbox trigger)
      const tree = normalizeDocumentSource({ structuredContent: persisted });
      const onImageClick = jest.fn();
      const { container } = render(
        <DocumentRenderer tree={tree} onImageClick={onImageClick} />,
      );

      const figures = container.querySelectorAll('figure[data-node="documentImage"]');
      expect(figures).toHaveLength(2);
      expect(figures[0]).toHaveAttribute("data-layout", "full-width");
      expect(figures[0]).toHaveAttribute("data-radius", "24px");
      expect(figures[0]).toHaveAttribute("data-frame-ratio", "16/9");
      expect(figures[0]).toHaveAttribute("data-position-x", "25");
      expect(figures[0]).toHaveAttribute("data-position-y", "75");

      const heroImg = figures[0].querySelector("img") as HTMLImageElement;
      expect(heroImg.style.objectPosition).toBe("25% 75%");
      expect(heroImg.style.objectFit).toBe("cover");
      expect(heroImg.style.borderRadius).toBe("24px");

      const squareImg = figures[1].querySelector("img") as HTMLImageElement;
      expect(squareImg.style.objectFit).toBe("contain");
      expect(squareImg.style.borderRadius).toBe("0px");

      // Verifica que Lightbox sigue operativo al hacer clic
      heroImg.click();
      expect(onImageClick).toHaveBeenCalledWith(
        "https://cdn.can.org/hero.jpg",
        "Portada panorámica",
        "Vista del estadio",
      );
    });

    it("propaga y preserva imageSize, imageRadius y encuadre (imageVerticalAlignment) en TextImage e ImageText sin degradación silenciosa", () => {
      const doc: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        createdAt: "2026-12-02T00:00:00.000Z",
        updatedAt: "2026-12-02T00:00:00.000Z",
        doc: {
          type: "doc",
          content: [
            {
              type: "editorialColumns",
              attrs: { columns: 2, ratio: "60-40", gap: "medium" },
              content: [
                {
                  type: "editorialColumn",
                  content: [
                    {
                      type: "paragraph",
                      content: [{ type: "text", text: "Texto en columna izquierda." }],
                    },
                  ],
                },
                {
                  type: "editorialColumn",
                  content: [
                    {
                      type: "documentImage",
                      attrs: {
                        src: "https://cdn.can.org/split-right.jpg",
                        assetId: "asset-split-1",
                        alt: "Foto lateral",
                        caption: "Lateral",
                        layout: "block-center",
                        width: "80%",
                        radius: "24px",
                        fit: "cover",
                        positionX: 80,
                        positionY: 20,
                        frameRatio: "4/3",
                      },
                    },
                  ],
                },
              ],
            },
            {
              type: "editorialColumns",
              attrs: { columns: 2, ratio: "50-50", gap: "medium" },
              content: [
                {
                  type: "editorialColumn",
                  content: [
                    {
                      type: "documentImage",
                      attrs: {
                        src: "https://cdn.can.org/split-left.jpg",
                        assetId: "asset-split-2",
                        alt: "Foto izquierda",
                        caption: null,
                        layout: "block-center",
                        width: "75%",
                        radius: "8px",
                        fit: "contain",
                        positionX: 50,
                        positionY: 50,
                        frameRatio: "1/1",
                      },
                    },
                  ],
                },
                {
                  type: "editorialColumn",
                  content: [
                    {
                      type: "paragraph",
                      content: [{ type: "text", text: "Texto en columna derecha." }],
                    },
                  ],
                },
              ],
            },
          ],
        },
      };

      const payload = documentEditorToNewsPayload({ json: doc, html: "" });
      expect(payload.structuredContent.content.map((b) => b.type)).toEqual([
        "TextImage",
        "ImageText",
      ]);
      expect(payload.structuredContent.content[0].props).toMatchObject({
        assetId: "asset-split-1",
        imageSize: "80%",
        imageRadius: "24px",
        imageVerticalAlignment: "frame:cover:80:20:4/3",
      });
      expect(payload.structuredContent.content[1].props).toMatchObject({
        assetId: "asset-split-2",
        imageSize: "75%",
        imageRadius: "8px",
        imageVerticalAlignment: "frame:contain:50:50:1/1",
      });

      const persisted = simulateBackendPersistAndReload(payload.structuredContent, {
        "asset-split-1": "https://cdn.can.org/split-right.jpg",
        "asset-split-2": "https://cdn.can.org/split-left.jpg",
      });

      // Recarga a DocumentEditor HTML
      const reloaded = newsToDocumentEditorContent({ structuredContent: persisted });
      const html = reloaded.initialContent as string;
      expect(html).toContain('data-width="80%"');
      expect(html).toContain('data-radius="24px"');
      expect(html).toContain('data-frame-ratio="4/3"');
      expect(html).toContain('data-position-x="80"');
      expect(html).toContain('data-position-y="20"');
      expect(html).toContain('data-radius="8px"');
      expect(html).toContain('data-fit="contain"');

      // Renderizado final en DocumentRenderer
      const tree = normalizeDocumentSource({ structuredContent: persisted });
      const { container } = render(<DocumentRenderer tree={tree} />);
      const figures = container.querySelectorAll('figure[data-node="documentImage"]');
      expect(figures).toHaveLength(2);
      expect(figures[0]).toHaveAttribute("data-radius", "24px");
      expect(figures[0]).toHaveAttribute("data-frame-ratio", "4/3");
      expect(figures[1]).toHaveAttribute("data-radius", "8px");
      expect(figures[1]).toHaveAttribute("data-fit", "contain");
    });

    it("persiste, recarga y renderiza citas con autor (Quote.author) y sin autor sin duplicar texto", () => {
      const doc: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        createdAt: "2026-12-02T00:00:00.000Z",
        updatedAt: "2026-12-02T00:00:00.000Z",
        doc: {
          type: "doc",
          content: [
            {
              type: "blockquote",
              attrs: { author: "Comité Editorial CAN" },
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "Primer pensamiento institucional." }],
                },
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "Segunda línea de la cita." }],
                },
              ],
            },
            {
              type: "blockquote",
              attrs: { author: null },
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "Cita sin autor explícito." }],
                },
              ],
            },
          ],
        },
      };

      const payload = documentEditorToNewsPayload({ json: doc, html: "" });
      expect(payload.structuredContent.content).toHaveLength(2);
      expect(payload.structuredContent.content[0]).toMatchObject({
        type: "Quote",
        props: {
          quote: "Primer pensamiento institucional.\n\nSegunda línea de la cita.",
          author: "Comité Editorial CAN",
        },
      });
      expect(payload.structuredContent.content[1]).toMatchObject({
        type: "Quote",
        props: {
          quote: "Cita sin autor explícito.",
        },
      });
      expect(payload.structuredContent.content[1].props?.author).toBeUndefined();

      // Persistencia simulando backend real (root: {}, whitelist Quote)
      const persisted = simulateBackendPersistAndReload(payload.structuredContent, {});

      // Recarga en DocumentEditor real con EditorialBlockquoteExtension
      const reloaded = newsToDocumentEditorContent({ structuredContent: persisted });
      const editor = new Editor({
        extensions: [Document, Paragraph, Text, EditorialBlockquoteExtension],
        content: reloaded.initialContent as string,
      });

      const reloadedJson = editor.getJSON();
      expect(reloadedJson.content?.[0]?.type).toBe("blockquote");
      expect(reloadedJson.content?.[0]?.attrs?.author).toBe("Comité Editorial CAN");
      expect(reloadedJson.content?.[0]?.content).toHaveLength(2);
      // El autor NO debe haberse mezclado dentro del cuerpo de la cita
      expect(editor.getText()).not.toContain("Comité Editorial CAN");
      expect(reloadedJson.content?.[1]?.attrs?.author).toBeNull();
      editor.destroy();

      // Renderizado público en DocumentRenderer
      const tree = normalizeDocumentSource({ structuredContent: persisted });
      const { container } = render(<DocumentRenderer tree={tree} />);
      const quotes = container.querySelectorAll("blockquote");
      expect(quotes).toHaveLength(2);
      expect(quotes[0].querySelector("footer")?.textContent).toContain(
        "Comité Editorial CAN",
      );
      expect(quotes[1].querySelector("footer")).toBeNull();
    });
  });

  // ==========================================================================
  // 6. FASE 5.4 — CONTROL INDEPENDIENTE DE AJUSTE DE TEXTO EN IMÁGENES
  // ==========================================================================
  describe("Fase 5.4 — Persistencia round-trip de alineación + ajuste de texto independiente", () => {
    it("conserva izquierda + Debajo de imagen y derecha + Rodear imagen tras guardar, pasar por backend y recuperar", () => {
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
                src: "https://cdn.can.org/izq-debajo.jpg",
                assetId: "asset-izq-below",
                alt: "Imagen izquierda debajo",
                caption: "Sin texto al costado",
                layout: "float-left",
                textWrap: "below",
                width: "50%",
                radius: "16px",
                fit: "cover",
                positionX: 40,
                positionY: 30,
                frameRatio: "4/3",
              },
            },
            {
              type: "paragraph",
              content: [{ type: "text", text: "Este párrafo debe iniciar debajo de la primera imagen." }],
            },
            {
              type: "documentImage",
              attrs: {
                src: "https://cdn.can.org/der-rodear.jpg",
                assetId: "asset-der-wrap",
                alt: "Imagen derecha rodear",
                caption: "Con texto a la izquierda",
                layout: "float-right",
                textWrap: "wrap",
                width: "40%",
                radius: "8px",
              },
            },
            {
              type: "paragraph",
              content: [{ type: "text", text: "Este párrafo rodea por el costado izquierdo a la segunda imagen." }],
            },
          ],
        },
      };

      // 1. Serialización hacia payload backend
      const payload = documentEditorToNewsPayload({ json: doc, html: "" });
      const imgBlocks = payload.structuredContent.content.filter((b) => b.type === "Image");
      expect(imgBlocks).toHaveLength(2);

      // Imagen 1: izquierda + below + encuadre 4/3
      expect(imgBlocks[0].props).toMatchObject({
        assetId: "asset-izq-below",
        alignment: "flex-start",
        size: "50%",
        radius: "16px",
        verticalAlignment: "wrap:below|frame:cover:40:30:4/3",
      });

      // Imagen 2: derecha + wrap (default histórico, sin token extra en verticalAlignment)
      expect(imgBlocks[1].props).toMatchObject({
        assetId: "asset-der-wrap",
        alignment: "flex-end",
        size: "40%",
        radius: "8px",
      });
      expect(imgBlocks[1].props?.verticalAlignment).toBeUndefined();

      // 2. Persistencia simulando el validador estricto real de nest-gestion360
      const persisted = simulateBackendPersistAndReload(payload.structuredContent, {
        "asset-izq-below": "https://cdn.can.org/izq-debajo.jpg",
        "asset-der-wrap": "https://cdn.can.org/der-rodear.jpg",
      });

      // 3. Recarga en DocumentEditor real
      const reloaded = newsToDocumentEditorContent({ structuredContent: persisted });
      const editor = new Editor({
        extensions: [Document, Paragraph, Text, DocumentImageExtension],
        content: reloaded.initialContent as string,
      });

      const imgNodes: Array<Record<string, unknown>> = [];
      editor.state.doc.descendants((n) => {
        if (n.type.name === "documentImage") {
          imgNodes.push(n.attrs as Record<string, unknown>);
        }
        return true;
      });
      expect(imgNodes).toHaveLength(2);
      expect(imgNodes[0]).toMatchObject({
        assetId: "asset-izq-below",
        layout: "float-left",
        textWrap: "below",
        width: "50%",
        radius: "16px",
        frameRatio: "4/3",
        positionX: 40,
        positionY: 30,
      });
      expect(imgNodes[1]).toMatchObject({
        assetId: "asset-der-wrap",
        layout: "float-right",
        textWrap: "wrap",
        width: "40%",
        radius: "8px",
      });
      editor.destroy();

      // 4. Renderizado final en vista previa / portal público (DocumentRenderer)
      const tree = normalizeDocumentSource({ structuredContent: persisted });
      const { container } = render(<DocumentRenderer tree={tree} />);
      const figures = container.querySelectorAll('figure[data-node="documentImage"]');
      expect(figures).toHaveLength(2);

      // Primera imagen: izquierda + debajo (NO flota, clear-both, ml-0 mr-auto)
      expect(figures[0]).toHaveAttribute("data-layout", "float-left");
      expect(figures[0]).toHaveAttribute("data-text-wrap", "below");
      expect(figures[0].className).toContain("doc-image--wrap-below");
      expect(figures[0].className).toContain("clear-both");
      expect(figures[0].className).toContain("ml-0 mr-auto");

      // Segunda imagen: derecha + rodear (flota a la derecha)
      expect(figures[1]).toHaveAttribute("data-layout", "float-right");
      expect(figures[1]).toHaveAttribute("data-text-wrap", "wrap");
      expect(figures[1].className).toContain("sm:float-right");
      expect(figures[1].className).not.toContain("doc-image--wrap-below");
    });

    it("mantiene compatibilidad total con noticias históricas sin atributo textWrap (default 'wrap')", () => {
      const historicalStructured: NormalizedStructuredContent = {
        root: {},
        content: [
          {
            type: "Image",
            props: {
              id: "legacy-img-1",
              assetId: "asset-legacy-1",
              url: "https://cdn.can.org/legacy.jpg",
              alt: "Noticia histórica",
              alignment: "flex-start",
              size: "45%",
            },
          },
        ],
      };

      const tree = normalizeDocumentSource({ structuredContent: historicalStructured });
      const { container } = render(<DocumentRenderer tree={tree} />);
      const figure = container.querySelector('figure[data-node="documentImage"]') as HTMLElement;
      expect(figure).toHaveAttribute("data-layout", "float-left");
      expect(figure).toHaveAttribute("data-text-wrap", "wrap");
      expect(figure.className).toContain("sm:float-left");
      expect(figure.className).not.toContain("doc-image--wrap-below");
    });
  });
});
