/**
 * @jest-environment jsdom
 */

import { Editor } from "@tiptap/core";
import { AllSelection, NodeSelection } from "@tiptap/pm/state";
import { Document } from "@tiptap/extension-document";
import { Paragraph } from "@tiptap/extension-paragraph";
import { Text } from "@tiptap/extension-text";
import { Heading } from "@tiptap/extension-heading";
import { DocumentHistoryExtension } from "./extensions";
import {
  EditorialGalleryExtension,
} from "./extensions/editorial-gallery";
import {
  isEditorialGalleryNode,
  type EditorialGalleryNode,
  type EditorialGalleryAttrs,
  MAX_EDITORIAL_GALLERY_IMAGES,
} from "./types/document-schema";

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

describe("Fase 4.3: Galerías Editoriales Nativas en DocumentEditor", () => {
  let editor: Editor;

  beforeEach(() => {
    editor = new Editor({
      extensions: [
        Document,
        Paragraph,
        Text,
        Heading,
        DocumentHistoryExtension,
        EditorialGalleryExtension,
      ],
      content: "<p>Párrafo de prueba</p>",
    });
  });

  afterEach(() => {
    editor.destroy();
  });

  describe("1. Extensión TipTap y Comandos de Inserción", () => {
    it("inserta una galería editorial con valores por defecto (grid, 2 columnas, gap medio)", () => {
      const inserted = editor.commands.insertEditorialGallery();
      expect(inserted).toBe(true);

      const json = editor.getJSON();
      const galleryNode = json.content?.find((node) => node.type === "editorialGallery");

      expect(galleryNode).toBeDefined();
      expect(galleryNode?.attrs?.layout).toBe("grid");
      expect(galleryNode?.attrs?.columns).toBe(2);
      expect(galleryNode?.attrs?.gap).toBe("medium");
      expect(Array.isArray(galleryNode?.attrs?.images)).toBe(true);
      expect(galleryNode?.attrs?.images?.length).toBe(0);
    });

    it("inserta una galería con opciones personalizadas e imágenes iniciales", () => {
      const options: Partial<EditorialGalleryAttrs> = {
        layout: "mosaic",
        columns: 3,
        gap: "wide",
        images: [
          {
            id: "img-1",
            assetId: "asset-1",
            src: "https://example.com/photo1.jpg",
            alt: "Foto 1",
            caption: "Pie de foto 1",
            status: "completed",
          },
        ],
      };

      editor.commands.insertEditorialGallery(options);

      const json = editor.getJSON();
      const gallery = json.content?.find((n) => n.type === "editorialGallery");
      expect(gallery?.attrs?.layout).toBe("mosaic");
      expect(gallery?.attrs?.columns).toBe(3);
      expect(gallery?.attrs?.gap).toBe("wide");
      expect(gallery?.attrs?.images).toHaveLength(1);
      expect(gallery?.attrs?.images?.[0]?.assetId).toBe("asset-1");
    });

    it("Escenario A: Inserción de galería desde un párrafo conserva contenido anterior y posterior", () => {
      editor.commands.setContent(
        "<p>Párrafo anterior</p><p>Párrafo donde se encuentra el cursor</p><p>Párrafo posterior</p>"
      );

      // Posicionar cursor dentro del segundo párrafo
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

      const inserted = editor.commands.insertEditorialGallery({
        layout: "grid",
        columns: 2,
        gap: "medium",
        images: [],
      });
      expect(inserted).toBe(true);

      const json = editor.getJSON() as SpecDocNode;
      const content = json.content || [];

      // Debe haber 4 bloques: p1, p2, editorialGallery, p3
      expect(content).toHaveLength(4);
      expect(content[0].type).toBe("paragraph");
      expect(content[0].content?.[0].text).toBe("Párrafo anterior");

      expect(content[1].type).toBe("paragraph");
      expect(content[1].content?.[0].text).toBe("Párrafo donde se encuentra el cursor");

      expect(content[2].type).toBe("editorialGallery");

      expect(content[3].type).toBe("paragraph");
      expect(content[3].content?.[0].text).toBe("Párrafo posterior");

      // La selección final debe ser válida y estar sobre el nodo de galería insertado
      expect(editor.state.selection).toBeInstanceOf(NodeSelection);
      expect((editor.state.selection as NodeSelection).node.type.name).toBe("editorialGallery");
    });

    it("Escenario B: Inserción desde una selección raíz (NodeSelection, depth === 0) no lanza excepciones y conserva el bloque", () => {
      editor.commands.setContent("<p>Párrafo existente raíz</p>");

      // Simular NodeSelection en el nodo de nivel superior (depth === 0)
      const nodeSel = NodeSelection.create(editor.state.doc, 0);
      editor.view.dispatch(editor.state.tr.setSelection(nodeSel));
      expect(editor.state.selection.$from.depth).toBe(0);

      expect(() => {
        const inserted = editor.commands.insertEditorialGallery({
          layout: "grid",
          columns: 2,
          gap: "medium",
          images: [],
        });
        expect(inserted).toBe(true);
      }).not.toThrow();

      const json = editor.getJSON() as SpecDocNode;
      const content = json.content || [];

      // El párrafo previo no debe destruirse; la galería se inserta tras él
      expect(content.length).toBeGreaterThanOrEqual(2);
      expect(content[0].type).toBe("paragraph");
      expect(content[0].content?.[0].text).toBe("Párrafo existente raíz");
      expect(content[1].type).toBe("editorialGallery");
    });

    it("Escenario C: Inserción con AllSelection en documento con contenido rechaza la operación de forma segura", () => {
      editor.commands.setContent("<p>Bloque 1</p><p>Bloque 2</p><p>Bloque 3</p>");

      // Seleccionar todo el documento mediante AllSelection
      const allSel = new AllSelection(editor.state.doc);
      editor.view.dispatch(editor.state.tr.setSelection(allSel));
      expect(editor.state.selection).toBeInstanceOf(AllSelection);

      // El comando debe rechazar la operación de forma segura para no destruir el documento
      const inserted = editor.commands.insertEditorialGallery({
        layout: "grid",
        columns: 2,
        gap: "medium",
        images: [],
      });
      expect(inserted).toBe(false);

      // Verificar que el documento completo sigue 100% intacto
      const json = editor.getJSON() as SpecDocNode;
      const content = json.content || [];
      expect(content).toHaveLength(3);
      expect(content[0].content?.[0].text).toBe("Bloque 1");
      expect(content[1].content?.[0].text).toBe("Bloque 2");
      expect(content[2].content?.[0].text).toBe("Bloque 3");
    });

    it("Escenario F: Documento vacío reemplaza el párrafo vacío por la galería respetando el schema", () => {
      editor.commands.setContent("<p></p>");

      const inserted = editor.commands.insertEditorialGallery({
        layout: "grid",
        columns: 2,
        gap: "medium",
        images: [],
      });
      expect(inserted).toBe(true);

      const json = editor.getJSON() as SpecDocNode;
      const content = json.content || [];
      expect(content).toHaveLength(1);
      expect(content[0].type).toBe("editorialGallery");
    });

    it("Undo / Redo tras inserción de galería restaura y preserva exactamente el estado previo", () => {
      const textBefore = editor.getText();
      expect(textBefore).toContain("Párrafo de prueba");

      const inserted = editor.commands.insertEditorialGallery({
        layout: "grid",
        columns: 2,
        gap: "medium",
        images: [],
      });
      expect(inserted).toBe(true);
      expect(editor.getJSON().content?.some((n) => n.type === "editorialGallery")).toBe(true);

      // Deshacer inserción
      editor.commands.undo();
      expect(editor.getJSON().content?.some((n) => n.type === "editorialGallery")).toBe(false);
      expect(editor.getText()).toBe(textBefore);

      // Rehacer inserción
      editor.commands.redo();
      expect(editor.getJSON().content?.some((n) => n.type === "editorialGallery")).toBe(true);
      expect(editor.getText()).toContain(textBefore);
    });
  });

  describe("2. Gestión de Imágenes y Manipulación de Atributos", () => {
    let galleryPos: number;

    beforeEach(() => {
      editor.commands.insertEditorialGallery({
        layout: "grid",
        columns: 2,
        gap: "medium",
        images: [
          { id: "img-a", assetId: "ast-a", src: "https://cdn/a.jpg", alt: "A", caption: "Cap A" },
          { id: "img-b", assetId: "ast-b", src: "https://cdn/b.jpg", alt: "B", caption: "Cap B" },
        ],
      });

      // Localizar posición de la galería en el documento
      galleryPos = -1;
      editor.state.doc.descendants((node, pos) => {
        if (node.type.name === "editorialGallery") {
          galleryPos = pos;
          return false;
        }
      });
      expect(galleryPos).toBeGreaterThanOrEqual(0);
    });

    it("agrega nuevas imágenes a una galería existente", () => {
      editor.commands.addGalleryImages([
        { id: "img-c", assetId: "ast-c", src: "https://cdn/c.jpg", alt: "C" },
      ], galleryPos);

      const json = editor.getJSON();
      const gallery = json.content?.find((n) => n.type === "editorialGallery");
      expect(gallery?.attrs?.images).toHaveLength(3);
      expect(gallery?.attrs?.images?.[2]?.id).toBe("img-c");
    });

    it("reordena las imágenes dentro de la galería", () => {
      // Mover imagen del índice 0 al índice 1
      editor.commands.reorderGalleryImages(0, 1, galleryPos);

      const json = editor.getJSON();
      const gallery = json.content?.find((n) => n.type === "editorialGallery");
      expect(gallery?.attrs?.images?.[0]?.id).toBe("img-b");
      expect(gallery?.attrs?.images?.[1]?.id).toBe("img-a");
    });

    it("actualiza los datos de una imagen individual (caption, alt)", () => {
      editor.commands.updateGalleryImage(0, {
        alt: "Nuevo Alt A",
        caption: "Nuevo Caption A",
      }, galleryPos);

      const json = editor.getJSON();
      const gallery = json.content?.find((n) => n.type === "editorialGallery");
      const imgA = gallery?.attrs?.images?.find((img: { id: string }) => img.id === "img-a");
      expect(imgA?.alt).toBe("Nuevo Alt A");
      expect(imgA?.caption).toBe("Nuevo Caption A");
    });

    it("elimina una imagen individual de la galería", () => {
      editor.commands.removeGalleryImage(0, galleryPos);

      const json = editor.getJSON();
      const gallery = json.content?.find((n) => n.type === "editorialGallery");
      expect(gallery?.attrs?.images).toHaveLength(1);
      expect(gallery?.attrs?.images?.[0]?.id).toBe("img-b");
    });

    it("actualiza la configuración de maquetación (layout, columns, gap)", () => {
      editor.commands.updateEditorialGallery({
        layout: "strip",
        gap: "compact",
      }, galleryPos);

      const json = editor.getJSON();
      const gallery = json.content?.find((n) => n.type === "editorialGallery");
      expect(gallery?.attrs?.layout).toBe("strip");
      expect(gallery?.attrs?.gap).toBe("compact");
    });

    it("elimina la galería completa con deleteEditorialGallery", () => {
      editor.commands.deleteEditorialGallery(galleryPos);

      const json = editor.getJSON();
      const gallery = json.content?.find((n) => n.type === "editorialGallery");
      expect(gallery).toBeUndefined();
    });

    it("Escenario D: Inserción/actualización tras upload asíncrono con posición desfasada o nula no corrompe el documento", () => {
      // Supongamos que una subida asíncrona devuelve imágenes pero la posición original era incorrecta o desfasada
      const stalePos = 99999;
      // resolveGalleryTarget usa fallback seguro al encontrar la única galería en el doc sin corromper nada
      const updated = editor.commands.addGalleryImages([
        { id: "img-async", assetId: "ast-async", src: "https://cdn/async.jpg", alt: "Async" },
      ], stalePos);

      expect(updated).toBe(true);
      const json = editor.getJSON();
      const gallery = json.content?.find((n) => n.type === "editorialGallery");
      expect(gallery?.attrs?.images?.some((img: { id: string }) => img.id === "img-async")).toBe(true);

      // Si no existe ninguna galería y la posición es inválida, addGalleryImages debe retornar false sin corromper el doc
      editor.commands.setContent("<p>Solo texto sin galerías</p>");
      const failedSafe = editor.commands.addGalleryImages([
        { id: "img-nowhere", src: "https://cdn/nowhere.jpg" },
      ], 99999);
      expect(failedSafe).toBe(false);
      expect(editor.getText()).toContain("Solo texto sin galerías");
    });
  });

  describe("3. Parseo y Renderizado HTML", () => {
    it("parsea correctamente HTML semántico con atributos data-*", () => {
      const html = `
        <div class="editorial-gallery editorial-gallery--mosaic editorial-gallery--cols-3 editorial-gallery--gap-wide"
             data-node="editorialGallery"
             data-layout="mosaic"
             data-columns="3"
             data-gap="wide"
             data-images='[{"id":"1","assetId":"ast-1","src":"https://test/1.jpg","alt":"Uno","caption":"Cap 1"}]'>
          <div class="editorial-gallery__items">
            <figure class="editorial-gallery__item" data-asset-id="ast-1">
              <img src="https://test/1.jpg" alt="Uno" data-asset-id="ast-1" />
              <figcaption>Cap 1</figcaption>
            </figure>
          </div>
        </div>
      `;

      editor.commands.setContent(html);

      const json = editor.getJSON();
      const gallery = json.content?.find((n) => n.type === "editorialGallery");
      expect(gallery).toBeDefined();
      expect(gallery?.attrs?.layout).toBe("mosaic");
      expect(gallery?.attrs?.columns).toBe(3);
      expect(gallery?.attrs?.gap).toBe("wide");
      expect(gallery?.attrs?.images).toHaveLength(1);
      expect(gallery?.attrs?.images?.[0]?.assetId).toBe("ast-1");
    });

    it("renderiza HTML con atributos de maquetación y contenedor de items", () => {
      editor.commands.setContent({
        type: "doc",
        content: [
          {
            type: "editorialGallery",
            attrs: {
              layout: "grid",
              columns: 2,
              gap: "medium",
              images: [
                { id: "1", assetId: "ast-1", src: "https://test/1.jpg", alt: "Uno", caption: "Cap 1" },
              ],
            },
          },
        ],
      });

      const outputHtml = editor.getHTML();
      expect(outputHtml).toContain('data-node="editorialGallery"');
      expect(outputHtml).toContain('data-layout="grid"');
      expect(outputHtml).toContain('data-columns="2"');
      expect(outputHtml).toContain('data-gap="medium"');
      expect(outputHtml).toContain('data-asset-id="ast-1"');
      expect(outputHtml).toContain("<figcaption>Cap 1</figcaption>");
    });
  });

  describe("4. Validadores de Tipo (Type Guards)", () => {
    it("isEditorialGalleryNode identifica nodos válidos y rechaza otros nodos", () => {
      const validGalleryNode: EditorialGalleryNode = {
        type: "editorialGallery",
        attrs: {
          layout: "grid",
          columns: 2,
          gap: "medium",
          images: [],
        },
      };

      const paragraphNode = {
        type: "paragraph",
        content: [{ type: "text", text: "Hola" }],
      };

      expect(isEditorialGalleryNode(validGalleryNode)).toBe(true);
      expect(isEditorialGalleryNode(paragraphNode)).toBe(false);
      expect(isEditorialGalleryNode(null)).toBe(false);
      expect(isEditorialGalleryNode({})).toBe(false);
    });

    it("isEditorialGalleryNode rechaza nodos de galería con más de 20 imágenes", () => {
      const valid20Node = {
        type: "editorialGallery",
        attrs: {
          layout: "grid",
          columns: 2,
          gap: "medium",
          images: Array.from({ length: 20 }, (_, i) => ({ id: `img-${i}`, src: `https://test/${i}.jpg` })),
        },
      };
      const invalid21Node = {
        type: "editorialGallery",
        attrs: {
          layout: "grid",
          columns: 2,
          gap: "medium",
          images: Array.from({ length: 21 }, (_, i) => ({ id: `img-${i}`, src: `https://test/${i}.jpg` })),
        },
      };

      expect(isEditorialGalleryNode(valid20Node)).toBe(true);
      expect(isEditorialGalleryNode(invalid21Node)).toBe(false);
    });
  });

  describe("5. Protección del Límite Máximo de 20 Imágenes (Fase 4.3.1)", () => {
    function createItems(count: number, prefix = "test") {
      return Array.from({ length: count }, (_, i) => ({
        id: `${prefix}-${i + 1}`,
        assetId: `ast-${prefix}-${i + 1}`,
        src: `https://cdn.example.com/${prefix}-${i + 1}.jpg`,
        alt: `Alt ${prefix} ${i + 1}`,
        caption: `Cap ${prefix} ${i + 1}`,
        status: "completed" as const,
      }));
    }

    it("verifica que MAX_EDITORIAL_GALLERY_IMAGES sea exactamente 20", () => {
      expect(MAX_EDITORIAL_GALLERY_IMAGES).toBe(20);
    });

    it("Galería con 0 imágenes: Puede agregar imágenes libremente", () => {
      editor.commands.insertEditorialGallery({
        layout: "grid",
        columns: 2,
        images: [],
      });

      const added = editor.commands.addGalleryImages(createItems(3, "zero"));
      expect(added).toBe(true);

      const json = editor.getJSON();
      const gallery = json.content?.find((n) => n.type === "editorialGallery");
      expect(gallery?.attrs?.images).toHaveLength(3);
    });

    it("Galería con 19 imágenes: Puede agregar exactamente una", () => {
      editor.commands.insertEditorialGallery({
        layout: "grid",
        columns: 2,
        images: createItems(19, "nineteen"),
      });

      const added = editor.commands.addGalleryImages(createItems(1, "one-more"));
      expect(added).toBe(true);

      const json = editor.getJSON();
      const gallery = json.content?.find((n) => n.type === "editorialGallery");
      expect(gallery?.attrs?.images).toHaveLength(20);
      expect(gallery?.attrs?.images?.[19]?.id).toBe("one-more-1");
    });

    it("Galería con 20 imágenes: No puede agregar otra", () => {
      editor.commands.insertEditorialGallery({
        layout: "grid",
        columns: 2,
        images: createItems(20, "twenty"),
      });

      const added = editor.commands.addGalleryImages(createItems(1, "excess"));
      expect(added).toBe(false);

      const json = editor.getJSON();
      const gallery = json.content?.find((n) => n.type === "editorialGallery");
      expect(gallery?.attrs?.images).toHaveLength(20);
      expect(gallery?.attrs?.images?.some((img: { id: string }) => img.id === "excess-1")).toBe(false);
    });

    it("Galería con 19 imágenes y selección de 3 archivos: Solo admite 1", () => {
      editor.commands.insertEditorialGallery({
        layout: "grid",
        columns: 2,
        images: createItems(19, "base19"),
      });

      const added = editor.commands.addGalleryImages(createItems(3, "sel3"));
      expect(added).toBe(true);

      const json = editor.getJSON();
      const gallery = json.content?.find((n) => n.type === "editorialGallery");
      expect(gallery?.attrs?.images).toHaveLength(20);
      expect(gallery?.attrs?.images?.[19]?.id).toBe("sel3-1");
      expect(gallery?.attrs?.images?.some((img: { id: string }) => img.id === "sel3-2")).toBe(false);
      expect(gallery?.attrs?.images?.some((img: { id: string }) => img.id === "sel3-3")).toBe(false);
    });

    it("Galería con 18 imágenes y selección de 5 archivos: Solo admite 2", () => {
      editor.commands.insertEditorialGallery({
        layout: "grid",
        columns: 2,
        images: createItems(18, "base18"),
      });

      const added = editor.commands.addGalleryImages(createItems(5, "sel5"));
      expect(added).toBe(true);

      const json = editor.getJSON();
      const gallery = json.content?.find((n) => n.type === "editorialGallery");
      expect(gallery?.attrs?.images).toHaveLength(20);
      expect(gallery?.attrs?.images?.[18]?.id).toBe("sel5-1");
      expect(gallery?.attrs?.images?.[19]?.id).toBe("sel5-2");
      expect(gallery?.attrs?.images?.some((img: { id: string }) => img.id === "sel5-3")).toBe(false);
    });

    it("Galería con 20 imágenes y selección de archivos: No inicia uploads ni altera el arreglo", () => {
      const initialImages = createItems(20, "locked");
      editor.commands.insertEditorialGallery({
        layout: "grid",
        columns: 2,
        images: initialImages,
      });

      const added = editor.commands.addGalleryImages(createItems(4, "reject"));
      expect(added).toBe(false);

      const json = editor.getJSON();
      const gallery = json.content?.find((n) => n.type === "editorialGallery");
      expect(gallery?.attrs?.images).toHaveLength(20);
      expect(gallery?.attrs?.images?.[0]?.id).toBe("locked-1");
      expect(gallery?.attrs?.images?.[19]?.id).toBe("locked-20");
    });

    it("Eliminar una imagen de una galería de 20: Permite agregar una nueva", () => {
      editor.commands.insertEditorialGallery({
        layout: "grid",
        columns: 2,
        images: createItems(20, "del-test"),
      });

      // 1. Eliminar elemento 0 (pasa de 20 a 19)
      editor.commands.removeGalleryImage(0);
      let json = editor.getJSON();
      let gallery = json.content?.find((n) => n.type === "editorialGallery");
      expect(gallery?.attrs?.images).toHaveLength(19);

      // 2. Ahora sí puede admitir una nueva imagen para volver a 20
      const added = editor.commands.addGalleryImages(createItems(1, "replacement"));
      expect(added).toBe(true);

      json = editor.getJSON();
      gallery = json.content?.find((n) => n.type === "editorialGallery");
      expect(gallery?.attrs?.images).toHaveLength(20);
      expect(gallery?.attrs?.images?.[19]?.id).toBe("replacement-1");
    });

    it("Reordenar imágenes en una galería de 20: Sigue permitido y preserva la cantidad", () => {
      editor.commands.insertEditorialGallery({
        layout: "grid",
        columns: 2,
        images: createItems(20, "reorder"),
      });

      // Reordenar del índice 0 al 19
      const reordered = editor.commands.reorderGalleryImages(0, 19);
      expect(reordered).toBe(true);

      const json = editor.getJSON();
      const gallery = json.content?.find((n) => n.type === "editorialGallery");
      expect(gallery?.attrs?.images).toHaveLength(20);
      expect(gallery?.attrs?.images?.[0]?.id).toBe("reorder-2");
      expect(gallery?.attrs?.images?.[19]?.id).toBe("reorder-1");
    });

    it("Editar alt y caption en una galería de 20: Sigue permitido y preserva la cantidad", () => {
      editor.commands.insertEditorialGallery({
        layout: "grid",
        columns: 2,
        images: createItems(20, "edit"),
      });

      const updated = editor.commands.updateGalleryImage(19, {
        alt: "Texto Alt Actualizado en 20",
        caption: "Pie de foto actualizado en límite",
      });
      expect(updated).toBe(true);

      const json = editor.getJSON();
      const gallery = json.content?.find((n) => n.type === "editorialGallery");
      expect(gallery?.attrs?.images).toHaveLength(20);
      expect(gallery?.attrs?.images?.[19]?.alt).toBe("Texto Alt Actualizado en 20");
      expect(gallery?.attrs?.images?.[19]?.caption).toBe("Pie de foto actualizado en límite");
    });

    it("insertEditorialGallery con más de 20 imágenes: Trunca defensivamente a 20 imágenes", () => {
      editor.commands.insertEditorialGallery({
        layout: "grid",
        columns: 2,
        images: createItems(25, "excess-insert"),
      });

      const json = editor.getJSON();
      const gallery = json.content?.find((n) => n.type === "editorialGallery");
      expect(gallery?.attrs?.images).toHaveLength(20);
    });

    it("updateEditorialGallery con más de 20 imágenes: Trunca defensivamente a 20 imágenes", () => {
      editor.commands.insertEditorialGallery({
        layout: "grid",
        columns: 2,
        images: createItems(5, "init5"),
      });

      editor.commands.updateEditorialGallery({
        images: createItems(24, "excess-update"),
      });

      const json = editor.getJSON();
      const gallery = json.content?.find((n) => n.type === "editorialGallery");
      expect(gallery?.attrs?.images).toHaveLength(20);
    });
  });

  describe("6. Fase 4.3.2: Consolidación de Galerías - 4 Columnas y Reemplazo de Imagen", () => {
    it("inserta y actualiza una galería en cuadrícula de 4 columnas", () => {
      editor.commands.insertEditorialGallery({
        layout: "grid",
        columns: 4,
      });

      let json = editor.getJSON();
      let gallery = json.content?.find((n) => n.type === "editorialGallery");
      expect(gallery?.attrs?.columns).toBe(4);
      expect(gallery?.attrs?.layout).toBe("grid");

      // Cambiar a 3 columnas y luego volver a 4
      editor.commands.updateEditorialGallery({ columns: 3 });
      json = editor.getJSON();
      gallery = json.content?.find((n) => n.type === "editorialGallery");
      expect(gallery?.attrs?.columns).toBe(3);

      editor.commands.updateEditorialGallery({ columns: 4 });
      json = editor.getJSON();
      gallery = json.content?.find((n) => n.type === "editorialGallery");
      expect(gallery?.attrs?.columns).toBe(4);
    });

    it("reemplaza una imagen existente preservando estrictamente alt y caption", () => {
      editor.commands.insertEditorialGallery({
        layout: "grid",
        columns: 4,
        images: [
          {
            id: "img-original-1",
            assetId: "old-asset-uuid",
            src: "https://storage.googleapis.com/can/old.jpg",
            displaySrc: "https://storage.googleapis.com/can/old.jpg",
            alt: "Texto alternativo original preservado",
            caption: "Epígrafe original preservado",
            status: "completed",
          },
          {
            id: "img-original-2",
            assetId: "untouched-asset",
            src: "https://storage.googleapis.com/can/untouched.jpg",
            alt: "Segunda imagen",
            caption: "Segundo epígrafe",
            status: "completed",
          },
        ],
      });

      // Simular reemplazo de archivo: se actualizan assetId y src/displaySrc, manteniendo alt y caption
      const updated = editor.commands.updateGalleryImage(0, {
        assetId: "new-asset-uuid",
        src: "https://storage.googleapis.com/can/new.jpg",
        displaySrc: "blob:http://localhost/new-preview",
        status: "completed",
      });
      expect(updated).toBe(true);

      const json = editor.getJSON();
      const gallery = json.content?.find((n) => n.type === "editorialGallery");
      expect(gallery?.attrs?.images).toHaveLength(2);

      const replacedItem = gallery?.attrs?.images?.[0];
      expect(replacedItem?.assetId).toBe("new-asset-uuid");
      expect(replacedItem?.src).toBe("https://storage.googleapis.com/can/new.jpg");
      expect(replacedItem?.displaySrc).toBe("blob:http://localhost/new-preview");
      expect(replacedItem?.alt).toBe("Texto alternativo original preservado");
      expect(replacedItem?.caption).toBe("Epígrafe original preservado");

      // La segunda imagen debe quedar intacta
      const secondItem = gallery?.attrs?.images?.[1];
      expect(secondItem?.assetId).toBe("untouched-asset");
      expect(secondItem?.alt).toBe("Segunda imagen");
    });

    it("parses data-columns='4' y clase editorial-gallery--cols-4 desde HTML", () => {
      const htmlContent = `
        <div class="editorial-gallery editorial-gallery--grid editorial-gallery--cols-4 editorial-gallery--gap-compact"
             data-node="editorialGallery"
             data-layout="grid"
             data-columns="4"
             data-gap="compact"
             data-images="[]">
          <div class="editorial-gallery__items"></div>
        </div>
      `;

      editor.commands.setContent(htmlContent);
      const json = editor.getJSON();
      const gallery = json.content?.find((n) => n.type === "editorialGallery");

      expect(gallery).toBeDefined();
      expect(gallery?.attrs?.columns).toBe(4);
      expect(gallery?.attrs?.layout).toBe("grid");
      expect(gallery?.attrs?.gap).toBe("compact");
    });
  });
});
