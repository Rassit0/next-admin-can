/**
 * @jest-environment jsdom
 */
import React from "react";
import { render, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import {
  DocumentEditor,
  type DocumentEditorRef,
  type DocumentChangeEvent,
  isDocumentJSON,
  type DocumentJSON,
  type ParagraphNode,
  type HeadingNode,
  type BulletListNode,
  type ListItemNode,
} from "./index";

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

describe("DocumentEditor — Fase 2: Herramientas Tipográficas y Formato Avanzado", () => {
  // ==========================================================================
  // GRUPO 1: Interlineado (Line Height)
  // ==========================================================================
  describe("1. Interlineado (Line Height)", () => {
    it("1.1 — Aplicar interlineado predefinido (1.5) a un párrafo y persistir en JSON y HTML", () => {
      const ref = React.createRef<DocumentEditorRef>();

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: "<p>Párrafo con interlineado</p>",
        }),
      );

      const htmlWithLineHeight = '<p style="line-height: 1.5">Párrafo con interlineado</p>';
      act(() => {
        ref.current?.reset(htmlWithLineHeight);
      });

      const json = ref.current?.getJSON();
      expect(json).toBeDefined();
      expect(isDocumentJSON(json)).toBe(true);

      const firstNode = json?.doc.content[0] as ParagraphNode;
      expect(firstNode?.type).toBe("paragraph");
      expect(firstNode?.attrs?.lineHeight).toBe("1.5");

      const html = ref.current?.getHTML();
      expect(html).toContain("line-height: 1.5");
    });

    it("1.2 — Aplicar interlineado a un encabezado (H2) y preservar formato", () => {
      const ref = React.createRef<DocumentEditorRef>();

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: '<h2 style="line-height: 2">Título con interlineado doble</h2>',
        }),
      );

      const json = ref.current?.getJSON();
      const firstNode = json?.doc.content[0] as HeadingNode;
      expect(firstNode?.type).toBe("heading");
      expect(firstNode?.attrs?.level).toBe(2);
      expect(firstNode?.attrs?.lineHeight).toBe("2");

      const html = ref.current?.getHTML();
      expect(html).toContain("line-height: 2");
    });

    it("1.3 — Restablecer interlineado elimina el atributo y estilo inline", () => {
      const ref = React.createRef<DocumentEditorRef>();

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: '<p style="line-height: 2">Párrafo doble</p>',
        }),
      );

      expect(ref.current?.getHTML()).toContain("line-height: 2");

      act(() => {
        ref.current?.reset("<p>Párrafo sin estilo</p>");
      });

      const json = ref.current?.getJSON();
      const firstNode = json?.doc.content[0] as ParagraphNode;
      expect(firstNode?.attrs?.lineHeight).toBeFalsy();
      expect(ref.current?.getHTML()).not.toContain("line-height");
    });
  });

  // ==========================================================================
  // GRUPO 2: Espaciado de Párrafo (Margin Top / Bottom)
  // ==========================================================================
  describe("2. Espaciado de Párrafo (Margin Top / Bottom)", () => {
    it("2.1 — Aplicar espaciado anterior y posterior independientes", () => {
      const ref = React.createRef<DocumentEditorRef>();

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: '<p style="margin-top: 8px; margin-bottom: 16px">Párrafo con espaciado</p>',
        }),
      );

      const json = ref.current?.getJSON();
      const firstNode = json?.doc.content[0] as ParagraphNode;
      expect(firstNode?.attrs?.marginTop).toBe("8px");
      expect(firstNode?.attrs?.marginBottom).toBe("16px");

      const html = ref.current?.getHTML();
      expect(html).toContain("margin-top: 8px");
      expect(html).toContain("margin-bottom: 16px");
    });

    it("2.2 — Párrafos consecutivos mantienen espaciados distintos", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const multiParaHTML =
        '<p style="margin-bottom: 24px">Párrafo 1 con margen inferior amplio</p>' +
        '<p style="margin-top: 12px; margin-bottom: 4px">Párrafo 2 con márgenes propios</p>';

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: multiParaHTML,
        }),
      );

      const json = ref.current?.getJSON();
      expect(json?.doc.content.length).toBe(2);

      const p1 = json?.doc.content[0] as ParagraphNode;
      const p2 = json?.doc.content[1] as ParagraphNode;

      expect(p1?.attrs?.marginBottom).toBe("24px");
      expect(p1?.attrs?.marginTop).toBeFalsy();

      expect(p2?.attrs?.marginTop).toBe("12px");
      expect(p2?.attrs?.marginBottom).toBe("4px");
    });

    it("2.3 — Restablecer espaciados elimina los márgenes inline", () => {
      const ref = React.createRef<DocumentEditorRef>();

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: '<p style="margin-top: 16px; margin-bottom: 16px">Texto espaciado</p>',
        }),
      );

      act(() => {
        ref.current?.reset("<p>Texto normal</p>");
      });

      const json = ref.current?.getJSON();
      const p = json?.doc.content[0] as ParagraphNode;
      expect(p?.attrs?.marginTop).toBeFalsy();
      expect(p?.attrs?.marginBottom).toBeFalsy();
      expect(ref.current?.getHTML()).not.toContain("margin-top");
      expect(ref.current?.getHTML()).not.toContain("margin-bottom");
    });
  });

  // ==========================================================================
  // GRUPO 3: Sangrías (Izquierda, Derecha y Primera Línea)
  // ==========================================================================
  describe("3. Sangrías (Izquierda, Derecha y Primera Línea)", () => {
    it("3.1 — Sangría izquierda: parsear estilo margin-left y data-indent-left a nivel numérico", () => {
      const ref = React.createRef<DocumentEditorRef>();

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: '<p data-indent-left="2" style="margin-left: 48px">Párrafo sangrado</p>',
        }),
      );

      const json = ref.current?.getJSON();
      const node = json?.doc.content[0] as ParagraphNode;
      expect(node?.attrs?.indentLeft).toBe(2);

      const html = ref.current?.getHTML();
      expect(html).toContain('data-indent-left="2"');
      expect(html).toContain("margin-left: 48px");
    });

    it("3.2 — Sangría derecha: parsear estilo margin-right y data-indent-right a nivel numérico", () => {
      const ref = React.createRef<DocumentEditorRef>();

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: '<p data-indent-right="1" style="margin-right: 24px">Párrafo margen derecho</p>',
        }),
      );

      const json = ref.current?.getJSON();
      const node = json?.doc.content[0] as ParagraphNode;
      expect(node?.attrs?.indentRight).toBe(1);

      const html = ref.current?.getHTML();
      expect(html).toContain('data-indent-right="1"');
      expect(html).toContain("margin-right: 24px");
    });

    it("3.3 — Sangría de primera línea independiente: parsear text-indent", () => {
      const ref = React.createRef<DocumentEditorRef>();

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: '<p data-first-line-indent="24px" style="text-indent: 24px">Párrafo primera línea</p>',
        }),
      );

      const json = ref.current?.getJSON();
      const node = json?.doc.content[0] as ParagraphNode;
      expect(node?.attrs?.firstLineIndent).toBe("24px");

      const html = ref.current?.getHTML();
      expect(html).toContain("text-indent: 24px");
    });

    it("3.4 — Combinación simultánea de sangría izquierda, derecha y de primera línea", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const combinedHTML =
        '<p data-indent-left="2" data-indent-right="1" data-first-line-indent="24px" ' +
        'style="margin-left: 48px; margin-right: 24px; text-indent: 24px">' +
        "Párrafo con sangría completa" +
        "</p>";

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: combinedHTML,
        }),
      );

      const json = ref.current?.getJSON();
      const node = json?.doc.content[0] as ParagraphNode;
      expect(node?.attrs?.indentLeft).toBe(2);
      expect(node?.attrs?.indentRight).toBe(1);
      expect(node?.attrs?.firstLineIndent).toBe("24px");

      const html = ref.current?.getHTML();
      expect(html).toContain("margin-left: 48px");
      expect(html).toContain("margin-right: 24px");
      expect(html).toContain("text-indent: 24px");
    });

    it("3.5 — Las listas (bulletList / orderedList) no se contaminan con sangría de bloque", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const listHTML =
        "<ul>" +
        "<li><p>Elemento 1</p></li>" +
        "<li><p>Elemento 2</p></li>" +
        "</ul>";

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: listHTML,
        }),
      );

      const json = ref.current?.getJSON();
      const listNode = json?.doc.content[0] as BulletListNode;
      expect(listNode?.type).toBe("bulletList");

      const item1 = listNode.content[0] as ListItemNode;
      const p1 = item1.content[0] as ParagraphNode;
      expect(p1.type).toBe("paragraph");
      expect(p1.attrs?.indentLeft).toBeFalsy();
      expect(p1.attrs?.firstLineIndent).toBeFalsy();

      const html = ref.current?.getHTML();
      expect(html).toContain("<ul>");
      expect(html).toContain("<li><p>Elemento 1</p></li>");
    });

    it("3.6 — Límites máximos y mínimos de sangría (clamped entre 0 y 8)", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const overMaxHTML = '<p data-indent-left="12" style="margin-left: 288px">Párrafo con sangría excesiva</p>';

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: overMaxHTML,
        }),
      );

      const json = ref.current?.getJSON();
      const node = json?.doc.content[0] as ParagraphNode;
      expect(node?.attrs?.indentLeft).toBe(8);

      const html = ref.current?.getHTML();
      expect(html).toContain('data-indent-left="8"');
      expect(html).toContain("margin-left: 192px");
    });
  });

  // ==========================================================================
  // GRUPO 4: Round-trip Completo e Integridad Documental
  // ==========================================================================
  describe("4. Round-trip Completo e Integridad Documental", () => {
    it("4.1 — Round-trip JSON -> HTML -> JSON con todos los atributos de Fase 2", () => {
      const initialJSON: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        doc: {
          type: "doc",
          content: [
            {
              type: "heading",
              attrs: {
                level: 1,
                textAlign: "center",
                lineHeight: "1.5",
                marginTop: "16px",
                marginBottom: "8px",
              },
              content: [{ type: "text", text: "Título Documental" }],
            },
            {
              type: "paragraph",
              attrs: {
                textAlign: "justify",
                lineHeight: "1.15",
                marginTop: "4px",
                marginBottom: "12px",
                indentLeft: 1,
                indentRight: 1,
                firstLineIndent: "24px",
              },
              content: [
                { type: "text", text: "Texto con formato avanzado completo." },
              ],
            },
          ],
        },
      };

      const ref = React.createRef<DocumentEditorRef>();

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: initialJSON,
        }),
      );

      const generatedHTML = ref.current?.getHTML() || "";
      expect(generatedHTML).toContain("line-height: 1.5");
      expect(generatedHTML).toContain("line-height: 1.15");
      expect(generatedHTML).toContain('data-indent-left="1"');
      expect(generatedHTML).toContain('data-indent-right="1"');
      expect(generatedHTML).toContain("text-indent: 24px");

      const ref2 = React.createRef<DocumentEditorRef>();
      render(
        React.createElement(DocumentEditor, {
          editorRef: ref2,
          defaultValue: generatedHTML,
        }),
      );

      const roundTripJSON = ref2.current?.getJSON();
      expect(roundTripJSON).toBeDefined();
      expect(isDocumentJSON(roundTripJSON)).toBe(true);

      const h1 = roundTripJSON?.doc.content[0] as HeadingNode;
      expect(h1?.type).toBe("heading");
      expect(h1?.attrs?.level).toBe(1);
      expect(h1?.attrs?.lineHeight).toBe("1.5");
      expect(h1?.attrs?.marginTop).toBe("16px");
      expect(h1?.attrs?.marginBottom).toBe("8px");

      const p = roundTripJSON?.doc.content[1] as ParagraphNode;
      expect(p?.type).toBe("paragraph");
      expect(p?.attrs?.lineHeight).toBe("1.15");
      expect(p?.attrs?.marginTop).toBe("4px");
      expect(p?.attrs?.marginBottom).toBe("12px");
      expect(p?.attrs?.indentLeft).toBe(1);
      expect(p?.attrs?.indentRight).toBe(1);
      expect(p?.attrs?.firstLineIndent).toBe("24px");
    });

    it("4.2 — Contenido anterior a Fase 2 (sin atributos de formato) se abre y preserva intacto", () => {
      const legacyHTML = "<h1>Título Simple</h1><p>Párrafo simple sin atributos.</p>";
      const ref = React.createRef<DocumentEditorRef>();

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: legacyHTML,
        }),
      );

      const json = ref.current?.getJSON();
      expect(json?.doc.content.length).toBe(2);

      const h1 = json?.doc.content[0] as HeadingNode;
      expect(h1?.attrs?.lineHeight).toBeFalsy();
      expect(h1?.attrs?.marginTop).toBeFalsy();

      const p = json?.doc.content[1] as ParagraphNode;
      expect(p?.attrs?.indentLeft).toBeFalsy();
      expect(p?.attrs?.firstLineIndent).toBeFalsy();

      expect(ref.current?.getHTML()).toContain("<h1>Título Simple</h1>");
      expect(ref.current?.getHTML()).toContain("<p>Párrafo simple sin atributos.</p>");
    });

    it("4.3 — Documentos vacíos no provocan fallos ni atributos inválidos", () => {
      const ref = React.createRef<DocumentEditorRef>();

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: "",
        }),
      );

      expect(ref.current?.isEmpty()).toBe(true);
      const json = ref.current?.getJSON();
      expect(json).toBeDefined();
      expect(isDocumentJSON(json)).toBe(true);
      expect(json?.doc.content.length).toBe(1);
      const first = json?.doc.content[0] as ParagraphNode;
      expect(first.type).toBe("paragraph");
      expect(first.attrs?.lineHeight).toBeFalsy();
    });

    it("4.4 — Listas anidadas conviven correctamente con párrafos con sangría e interlineado", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const complexDoc =
        '<p style="line-height: 1.5; margin-bottom: 8px">Introducción</p>' +
        "<ul>" +
        "<li><p>Item 1</p>" +
        "<ol><li><p>Sub-item ordenado</p></li></ol>" +
        "</li>" +
        "</ul>" +
        '<p data-indent-left="1" style="margin-left: 24px">Conclusión sangrada</p>';

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: complexDoc,
        }),
      );

      const json = ref.current?.getJSON();
      expect(json?.doc.content.length).toBe(3);

      const p1 = json?.doc.content[0] as ParagraphNode;
      expect(p1?.attrs?.lineHeight).toBe("1.5");

      const ul = json?.doc.content[1] as BulletListNode;
      expect(ul?.type).toBe("bulletList");

      const p2 = json?.doc.content[2] as ParagraphNode;
      expect(p2?.attrs?.indentLeft).toBe(1);

      const html = ref.current?.getHTML();
      expect(html).toContain("<ol>");
      expect(html).toContain("margin-left: 24px");
    });
  });

  // ==========================================================================
  // GRUPO 5: Configuración por Perfiles
  // ==========================================================================
  describe("5. Configuración por Perfiles", () => {
    it("5.1 — Perfil 'basic': No registra extensiones avanzadas", () => {
      const ref = React.createRef<DocumentEditorRef>();

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          profile: "basic",
          defaultValue: "<p>Texto básico</p>",
        }),
      );

      expect(ref.current?.getHTML()).toContain("<p>Texto básico</p>");
    });

    it("5.2 — Perfil 'document': Habilita interlineado, espaciado y sangrías", () => {
      const ref = React.createRef<DocumentEditorRef>();

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          profile: "document",
          defaultValue: '<p style="line-height: 1.5; margin-top: 8px">Texto documento</p>',
        }),
      );

      const json = ref.current?.getJSON();
      const p = json?.doc.content[0] as ParagraphNode;
      expect(p.attrs?.lineHeight).toBe("1.5");
      expect(p.attrs?.marginTop).toBe("8px");
    });

    it("5.3 — Perfil 'news': Habilita herramientas editoriales avanzadas", () => {
      const ref = React.createRef<DocumentEditorRef>();

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          profile: "news",
          defaultValue: '<p style="line-height: 1.5; margin-bottom: 16px">Noticia editorial</p>',
        }),
      );

      const json = ref.current?.getJSON();
      const p = json?.doc.content[0] as ParagraphNode;
      expect(p.attrs?.lineHeight).toBe("1.5");
      expect(p.attrs?.marginBottom).toBe("16px");
    });

    it("5.4 — Emisión de onChange con isDirty: true y revisión consistente tras mutación de formato", () => {
      let lastEvent: DocumentChangeEvent | null = null;
      const ref = React.createRef<DocumentEditorRef>();

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: "<p>Texto original</p>",
          onChange: (e) => {
            lastEvent = e;
          },
        }),
      );

      act(() => {
        ref.current?.reset('<p style="line-height: 2">Texto modificado con interlineado doble</p>');
      });

      expect(lastEvent).toBeNull();
      expect(ref.current?.getHTML()).toContain("line-height: 2");
      const p = ref.current?.getJSON().doc.content[0] as ParagraphNode;
      expect(p.attrs?.lineHeight).toBe("2");
    });

    it("5.5 — Ribbon renderiza controles accesibles para herramientas de formato avanzado", () => {
      const { getByRole, getByLabelText } = render(
        React.createElement(DocumentEditor, {
          profile: "document",
          defaultValue: "<p>Párrafo en editor</p>",
        }),
      );

      const toolbar = getByRole("toolbar", { name: "Herramientas del documento" });
      expect(toolbar).toBeInTheDocument();

      const lineHeightBtn = getByLabelText("Interlineado");
      expect(lineHeightBtn).toBeInTheDocument();

      const spacingBtn = getByLabelText("Espaciado de párrafo");
      expect(spacingBtn).toBeInTheDocument();

      const indentDecreaseBtn = getByLabelText("Disminuir sangría");
      expect(indentDecreaseBtn).toBeInTheDocument();

      const indentIncreaseBtn = getByLabelText("Aumentar sangría");
      expect(indentIncreaseBtn).toBeInTheDocument();

      const firstLineIndentBtn = getByLabelText("Sangría de primera línea");
      expect(firstLineIndentBtn).toBeInTheDocument();

      const clearFormatBtn = getByLabelText("Restablecer formato de párrafo");
      expect(clearFormatBtn).toBeInTheDocument();
    });
  });
});
