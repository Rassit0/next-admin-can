/**
 * @jest-environment jsdom
 */

import React from "react";
import { render, act } from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { AllSelection, NodeSelection } from "@tiptap/pm/state";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Document } from "@tiptap/extension-document";
import { Paragraph } from "@tiptap/extension-paragraph";
import { Text } from "@tiptap/extension-text";
import { Heading } from "@tiptap/extension-heading";
import { Bold } from "@tiptap/extension-bold";
import { Italic } from "@tiptap/extension-italic";
import { DocumentHistoryExtension } from "../extensions";
import {
  EditorialColumnsExtension,
  EditorialColumnExtension,
} from "../extensions/editorial-columns";
import {
  documentEditorToNewsPayload,
  newsToDocumentEditorContent,
} from "@/modules/cms/news/adapters/document-news-adapter";
import { DocumentEditor, type DocumentEditorRef } from "../index";
import type { DocumentJSON } from "../types/document-schema";

interface SpecDocNode {
  type?: string;
  attrs?: Record<string, unknown>;
  content?: SpecDocNode[];
  text?: string;
  marks?: Array<{ type: string; attrs?: Record<string, unknown> }>;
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

describe("DocumentEditor — Fase 4.4.1.2: Accesibilidad y Edición Real de Columnas Editoriales", () => {
  let editor: Editor;

  beforeEach(() => {
    editor = new Editor({
      extensions: [
        Document,
        Paragraph,
        Text,
        Heading,
        Bold,
        Italic,
        DocumentHistoryExtension,
        EditorialColumnsExtension,
        EditorialColumnExtension,
      ],
      content: "<p></p>",
    });
  });

  afterEach(() => {
    editor.destroy();
  });

  describe("1. Composición de Dos Columnas y Edición Independiente", () => {
    it("1.1 — Inserta 2 columnas y permite posicionar el cursor y escribir en ambas columnas", () => {
      // 1. Insertar composición de 2 columnas
      editor.commands.setEditorialColumns({ columns: 2, ratio: "50-50", gap: "medium" });

      const json = editor.getJSON();
      const colsNode = json.content?.find((n) => n.type === "editorialColumns");
      expect(colsNode).toBeDefined();
      expect(colsNode?.content?.length).toBe(2);

      // 2. Columna 1: escribir texto
      editor.commands.insertContent("Texto de la Columna 1");
      expect(editor.getText()).toContain("Texto de la Columna 1");

      // 3. Posicionar el cursor en la Columna 2
      let col2Pos = -1;
      let colCount = 0;
      editor.state.doc.descendants((node, pos) => {
        if (node.type.name === "editorialColumn") {
          colCount++;
          if (colCount === 2) {
            col2Pos = pos;
          }
        }
      });
      expect(col2Pos).toBeGreaterThan(0);

      // Cursor dentro del primer párrafo de la columna 2
      editor.commands.setTextSelection(col2Pos + 2);
      editor.commands.insertContent("Texto de la Columna 2");

      // 4. Comprobar que ambas columnas conservan su contenido de forma independiente
      const updatedJson = editor.getJSON() as SpecDocNode;
      const updatedCols = updatedJson.content?.find((n) => n.type === "editorialColumns");
      const col1 = updatedCols?.content?.[0];
      const col2 = updatedCols?.content?.[1];

      expect(col1?.content?.[0].content?.[0].text).toContain("Texto de la Columna 1");
      expect(col2?.content?.[0].content?.[0].text).toContain("Texto de la Columna 2");
    });

    it("1.2 — Permite crear múltiples párrafos independientes con Enter dentro de cada columna", () => {
      editor.commands.setEditorialColumns({ columns: 2, ratio: "60-40" });

      // Escribir en columna 1
      editor.commands.insertContent("Párrafo 1 en Col 1");
      editor.commands.splitBlock(); // Enter
      editor.commands.insertContent("Párrafo 2 en Col 1");

      const jsonCol1 = (editor.getJSON() as SpecDocNode).content?.[0].content?.[0];
      expect(jsonCol1?.content?.length).toBe(2);
      expect(jsonCol1?.content?.[0].content?.[0].text).toBe("Párrafo 1 en Col 1");
      expect(jsonCol1?.content?.[1].content?.[0].text).toBe("Párrafo 2 en Col 1");

      // Navegar a columna 2 y escribir múltiples párrafos
      let col2Pos = -1;
      let colCount = 0;
      editor.state.doc.descendants((node, pos) => {
        if (node.type.name === "editorialColumn") {
          colCount++;
          if (colCount === 2) col2Pos = pos;
        }
      });

      editor.commands.setTextSelection(col2Pos + 2);
      editor.commands.insertContent("Col 2 Párrafo A");
      editor.commands.splitBlock(); // Enter
      editor.commands.insertContent("Col 2 Párrafo B");

      const jsonCol2 = (editor.getJSON() as SpecDocNode).content?.[0].content?.[1];
      expect(jsonCol2?.content?.length).toBe(2);
      expect(jsonCol2?.content?.[0].content?.[0].text).toBe("Col 2 Párrafo A");
      expect(jsonCol2?.content?.[1].content?.[0].text).toBe("Col 2 Párrafo B");
    });

    it("1.3 — Inserción de columnas desde un párrafo conserva contenido anterior y posterior", () => {
      editor.commands.setContent(
        "<p>Párrafo anterior</p><p>Párrafo donde se encuentra el cursor</p><p>Párrafo posterior</p>"
      );

      // Posicionar cursor en el segundo párrafo
      let p2Pos = -1;
      let pCount = 0;
      editor.state.doc.descendants((node, pos) => {
        if (node.type.name === "paragraph") {
          pCount++;
          if (pCount === 2) p2Pos = pos;
        }
      });
      expect(p2Pos).toBeGreaterThan(-1);

      editor.commands.setTextSelection(p2Pos + 2);

      const inserted = editor.commands.setEditorialColumns({ columns: 2, ratio: "50-50" });
      expect(inserted).toBe(true);

      const json = editor.getJSON() as SpecDocNode;
      const content = json.content || [];

      // Debe haber 4 bloques: p1, p2, editorialColumns, p3
      expect(content).toHaveLength(4);
      expect(content[0].type).toBe("paragraph");
      expect(content[0].content?.[0].text).toBe("Párrafo anterior");

      expect(content[1].type).toBe("paragraph");
      expect(content[1].content?.[0].text).toBe("Párrafo donde se encuentra el cursor");

      expect(content[2].type).toBe("editorialColumns");

      expect(content[3].type).toBe("paragraph");
      expect(content[3].content?.[0].text).toBe("Párrafo posterior");
    });

    it("1.4 — Inserción desde una selección raíz (NodeSelection, depth === 0) no lanza excepciones y conserva el bloque", () => {
      editor.commands.setContent("<p>Párrafo raíz previo</p>");

      const nodeSel = NodeSelection.create(editor.state.doc, 0);
      editor.view.dispatch(editor.state.tr.setSelection(nodeSel));
      expect(editor.state.selection.$from.depth).toBe(0);

      expect(() => {
        const inserted = editor.commands.setEditorialColumns({ columns: 2, ratio: "50-50" });
        expect(inserted).toBe(true);
      }).not.toThrow();

      const json = editor.getJSON() as SpecDocNode;
      const content = json.content || [];

      // El párrafo previo no debe destruirse; las columnas se insertan tras él
      expect(content.length).toBeGreaterThanOrEqual(2);
      expect(content[0].type).toBe("paragraph");
      expect(content[0].content?.[0].text).toBe("Párrafo raíz previo");
      expect(content[1].type).toBe("editorialColumns");
    });

    it("1.5 — Inserción con AllSelection en documento con contenido rechaza la operación de forma segura", () => {
      editor.commands.setContent("<p>Bloque A</p><p>Bloque B</p>");

      const allSel = new AllSelection(editor.state.doc);
      editor.view.dispatch(editor.state.tr.setSelection(allSel));
      expect(editor.state.selection).toBeInstanceOf(AllSelection);

      const inserted = editor.commands.setEditorialColumns({ columns: 2, ratio: "50-50" });
      expect(inserted).toBe(false);

      const json = editor.getJSON() as SpecDocNode;
      const content = json.content || [];
      expect(content).toHaveLength(2);
      expect(content[0].content?.[0].text).toBe("Bloque A");
      expect(content[1].content?.[0].text).toBe("Bloque B");
    });

    it("1.6 — Inserción en documento vacío reemplaza el párrafo vacío por las columnas", () => {
      editor.commands.setContent("<p></p>");

      const inserted = editor.commands.setEditorialColumns({ columns: 2, ratio: "50-50" });
      expect(inserted).toBe(true);

      const json = editor.getJSON() as SpecDocNode;
      const content = json.content || [];
      expect(content).toHaveLength(1);
      expect(content[0].type).toBe("editorialColumns");
    });
  });

  describe("2. Composición de Tres Columnas y Edición Integral", () => {
    it("2.1 — Inserta 3 columnas y verifica que las tres son editables independientemente", () => {
      editor.commands.setEditorialColumns({ columns: 3, ratio: "33-33-33", gap: "wide" });

      const cols = (editor.getJSON() as SpecDocNode).content?.[0];
      expect(cols?.attrs?.columns).toBe(3);
      expect(cols?.content?.length).toBe(3);

      const getColInnerPos = (targetColIndex: number): number => {
        let colPos = -1;
        let count = 0;
        editor.state.doc.descendants((node, pos) => {
          if (node.type.name === "editorialColumn") {
            count++;
            if (count === targetColIndex) {
              colPos = pos;
            }
          }
        });
        return colPos + 2;
      };

      // Escribir en Columna 1
      editor.commands.setTextSelection(getColInnerPos(1));
      editor.commands.insertContent("Contenido Col 1");

      // Escribir en Columna 2
      editor.commands.setTextSelection(getColInnerPos(2));
      editor.commands.insertContent("Contenido Col 2");

      // Escribir en Columna 3
      editor.commands.setTextSelection(getColInnerPos(3));
      editor.commands.insertContent("Contenido Col 3");

      const finalJson = (editor.getJSON() as SpecDocNode).content?.[0];
      expect(finalJson?.content?.[0].content?.[0].content?.[0].text).toBe("Contenido Col 1");
      expect(finalJson?.content?.[1].content?.[0].content?.[0].text).toBe("Contenido Col 2");
      expect(finalJson?.content?.[2].content?.[0].content?.[0].text).toBe("Contenido Col 3");
    });
  });

  describe("3. Navegación, Teclado y Selección Defensiva", () => {
    it("3.1 — Permite que el plugin de clics resuelva posiciones en la columna correcta", () => {
      editor.commands.setEditorialColumns({ columns: 2 });

      let col2Pos = -1;
      let col2Node: PMNode | null = null;
      let count = 0;
      editor.state.doc.descendants((node, pos) => {
        if (node.type.name === "editorialColumn") {
          count++;
          if (count === 2) {
            col2Pos = pos;
            col2Node = node;
          }
        }
      });

      // Clic directo sobre el contenedor de columna 2
      const handled = editor.view.someProp("handleClickOn", (fn) =>
        fn(editor.view, col2Pos, col2Node!, col2Pos, {} as MouseEvent, true),
      );

      expect(handled).toBe(true);
      // El cursor debe estar posicionado dentro de la columna 2
      expect(editor.state.selection.$from.depth).toBeGreaterThanOrEqual(2);
    });

    it("3.2 — Backspace en el inicio de la segunda columna no destruye la estructura ni fusiona columnas", () => {
      editor.commands.setEditorialColumns({ columns: 2 });

      let col2Pos = -1;
      let count = 0;
      editor.state.doc.descendants((node, pos) => {
        if (node.type.name === "editorialColumn") {
          count++;
          if (count === 2) col2Pos = pos;
        }
      });

      // Cursor en el inicio del párrafo de la columna 2
      editor.commands.setTextSelection(col2Pos + 2);
      expect(editor.state.selection.$from.pos).toBe(col2Pos + 2);

      // Ejecutar joinBackward (simula Backspace al inicio del bloque)
      const joined = editor.commands.joinBackward();
      expect(joined).toBe(false);

      // La estructura de 2 columnas debe seguir intacta
      const colsAfter = (editor.getJSON() as SpecDocNode).content?.[0];
      expect(colsAfter?.type).toBe("editorialColumns");
      expect(colsAfter?.content?.length).toBe(2);
    });

    it("3.3 — Soporta Undo / Redo respetando el contenido escrito en columnas", () => {
      editor.commands.setEditorialColumns({ columns: 2 });
      editor.commands.insertContent("Primer borrador");
      expect(editor.getText()).toContain("Primer borrador");

      editor.commands.undo();
      expect(editor.getText()).not.toContain("Primer borrador");

      editor.commands.redo();
      expect(editor.getText()).toContain("Primer borrador");
    });

    it("3.4 — Soporta formateo enriquecido (negrita, cursiva) dentro de las columnas", () => {
      editor.commands.setEditorialColumns({ columns: 2 });
      editor.commands.insertContent("Texto ");
      editor.commands.setBold();
      editor.commands.insertContent("en negrita");
      editor.commands.unsetBold();

      const pNode = (editor.getJSON() as SpecDocNode).content?.[0]?.content?.[0]?.content?.[0];
      expect(pNode?.content?.[1].text).toBe("en negrita");
      expect(pNode?.content?.[1].marks?.[0].type).toBe("bold");
    });
  });

  describe("4. Persistencia, Serialización y No-Regresión", () => {
    it("4.1 — Ciclo completo de serialización y deserialización conservando contenido en todas las columnas", () => {
      const docJSON: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        doc: {
          type: "doc",
          content: [
            {
              type: "editorialColumns",
              attrs: { columns: 2, ratio: "60-40", gap: "wide" },
              content: [
                {
                  type: "editorialColumn",
                  content: [{ type: "paragraph", content: [{ type: "text", text: "Crónica Columna 1" }] }],
                },
                {
                  type: "editorialColumn",
                  content: [{ type: "paragraph", content: [{ type: "text", text: "Estadísticas Columna 2" }] }],
                },
              ],
            },
          ],
        },
      };

      // Serializar a payload de persistencia de noticia
      const payload = documentEditorToNewsPayload({ json: docJSON, html: "" });
      expect(payload.derivedPlainText).toContain("Crónica Columna 1");
      expect(payload.derivedPlainText).toContain("Estadísticas Columna 2");

      // Deserializar para reabrir en DocumentEditor
      const newsObject = {
        structuredContent: {
          root: {},
          content: payload.structuredContent.content,
        },
      };

      const rehydrated = newsToDocumentEditorContent(
        newsObject as Parameters<typeof newsToDocumentEditorContent>[0],
      );
      editor.commands.setContent(rehydrated.initialContent as string);

      const recoveredJson = editor.getJSON() as SpecDocNode;
      const cols = recoveredJson.content?.[0];
      expect(cols?.type).toBe("editorialColumns");
      expect(cols?.attrs?.ratio).toBe("60-40");
      expect(cols?.attrs?.gap).toBe("wide");
      expect(cols?.content?.[0].content?.[0].content?.[0].text).toBe("Crónica Columna 1");
      expect(cols?.content?.[1].content?.[0].content?.[0].text).toBe("Estadísticas Columna 2");
    });

    it("4.2 — Desarmar columnas (unsetEditorialColumns) preserva todos los párrafos de ambas columnas", () => {
      editor.commands.setContent(
        '<div class="editorial-grid editorial-grid--2cols" data-node="editorialColumns" data-columns="2">' +
          '<div class="editorial-column" data-node="editorialColumn"><p>Columna Izquierda</p></div>' +
          '<div class="editorial-column" data-node="editorialColumn"><p>Columna Derecha</p></div>' +
        '</div>'
      );

      editor.commands.setTextSelection(3);
      editor.commands.unsetEditorialColumns();

      const json = editor.getJSON() as SpecDocNode;
      expect(json.content?.some((n) => n.type === "editorialColumns")).toBe(false);
      expect(json.content?.length).toBe(2);
      expect(json.content?.[0].content?.[0].text).toBe("Columna Izquierda");
      expect(json.content?.[1].content?.[0].text).toBe("Columna Derecha");
    });
  });

  describe("5. Integración con DocumentEditor y Estructura DOM React", () => {
    it("5.1 — Renderiza la estructura DOM con .editorial-grid y .editorial-column accesibles", async () => {
      const editorRef = React.createRef<DocumentEditorRef>();

      const { container } = render(
        React.createElement(DocumentEditor, {
          editorRef: editorRef,
          value: {
            schemaVersion: 1,
            schemaType: "gestion360/document",
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            doc: {
              type: "doc",
              content: [
                {
                  type: "editorialColumns",
                  attrs: { columns: 2, ratio: "50-50", gap: "medium" },
                  content: [
                    {
                      type: "editorialColumn",
                      content: [{ type: "paragraph", content: [{ type: "text", text: "Texto Izquierda" }] }],
                    },
                    {
                      type: "editorialColumn",
                      content: [{ type: "paragraph", content: [{ type: "text", text: "Texto Derecha" }] }],
                    },
                  ],
                },
              ],
            },
          },
        })
      );

      await act(async () => {
        await new Promise((r) => setTimeout(r, 50));
      });

      const editorInstance = editorRef.current?.getEditorInstance();
      expect(editorInstance).toBeTruthy();

      const grid = container.querySelector(".editorial-grid");
      expect(grid).toBeTruthy();
      expect(grid?.classList.contains("editorial-grid--2cols")).toBe(true);

      const columns = container.querySelectorAll(".editorial-column");
      expect(columns.length).toBe(2);
      expect(columns[0].textContent).toContain("Texto Izquierda");
      expect(columns[1].textContent).toContain("Texto Derecha");

      // Verificar que el contenedor intermedio existe y tiene data-node-view-content-react
      const reactContent = container.querySelector("[data-node-view-content-react]");
      expect(reactContent).toBeTruthy();
      expect(reactContent?.contains(columns[0])).toBe(true);
      expect(reactContent?.contains(columns[1])).toBe(true);
    });
  });
});
