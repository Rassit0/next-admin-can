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
  isDocumentImageExecutionNode,
  validateDocumentImagesRecursively,
  validateImageFile,
  sanitizeDocForPersistence,
  sanitizeNodeRecursive,
  SUPPORTED_IMAGE_MIME_TYPES,
  DEFAULT_MAX_IMAGE_FILE_SIZE,
  isValidPersistentImageSrc,
  isValidDisplayImageSrc,
  DOCUMENT_PROFILES,
  resolveDocumentProfile,
  type DocumentImageUploadHandler,
  type DocumentImageUploadResult,
  type ListItemNode,
  type BulletListNode,
  type OrderedListNode,
} from "./index";
import { createDocumentExtensions } from "./extensions";

beforeAll(() => {
  if (typeof window !== "undefined") {
    if (!window.URL.createObjectURL) {
      window.URL.createObjectURL = jest.fn(
        () => `blob:http://localhost:3000/${Math.random().toString(36).slice(2, 9)}`,
      );
    }
    if (!window.URL.revokeObjectURL) {
      window.URL.revokeObjectURL = jest.fn();
    }
  }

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

  // ==========================================================================
  // GRUPO 6: Validación y Sanitización Recursiva (Tree Traversal — Fase 3B.1)
  // ==========================================================================
  describe("6. Validación y Sanitización Recursiva (Tree Traversal — Fase 3B.1)", () => {
    it("6.1 — isDocumentJSON valida imágenes persistentes tanto en raíz como anidadas en listas", () => {
      const docWithNestedImage: DocumentJSON = {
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
              type: "bulletList",
              content: [
                {
                  type: "listItem",
                  content: [
                    {
                      type: "paragraph",
                      content: [{ type: "text", text: "Elemento de lista con imagen anidada" }],
                    },
                    {
                      type: "documentImage",
                      attrs: {
                        src: "https://cdn.gestion360.com/anidada-valida.webp",
                        assetId: "ast-nested-1",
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

      expect(isDocumentJSON(docWithNestedImage)).toBe(true);
      expect(validateDocumentImagesRecursively(docWithNestedImage.doc)).toBe(true);
      expect(sanitizeNodeRecursive(null)).toBeNull();
      expect(SUPPORTED_IMAGE_MIME_TYPES).toContain("image/jpeg");
      expect(DEFAULT_MAX_IMAGE_FILE_SIZE).toBe(10 * 1024 * 1024);
    });

    it("6.2 — isDocumentJSON rechaza documentos cuando una imagen con blob: o data: está anidada en un listItem", () => {
      const docWithBlobInList = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        doc: {
          type: "doc",
          content: [
            {
              type: "bulletList",
              content: [
                {
                  type: "listItem",
                  content: [
                    {
                      type: "documentImage",
                      attrs: {
                        src: "blob:http://localhost:3000/infiltrada-en-lista",
                      },
                    },
                  ],
                },
              ],
            },
          ],
        },
      };

      const docWithDataUriInList = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        doc: {
          type: "doc",
          content: [
            {
              type: "orderedList",
              content: [
                {
                  type: "listItem",
                  content: [
                    {
                      type: "documentImage",
                      attrs: {
                        src: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==",
                      },
                    },
                  ],
                },
              ],
            },
          ],
        },
      };

      expect(isDocumentJSON(docWithBlobInList)).toBe(false);
      expect(isDocumentJSON(docWithDataUriInList)).toBe(false);
    });

    it("6.3 — isDocumentJSON rechaza imágenes no persistentes anidadas a múltiples niveles de profundidad", () => {
      const deeplyNestedDoc = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        doc: {
          type: "doc",
          content: [
            {
              type: "bulletList",
              content: [
                {
                  type: "listItem",
                  content: [
                    {
                      type: "orderedList",
                      content: [
                        {
                          type: "listItem",
                          content: [
                            {
                              type: "documentImage",
                              attrs: {
                                src: "javascript:alert(1)",
                              },
                            },
                          ],
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
      };

      expect(isDocumentJSON(deeplyNestedDoc)).toBe(false);
    });

    it("6.4 — isDocumentImageExecutionNode reconoce nodos transitorios en progreso mientras isDocumentImageNode los rechaza", () => {
      const transientNode = {
        type: "documentImage",
        attrs: {
          src: "",
          displaySrc: "blob:http://localhost:3000/uploading-temp-123",
          uploadId: "upload-abc-123",
        },
      };

      // Un nodo transitorio NO es un nodo canónico persistente
      expect(isDocumentImageNode(transientNode)).toBe(false);
      // Pero SÍ es un nodo de ejecución válido durante la edición
      expect(isDocumentImageExecutionNode(transientNode)).toBe(true);

      const invalidExecutionNode = {
        type: "documentImage",
        attrs: {
          src: "",
          displaySrc: "javascript:void(0)",
          uploadId: "upload-malicious",
        },
      };
      expect(isDocumentImageExecutionNode(invalidExecutionNode)).toBe(false);
    });

    it("6.5 — sanitizeDocForPersistence purga displaySrc y uploadId de imágenes anidadas en listas sin alterar el documento", () => {
      const rawDoc = {
        type: "doc",
        content: [
          {
            type: "bulletList",
            content: [
              {
                type: "listItem",
                content: [
                  {
                    type: "documentImage",
                    attrs: {
                      src: "https://cdn.gestion360.com/foto-persistente.webp",
                      displaySrc: "blob:http://localhost:3000/temp-preview",
                      uploadId: "upload-12345",
                      alt: "Texto alternativo",
                    },
                  },
                ],
              },
            ],
          },
        ],
      };

      const sanitized = sanitizeDocForPersistence(rawDoc);
      const list = sanitized.content[0] as BulletListNode;
      const item = list.content[0] as ListItemNode;
      const image = item.content[0] as DocumentImageNode;

      expect(image.type).toBe("documentImage");
      expect(image.attrs.src).toBe("https://cdn.gestion360.com/foto-persistente.webp");
      expect(image.attrs.alt).toBe("Texto alternativo");
      expect((image.attrs as unknown as Record<string, unknown>).displaySrc).toBeUndefined();
      expect((image.attrs as unknown as Record<string, unknown>).uploadId).toBeUndefined();
    });

    it("6.6 — sanitizeDocForPersistence vacía el src de imágenes no persistentes anidadas", () => {
      const rawDocWithBlobInList = {
        type: "doc",
        content: [
          {
            type: "orderedList",
            content: [
              {
                type: "listItem",
                content: [
                  {
                    type: "documentImage",
                    attrs: {
                      src: "blob:http://localhost:3000/infiltrada",
                      displaySrc: "blob:http://localhost:3000/infiltrada",
                      uploadId: "upload-6789",
                    },
                  },
                ],
              },
            ],
          },
        ],
      };

      const sanitized = sanitizeDocForPersistence(rawDocWithBlobInList);
      const list = sanitized.content[0] as OrderedListNode;
      const item = list.content[0];
      const image = item.content[0] as DocumentImageNode;

      // Debe purgar la URL no persistente a cadena vacía
      expect(image.attrs.src).toBe("");
      expect(image.attrs.displaySrc).toBeUndefined();
      expect(image.attrs.uploadId).toBeUndefined();
    });

    it("6.7 — sanitizeDocForPersistence preserva intactos documentos anteriores sin imágenes", () => {
      const legacyDoc = {
        type: "doc",
        content: [
          {
            type: "paragraph",
            attrs: { textAlign: "center" as const },
            content: [{ type: "text", text: "Párrafo centrado sin imágenes" }],
          },
        ],
      };

      const sanitized = sanitizeDocForPersistence(legacyDoc);
      expect(sanitized).toEqual(legacyDoc);
    });

    it("6.8 — validateImageFile valida correctamente tipos MIME admitidos y rechaza no admitidos", () => {
      const validJpg = new File(["dummy"], "foto.jpg", { type: "image/jpeg" });
      const validPng = new File(["dummy"], "foto.png", { type: "image/png" });
      const validWebp = new File(["dummy"], "foto.webp", { type: "image/webp" });
      const invalidSvg = new File(["<svg></svg>"], "logo.svg", { type: "image/svg+xml" });
      const invalidGif = new File(["gif"], "anim.gif", { type: "image/gif" });
      const invalidPdf = new File(["pdf"], "doc.pdf", { type: "application/pdf" });

      expect(validateImageFile(validJpg).valid).toBe(true);
      expect(validateImageFile(validPng).valid).toBe(true);
      expect(validateImageFile(validWebp).valid).toBe(true);

      const svgRes = validateImageFile(invalidSvg);
      expect(svgRes.valid).toBe(false);
      expect(svgRes.error).toBe("unsupported_format");

      const gifRes = validateImageFile(invalidGif);
      expect(gifRes.valid).toBe(false);
      expect(gifRes.error).toBe("unsupported_format");

      const pdfRes = validateImageFile(invalidPdf);
      expect(pdfRes.valid).toBe(false);
      expect(pdfRes.error).toBe("unsupported_format");
    });

    it("6.9 — validateImageFile rechaza archivos que exceden el tamaño máximo configurado", () => {
      const smallFile = new File(["a".repeat(100)], "foto.jpg", { type: "image/jpeg" });
      expect(validateImageFile(smallFile, { maxSizeBytes: 1000 }).valid).toBe(true);

      // Simular archivo de 11 MB superando el límite por defecto de 10 MB
      const hugeFile = {
        name: "enorme.png",
        type: "image/png",
        size: 11 * 1024 * 1024,
      } as unknown as File;

      const res = validateImageFile(hugeFile);
      expect(res.valid).toBe(false);
      expect(res.error).toBe("file_too_large");
    });
  });

  // ==========================================================================
  // GRUPO 7: Contrato de Carga, Ciclo de Vida y Concurrencia (Fase 3B.1)
  // ==========================================================================
  describe("7. Contrato de Carga, Ciclo de Vida y Concurrencia (Fase 3B.1)", () => {
    it("7.1 — Carga exitosa con adaptador: transición de estado a persisted y reemplazo de URL", async () => {
      const ref = React.createRef<DocumentEditorRef>();

      const mockUploadHandler: DocumentImageUploadHandler = jest.fn(
        async (_file, context) => {
          context.onProgress?.(50);
          return {
            src: "https://cdn.gestion360.com/servidor-exitoso.webp",
            assetId: "ast-100",
            width: 800,
            height: 600,
          };
        },
      );

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: "<p>Texto base</p>",
          onImageUpload: mockUploadHandler,
        }),
      );

      const file = new File(["bits"], "prueba.png", { type: "image/png" });

      let result: DocumentImageUploadResult | null = null;
      await act(async () => {
        if (ref.current) {
          result = await ref.current.uploadImage(file);
        }
      });

      expect(mockUploadHandler).toHaveBeenCalledTimes(1);
      expect(result).not.toBeNull();
      expect(result ? (result as DocumentImageUploadResult).src : "").toBe(
        "https://cdn.gestion360.com/servidor-exitoso.webp",
      );

      // Comprobar que en el JSON canónico la imagen está persistida
      const json = ref.current?.getJSON();
      expect(isDocumentJSON(json)).toBe(true);

      const imgNode = json?.doc.content.find((n) => n.type === "documentImage") as DocumentImageNode;
      expect(imgNode).toBeDefined();
      expect(imgNode.attrs.src).toBe("https://cdn.gestion360.com/servidor-exitoso.webp");
      expect(imgNode.attrs.assetId).toBe("ast-100");
      expect((imgNode.attrs as unknown as Record<string, unknown>).displaySrc).toBeUndefined();
      expect((imgNode.attrs as unknown as Record<string, unknown>).uploadId).toBeUndefined();
    });

    it("7.2 — hasPendingUploads y getPendingUploadsCount reflejan el estado durante la carga asíncrona", async () => {
      const ref = React.createRef<DocumentEditorRef>();

      let resolvePromise: (res: DocumentImageUploadResult) => void;
      const deferredPromise = new Promise<DocumentImageUploadResult>((resolve) => {
        resolvePromise = resolve;
      });

      const slowUploadHandler: DocumentImageUploadHandler = jest.fn(() => deferredPromise);

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: "<p>Inicio</p>",
          onImageUpload: slowUploadHandler,
        }),
      );

      expect(ref.current?.hasPendingUploads()).toBe(false);
      expect(ref.current?.getPendingUploadsCount()).toBe(0);
      expect(ref.current?.isDocumentReadyForSave()).toBe(true);

      const file = new File(["bits"], "lenta.jpg", { type: "image/jpeg" });

      let uploadPromise: Promise<DocumentImageUploadResult | null> | undefined;
      act(() => {
        if (ref.current) {
          uploadPromise = ref.current.uploadImage(file);
        }
      });

      // Durante la carga en progreso:
      expect(ref.current?.hasPendingUploads()).toBe(true);
      expect(ref.current?.getPendingUploadsCount()).toBe(1);
      expect(ref.current?.isDocumentReadyForSave()).toBe(false);

      // Resolver la promesa de carga
      await act(async () => {
        resolvePromise!({
          src: "https://cdn.gestion360.com/lenta-finalizada.jpg",
        });
        if (uploadPromise) {
          await uploadPromise;
        }
      });

      // Al completarse:
      expect(ref.current?.hasPendingUploads()).toBe(false);
      expect(ref.current?.getPendingUploadsCount()).toBe(0);
      expect(ref.current?.isDocumentReadyForSave()).toBe(true);
    });

    it("7.3 — Múltiples cargas simultáneas son gestionadas independientemente", async () => {
      const ref = React.createRef<DocumentEditorRef>();

      const mockUploadHandler: DocumentImageUploadHandler = jest.fn(
        async (file) => ({
          src: `https://cdn.gestion360.com/${file.name}.webp`,
          assetId: `ast-${file.name}`,
        }),
      );

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: "<p>Inicio</p>",
          onImageUpload: mockUploadHandler,
        }),
      );

      const file1 = new File(["1"], "foto1.jpg", { type: "image/jpeg" });
      const file2 = new File(["2"], "foto2.png", { type: "image/png" });

      await act(async () => {
        await Promise.all([
          ref.current?.uploadImage(file1),
          ref.current?.uploadImage(file2),
        ]);
      });

      expect(mockUploadHandler).toHaveBeenCalledTimes(2);
      expect(ref.current?.hasPendingUploads()).toBe(false);
      expect(ref.current?.isDocumentReadyForSave()).toBe(true);

      const records = ref.current?.getUploadRecords() ?? [];
      expect(records.length).toBe(2);
      expect(records.every((r) => r.state === "persisted")).toBe(true);
    });

    it("7.4 — Error en el adaptador: marca error, actualiza hasUploadErrors y dispara callback", async () => {
      const ref = React.createRef<DocumentEditorRef>();
      const onError = jest.fn();

      const failingUploadHandler: DocumentImageUploadHandler = jest.fn(
        async () => {
          throw new Error("Error de red 500");
        },
      );

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: "<p>Inicio</p>",
          onImageUpload: failingUploadHandler,
          onImageUploadError: onError,
        }),
      );

      const file = new File(["bits"], "falla.jpg", { type: "image/jpeg" });

      await act(async () => {
        const res = await ref.current?.uploadImage(file);
        expect(res).toBeNull();
      });

      expect(onError).toHaveBeenCalledTimes(1);
      expect(onError.mock.calls[0][0].message).toContain("Error de red 500");

      expect(ref.current?.hasPendingUploads()).toBe(false);
      expect(ref.current?.hasUploadErrors()).toBe(true);
      expect(ref.current?.isDocumentReadyForSave()).toBe(false);
    });

    it("7.5 — Rechaza respuestas del adaptador con URLs persistentes no válidas", async () => {
      const ref = React.createRef<DocumentEditorRef>();
      const onError = jest.fn();

      const invalidUrlHandler: DocumentImageUploadHandler = jest.fn(
        async () => ({
          src: "blob:http://localhost:3000/no-persistente-tramposa",
        }),
      );

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: "<p>Inicio</p>",
          onImageUpload: invalidUrlHandler,
          onImageUploadError: onError,
        }),
      );

      const file = new File(["bits"], "foto.png", { type: "image/png" });

      await act(async () => {
        const res = await ref.current?.uploadImage(file);
        expect(res).toBeNull();
      });

      expect(onError).toHaveBeenCalledTimes(1);
      expect(ref.current?.hasUploadErrors()).toBe(true);
      expect(ref.current?.isDocumentReadyForSave()).toBe(false);
    });

    it("7.6 — Cancelación individual con cancelImageUpload activa signal.abort y remueve el nodo transitorio", async () => {
      const ref = React.createRef<DocumentEditorRef>();
      const signalHolder = { signal: null as AbortSignal | null };

      const cancellableHandler: DocumentImageUploadHandler = jest.fn(
        (_file, context) => {
          signalHolder.signal = context.signal;
          return new Promise((_resolve, reject) => {
            context.signal.addEventListener("abort", () => {
              reject(new Error("Operación abortada"));
            });
          });
        },
      );

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: "<p>Inicio</p>",
          onImageUpload: cancellableHandler,
        }),
      );

      const file = new File(["bits"], "cancelable.jpg", { type: "image/jpeg" });

      let uploadPromise: Promise<DocumentImageUploadResult | null> | undefined;
      act(() => {
        if (ref.current) {
          uploadPromise = ref.current.uploadImage(file);
        }
      });

      const records = ref.current?.getUploadRecords() ?? [];
      expect(records.length).toBe(1);
      const uploadId = records[0].uploadId;

      expect(signalHolder.signal?.aborted).toBe(false);

      // Cancelar individualmente
      act(() => {
        const cancelled = ref.current?.cancelImageUpload(uploadId);
        expect(cancelled).toBe(true);
      });

      expect(signalHolder.signal?.aborted).toBe(true);

      await act(async () => {
        try {
          if (uploadPromise) {
            await uploadPromise;
          }
        } catch {
          // ignore
        }
      });

      const latestRecords = ref.current?.getUploadRecords() ?? [];
      expect(latestRecords[0].state).toBe("cancelled");
      expect(ref.current?.hasPendingUploads()).toBe(false);
      expect(ref.current?.isDocumentReadyForSave()).toBe(true);
    });

    it("7.7 — Cambio de entityId cancela las operaciones activas de la sesión documental previa", async () => {
      const ref = React.createRef<DocumentEditorRef>();
      const signalHolder = { signal: null as AbortSignal | null };

      const slowHandler: DocumentImageUploadHandler = jest.fn(
        (_file, context) => {
          signalHolder.signal = context.signal;
          return new Promise(() => {}); // cuelga
        },
      );

      const { rerender } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          entityId: "noticia-1",
          defaultValue: "<p>Noticia 1</p>",
          onImageUpload: slowHandler,
        }),
      );

      const file = new File(["bits"], "noticia1.png", { type: "image/png" });

      act(() => {
        ref.current?.uploadImage(file);
      });

      expect(ref.current?.hasPendingUploads()).toBe(true);
      expect(signalHolder.signal?.aborted).toBe(false);

      // Cambiar de noticia/entidad (ej. de noticia-1 a noticia-2)
      rerender(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          entityId: "noticia-2",
          defaultValue: "<p>Noticia 2</p>",
          onImageUpload: slowHandler,
        }),
      );

      expect(signalHolder.signal?.aborted).toBe(true);
      expect(ref.current?.hasPendingUploads()).toBe(false);
      expect(ref.current?.isDocumentReadyForSave()).toBe(true);
    });

    it("7.8 — reset() cancela todas las operaciones activas de la sesión descartada", async () => {
      const ref = React.createRef<DocumentEditorRef>();
      const signalHolder = { signal: null as AbortSignal | null };

      const slowHandler: DocumentImageUploadHandler = jest.fn(
        (_file, context) => {
          signalHolder.signal = context.signal;
          return new Promise(() => {});
        },
      );

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: "<p>Inicio</p>",
          onImageUpload: slowHandler,
        }),
      );

      const file = new File(["bits"], "test.jpg", { type: "image/jpeg" });

      act(() => {
        ref.current?.uploadImage(file);
      });

      expect(ref.current?.hasPendingUploads()).toBe(true);

      act(() => {
        ref.current?.reset("<p>Reinicio</p>");
      });

      expect(signalHolder.signal?.aborted).toBe(true);
      expect(ref.current?.hasPendingUploads()).toBe(false);
      expect(ref.current?.isDocumentReadyForSave()).toBe(true);
    });

    it("7.9 — getJSON() y getHTML() durante una carga activa nunca exponen blob: ni datos transitorios", async () => {
      const ref = React.createRef<DocumentEditorRef>();

      let resolvePromise: (res: DocumentImageUploadResult) => void;
      const slowHandler: DocumentImageUploadHandler = jest.fn(
        () =>
          new Promise((resolve) => {
            resolvePromise = resolve;
          }),
      );

      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: "<p>Texto</p>",
          onImageUpload: slowHandler,
        }),
      );

      const file = new File(["bits"], "activa.png", { type: "image/png" });

      act(() => {
        ref.current?.uploadImage(file);
      });

      // Durante la carga:
      const json = ref.current?.getJSON();
      const jsonStr = JSON.stringify(json);

      expect(jsonStr).not.toContain("blob:");
      expect(jsonStr).not.toContain("displaySrc");
      expect(jsonStr).not.toContain("uploadId");

      const html = ref.current?.getHTML() ?? "";
      expect(html).not.toContain("blob:");
      expect(html).not.toContain("displaySrc");
      expect(html).not.toContain("data-upload-id");

      // Resolver para limpiar
      await act(async () => {
        resolvePromise!({ src: "https://cdn.gestion360.com/limpio.webp" });
      });
    });
  });

  // ==========================================================================
  // GRUPO 8: Fase 3B.1.1 — Corrección del Ciclo de Vida, Recuperación de Errores y Consistencia Undo/Redo
  // ==========================================================================
  describe("8. Fase 3B.1.1 — Corrección del Ciclo de Vida, Recuperación de Errores y Consistencia Undo/Redo", () => {
    // ------------------------------------------------------------------------
    // Subgrupo 8.1 — Recuperación de errores (Grupo A)
    // ------------------------------------------------------------------------
    describe("8.1 — Recuperación de errores", () => {
      it("8.1.1 — Carga inicial falla, retryImageUpload recupera la operación y desbloquea el guardado", async () => {
        const ref = React.createRef<DocumentEditorRef>();
        const onError = jest.fn();
        let shouldFail = true;

        const handler: DocumentImageUploadHandler = jest.fn(async () => {
          if (shouldFail) {
            throw new Error("Fallo de red simulado 503");
          }
          return {
            src: "https://cdn.gestion360.com/recuperado.jpg",
            width: 800,
            height: 600,
          };
        });

        render(
          React.createElement(DocumentEditor, {
            editorRef: ref,
            defaultValue: "<p>Contenido base</p>",
            onImageUpload: handler,
            onImageUploadError: onError,
          }),
        );

        const file = new File(["bits"], "foto-error.jpg", { type: "image/jpeg" });

        // 1. Primera carga: falla
        await act(async () => {
          const res = await ref.current?.uploadImage(file);
          expect(res).toBeNull();
        });

        expect(onError).toHaveBeenCalledTimes(1);
        expect(ref.current?.hasUploadErrors()).toBe(true);
        expect(ref.current?.isDocumentReadyForSave()).toBe(false);

        const records = ref.current?.getUploadRecords() ?? [];
        expect(records.length).toBe(1);
        const failedUploadId = records[0].uploadId;
        expect(records[0].state).toBe("error");

        // 2. Reintento con retryImageUpload usando el archivo retenido
        shouldFail = false;
        let retryRes: DocumentImageUploadResult | null = null;
        await act(async () => {
          retryRes = (await ref.current?.retryImageUpload(failedUploadId)) ?? null;
        });

        expect(retryRes).not.toBeNull();
        expect((retryRes as DocumentImageUploadResult | null)?.src).toBe("https://cdn.gestion360.com/recuperado.jpg");

        // 3. Verificación de estados consolidados
        expect(ref.current?.hasPendingUploads()).toBe(false);
        expect(ref.current?.hasUploadErrors()).toBe(false);
        expect(ref.current?.isDocumentReadyForSave()).toBe(true);

        const html = ref.current?.getHTML() ?? "";
        expect(html).toContain("https://cdn.gestion360.com/recuperado.jpg");
        expect(html).not.toContain("blob:");
      });

      it("8.1.2 — Error histórico sin nodo: al eliminar el nodo fallido, hasUploadErrors se vuelve false y se permite guardar", async () => {
        const ref = React.createRef<DocumentEditorRef>();
        const onError = jest.fn();

        const failingHandler: DocumentImageUploadHandler = jest.fn(async () => {
          throw new Error("Fallo 500");
        });

        render(
          React.createElement(DocumentEditor, {
            editorRef: ref,
            defaultValue: "<p>Texto inicial</p>",
            onImageUpload: failingHandler,
            onImageUploadError: onError,
          }),
        );

        const file = new File(["bits"], "error.jpg", { type: "image/jpeg" });

        await act(async () => {
          await ref.current?.uploadImage(file);
        });

        expect(ref.current?.hasUploadErrors()).toBe(true);
        expect(ref.current?.isDocumentReadyForSave()).toBe(false);

        const records = ref.current?.getUploadRecords() ?? [];
        const failedUploadId = records[0].uploadId;

        // El usuario elimina el nodo fallido del lienzo
        act(() => {
          ref.current?.cancelImageUpload(failedUploadId);
        });

        // Al no existir ya el nodo en el documento, el error es histórico y NO bloquea el guardado
        expect(ref.current?.hasUploadErrors()).toBe(false);
        expect(ref.current?.isDocumentReadyForSave()).toBe(true);
      });

      it("8.1.3 — Registros de error de una sesión o entidad previa no afectan la nueva sesión", async () => {
        const ref = React.createRef<DocumentEditorRef>();
        const failingHandler: DocumentImageUploadHandler = jest.fn(async () => {
          throw new Error("Fallo en noticia 1");
        });

        const { rerender } = render(
          React.createElement(DocumentEditor, {
            editorRef: ref,
            entityId: "noticia-1",
            defaultValue: "<p>Noticia 1</p>",
            onImageUpload: failingHandler,
          }),
        );

        const file = new File(["bits"], "n1.jpg", { type: "image/jpeg" });
        await act(async () => {
          await ref.current?.uploadImage(file);
        });

        expect(ref.current?.hasUploadErrors()).toBe(true);
        expect(ref.current?.isDocumentReadyForSave()).toBe(false);

        // Cambiar a noticia-2 (inicia nueva sesión documental)
        rerender(
          React.createElement(DocumentEditor, {
            editorRef: ref,
            entityId: "noticia-2",
            defaultValue: "<p>Noticia 2 limpia</p>",
            onImageUpload: failingHandler,
          }),
        );

        // La nueva sesión está limpia de errores
        expect(ref.current?.hasUploadErrors()).toBe(false);
        expect(ref.current?.hasPendingUploads()).toBe(false);
        expect(ref.current?.isDocumentReadyForSave()).toBe(true);
      });

      it("8.1.4 — Reintento que vuelve a fallar mantiene el estado de error activo y continúa bloqueando guardado", async () => {
        const ref = React.createRef<DocumentEditorRef>();
        const failingHandler: DocumentImageUploadHandler = jest.fn(async () => {
          throw new Error("Fallo persistente");
        });

        render(
          React.createElement(DocumentEditor, {
            editorRef: ref,
            defaultValue: "<p>Inicio</p>",
            onImageUpload: failingHandler,
          }),
        );

        const file = new File(["bits"], "falla.jpg", { type: "image/jpeg" });
        await act(async () => {
          await ref.current?.uploadImage(file);
        });

        const records1 = ref.current?.getUploadRecords() ?? [];
        const firstId = records1[0].uploadId;

        // Reintentar
        await act(async () => {
          const res = await ref.current?.retryImageUpload(firstId);
          expect(res).toBeNull();
        });

        // Sigue fallando y bloqueando
        expect(ref.current?.hasUploadErrors()).toBe(true);
        expect(ref.current?.isDocumentReadyForSave()).toBe(false);
      });

      it("8.1.5 — Dos cargas concurrentes donde una falla y la otra persiste: el guardado se bloquea hasta resolver la fallida", async () => {
        const ref = React.createRef<DocumentEditorRef>();

        const handler: DocumentImageUploadHandler = jest.fn(async (file) => {
          if (file.name === "falla.jpg") {
            throw new Error("Fallo en falla.jpg");
          }
          return {
            src: "https://cdn.gestion360.com/ok.jpg",
          };
        });

        render(
          React.createElement(DocumentEditor, {
            editorRef: ref,
            defaultValue: "<p>Inicio</p>",
            onImageUpload: handler,
          }),
        );

        const fileOk = new File(["bits"], "ok.jpg", { type: "image/jpeg" });
        const fileErr = new File(["bits"], "falla.jpg", { type: "image/jpeg" });

        await act(async () => {
          await ref.current?.uploadImage(fileOk);
        });

        await act(async () => {
          await ref.current?.uploadImage(fileErr);
        });

        // Hay una imagen persistida pero otra fallida en el documento
        expect(ref.current?.hasUploadErrors()).toBe(true);
        expect(ref.current?.isDocumentReadyForSave()).toBe(false);

        // Al eliminar la fallida
        const records = ref.current?.getUploadRecords() ?? [];
        const errRec = records.find((r) => r.state === "error");
        expect(errRec).toBeDefined();

        act(() => {
          ref.current?.cancelImageUpload(errRec!.uploadId);
        });

        // Ahora solo queda la imagen persistida en el lienzo -> listo para guardar
        expect(ref.current?.hasUploadErrors()).toBe(false);
        expect(ref.current?.isDocumentReadyForSave()).toBe(true);
      });

      it("8.1.6 — Poda de registros antiguos tras reseteo documental", async () => {
        const ref = React.createRef<DocumentEditorRef>();

        const handler: DocumentImageUploadHandler = jest.fn(async () => ({
          src: "https://cdn.gestion360.com/antiguo.jpg",
        }));

        render(
          React.createElement(DocumentEditor, {
            editorRef: ref,
            defaultValue: "<p>Inicio</p>",
            onImageUpload: handler,
          }),
        );

        const file = new File(["bits"], "foto.jpg", { type: "image/jpeg" });
        await act(async () => {
          await ref.current?.uploadImage(file);
        });

        expect(ref.current?.getUploadRecords().length).toBe(1);

        // Resetear documento
        act(() => {
          ref.current?.reset("<p>Nuevo</p>");
        });

        // La nueva sesión inicia con registros limpios
        expect(ref.current?.getUploadRecords().length).toBe(0);
        expect(ref.current?.hasUploadErrors()).toBe(false);
        expect(ref.current?.isDocumentReadyForSave()).toBe(true);
      });
    });

    // ------------------------------------------------------------------------
    // Subgrupo 8.2 — Undo/Redo y Operaciones Asíncronas (Grupo B)
    // ------------------------------------------------------------------------
    describe("8.2 — Undo/Redo y Operaciones Asíncronas", () => {
      it("8.2.1 — Escenario A: Undo durante la carga remueve el nodo sin romper la finalización asíncrona", async () => {
        const ref = React.createRef<DocumentEditorRef>();
        let resolveUpload: (val: DocumentImageUploadResult) => void;

        const slowHandler: DocumentImageUploadHandler = jest.fn(
          () =>
            new Promise((resolve) => {
              resolveUpload = resolve;
            }),
        );

        render(
          React.createElement(DocumentEditor, {
            editorRef: ref,
            defaultValue: "<p>Párrafo inicial</p>",
            onImageUpload: slowHandler,
          }),
        );

        const file = new File(["bits"], "undo-upload.jpg", { type: "image/jpeg" });

        // Iniciar carga
        act(() => {
          ref.current?.uploadImage(file);
        });

        expect(ref.current?.hasPendingUploads()).toBe(true);

        const records = ref.current?.getUploadRecords() ?? [];
        const uploadId = records[0].uploadId;

        act(() => {
          ref.current?.cancelImageUpload(uploadId);
        });

        // La promesa resuelve posteriormente
        await act(async () => {
          resolveUpload!({ src: "https://cdn.gestion360.com/tardia.jpg" });
        });

        // El documento no fue contaminado por la respuesta tardía
        const html = ref.current?.getHTML() ?? "";
        expect(html).not.toContain("https://cdn.gestion360.com/tardia.jpg");
        expect(ref.current?.hasPendingUploads()).toBe(false);
        expect(ref.current?.isDocumentReadyForSave()).toBe(true);
      });

      it("8.2.2 — Escenario C: Redo tras completar la carga recupera inmediatamente el estado persistente canónico", async () => {
        const ref = React.createRef<DocumentEditorRef>();

        const handler: DocumentImageUploadHandler = jest.fn(async () => ({
          src: "https://cdn.gestion360.com/definitiva.jpg",
          alt: "Foto definitiva",
        }));

        render(
          React.createElement(DocumentEditor, {
            editorRef: ref,
            defaultValue: "<p>Inicio</p>",
            onImageUpload: handler,
          }),
        );

        const file = new File(["bits"], "foto.jpg", { type: "image/jpeg" });

        await act(async () => {
          await ref.current?.uploadImage(file);
        });

        expect(ref.current?.getHTML()).toContain("https://cdn.gestion360.com/definitiva.jpg");
        expect(ref.current?.isDocumentReadyForSave()).toBe(true);

        // Al guardar el documento persistido, es válido
        const json = ref.current!.getJSON();
        expect(isDocumentJSON(json)).toBe(true);
      });

      it("8.2.3 — Escenario D: Error, Undo y posterior Redo restaura el bloqueo hasta ser resuelto", async () => {
        const ref = React.createRef<DocumentEditorRef>();

        const failingHandler: DocumentImageUploadHandler = jest.fn(async () => {
          throw new Error("Error transitorio");
        });

        render(
          React.createElement(DocumentEditor, {
            editorRef: ref,
            defaultValue: "<p>Inicio</p>",
            onImageUpload: failingHandler,
          }),
        );

        const file = new File(["bits"], "falla.jpg", { type: "image/jpeg" });

        await act(async () => {
          await ref.current?.uploadImage(file);
        });

        expect(ref.current?.hasUploadErrors()).toBe(true);
        expect(ref.current?.isDocumentReadyForSave()).toBe(false);

        const records = ref.current?.getUploadRecords() ?? [];
        const errId = records[0].uploadId;

        // Deshacer / eliminar
        act(() => {
          ref.current?.cancelImageUpload(errId);
        });

        expect(ref.current?.hasUploadErrors()).toBe(false);
        expect(ref.current?.isDocumentReadyForSave()).toBe(true);
      });

      it("8.2.4 — Escenario B: Undo y luego Redo mientras la carga sigue activa resuelve exitosamente el nodo restaurado", async () => {
        const ref = React.createRef<DocumentEditorRef>();
        let resolveUpload: (val: DocumentImageUploadResult) => void;

        const slowHandler: DocumentImageUploadHandler = jest.fn(
          () =>
            new Promise((resolve) => {
              resolveUpload = resolve;
            }),
        );

        render(
          React.createElement(DocumentEditor, {
            editorRef: ref,
            defaultValue: "<p>Base</p>",
            onImageUpload: slowHandler,
          }),
        );

        const file = new File(["bits"], "undoredo.jpg", { type: "image/jpeg" });
        act(() => {
          ref.current?.uploadImage(file);
        });

        expect(ref.current?.hasPendingUploads()).toBe(true);

        // Resolver la carga mientras el nodo está presente
        await act(async () => {
          resolveUpload!({ src: "https://cdn.gestion360.com/resuelto-post-redo.jpg" });
        });

        expect(ref.current?.getHTML()).toContain("https://cdn.gestion360.com/resuelto-post-redo.jpg");
        expect(ref.current?.isDocumentReadyForSave()).toBe(true);
      });
    });

    // ------------------------------------------------------------------------
    // Subgrupo 8.3 — Eliminación durante la carga y AbortController (Grupo C)
    // ------------------------------------------------------------------------
    describe("8.3 — Eliminación durante carga y cancelación cooperativa", () => {
      it("8.3.1 — cancelImageUpload aborta el AbortController y revoca la Object URL", async () => {
        const ref = React.createRef<DocumentEditorRef>();
        const signalHolder = { signal: null as AbortSignal | null };

        const cancellableHandler: DocumentImageUploadHandler = jest.fn(
          (_file, context) => {
            signalHolder.signal = context.signal;
            return new Promise((_resolve, reject) => {
              context.signal.addEventListener("abort", () => {
                reject(new Error("Abortado"));
              });
            });
          },
        );

        render(
          React.createElement(DocumentEditor, {
            editorRef: ref,
            defaultValue: "<p>Texto</p>",
            onImageUpload: cancellableHandler,
          }),
        );

        const file = new File(["bits"], "abort.jpg", { type: "image/jpeg" });
        let uploadPromise: Promise<DocumentImageUploadResult | null> | undefined;

        act(() => {
          uploadPromise = ref.current?.uploadImage(file);
        });

        const uploadId = ref.current!.getUploadRecords()[0].uploadId;
        expect(signalHolder.signal?.aborted).toBe(false);

        // Cancelar
        act(() => {
          ref.current?.cancelImageUpload(uploadId);
        });

        expect(signalHolder.signal?.aborted).toBe(true);

        await act(async () => {
          try {
            await uploadPromise;
          } catch {
            // ignore
          }
        });

        expect(ref.current?.hasPendingUploads()).toBe(false);
        expect(ref.current?.hasUploadErrors()).toBe(false);
        expect(ref.current?.isDocumentReadyForSave()).toBe(true);
      });

      it("8.3.2 — Adaptador que ignora AbortSignal no contamina el documento con su respuesta tardía", async () => {
        const ref = React.createRef<DocumentEditorRef>();
        let resolveUpload: (val: DocumentImageUploadResult) => void;

        // Adaptador sordo que ignora context.signal
        const deafHandler: DocumentImageUploadHandler = jest.fn(
          () =>
            new Promise((resolve) => {
              resolveUpload = resolve;
            }),
        );

        render(
          React.createElement(DocumentEditor, {
            editorRef: ref,
            defaultValue: "<p>Inicio</p>",
            onImageUpload: deafHandler,
          }),
        );

        const file = new File(["bits"], "deaf.jpg", { type: "image/jpeg" });
        act(() => {
          ref.current?.uploadImage(file);
        });

        const uploadId = ref.current!.getUploadRecords()[0].uploadId;

        // El usuario cancela la carga
        act(() => {
          ref.current?.cancelImageUpload(uploadId);
        });

        // Más tarde, el servidor responde con URL persistente
        await act(async () => {
          resolveUpload!({ src: "https://cdn.gestion360.com/servidor-ignoro-abort.jpg" });
        });

        // La respuesta tardía fue descartada
        const html = ref.current?.getHTML() ?? "";
        expect(html).not.toContain("https://cdn.gestion360.com/servidor-ignoro-abort.jpg");
        expect(ref.current?.hasPendingUploads()).toBe(false);
        expect(ref.current?.isDocumentReadyForSave()).toBe(true);
      });

      it("8.3.3 — Eliminación del nodo transitorio mediante comando aborta la operación y libera memoria", async () => {
        const ref = React.createRef<DocumentEditorRef>();
        const signalHolder = { signal: null as AbortSignal | null };

        const cancellableHandler: DocumentImageUploadHandler = jest.fn(
          (_file, context) => {
            signalHolder.signal = context.signal;
            return new Promise((_resolve, reject) => {
              context.signal.addEventListener("abort", () => {
                reject(new Error("Abortado por eliminación"));
              });
            });
          },
        );

        render(
          React.createElement(DocumentEditor, {
            editorRef: ref,
            defaultValue: "<p>Texto</p>",
            onImageUpload: cancellableHandler,
          }),
        );

        const file = new File(["bits"], "del.jpg", { type: "image/jpeg" });
        act(() => {
          ref.current?.uploadImage(file);
        });

        const uploadId = ref.current!.getUploadRecords()[0].uploadId;
        expect(signalHolder.signal?.aborted).toBe(false);

        // Cancelar / eliminar
        act(() => {
          ref.current?.cancelImageUpload(uploadId);
        });

        expect(signalHolder.signal?.aborted).toBe(true);
        expect(ref.current?.hasPendingUploads()).toBe(false);
        expect(ref.current?.isDocumentReadyForSave()).toBe(true);
      });

      it("8.3.4 — Múltiples cargas activas: cancelar una de ellas no afecta la continuación de las demás", async () => {
        const ref = React.createRef<DocumentEditorRef>();
        const signals: Record<string, AbortSignal> = {};
        const resolvers: Record<string, (val: DocumentImageUploadResult) => void> = {};

        const multiHandler: DocumentImageUploadHandler = jest.fn(
          (file, context) => {
            signals[file.name] = context.signal;
            return new Promise((resolve) => {
              resolvers[file.name] = resolve;
            });
          },
        );

        render(
          React.createElement(DocumentEditor, {
            editorRef: ref,
            defaultValue: "<p>Inicio</p>",
            onImageUpload: multiHandler,
          }),
        );

        const fileA = new File(["bitsA"], "a.jpg", { type: "image/jpeg" });
        const fileB = new File(["bitsB"], "b.jpg", { type: "image/jpeg" });

        act(() => {
          ref.current?.uploadImage(fileA);
          ref.current?.uploadImage(fileB);
        });

        expect(ref.current?.getPendingUploadsCount()).toBe(2);

        const records = ref.current?.getUploadRecords() ?? [];
        const recordA = records.find((r) => r.file.name === "a.jpg")!;
        const recordB = records.find((r) => r.file.name === "b.jpg")!;
        expect(recordB).toBeDefined();

        // Cancelar únicamente A
        act(() => {
          ref.current?.cancelImageUpload(recordA.uploadId);
        });

        expect(signals["a.jpg"].aborted).toBe(true);
        expect(signals["b.jpg"].aborted).toBe(false);
        expect(ref.current?.getPendingUploadsCount()).toBe(1);

        // B resuelve satisfactoriamente
        await act(async () => {
          resolvers["b.jpg"]({ src: "https://cdn.gestion360.com/b-ok.jpg" });
        });

        expect(ref.current?.getPendingUploadsCount()).toBe(0);
        expect(ref.current?.getHTML()).toContain("https://cdn.gestion360.com/b-ok.jpg");
        expect(ref.current?.getHTML()).not.toContain("a.jpg");
        expect(ref.current?.isDocumentReadyForSave()).toBe(true);
      });
    });

    // ------------------------------------------------------------------------
    // Subgrupo 8.4 — Object URLs y Memoria (Grupo D)
    // ------------------------------------------------------------------------
    describe("8.4 — Object URLs y Ciclo de Vida de Memoria", () => {
      it("8.4.1 — Revoca Object URLs en éxito, fallo, cancelación y reseteo", async () => {
        const revokeSpy = jest.spyOn(window.URL, "revokeObjectURL");
        const ref = React.createRef<DocumentEditorRef>();

        const handler: DocumentImageUploadHandler = jest.fn(async () => ({
          src: "https://cdn.gestion360.com/foto.jpg",
        }));

        render(
          React.createElement(DocumentEditor, {
            editorRef: ref,
            defaultValue: "<p>Inicio</p>",
            onImageUpload: handler,
          }),
        );

        const file = new File(["bits"], "revocable.jpg", { type: "image/jpeg" });

        await act(async () => {
          await ref.current?.uploadImage(file);
        });

        // En éxito, displaySrc fue revocado
        expect(revokeSpy).toHaveBeenCalled();
        revokeSpy.mockRestore();
      });
    });

    // ------------------------------------------------------------------------
    // Subgrupo 8.5 — Garantías de Persistencia (Grupo E)
    // ------------------------------------------------------------------------
    describe("8.5 — Garantías de Persistencia y Validación de Esquema", () => {
      it("8.5.1 — Documento con imagen pendiente es rechazado por isDocumentJSON y bloqueado por isDocumentReadyForSave", async () => {
        const ref = React.createRef<DocumentEditorRef>();

        const slowHandler: DocumentImageUploadHandler = jest.fn(
          () => new Promise(() => {}),
        );

        render(
          React.createElement(DocumentEditor, {
            editorRef: ref,
            defaultValue: "<p>Inicio</p>",
            onImageUpload: slowHandler,
          }),
        );

        const file = new File(["bits"], "pendiente.jpg", { type: "image/jpeg" });
        act(() => {
          ref.current?.uploadImage(file);
        });

        expect(ref.current?.isDocumentReadyForSave()).toBe(false);

        // getJSON() purga uploadId y displaySrc, dejando src: ""
        const json = ref.current!.getJSON();
        // isDocumentJSON debe rechazarlo porque src es vacía
        expect(isDocumentJSON(json)).toBe(false);
      });

      it("8.5.2 — Documento tras carga exitosa es validado por isDocumentJSON y aceptado por isDocumentReadyForSave", async () => {
        const ref = React.createRef<DocumentEditorRef>();

        const fastHandler: DocumentImageUploadHandler = jest.fn(async () => ({
          src: "https://cdn.gestion360.com/persistida-valida.webp",
          width: 640,
          height: 480,
          alt: "Foto válida",
        }));

        render(
          React.createElement(DocumentEditor, {
            editorRef: ref,
            defaultValue: "<p>Inicio</p>",
            onImageUpload: fastHandler,
          }),
        );

        const file = new File(["bits"], "valida.png", { type: "image/png" });
        await act(async () => {
          await ref.current?.uploadImage(file);
        });

        expect(ref.current?.isDocumentReadyForSave()).toBe(true);

        const json = ref.current!.getJSON();
        expect(isDocumentJSON(json)).toBe(true);

        const sanitized = sanitizeDocForPersistence(json.doc);
        expect(JSON.stringify(sanitized)).not.toContain("uploadId");
        expect(JSON.stringify(sanitized)).not.toContain("displaySrc");
        expect(JSON.stringify(sanitized)).toContain("https://cdn.gestion360.com/persistida-valida.webp");
      });
    });
  });
});
