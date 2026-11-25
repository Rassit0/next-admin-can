/**
 * @jest-environment jsdom
 */
import React from "react";
import { render, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import {
  DocumentEditor,
  type DocumentEditorRef,
  type DocumentChangeEvent,
  isDocumentJSON,
  type DocumentJSON,
  type ParagraphNode,
  type HeadingNode,
  type DocumentImageNode,
  type DocumentImageLayout,
  isDocumentImageNode,
  isValidPersistentImageSrc,
  isValidDisplayImageSrc,
  DOCUMENT_PROFILES,
  resolveDocumentProfile,
} from "./index";
import { createDocumentExtensions } from "./extensions";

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

describe("DocumentEditor — Fase 3A: Modelo Documental y Contrato de Persistencia de Imágenes", () => {
  // ==========================================================================
  // GRUPO 1: Separación de URLs (Persistentes vs Temporales) y Type Guards
  // ==========================================================================
  describe("1. Separación de URLs (Persistentes vs Temporales) y Type Guards", () => {
    it("1.1 — isDocumentImageNode valida un nodo bien formado con URL persistente", () => {
      const validNode: DocumentImageNode = {
        type: "documentImage",
        attrs: {
          src: "https://cdn.gestion360.com/fotografia.jpg",
          assetId: "ast-1234",
          alt: "Descripción accesible",
          caption: "Pie de foto documental",
          width: 600,
          height: 400,
          layout: "block-center",
        },
      };

      expect(isDocumentImageNode(validNode)).toBe(true);
    });

    it("1.2 — isDocumentImageNode rechaza nodos con URLs temporales (blob:, data:image/)", () => {
      const blobNode = {
        type: "documentImage",
        attrs: {
          src: "blob:http://localhost:3000/1234-uuid",
        },
      };
      const dataUriNode = {
        type: "documentImage",
        attrs: {
          src: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==",
        },
      };
      const svgDataUriNode = {
        type: "documentImage",
        attrs: {
          src: "data:image/svg+xml;utf8,<svg></svg>",
        },
      };

      expect(isDocumentImageNode(blobNode)).toBe(false);
      expect(isDocumentImageNode(dataUriNode)).toBe(false);
      expect(isDocumentImageNode(svgDataUriNode)).toBe(false);
    });

    it("1.3 — isDocumentImageNode rechaza atributos malformados (layout desconocido, dimensiones inválidas)", () => {
      expect(
        isDocumentImageNode({
          type: "documentImage",
          attrs: { src: "https://ejemplo.com/f.jpg", layout: "stretched" }, // layout inválido
        }),
      ).toBe(false);

      expect(
        isDocumentImageNode({
          type: "documentImage",
          attrs: { src: "https://ejemplo.com/f.jpg", width: -50 }, // dimensión negativa
        }),
      ).toBe(false);

      expect(
        isDocumentImageNode({
          type: "documentImage",
          attrs: { src: "https://ejemplo.com/f.jpg", width: NaN }, // dimensión NaN
        }),
      ).toBe(false);

      expect(
        isDocumentImageNode({
          type: "documentImage",
          attrs: { src: "https://ejemplo.com/f.jpg", alt: 123 }, // alt no-string
        }),
      ).toBe(false);

      expect(
        isDocumentImageNode({
          type: "documentImage",
          attrs: { src: "https://ejemplo.com/f.jpg", assetId: true }, // assetId no-string
        }),
      ).toBe(false);
    });

    it("1.4 — isValidPersistentImageSrc acepta URLs HTTP/HTTPS y rutas relativas autorizadas", () => {
      expect(isValidPersistentImageSrc("https://cdn.gestion360.com/imagen.webp")).toBe(true);
      expect(isValidPersistentImageSrc("http://cdn.gestion360.com/imagen.jpg")).toBe(true);
      expect(isValidPersistentImageSrc("/uploads/2026/11/noticia.png")).toBe(true);
      expect(isValidPersistentImageSrc("./assets/logo.svg")).toBe(true);
      expect(isValidPersistentImageSrc("../assets/logo.svg")).toBe(true);
      expect(isValidPersistentImageSrc("assets/imagen.png")).toBe(true);
    });

    it("1.5 — isValidPersistentImageSrc rechaza blob:, data: y protocolos peligrosos", () => {
      // 1. Temporales
      expect(isValidPersistentImageSrc("blob:http://localhost:3000/guid-1234")).toBe(false);
      expect(isValidPersistentImageSrc("data:image/png;base64,iVBORw0KGgoAAA==")).toBe(false);
      expect(isValidPersistentImageSrc("data:image/svg+xml,<svg></svg>")).toBe(false);
      expect(isValidPersistentImageSrc("data:text/html,<script></script>")).toBe(false);

      // 2. Peligrosos / no autorizados
      expect(isValidPersistentImageSrc("javascript:alert(1)")).toBe(false);
      expect(isValidPersistentImageSrc("vbscript:msgbox(1)")).toBe(false);
      expect(isValidPersistentImageSrc("file:///C:/passwords.txt")).toBe(false);
      expect(isValidPersistentImageSrc("ftp://ftp.server.com/img.png")).toBe(false);

      // 3. Vacíos o inválidos
      expect(isValidPersistentImageSrc("")).toBe(false);
      expect(isValidPersistentImageSrc("   ")).toBe(false);
      expect(isValidPersistentImageSrc(null)).toBe(false);
      expect(isValidPersistentImageSrc(undefined)).toBe(false);
    });

    it("1.6 — isValidDisplayImageSrc admite temporalmente blob: y data:image/ pero rechaza ejecutables", () => {
      expect(isValidDisplayImageSrc("blob:http://localhost:3000/temp-id")).toBe(true);
      expect(isValidDisplayImageSrc("data:image/png;base64,iVBORw0KGgoAAA==")).toBe(true);
      expect(isValidDisplayImageSrc("https://cdn.gestion360.com/img.jpg")).toBe(true);

      // Sigue bloqueando esquemas ejecutables
      expect(isValidDisplayImageSrc("javascript:alert(1)")).toBe(false);
      expect(isValidDisplayImageSrc("vbscript:msgbox(1)")).toBe(false);
      expect(isValidDisplayImageSrc("data:text/html,<script></script>")).toBe(false);
    });

    it("1.7 — isDocumentJSON valida imágenes persistentes y rechaza documentos con URLs temporales", () => {
      const validCanonicalDoc: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        doc: {
          type: "doc",
          content: [
            {
              type: "documentImage",
              attrs: {
                src: "https://cdn.gestion360.com/grafico.png",
                layout: "block-center",
              },
            },
          ],
        },
      };

      expect(isDocumentJSON(validCanonicalDoc)).toBe(true);

      const invalidDocWithBlob: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        doc: {
          type: "doc",
          content: [
            {
              type: "documentImage",
              attrs: {
                src: "blob:http://localhost:3000/1234",
              },
            },
          ],
        },
      };

      expect(isDocumentJSON(invalidDocWithBlob)).toBe(false);
    });
  });

  // ==========================================================================
  // GRUPO 2: Serialización y Deserialización HTML Round-Trip
  // ==========================================================================
  describe("2. Serialización y Deserialización HTML Round-Trip", () => {
    it("2.1 — Parsea <figure data-node=\"documentImage\"> con todos sus atributos persistentes", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const inputHTML =
        '<figure class="doc-image doc-image--block-center" data-node="documentImage" data-layout="block-center" data-asset-id="ast-999" data-width="650" style="width: 650px">' +
        '<img src="https://cdn.gestion360.com/foto.jpg" alt="Foto de prueba" width="650" height="400" />' +
        '<figcaption class="doc-image-caption">Pie de foto informativo</figcaption>' +
        '</figure>';

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: inputHTML,
        }),
      );

      const json = ref.current?.getJSON();
      expect(json).toBeDefined();
      expect(isDocumentJSON(json)).toBe(true);

      const imageNode = json?.doc.content[0] as DocumentImageNode;
      expect(isDocumentImageNode(imageNode)).toBe(true);
      expect(imageNode.attrs.src).toBe("https://cdn.gestion360.com/foto.jpg");
      expect(imageNode.attrs.assetId).toBe("ast-999");
      expect(imageNode.attrs.alt).toBe("Foto de prueba");
      expect(imageNode.attrs.caption).toBe("Pie de foto informativo");
      expect(imageNode.attrs.layout).toBe("block-center");
      expect(imageNode.attrs.width).toBe("650");
    });

    it("2.2 — getHTML() produce el HTML canónico con <figure>, <img> y <figcaption>", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const initialDoc: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        doc: {
          type: "doc",
          content: [
            {
              type: "documentImage",
              attrs: {
                src: "https://cdn.gestion360.com/paisaje.jpg",
                alt: "Paisaje montañoso",
                caption: "Vista aérea de la cordillera",
                layout: "full-width",
                assetId: "ast-888",
                width: "100%",
              },
            },
          ],
        },
      };

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: initialDoc,
        }),
      );

      const html = ref.current?.getHTML();
      expect(html).toBeDefined();
      expect(html).toContain('<figure class="doc-image doc-image--full-width"');
      expect(html).toContain('data-node="documentImage"');
      expect(html).toContain('data-layout="full-width"');
      expect(html).toContain('data-asset-id="ast-888"');
      expect(html).toContain('src="https://cdn.gestion360.com/paisaje.jpg"');
      expect(html).toContain('alt="Paisaje montañoso"');
      expect(html).toContain('<figcaption class="doc-image-caption">Vista aérea de la cordillera</figcaption>');
    });

    it("2.3 — Imagen sin pie de foto (caption: null) no renderiza <figcaption>", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const initialDoc: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        doc: {
          type: "doc",
          content: [
            {
              type: "documentImage",
              attrs: {
                src: "https://cdn.gestion360.com/simple.png",
                alt: "Logo simple",
                caption: null,
                layout: "float-left",
              },
            },
          ],
        },
      };

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: initialDoc,
        }),
      );

      const html = ref.current?.getHTML();
      expect(html).toContain('<figure class="doc-image doc-image--float-left"');
      expect(html).not.toContain("<figcaption");
    });

    it("2.4 — Deserializa etiquetas <img> sueltas con URL persistente como documentImage", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const looseImgHTML = '<img src="https://cdn.gestion360.com/externa.jpg" alt="Imagen pegada" width="500" />';

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: looseImgHTML,
        }),
      );

      const json = ref.current?.getJSON();
      const node = json?.doc.content[0] as DocumentImageNode;
      expect(isDocumentImageNode(node)).toBe(true);
      expect(node.attrs.src).toBe("https://cdn.gestion360.com/externa.jpg");
      expect(node.attrs.alt).toBe("Imagen pegada");
      expect(node.attrs.layout).toBe("block-center");
    });

    it("2.5 — Rechaza imágenes HTML con blob:, data: o javascript: sin crear documentImage", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const dangerousHTML =
        '<p>Texto previo</p>' +
        '<img src="javascript:alert(1)" alt="Malicioso" />' +
        '<img src="blob:http://localhost:3000/1234" alt="Temporal" />' +
        '<img src="data:image/png;base64,iVBORw0KGgoAAA==" alt="Data URL" />' +
        '<p>Texto final</p>';

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: dangerousHTML,
        }),
      );

      const json = ref.current?.getJSON();
      const nodes = json?.doc.content || [];
      const imageNodes = nodes.filter((n) => n.type === "documentImage");
      expect(imageNodes.length).toBe(0);
    });

    it("2.6 — Conservación estricta de round-trip de imágenes persistentes", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const canonicalDoc: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        doc: {
          type: "doc",
          content: [
            {
              type: "documentImage",
              attrs: {
                src: "https://cdn.gestion360.com/round-trip.jpg",
                assetId: "ast-rt-1",
                alt: "Round Trip",
                caption: "Pie de foto round trip",
                width: 720,
                height: 480,
                layout: "float-right",
              },
            },
          ],
        },
      };

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: canonicalDoc,
        }),
      );

      // JSON -> HTML
      const html1 = ref.current?.getHTML() ?? "";
      expect(html1).toContain("https://cdn.gestion360.com/round-trip.jpg");
      expect(html1).toContain("doc-image--float-right");

      // HTML -> TipTap -> JSON
      act(() => {
        ref.current?.reset(html1);
      });

      const json2 = ref.current?.getJSON();
      expect(isDocumentJSON(json2)).toBe(true);
      const img = json2?.doc.content[0] as DocumentImageNode;
      expect(img.attrs.src).toBe("https://cdn.gestion360.com/round-trip.jpg");
      expect(img.attrs.assetId).toBe("ast-rt-1");
      expect(img.attrs.caption).toBe("Pie de foto round trip");
      expect(img.attrs.layout).toBe("float-right");
    });
  });

  // ==========================================================================
  // GRUPO 3: Comandos TipTap (insertDocumentImage y updateDocumentImage)
  // ==========================================================================
  describe("3. Comandos TipTap (insertDocumentImage y updateDocumentImage)", () => {
    let editor: Editor;

    afterEach(() => {
      if (editor) {
        editor.destroy();
      }
    });

    it("3.1 — insertDocumentImage en párrafo vacío reemplaza el párrafo y garantiza párrafo posterior", () => {
      const features = resolveDocumentProfile("document");
      const extensions = createDocumentExtensions({ features });

      editor = new Editor({
        extensions,
        content: "<p></p>",
      });

      editor.commands.setTextSelection(1);

      const success = editor.commands.insertDocumentImage({
        src: "https://cdn.gestion360.com/foto-1.jpg",
        alt: "Foto 1",
        caption: "Pie 1",
        layout: "block-center",
      });

      expect(success).toBe(true);

      const json = editor.getJSON();
      const content = json.content || [];

      expect(content.length).toBe(2);
      expect(content[0].type).toBe("documentImage");
      expect(content[0].attrs?.src).toBe("https://cdn.gestion360.com/foto-1.jpg");
      expect(content[1].type).toBe("paragraph");
    });

    it("3.2 — Continuidad de redacción: si la imagen se inserta al final, añade párrafo posterior", () => {
      const features = resolveDocumentProfile("document");
      const extensions = createDocumentExtensions({ features });

      editor = new Editor({
        extensions,
        content: "<p>Párrafo existente</p>",
      });

      editor.commands.setTextSelection(18);

      const success = editor.commands.insertDocumentImage({
        src: "https://cdn.gestion360.com/final.jpg",
        alt: "Imagen al final",
      });

      expect(success).toBe(true);

      const json = editor.getJSON();
      const content = json.content || [];

      expect(content.length).toBe(3);
      expect(content[0].type).toBe("paragraph");
      expect(content[1].type).toBe("documentImage");
      expect(content[2].type).toBe("paragraph");
    });

    it("3.3 — insertDocumentImage al inicio de un párrafo inserta la imagen antes de éste", () => {
      const features = resolveDocumentProfile("document");
      const extensions = createDocumentExtensions({ features });

      editor = new Editor({
        extensions,
        content: "<p>Texto posterior</p>",
      });

      editor.commands.setTextSelection(1);

      const success = editor.commands.insertDocumentImage({
        src: "https://cdn.gestion360.com/inicio.jpg",
        alt: "Imagen previa",
      });

      expect(success).toBe(true);

      const json = editor.getJSON();
      const content = json.content || [];

      expect(content[0].type).toBe("documentImage");
      expect(content[1].type).toBe("paragraph");
    });

    it("3.4 — insertDocumentImage en medio de un párrafo divide el párrafo e inserta la imagen", () => {
      const features = resolveDocumentProfile("document");
      const extensions = createDocumentExtensions({ features });

      editor = new Editor({
        extensions,
        content: "<p>Primera parte Segunda parte</p>",
      });

      editor.commands.setTextSelection(14);

      const success = editor.commands.insertDocumentImage({
        src: "https://cdn.gestion360.com/medio.jpg",
        alt: "Imagen intercalada",
      });

      expect(success).toBe(true);

      const json = editor.getJSON();
      const content = json.content || [];

      expect(content.length).toBe(3);
      expect(content[0].type).toBe("paragraph");
      expect(content[1].type).toBe("documentImage");
      expect(content[2].type).toBe("paragraph");
    });

    it("3.5 — insertDocumentImage con selección activa reemplaza el contenido seleccionado", () => {
      const features = resolveDocumentProfile("document");
      const extensions = createDocumentExtensions({ features });

      editor = new Editor({
        extensions,
        content: "<p>Texto a reemplazar</p>",
      });

      editor.commands.setTextSelection({ from: 1, to: 19 });

      const success = editor.commands.insertDocumentImage({
        src: "https://cdn.gestion360.com/reemplazo.jpg",
        alt: "Reemplazo",
      });

      expect(success).toBe(true);

      const json = editor.getJSON();
      const content = json.content || [];
      expect(content[0].type).toBe("documentImage");
      expect(content[0].attrs?.src).toBe("https://cdn.gestion360.com/reemplazo.jpg");
    });

    it("3.6 — insertDocumentImage rechaza URLs temporales (blob:, data:) y protocolos peligrosos", () => {
      const features = resolveDocumentProfile("document");
      const extensions = createDocumentExtensions({ features });

      editor = new Editor({
        extensions,
        content: "<p>Párrafo intacto</p>",
      });

      // blob: rechazado
      expect(
        editor.commands.insertDocumentImage({
          src: "blob:http://localhost:3000/guid-1",
        }),
      ).toBe(false);

      // data: rechazado
      expect(
        editor.commands.insertDocumentImage({
          src: "data:image/png;base64,iVBORw0KGgoAAA==",
        }),
      ).toBe(false);

      // javascript: rechazado
      expect(
        editor.commands.insertDocumentImage({
          src: "javascript:alert(1)",
        }),
      ).toBe(false);

      // Documento permanece intacto
      const json = editor.getJSON();
      expect(json.content?.length).toBe(1);
      expect(json.content?.[0].type).toBe("paragraph");
    });

    it("3.7 — updateDocumentImage modifica los atributos de una imagen seleccionada", () => {
      const features = resolveDocumentProfile("document");
      const extensions = createDocumentExtensions({ features });

      editor = new Editor({
        extensions,
        content:
          '<figure class="doc-image doc-image--block-center" data-node="documentImage" data-layout="block-center">' +
          '<img src="https://cdn.gestion360.com/original.jpg" alt="Original" />' +
          '</figure><p>Texto</p>',
      });

      const { tr } = editor.state;
      tr.setSelection(NodeSelection.create(editor.state.doc, 0));
      editor.view.dispatch(tr);

      const success = editor.commands.updateDocumentImage({
        alt: "Título actualizado",
        caption: "Nuevo pie de foto",
        layout: "float-right",
        width: "500px",
      });

      expect(success).toBe(true);

      const json = editor.getJSON();
      const imgNode = json.content?.[0] as DocumentImageNode;
      expect(imgNode.attrs.alt).toBe("Título actualizado");
      expect(imgNode.attrs.caption).toBe("Nuevo pie de foto");
      expect(imgNode.attrs.layout).toBe("float-right");
      expect(imgNode.attrs.width).toBe("500px");
      expect(imgNode.attrs.src).toBe("https://cdn.gestion360.com/original.jpg");
    });

    it("3.8 — updateDocumentImage rechaza actualización a URL temporal (blob:) o layout desconocido", () => {
      const features = resolveDocumentProfile("document");
      const extensions = createDocumentExtensions({ features });

      editor = new Editor({
        extensions,
        content:
          '<figure class="doc-image doc-image--block-center" data-node="documentImage">' +
          '<img src="https://cdn.gestion360.com/segura.jpg" />' +
          '</figure><p>Texto</p>',
      });

      const { tr } = editor.state;
      tr.setSelection(NodeSelection.create(editor.state.doc, 0));
      editor.view.dispatch(tr);

      // Intento de actualizar a blob: rechazado
      expect(
        editor.commands.updateDocumentImage({
          src: "blob:http://localhost:3000/fail",
        }),
      ).toBe(false);

      // Intento de actualizar a layout inválido rechazado
      expect(
        editor.commands.updateDocumentImage({
          layout: "invalid-layout" as unknown as DocumentImageLayout,
        }),
      ).toBe(false);

      const json = editor.getJSON();
      const imgNode = json.content?.[0] as DocumentImageNode;
      expect(imgNode.attrs.src).toBe("https://cdn.gestion360.com/segura.jpg");
    });
  });

  // ==========================================================================
  // GRUPO 4: Perfiles Documentales y Feature Flag
  // ==========================================================================
  describe("4. Perfiles Documentales y Feature Flag", () => {
    it("4.1 — Perfiles document y news tienen images: true por defecto", () => {
      expect(DOCUMENT_PROFILES.document.images).toBe(true);
      expect(DOCUMENT_PROFILES.news.images).toBe(true);
    });

    it("4.2 — Perfiles basic y compact tienen images: false por defecto", () => {
      expect(DOCUMENT_PROFILES.basic.images).toBe(false);
      expect(DOCUMENT_PROFILES.compact.images).toBe(false);
    });

    it("4.3 — Perfil basic ignora imágenes documentales si no están habilitadas", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const imageHTML =
        '<p>Párrafo</p><figure data-node="documentImage"><img src="https://cdn.gestion360.com/foto.jpg" /></figure>';

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          profile: "basic",
          defaultValue: imageHTML,
        }),
      );

      const json = ref.current?.getJSON();
      const content = json?.doc.content || [];
      const imageNodes = content.filter((n) => n.type === "documentImage");
      expect(imageNodes.length).toBe(0);
    });

    it("4.4 — Sobrescritura de features en perfil basic activa el soporte de imagen", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const imageHTML =
        '<figure class="doc-image" data-node="documentImage"><img src="https://cdn.gestion360.com/permitida.jpg" /></figure>';

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          profile: "basic",
          features: { images: true },
          defaultValue: imageHTML,
        }),
      );

      const json = ref.current?.getJSON();
      const content = json?.doc.content || [];
      expect(content[0].type).toBe("documentImage");
    });
  });

  // ==========================================================================
  // GRUPO 5: Convivencia, Seguridad de Persistencia y Regresión
  // ==========================================================================
  describe("5. Convivencia, Seguridad de Persistencia y Regresión", () => {
    it("5.1 — Documento complejo con H1, párrafo con interlineado/sangría, lista e imagen conviven en DocumentJSON", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const complexHTML =
        '<h1>Título Principal del Artículo</h1>' +
        '<p style="line-height: 1.5; margin-bottom: 16px" data-indent-left="1">Párrafo con formato avanzado.</p>' +
        '<figure class="doc-image doc-image--block-center" data-node="documentImage" data-layout="block-center">' +
        '<img src="https://cdn.gestion360.com/grafico.png" alt="Gráfico" width="700" />' +
        '<figcaption class="doc-image-caption">Figura 1. Resultado de gestión</figcaption>' +
        '</figure>' +
        '<ul><li><p>Elemento de lista 1</p></li><li><p>Elemento de lista 2</p></li></ul>';

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: complexHTML,
        }),
      );

      const json = ref.current?.getJSON();
      expect(json).toBeDefined();
      expect(isDocumentJSON(json)).toBe(true);
      expect(json?.schemaVersion).toBe(1);

      const content = json?.doc.content || [];
      expect(content.length).toBe(4);

      // 1. Heading
      expect(content[0].type).toBe("heading");
      expect((content[0] as HeadingNode).attrs.level).toBe(1);

      // 2. Paragraph con interlineado y sangría
      expect(content[1].type).toBe("paragraph");
      expect((content[1] as ParagraphNode).attrs?.lineHeight).toBe("1.5");
      expect((content[1] as ParagraphNode).attrs?.indentLeft).toBe(1);

      // 3. DocumentImage
      expect(content[2].type).toBe("documentImage");
      expect(isDocumentImageNode(content[2])).toBe(true);
      expect((content[2] as DocumentImageNode).attrs.caption).toBe("Figura 1. Resultado de gestión");

      // 4. BulletList
      expect(content[3].type).toBe("bulletList");
    });

    it("5.2 — isEmpty() retorna false cuando el documento contiene un nodo de imagen (sin texto)", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const imageOnlyHTML =
        '<figure class="doc-image" data-node="documentImage"><img src="https://cdn.gestion360.com/solo-foto.jpg" /></figure>';

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: imageOnlyHTML,
        }),
      );

      expect(ref.current?.isEmpty()).toBe(false);
    });

    it("5.3 — Ausencia total de URLs temporales en DocumentChangeEvent (json y html)", () => {
      const events: DocumentChangeEvent[] = [];
      const ref = React.createRef<DocumentEditorRef>();

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: "<p>Inicial</p>",
          onChange: (e) => {
            events.push(e);
          },
        }),
      );

      act(() => {
        ref.current?.reset(
          '<figure class="doc-image" data-node="documentImage"><img src="https://cdn.gestion360.com/persistente.jpg" /></figure>',
        );
      });

      const json = ref.current?.getJSON();
      expect(isDocumentJSON(json)).toBe(true);

      const imgNode = json?.doc.content[0] as DocumentImageNode;
      expect(imgNode.attrs.src).toBe("https://cdn.gestion360.com/persistente.jpg");
      expect((imgNode.attrs as unknown as Record<string, unknown>).displaySrc).toBeUndefined();

      // Verificar que el HTML serializado no contenga blob: ni data:
      const html = ref.current?.getHTML() ?? "";
      expect(html).not.toContain("blob:");
      expect(html).not.toContain("data:");
    });

    it("5.4 — Ausencia de URLs temporales en el contenido de guardado y hash canónico", () => {
      const ref = React.createRef<DocumentEditorRef>();

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue:
            '<figure class="doc-image" data-node="documentImage"><img src="https://cdn.gestion360.com/guardado.png" /></figure>',
        }),
      );

      const json = ref.current?.getJSON();
      expect(json).toBeDefined();
      expect(isDocumentJSON(json)).toBe(true);

      // El JSON canónico no admite blob: ni Data URLs
      const jsonString = JSON.stringify(json);
      expect(jsonString).not.toContain("blob:");
      expect(jsonString).not.toContain("data:image/");
      expect(jsonString).not.toContain("displaySrc");
    });
  });
});
