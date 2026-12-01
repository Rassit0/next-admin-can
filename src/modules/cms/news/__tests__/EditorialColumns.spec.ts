/**
 * @jest-environment jsdom
 */

import { Editor } from "@tiptap/core";
import { Document } from "@tiptap/extension-document";
import { Paragraph } from "@tiptap/extension-paragraph";
import { Text } from "@tiptap/extension-text";
import { Heading } from "@tiptap/extension-heading";
import { Blockquote } from "@tiptap/extension-blockquote";
import {
  EditorialColumnsExtension,
  EditorialColumnExtension,
} from "@/ui/components/document-editor/extensions/editorial-columns";
import { DocumentImageExtension } from "@/ui/components/document-editor/extensions/document-image";
import {
  documentEditorToNewsPayload,
  newsToDocumentEditorContent,
  serializeNodesToHtml,
} from "../adapters/document-news-adapter";
import type { DocumentJSON } from "@/ui/components/document-editor/types/document-schema";

interface SpecDocNode {
  type?: string;
  attrs?: Record<string, unknown>;
  content?: SpecDocNode[];
  text?: string;
}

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
});

describe("Fase 4.2: Columnas Editoriales de 2 y 3 Columnas", () => {
  let editor: Editor;

  beforeEach(() => {
    editor = new Editor({
      extensions: [
        Document,
        Paragraph,
        Text,
        Heading,
        Blockquote,
        EditorialColumnsExtension,
        EditorialColumnExtension,
        DocumentImageExtension,
      ],
      content: "<p>Párrafo inicial</p>",
    });
  });

  afterEach(() => {
    editor.destroy();
  });

  describe("1. Extensión TipTap y Comandos ProseMirror", () => {
    it("1.1. Inserta estructura de 2 columnas con ratio 50-50 por defecto", () => {
      editor.commands.setEditorialColumns({ columns: 2, ratio: "50-50", gap: "medium" });

      const json = editor.getJSON();
      expect(json.content).toBeDefined();

      const colsNode = json.content?.find((n) => n.type === "editorialColumns");
      expect(colsNode).toBeDefined();
      expect(colsNode?.attrs?.columns).toBe(2);
      expect(colsNode?.attrs?.ratio).toBe("50-50");
      expect(colsNode?.attrs?.gap).toBe("medium");
      expect(colsNode?.content?.length).toBe(2);
      expect(colsNode?.content?.[0].type).toBe("editorialColumn");
      expect(colsNode?.content?.[1].type).toBe("editorialColumn");
    });

    it("1.2. Inserta estructura de 3 columnas con ratio 33-33-33", () => {
      editor.commands.setEditorialColumns({ columns: 3, ratio: "33-33-33", gap: "wide" });

      const json = editor.getJSON();
      const colsNode = json.content?.find((n) => n.type === "editorialColumns");
      expect(colsNode).toBeDefined();
      expect(colsNode?.attrs?.columns).toBe(3);
      expect(colsNode?.attrs?.ratio).toBe("33-33-33");
      expect(colsNode?.attrs?.gap).toBe("wide");
      expect(colsNode?.content?.length).toBe(3);
    });

    it("1.3. Actualiza el ratio de una composición de 2 columnas (50-50 -> 60-40 -> 40-60)", () => {
      editor.commands.setEditorialColumns({ columns: 2, ratio: "50-50" });
      expect(editor.getJSON().content?.[0].attrs?.ratio).toBe("50-50");

      editor.commands.updateEditorialColumns({ ratio: "60-40" });
      expect(editor.getJSON().content?.[0].attrs?.ratio).toBe("60-40");

      editor.commands.updateEditorialColumns({ ratio: "40-60" });
      expect(editor.getJSON().content?.[0].attrs?.ratio).toBe("40-60");
    });

    it("1.4. Actualiza la separación (gap) de compact a wide", () => {
      editor.commands.setEditorialColumns({ columns: 2, gap: "compact" });
      expect(editor.getJSON().content?.[0].attrs?.gap).toBe("compact");

      editor.commands.updateEditorialColumns({ gap: "wide" });
      expect(editor.getJSON().content?.[0].attrs?.gap).toBe("wide");
    });

    it("1.5. Transición segura de 2 a 3 columnas: agrega tercera columna sin alterar las previas", () => {
      editor.commands.setEditorialColumns({ columns: 2, ratio: "50-50" });
      expect(editor.getJSON().content?.[0].content?.length).toBe(2);

      editor.commands.updateEditorialColumns({ columns: 3 });
      const cols = editor.getJSON().content?.[0];
      expect(cols?.attrs?.columns).toBe(3);
      expect(cols?.attrs?.ratio).toBe("33-33-33");
      expect(cols?.content?.length).toBe(3);
    });

    it("1.6. Transición segura de 3 a 2 columnas: fusiona contenido de la 3ª en la 2ª sin pérdida", () => {
      // Montamos una estructura con 3 columnas con contenido textual diferenciado
      editor.commands.setContent(
        '<div class="editorial-grid editorial-grid--3cols" data-node="editorialColumns" data-columns="3">' +
          '<div class="editorial-column" data-node="editorialColumn"><p>Col 1 Texto</p></div>' +
          '<div class="editorial-column" data-node="editorialColumn"><p>Col 2 Texto</p></div>' +
          '<div class="editorial-column" data-node="editorialColumn"><p>Col 3 Texto Crucial</p></div>' +
        '</div>'
      );

      // Enfocar dentro de las columnas
      editor.commands.setTextSelection(3);
      editor.commands.updateEditorialColumns({ columns: 2 });

      const json = editor.getJSON() as SpecDocNode;
      const colsNode = json.content?.[0];
      expect(colsNode?.attrs?.columns).toBe(2);
      expect(colsNode?.content?.length).toBe(2);

      // La columna 2 ahora debe contener su contenido original más el de la columna 3
      const col2Content = colsNode?.content?.[1].content;
      expect(col2Content?.length).toBe(2);
      expect(col2Content?.[0].content?.[0].text).toBe("Col 2 Texto");
      expect(col2Content?.[1].content?.[0].text).toBe("Col 3 Texto Crucial");
    });

    it("1.7. Eliminación segura (unsetEditorialColumns): extrae todos los bloques secuenciales sin pérdida", () => {
      editor.commands.setContent(
        '<div class="editorial-grid editorial-grid--2cols" data-node="editorialColumns" data-columns="2">' +
          '<div class="editorial-column" data-node="editorialColumn">' +
            '<h2>Título Columna 1</h2>' +
            '<p>Párrafo Columna 1</p>' +
          '</div>' +
          '<div class="editorial-column" data-node="editorialColumn">' +
            '<p>Párrafo Columna 2</p>' +
          '</div>' +
        '</div>'
      );

      editor.commands.setTextSelection(3);
      editor.commands.unsetEditorialColumns();

      const json = editor.getJSON() as SpecDocNode;
      // Ya no debe existir editorialColumns, sino los 3 bloques secuenciales
      expect(json.content?.some((n) => n.type === "editorialColumns")).toBe(false);
      expect(json.content?.length).toBe(3);
      expect(json.content?.[0].type).toBe("heading");
      expect(json.content?.[0].content?.[0].text).toBe("Título Columna 1");
      expect(json.content?.[1].type).toBe("paragraph");
      expect(json.content?.[1].content?.[0].text).toBe("Párrafo Columna 1");
      expect(json.content?.[2].type).toBe("paragraph");
      expect(json.content?.[2].content?.[0].text).toBe("Párrafo Columna 2");
    });
  });

  describe("2. Serialización HTML semántica (serializeNodesToHtml)", () => {
    it("2.1. Serializa 2 columnas con clases y atributos semánticos completos", () => {
      const ast = [
        {
          type: "editorialColumns",
          attrs: { columns: 2, ratio: "60-40", gap: "medium" },
          content: [
            {
              type: "editorialColumn",
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "Crónica principal del partido" }],
                },
              ],
            },
            {
              type: "editorialColumn",
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "Ficha técnica y alineaciones" }],
                },
              ],
            },
          ],
        },
      ];

      const html = serializeNodesToHtml(ast);
      expect(html).toContain('class="editorial-grid editorial-grid--2cols editorial-grid--60-40 editorial-grid--gap-medium"');
      expect(html).toContain('data-node="editorialColumns"');
      expect(html).toContain('data-columns="2"');
      expect(html).toContain('data-ratio="60-40"');
      expect(html).toContain('class="editorial-column"');
      expect(html).toContain("Crónica principal del partido");
      expect(html).toContain("Ficha técnica y alineaciones");
    });

    it("2.2. Serializa 3 columnas con ratio 33-33-33 y gap compact", () => {
      const ast = [
        {
          type: "editorialColumns",
          attrs: { columns: 3, ratio: "33-33-33", gap: "compact" },
          content: [
            { type: "editorialColumn", content: [{ type: "paragraph", content: [{ type: "text", text: "C1" }] }] },
            { type: "editorialColumn", content: [{ type: "paragraph", content: [{ type: "text", text: "C2" }] }] },
            { type: "editorialColumn", content: [{ type: "paragraph", content: [{ type: "text", text: "C3" }] }] },
          ],
        },
      ];

      const html = serializeNodesToHtml(ast);
      expect(html).toContain('editorial-grid--3cols');
      expect(html).toContain('editorial-grid--33-33-33');
      expect(html).toContain('editorial-grid--gap-compact');
      expect(html).toContain("C1");
      expect(html).toContain("C2");
      expect(html).toContain("C3");
    });
  });

  describe("3. Adaptador Puck y Persistencia de Backend (documentEditorToNewsPayload)", () => {
    it("3.1. Serializa composición de 2 columnas de texto a RichText conservando el HTML de grilla", () => {
      const docJSON: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        doc: {
          type: "doc",
          content: [
            {
              type: "editorialColumns",
              attrs: { columns: 2, ratio: "60-40", gap: "medium" },
              content: [
                {
                  type: "editorialColumn",
                  content: [{ type: "paragraph", content: [{ type: "text", text: "Columna 1" }] }],
                },
                {
                  type: "editorialColumn",
                  content: [{ type: "paragraph", content: [{ type: "text", text: "Columna 2" }] }],
                },
              ],
            },
          ],
        },
      };

      const result = documentEditorToNewsPayload({ json: docJSON, html: "" });
      expect(result.structuredContent.content.length).toBe(1);
      const block = result.structuredContent.content[0];
      expect(block.type).toBe("RichText");
      expect((block.props as { text: string }).text).toContain("editorial-grid--2cols");
      expect(result.derivedPlainText).toContain("Columna 1");
      expect(result.derivedPlainText).toContain("Columna 2");
    });

    it("3.2. Composición de 2 columnas Imagen + Texto: serializa a ImageText preservando assetId y metadatos", () => {
      const docJSON: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        doc: {
          type: "doc",
          content: [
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
                        src: "https://can.bo/uploads/team.jpg",
                        assetId: "ast-can-team-001",
                        alt: "Equipo CAN",
                        caption: "Plantel oficial 2026",
                        layout: "block-center",
                      },
                    },
                  ],
                },
                {
                  type: "editorialColumn",
                  content: [
                    {
                      type: "paragraph",
                      content: [{ type: "text", text: "Descripción del equipo y plantilla de jugadores." }],
                    },
                  ],
                },
              ],
            },
          ],
        },
      };

      const result = documentEditorToNewsPayload({ json: docJSON, html: "" });
      expect(result.structuredContent.content.length).toBe(1);
      const block = result.structuredContent.content[0];
      expect(block.type).toBe("ImageText");
      expect(block.props?.assetId).toBe("ast-can-team-001");
      expect(block.props?.url).toBe("https://can.bo/uploads/team.jpg");
      expect(block.props?.alt).toBe("Equipo CAN");
      expect(block.props?.caption).toBe("Plantel oficial 2026");
      expect(block.props?.layout).toBe("50-50");
      expect(result.assetIds).toContain("ast-can-team-001");
    });

    it("3.3. Composición de 2 columnas Texto + Imagen: serializa a TextImage preservando assetId y metadatos", () => {
      const docJSON: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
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
                      content: [{ type: "text", text: "Resumen estadístico del encuentro." }],
                    },
                  ],
                },
                {
                  type: "editorialColumn",
                  content: [
                    {
                      type: "documentImage",
                      attrs: {
                        src: "https://can.bo/uploads/stats.png",
                        assetId: "ast-can-stats-002",
                        alt: "Estadísticas del partido",
                        layout: "block-center",
                      },
                    },
                  ],
                },
              ],
            },
          ],
        },
      };

      const result = documentEditorToNewsPayload({ json: docJSON, html: "" });
      expect(result.structuredContent.content.length).toBe(1);
      const block = result.structuredContent.content[0];
      expect(block.type).toBe("TextImage");
      expect(block.props?.assetId).toBe("ast-can-stats-002");
      expect(block.props?.url).toBe("https://can.bo/uploads/stats.png");
      expect(block.props?.layout).toBe("60-40");
      expect(result.assetIds).toContain("ast-can-stats-002");
    });
  });

  describe("4. Deserialización y Reapertura en Editor (newsToDocumentEditorContent)", () => {
    it("4.1. Deserializa bloque ImageText reconvirtiéndolo a estructura editorialColumns con imagen trazable", () => {
      const news = {
        structuredContent: {
          root: {},
          content: [
            {
              type: "ImageText",
              props: {
                id: "block-it-1",
                assetId: "ast-can-team-001",
                url: "https://can.bo/uploads/team.jpg",
                alt: "Equipo CAN",
                caption: "Plantel oficial",
                layout: "50-50",
                text: "<p>Texto explicativo</p>",
              },
            },
          ],
        },
      };

      const result = newsToDocumentEditorContent(
        news as unknown as Parameters<typeof newsToDocumentEditorContent>[0]
      );
      expect(typeof result.initialContent).toBe("string");
      const html = result.initialContent as string;
      expect(html).toContain('data-node="editorialColumns"');
      expect(html).toContain('data-node="documentImage"');
      expect(html).toContain('data-asset-id="ast-can-team-001"');
      expect(html).toContain("Texto explicativo");

      // Cargar en TipTap y verificar que se convierte en nodos canónicos
      editor.commands.setContent(html);
      const json = editor.getJSON() as SpecDocNode;
      const cols = json.content?.[0];
      expect(cols?.type).toBe("editorialColumns");
      expect(cols?.content?.[0].content?.[0].type).toBe("documentImage");
      expect(cols?.content?.[0].content?.[0].attrs?.assetId).toBe("ast-can-team-001");
      expect(cols?.content?.[1].content?.[0].type).toBe("paragraph");
    });

    it("4.2. Deserializa bloque TextImage reconvirtiéndolo a estructura editorialColumns", () => {
      const news = {
        structuredContent: {
          root: {},
          content: [
            {
              type: "TextImage",
              props: {
                id: "block-ti-1",
                assetId: "ast-can-stats-002",
                url: "https://can.bo/uploads/stats.png",
                layout: "60-40",
                text: "<p>Texto en columna izquierda</p>",
              },
            },
          ],
        },
      };

      const result = newsToDocumentEditorContent(
        news as unknown as Parameters<typeof newsToDocumentEditorContent>[0]
      );
      const html = result.initialContent as string;
      expect(html).toContain('data-ratio="60-40"');

      editor.commands.setContent(html);
      const json = editor.getJSON() as SpecDocNode;
      const cols = json.content?.[0];
      expect(cols?.type).toBe("editorialColumns");
      expect(cols?.attrs?.ratio).toBe("60-40");
      expect(cols?.content?.[0].content?.[0].type).toBe("paragraph");
      expect(cols?.content?.[1].content?.[0].type).toBe("documentImage");
      expect(cols?.content?.[1].content?.[0].attrs?.assetId).toBe("ast-can-stats-002");
    });

    it("4.3. Preserva noticias históricas con bloques RichText e imágenes aisladas", () => {
      const legacyNews = {
        structuredContent: {
          root: {},
          content: [
            {
              type: "Heading",
              props: { id: "h1", text: "Gran Victoria del CAN", level: "h2" },
            },
            {
              type: "RichText",
              props: { id: "rt1", text: "<p>Párrafo histórico sin columnas.</p>" },
            },
          ],
        },
      };

      const result = newsToDocumentEditorContent(
        legacyNews as unknown as Parameters<typeof newsToDocumentEditorContent>[0]
      );
      editor.commands.setContent(result.initialContent as string);
      const json = editor.getJSON();
      expect(json.content?.[0].type).toBe("heading");
      expect(json.content?.[1].type).toBe("paragraph");
      expect(json.content?.some((n) => n.type === "editorialColumns")).toBe(false);
    });
  });

  describe("5. Ciclo Completo de Persistencia Real (Guardar y Reabrir)", () => {
    it("5.1. Ciclo completo: Crear 2 columnas -> Guardar -> Simular Backend -> Reabrir -> Conservar 100% de integridad", () => {
      // Paso 1: Redactor inserta 2 columnas en DocumentEditor
      editor.commands.setEditorialColumns({ columns: 2, ratio: "60-40", gap: "wide" });
      editor.commands.setContent(
        '<div class="editorial-grid editorial-grid--2cols editorial-grid--60-40 editorial-grid--gap-wide" data-node="editorialColumns" data-columns="2" data-ratio="60-40" data-gap="wide">' +
          '<div class="editorial-column" data-node="editorialColumn"><p>Crónica de la victoria en el coliseo.</p></div>' +
          '<div class="editorial-column" data-node="editorialColumn"><p>Marcador final: CAN 85 - 72 Rival.</p></div>' +
        '</div>'
      );

      // Paso 2: CMS convierte a payload de persistencia
      const jsonBeforeSave = editor.getJSON() as DocumentJSON["doc"];
      const payload = documentEditorToNewsPayload({
        json: {
          schemaVersion: 1,
          schemaType: "gestion360/document",
          doc: jsonBeforeSave,
        },
        html: editor.getHTML(),
      });

      expect(payload.structuredContent.content.length).toBe(1);
      expect(payload.derivedPlainText).toContain("Crónica de la victoria en el coliseo.");
      expect(payload.derivedPlainText).toContain("Marcador final: CAN 85 - 72 Rival.");

      // Paso 3: Simular persistencia real de backend NestJS (donde root se sanitiza a {} y solo sobrevive content)
      const simulatedBackendSavedNews = {
        structuredContent: {
          root: {}, // El backend borra root.props.documentJSON
          content: payload.structuredContent.content,
        },
        contentSchemaVersion: 1,
      };

      // Paso 4: Editor reabre la noticia guardada en la base de datos
      const rehydrated = newsToDocumentEditorContent(
        simulatedBackendSavedNews as unknown as Parameters<
          typeof newsToDocumentEditorContent
        >[0]
      );
      editor.commands.setContent(rehydrated.initialContent as string);

      // Paso 5: Verificación de reconstrucción exacta del AST ProseMirror
      const jsonAfterReopen = editor.getJSON() as SpecDocNode;
      const reconstructedCols = jsonAfterReopen.content?.[0];
      expect(reconstructedCols?.type).toBe("editorialColumns");
      expect(reconstructedCols?.attrs?.columns).toBe(2);
      expect(reconstructedCols?.attrs?.ratio).toBe("60-40");
      expect(reconstructedCols?.attrs?.gap).toBe("wide");
      expect(reconstructedCols?.content?.[0].content?.[0].content?.[0].text).toBe(
        "Crónica de la victoria en el coliseo."
      );
      expect(reconstructedCols?.content?.[1].content?.[0].content?.[0].text).toBe(
        "Marcador final: CAN 85 - 72 Rival."
      );
    });
  });

  describe("6. Delimitación Segura y Fallback Defensivo de Imágenes (Fase 4.2.1)", () => {
    it("6.1. Imagen + Texto en 2 columnas: serializa a bloque Puck ImageText preservando assetId y layout", () => {
      const docWithImageText: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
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
                      type: "documentImage",
                      attrs: {
                        assetId: "asset-col-123",
                        src: "https://images.can.bo/col-img.webp",
                        alt: "Foto del partido",
                        caption: "Momento del mate decisivo",
                        layout: "block-center",
                      },
                    },
                  ],
                },
                {
                  type: "editorialColumn",
                  content: [
                    {
                      type: "paragraph",
                      content: [{ type: "text", text: "Texto descriptivo de la jugada clave." }],
                    },
                  ],
                },
              ],
            },
          ],
        },
      };

      const payload = documentEditorToNewsPayload({
        json: docWithImageText,
        html: "",
      });

      // Debe generar un bloque ImageText nativo
      expect(payload.structuredContent.content.length).toBe(1);
      const block = payload.structuredContent.content[0];
      expect(block.type).toBe("ImageText");
      expect(block.props?.assetId).toBe("asset-col-123");
      expect(block.props?.url).toBe("https://images.can.bo/col-img.webp");
      expect(block.props?.alt).toBe("Foto del partido");
      expect(block.props?.caption).toBe("Momento del mate decisivo");
      expect(payload.assetIds).toContain("asset-col-123");

      // Rehidratación: debe regenerar la grilla de 2 columnas con la imagen y el texto
      const rehydrated = newsToDocumentEditorContent({
        structuredContent: {
          root: {},
          content: payload.structuredContent.content,
        },
        contentSchemaVersion: 1,
      } as unknown as Parameters<typeof newsToDocumentEditorContent>[0]);

      editor.commands.setContent(rehydrated.initialContent as string);
      const json = editor.getJSON() as SpecDocNode;
      expect(json.content?.[0].type).toBe("editorialColumns");
      expect(json.content?.[0].attrs?.columns).toBe(2);
      expect(json.content?.[0].content?.[0].content?.[0].type).toBe("documentImage");
      expect(json.content?.[0].content?.[1].content?.[0].type).toBe("paragraph");
    });

    it("6.2. Texto + Imagen en 2 columnas: serializa a bloque Puck TextImage preservando assetId y layout", () => {
      const docWithTextImage: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        doc: {
          type: "doc",
          content: [
            {
              type: "editorialColumns",
              attrs: { columns: 2, ratio: "50-50", gap: "medium" },
              content: [
                {
                  type: "editorialColumn",
                  content: [
                    {
                      type: "paragraph",
                      content: [{ type: "text", text: "Crónica detallada en columna izquierda." }],
                    },
                  ],
                },
                {
                  type: "editorialColumn",
                  content: [
                    {
                      type: "documentImage",
                      attrs: {
                        assetId: "asset-col-456",
                        src: "https://images.can.bo/col-img-2.webp",
                        alt: "Celebración del título",
                        layout: "block-center",
                      },
                    },
                  ],
                },
              ],
            },
          ],
        },
      };

      const payload = documentEditorToNewsPayload({
        json: docWithTextImage,
        html: "",
      });

      // Debe generar un bloque TextImage nativo
      expect(payload.structuredContent.content.length).toBe(1);
      const block = payload.structuredContent.content[0];
      expect(block.type).toBe("TextImage");
      expect(block.props?.assetId).toBe("asset-col-456");
      expect(payload.assetIds).toContain("asset-col-456");

      // Rehidratación
      const rehydrated = newsToDocumentEditorContent({
        structuredContent: {
          root: {},
          content: payload.structuredContent.content,
        },
        contentSchemaVersion: 1,
      } as unknown as Parameters<typeof newsToDocumentEditorContent>[0]);

      editor.commands.setContent(rehydrated.initialContent as string);
      const json = editor.getJSON() as SpecDocNode;
      expect(json.content?.[0].type).toBe("editorialColumns");
      expect(json.content?.[0].content?.[0].content?.[0].type).toBe("paragraph");
      expect(json.content?.[0].content?.[1].content?.[0].type).toBe("documentImage");
    });

    it("6.3. Fallback defensivo: imagen en 3 columnas es extraída como bloque Image independiente para proteger su assetId", () => {
      const docWith3ColsAndImage: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        doc: {
          type: "doc",
          content: [
            {
              type: "editorialColumns",
              attrs: { columns: 3, ratio: "33-33-33", gap: "medium" },
              content: [
                {
                  type: "editorialColumn",
                  content: [
                    {
                      type: "paragraph",
                      content: [{ type: "text", text: "Columna 1 texto" }],
                    },
                  ],
                },
                {
                  type: "editorialColumn",
                  content: [
                    {
                      type: "documentImage",
                      attrs: {
                        assetId: "asset-defensive-3cols",
                        src: "https://images.can.bo/defensive.webp",
                        alt: "Imagen en 3 columnas",
                      },
                    },
                  ],
                },
                {
                  type: "editorialColumn",
                  content: [
                    {
                      type: "paragraph",
                      content: [{ type: "text", text: "Columna 3 texto" }],
                    },
                  ],
                },
              ],
            },
          ],
        },
      };

      const payload = documentEditorToNewsPayload({
        json: docWith3ColsAndImage,
        html: "",
      });

      // El assetId DEBE estar en assetIds para que el backend no lo elimine
      expect(payload.assetIds).toContain("asset-defensive-3cols");

      // Debe generar RichText para las 3 columnas y un bloque Image independiente para la imagen
      const types = payload.structuredContent.content.map((b) => b.type);
      expect(types).toContain("RichText");
      expect(types).toContain("Image");

      const imageBlock = payload.structuredContent.content.find((b) => b.type === "Image");
      expect(imageBlock?.props?.assetId).toBe("asset-defensive-3cols");
      expect(imageBlock?.props?.url).toBe("https://images.can.bo/defensive.webp");
    });

    it("6.4. Fallback defensivo: 2 imágenes en 2 columnas son extraídas como bloques Image independientes", () => {
      const docWith2Cols2Images: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        doc: {
          type: "doc",
          content: [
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
                        assetId: "asset-multi-1",
                        src: "https://images.can.bo/multi1.webp",
                        alt: "Imagen 1",
                      },
                    },
                  ],
                },
                {
                  type: "editorialColumn",
                  content: [
                    {
                      type: "documentImage",
                      attrs: {
                        assetId: "asset-multi-2",
                        src: "https://images.can.bo/multi2.webp",
                        alt: "Imagen 2",
                      },
                    },
                  ],
                },
              ],
            },
          ],
        },
      };

      const payload = documentEditorToNewsPayload({
        json: docWith2Cols2Images,
        html: "",
      });

      // Ambos assetIds DEBEN estar preservados
      expect(payload.assetIds).toContain("asset-multi-1");
      expect(payload.assetIds).toContain("asset-multi-2");

      // Se generan los bloques Image independientes
      const imageBlocks = payload.structuredContent.content.filter((b) => b.type === "Image");
      expect(imageBlocks.length).toBe(2);
      expect(imageBlocks.some((b) => b.props?.assetId === "asset-multi-1")).toBe(true);
      expect(imageBlocks.some((b) => b.props?.assetId === "asset-multi-2")).toBe(true);
    });
  });
});
