import {
  normalizeDocumentSource,
  type DocumentJSON,
  type DocumentSourceInput,
  type InlineNode,
  type NormalizedParagraphNode,
  type NormalizedHeadingNode,
  type NormalizedImageNode,
  type NormalizedColumnsNode,
  type NormalizedGalleryNode,
  type NormalizedQuoteNode,
  type NormalizedListNode,
  type NormalizedTableNode,
  type NormalizedUnsupportedNode,
} from "../../index";

describe("DocumentNormalizer — normalizeDocumentSource (Fase 4.4.1)", () => {
  // ==========================================================================
  // 1. ENTRADAS Y RESOLUCIÓN POLIMÓRFICA
  // ==========================================================================
  describe("1. Entradas y Resolución de Fuentes", () => {
    it("debe resolver 'null' como fuente 'empty' con diagnóstico informativo", () => {
      const tree = normalizeDocumentSource(null);
      expect(tree.version).toBe(1);
      expect(tree.sourceType).toBe("empty");
      expect(tree.nodes).toEqual([]);
      expect(tree.diagnostics).toHaveLength(1);
      expect(tree.diagnostics[0].code).toBe("EMPTY_SOURCE");
      expect(tree.metadata.wordCount).toBe(0);
    });

    it("debe resolver 'undefined' como fuente 'empty'", () => {
      const tree = normalizeDocumentSource(undefined);
      expect(tree.sourceType).toBe("empty");
      expect(tree.nodes).toEqual([]);
      expect(tree.diagnostics[0].code).toBe("EMPTY_SOURCE");
    });

    it("debe resolver cadena vacía o con espacios como 'empty'", () => {
      const tree = normalizeDocumentSource("   \n\t  ");
      expect(tree.sourceType).toBe("empty");
      expect(tree.nodes).toEqual([]);
      expect(tree.diagnostics[0].code).toBe("EMPTY_SOURCE");
    });

    it("debe resolver DocumentJSON válido con sourceType 'canonical-ast'", () => {
      const docJson: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        doc: {
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Párrafo canónico de prueba." }],
            },
          ],
        },
      };

      const tree = normalizeDocumentSource(docJson);
      expect(tree.sourceType).toBe("canonical-ast");
      expect(tree.nodes).toHaveLength(1);
      expect(tree.nodes[0].type).toBe("paragraph");
      expect((tree.nodes[0] as NormalizedParagraphNode).content[0].text).toBe(
        "Párrafo canónico de prueba.",
      );
    });

    it("debe diagnosticar DocumentJSON malformado con error sin lanzar excepción", () => {
      const malformedJson = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        doc: null,
      } as unknown as DocumentSourceInput;

      const tree = normalizeDocumentSource(malformedJson);
      expect(tree.sourceType).toBe("canonical-ast");
      expect(tree.nodes).toEqual([]);
      expect(tree.diagnostics.some((d) => d.code === "MALFORMED_DOCUMENT_JSON")).toBe(true);
      expect(tree.diagnostics[0].level).toBe("error");
    });

    it("debe resolver estructura Puck v1 directa con sourceType 'puck-v1'", () => {
      const puckDirect = {
        content: [
          {
            type: "Heading",
            props: { id: "h-1", text: "Título Puck", level: "h2" },
          },
        ],
      };

      const tree = normalizeDocumentSource(puckDirect as unknown as DocumentSourceInput);
      expect(tree.sourceType).toBe("puck-v1");
      expect(tree.nodes).toHaveLength(1);
      expect(tree.nodes[0].type).toBe("heading");
      expect((tree.nodes[0] as NormalizedHeadingNode).attrs.level).toBe(2);
    });

    it("debe resolver Puck v1 con content[] vacío como 'puck-v1' con diagnóstico", () => {
      const puckEmpty = {
        content: [],
      };

      const tree = normalizeDocumentSource(puckEmpty as unknown as DocumentSourceInput);
      expect(tree.sourceType).toBe("puck-v1");
      expect(tree.nodes).toHaveLength(0);
      expect(tree.diagnostics.some((d) => d.code === "EMPTY_PUCK_CONTENT")).toBe(true);
    });

    it("debe resolver Noticia con root.props.documentJSON con máxima precedencia (canonical-ast)", () => {
      const newsWithCanonical = {
        id: "news-1",
        title: "Noticia con AST",
        contentSchemaVersion: 1,
        structuredContent: {
          root: {
            props: {
              documentJSON: {
                schemaVersion: 1,
                schemaType: "gestion360/document",
                doc: {
                  type: "doc",
                  content: [
                    {
                      type: "paragraph",
                      content: [{ type: "text", text: "Texto desde AST en memoria." }],
                    },
                  ],
                },
              },
            },
          },
          content: [
            {
              type: "Heading",
              props: { id: "h-ignore", text: "Ignorado porque existe documentJSON", level: "h1" },
            },
          ],
        },
      };

      const tree = normalizeDocumentSource(newsWithCanonical);
      expect(tree.sourceType).toBe("canonical-ast");
      expect(tree.metadata.title).toBe("Noticia con AST");
      expect(tree.nodes).toHaveLength(1);
      expect((tree.nodes[0] as NormalizedParagraphNode).content[0].text).toBe(
        "Texto desde AST en memoria.",
      );
      expect(tree.diagnostics.some((d) => d.code === "SOURCE_NEWS_CANONICAL_AST")).toBe(true);
    });

    it("debe resolver Noticia estructurada (v1) desde structuredContent.content cuando no hay documentJSON en root", () => {
      const newsStructured = {
        id: "news-2",
        title: "Noticia desde DB",
        contentSchemaVersion: 1,
        structuredContent: {
          root: {}, // Como lo devuelve el backend NestJS tras persistir
          content: [
            {
              type: "Heading",
              props: { id: "h-2", text: "Encabezado Persistido", level: "h3" },
            },
          ],
        },
        content: "Texto plano derivado...",
      };

      const tree = normalizeDocumentSource(newsStructured);
      expect(tree.sourceType).toBe("puck-v1");
      expect(tree.metadata.title).toBe("Noticia desde DB");
      expect(tree.nodes).toHaveLength(1);
      expect(tree.nodes[0].type).toBe("heading");
      expect((tree.nodes[0] as NormalizedHeadingNode).attrs.level).toBe(3);
      expect(tree.diagnostics.some((d) => d.code === "SOURCE_NEWS_STRUCTURED_V1")).toBe(true);
    });

    it("debe aplicar fallback seguro a content legado cuando structuredContent está vacío o ausente", () => {
      const newsLegacy = {
        id: "news-3",
        title: "Noticia Histórica",
        content: "<p>Párrafo puramente histórico.</p>",
      };

      const tree = normalizeDocumentSource(newsLegacy);
      expect(tree.sourceType).toBe("legacy-html");
      expect(tree.nodes).toHaveLength(1);
      expect(tree.nodes[0].type).toBe("paragraph");
      expect(tree.diagnostics.some((d) => d.code === "SOURCE_NEWS_LEGACY_HTML")).toBe(true);
    });

    it("debe diagnosticar fallback a content cuando structuredContent estaba presente pero con content[] vacío", () => {
      const newsFallback = {
        id: "news-4",
        structuredContent: {
          root: {},
          content: [],
        },
        content: "<p>Contenido de respaldo.</p>",
      };

      const tree = normalizeDocumentSource(newsFallback);
      expect(tree.sourceType).toBe("legacy-html");
      expect(tree.diagnostics.some((d) => d.code === "FALLBACK_TO_LEGACY_HTML")).toBe(true);
    });

    it("debe resolver cadena HTML directa con sourceType 'legacy-html'", () => {
      const tree = normalizeDocumentSource("<h2>Subtítulo</h2><p>Cuerpo del texto</p>");
      expect(tree.sourceType).toBe("legacy-html");
      expect(tree.nodes).toHaveLength(2);
      expect(tree.nodes[0].type).toBe("heading");
      expect(tree.nodes[1].type).toBe("paragraph");
    });

    it("debe diagnosticar y encapsular tipos de entrada desconocidos como 'unsupported'", () => {
      const unknownInput = 12345 as unknown as DocumentSourceInput;
      const tree = normalizeDocumentSource(unknownInput);
      expect(tree.sourceType).toBe("unsupported");
      expect(tree.nodes).toHaveLength(1);
      expect(tree.nodes[0].type).toBe("unsupported");
      expect(tree.diagnostics.some((d) => d.code === "UNRECOGNIZED_SOURCE_FORMAT")).toBe(true);
    });
  });

  // ==========================================================================
  // 2. CONVERSIÓN DOCUMENTAL COMPLETA
  // ==========================================================================
  describe("2. Conversión Documental y Preservación Semántica", () => {
    it("debe convertir párrafos con marcas de formato enriquecido (bold, italic, underline, strike, textColor, link)", () => {
      const docJson: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        doc: {
          type: "doc",
          content: [
            {
              type: "paragraph",
              attrs: {
                textAlign: "justify",
                lineHeight: "1.75",
                marginTop: "16px",
                marginBottom: "20px",
                indentLeft: 2,
                indentRight: 1,
                firstLineIndent: "24px",
              },
              content: [
                { type: "text", text: "Texto en negrita", marks: [{ type: "bold" }] },
                { type: "text", text: " e " },
                { type: "text", text: "itálica", marks: [{ type: "italic" }] },
                {
                  type: "text",
                  text: " con enlace",
                  marks: [
                    {
                      type: "link",
                      attrs: {
                        href: "https://gestion360.can.bo",
                        target: "_blank",
                        rel: "noopener noreferrer",
                      },
                    },
                  ],
                },
                { type: "text", text: " y color", marks: [{ type: "textColor", attrs: { color: "#0066cc" } }] },
                { type: "text", text: " y fondo", marks: [{ type: "textHighlight", attrs: { color: "#ffff00" } }] },
                { type: "text", text: " y tachado", marks: [{ type: "strike" }] },
                { type: "text", text: " y subrayado", marks: [{ type: "underline" }] },
                ({ type: "hardBreak" } as unknown as InlineNode),
                { type: "text", text: "Segunda línea" },
              ],
            },
          ],
        },
      };

      const tree = normalizeDocumentSource(docJson);
      expect(tree.nodes).toHaveLength(1);
      const para = tree.nodes[0] as NormalizedParagraphNode;

      expect(para.type).toBe("paragraph");
      expect(para.attrs.textAlign).toBe("justify");
      expect(para.attrs.lineHeight).toBe("1.75");
      expect(para.attrs.marginTop).toBe("16px");
      expect(para.attrs.marginBottom).toBe("20px");
      expect(para.attrs.indentLeft).toBe(2);
      expect(para.attrs.firstLineIndent).toBe("24px");

      expect(para.content).toHaveLength(10);
      expect(para.content[0].marks?.[0].type).toBe("bold");
      expect(para.content[2].marks?.[0].type).toBe("italic");
      expect(para.content[3].marks?.[0].type).toBe("link");
      expect(para.content[3].marks?.[0].attrs?.href).toBe("https://gestion360.can.bo");
      expect(para.content[3].marks?.[0].attrs?.target).toBe("_blank");
      expect(para.content[4].marks?.[0].type).toBe("textColor");
      expect(para.content[4].marks?.[0].attrs?.color).toBe("#0066cc");
      expect(para.content[5].marks?.[0].type).toBe("textHighlight");
      expect(para.content[6].marks?.[0].type).toBe("strike");
      expect(para.content[7].marks?.[0].type).toBe("underline");
      expect(para.content[8].type).toBe("hardBreak");
    });

    it("debe convertir encabezados H1–H6 preservando nivel y jerarquía", () => {
      const html = "<h1>Nivel 1</h1><h3>Nivel 3</h3><h6>Nivel 6</h6>";
      const tree = normalizeDocumentSource(html);

      expect(tree.nodes).toHaveLength(3);
      expect((tree.nodes[0] as NormalizedHeadingNode).attrs.level).toBe(1);
      expect((tree.nodes[1] as NormalizedHeadingNode).attrs.level).toBe(3);
      expect((tree.nodes[2] as NormalizedHeadingNode).attrs.level).toBe(6);
    });

    it("debe convertir listas ordenadas y desordenadas respetando elementos e ítems anidados", () => {
      const html = `
        <ul>
          <li>Ítem A</li>
          <li>Ítem B
            <ol start="3">
              <li>Sub-ítem 1</li>
              <li>Sub-ítem 2</li>
            </ol>
          </li>
        </ul>
      `;

      const tree = normalizeDocumentSource(html);
      expect(tree.nodes).toHaveLength(1);
      const list = tree.nodes[0] as NormalizedListNode;

      expect(list.type).toBe("list");
      expect(list.attrs.listType).toBe("bullet");
      expect(list.items).toHaveLength(2);

      // Ítem anidado
      const itemB = list.items[1];
      const nestedList = itemB.content.find((c) => c.type === "list") as NormalizedListNode;
      expect(nestedList).toBeDefined();
      expect(nestedList.attrs.listType).toBe("ordered");
      expect(nestedList.attrs.start).toBe(3);
      expect(nestedList.items).toHaveLength(2);
    });

    it("debe convertir listas en DocumentJSON (bulletList y orderedList)", () => {
      const docJson: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        doc: {
          type: "doc",
          content: [
            {
              type: "orderedList",
              attrs: { start: 5 },
              content: [
                {
                  type: "listItem",
                  content: [
                    {
                      type: "paragraph",
                      content: [{ type: "text", text: "Ítem 5" }],
                    },
                  ],
                },
              ],
            },
          ],
        },
      };

      const tree = normalizeDocumentSource(docJson);
      expect(tree.nodes).toHaveLength(1);
      const list = tree.nodes[0] as NormalizedListNode;
      expect(list.type).toBe("list");
      expect(list.attrs.listType).toBe("ordered");
      expect(list.attrs.start).toBe(5);
      expect(list.items).toHaveLength(1);
    });

    it("debe convertir imágenes individuales conservando layout, alineación, assetId, alt y caption", () => {
      const docJson: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        doc: {
          type: "doc",
          content: [
            {
              type: "documentImage",
              attrs: {
                src: "https://can.bo/assets/hero.jpg",
                assetId: "asset-uuid-1",
                alt: "Edificio Central",
                caption: "Vista panorámica del frontis",
                layout: "float-left",
                width: "420px",
              },
            },
          ],
        },
      };

      const tree = normalizeDocumentSource(docJson);
      expect(tree.nodes).toHaveLength(1);
      const img = tree.nodes[0] as NormalizedImageNode;

      expect(img.type).toBe("image");
      expect(img.attrs.src).toBe("https://can.bo/assets/hero.jpg");
      expect(img.attrs.assetId).toBe("asset-uuid-1");
      expect(img.attrs.alt).toBe("Edificio Central");
      expect(img.attrs.caption).toBe("Vista panorámica del frontis");
      expect(img.attrs.layout).toBe("float-left");
      expect(img.attrs.alignment).toBe("flex-start");
      expect(img.attrs.width).toBe("420px");
      expect(tree.metadata.hasImages).toBe(true);
    });

    it("debe diagnosticar imagen en DocumentJSON con src vacío", () => {
      const docJson: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        doc: {
          type: "doc",
          content: [
            {
              type: "documentImage",
              attrs: {
                src: "",
                assetId: "ast-empty",
              },
            },
          ],
        },
      };

      const tree = normalizeDocumentSource(docJson);
      expect(tree.diagnostics.some((d) => d.code === "IMAGE_MISSING_SRC")).toBe(true);
    });

    it("debe convertir composiciones Puck TextImage e ImageText en columnas canónicas", () => {
      const puckTextImage = {
        content: [
          {
            type: "TextImage",
            props: {
              id: "ti-1",
              layout: "60-40",
              url: "https://can.bo/img.jpg",
              assetId: "ast-ti",
              alt: "Foto descriptiva",
              caption: "Pie de foto",
              text: "<p>Párrafo lateral que acompaña a la imagen.</p>",
            },
          },
          {
            type: "ImageText",
            props: {
              id: "it-1",
              layout: "50-50",
              url: "https://can.bo/img2.jpg",
              assetId: "ast-it",
              text: "<p>Texto en columna derecha</p>",
            },
          },
        ],
      };

      const tree = normalizeDocumentSource(puckTextImage as unknown as DocumentSourceInput);
      expect(tree.nodes).toHaveLength(2);

      const col1 = tree.nodes[0] as NormalizedColumnsNode;
      expect(col1.type).toBe("columns");
      expect(col1.attrs.ratio).toBe("60-40");
      expect(col1.columns[0].content[0].type).toBe("paragraph");
      expect(col1.columns[1].content[0].type).toBe("image");

      const col2 = tree.nodes[1] as NormalizedColumnsNode;
      expect(col2.type).toBe("columns");
      expect(col2.attrs.ratio).toBe("50-50");
      expect(col2.columns[0].content[0].type).toBe("image");
      expect(col2.columns[1].content[0].type).toBe("paragraph");
    });

    it("debe convertir columnas editoriales de 2 y 3 columnas con ratios y gaps específicos", () => {
      const htmlGrid = `
        <div class="editorial-grid editorial-grid--3cols editorial-grid--33-33-33 editorial-grid--gap-wide" data-node="editorialColumns" data-columns="3" data-ratio="33-33-33" data-gap="wide">
          <div class="editorial-column"><p>Columna 1</p></div>
          <div class="editorial-column"><p>Columna 2</p></div>
          <div class="editorial-column"><p>Columna 3</p></div>
        </div>
      `;

      const tree = normalizeDocumentSource(htmlGrid);
      expect(tree.nodes).toHaveLength(1);
      const cols = tree.nodes[0] as NormalizedColumnsNode;

      expect(cols.type).toBe("columns");
      expect(cols.attrs.columnsCount).toBe(3);
      expect(cols.attrs.ratio).toBe("33-33-33");
      expect(cols.attrs.gap).toBe("wide");
      expect(cols.columns).toHaveLength(3);
      expect(cols.columns[0].content[0].type).toBe("paragraph");
      expect(cols.columns[1].content[0].type).toBe("paragraph");
      expect(cols.columns[2].content[0].type).toBe("paragraph");
    });

    it("debe convertir galerías editoriales respetando layout (grid, mosaic, strip), gap e imágenes", () => {
      const docJson: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        doc: {
          type: "doc",
          content: [
            {
              type: "editorialGallery",
              attrs: {
                layout: "mosaic",
                columns: 3,
                gap: "compact",
                images: [
                  { id: "img-1", src: "https://can.bo/1.jpg", assetId: "a1", alt: "Foto 1", caption: "Cap 1" },
                  { id: "img-2", src: "https://can.bo/2.jpg", assetId: "a2", alt: "Foto 2", caption: "Cap 2" },
                ],
              },
            },
          ],
        },
      };

      const tree = normalizeDocumentSource(docJson);
      expect(tree.nodes).toHaveLength(1);
      const gallery = tree.nodes[0] as NormalizedGalleryNode;

      expect(gallery.type).toBe("gallery");
      expect(gallery.attrs.layout).toBe("mosaic");
      expect(gallery.attrs.columnsCount).toBe(3);
      expect(gallery.attrs.gap).toBe("compact");
      expect(gallery.attrs.images).toHaveLength(2);
      expect(gallery.attrs.images[0].assetId).toBe("a1");
      expect(gallery.attrs.totalImagesCount).toBe(2);
      expect(tree.metadata.hasGalleries).toBe(true);
    });

    it("debe emitir diagnóstico de advertencia si una galería contiene más de 20 imágenes sin truncar silenciosamente", () => {
      const excessiveImages = Array.from({ length: 22 }, (_, idx) => ({
        id: `img-${idx}`,
        src: `https://can.bo/${idx}.jpg`,
        assetId: `asset-${idx}`,
      }));

      const docJson: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        doc: {
          type: "doc",
          content: [
            {
              type: "editorialGallery",
              attrs: {
                layout: "grid",
                columns: 2,
                gap: "medium",
                images: excessiveImages,
              },
            },
          ],
        },
      };

      const tree = normalizeDocumentSource(docJson);
      const gallery = tree.nodes[0] as NormalizedGalleryNode;

      expect(gallery.attrs.totalImagesCount).toBe(22);
      expect(gallery.attrs.images).toHaveLength(22);
      expect(tree.diagnostics.some((d) => d.code === "GALLERY_EXCEEDS_LIMIT")).toBe(true);
      const diag = tree.diagnostics.find((d) => d.code === "GALLERY_EXCEEDS_LIMIT");
      expect(diag?.level).toBe("warning");
      expect(diag?.details?.count).toBe(22);
      expect(diag?.details?.limit).toBe(20);
    });

    it("debe convertir citas (blockquote) extrayendo autor si existe <cite>", () => {
      const html = `
        <blockquote>
          <p>La educación es el arma más poderosa para cambiar el mundo.</p>
          <cite>Nelson Mandela</cite>
        </blockquote>
      `;

      const tree = normalizeDocumentSource(html);
      expect(tree.nodes).toHaveLength(1);
      const quote = tree.nodes[0] as NormalizedQuoteNode;

      expect(quote.type).toBe("quote");
      expect(quote.attrs.author).toBe("Nelson Mandela");
      expect(quote.quoteText).toContain("La educación es el arma más poderosa");
    });

    it("debe convertir divisores horizontales (<hr>)", () => {
      const html = "<p>Antes</p><hr /><p>Después</p>";
      const tree = normalizeDocumentSource(html);

      expect(tree.nodes).toHaveLength(3);
      expect(tree.nodes[1].type).toBe("divider");
    });

    it("debe convertir tablas históricas preservando filas, celdas, encabezados, colspan y rowspan", () => {
      const tableHtml = `
        <table>
          <thead>
            <tr>
              <th colspan="2">Encabezado Fusionado</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Dato 1</td>
              <td rowspan="2">Dato 2</td>
            </tr>
            <tr>
              <td>Dato 3</td>
            </tr>
          </tbody>
        </table>
      `;

      const tree = normalizeDocumentSource(tableHtml);
      expect(tree.nodes).toHaveLength(1);
      const table = tree.nodes[0] as NormalizedTableNode;

      expect(table.type).toBe("table");
      expect(table.rows).toHaveLength(3);

      // Fila 0: Header con colspan=2
      expect(table.rows[0].cells[0].attrs.isHeader).toBe(true);
      expect(table.rows[0].cells[0].attrs.colspan).toBe(2);

      // Fila 1: Celda con rowspan=2
      expect(table.rows[1].cells[1].attrs.rowspan).toBe(2);
      expect(tree.metadata.hasTables).toBe(true);
    });

    it("debe encapsular bloques Puck no reconocidos en nodos 'unsupported' con diagnóstico informativo", () => {
      const puckCustom = {
        content: [
          {
            type: "CustomInteractiveCalculator",
            props: { id: "calc-1", title: "Calculadora de Cuotas", baseRate: 12.5 },
          },
        ],
      };

      const tree = normalizeDocumentSource(puckCustom as unknown as DocumentSourceInput);
      expect(tree.nodes).toHaveLength(1);
      const unsupported = tree.nodes[0] as NormalizedUnsupportedNode;

      expect(unsupported.type).toBe("unsupported");
      expect(unsupported.attrs.originalType).toBe("CustomInteractiveCalculator");
      expect(unsupported.attrs.recoverableText).toBe("Calculadora de Cuotas");
      expect(unsupported.attrs.rawProps?.baseRate).toBe(12.5);
      expect(tree.diagnostics.some((d) => d.code === "UNKNOWN_PUCK_BLOCK_TYPE")).toBe(true);
    });
  });

  // ==========================================================================
  // 3. SEGURIDAD Y SANITIZACIÓN DEFENSIVA
  // ==========================================================================
  describe("3. Seguridad y Sanitización Defensiva", () => {
    it("debe neutralizar y despojar etiquetas <script> emitiendo diagnóstico de seguridad", () => {
      const maliciousHtml = `
        <p>Texto seguro</p>
        <script>alert('Ataque XSS');</script>
        <script src="https://hacker.com/malware.js"></script>
      `;

      const tree = normalizeDocumentSource(maliciousHtml);
      expect(tree.nodes).toHaveLength(1);
      expect((tree.nodes[0] as NormalizedParagraphNode).content[0].text).toBe("Texto seguro");

      // Diagnóstico emitido
      expect(tree.diagnostics.some((d) => d.code === "HTML_SECURITY_STRIPPED")).toBe(true);
      const scriptFoundInOutput = JSON.stringify(tree).includes("alert");
      expect(scriptFoundInOutput).toBe(false);
    });

    it("debe despojar etiquetas <iframe> y elementos embebidos", () => {
      const maliciousHtml = `
        <p>Vídeo:</p>
        <iframe src="https://phishing.site/fake-login"></iframe>
      `;

      const tree = normalizeDocumentSource(maliciousHtml);
      expect(tree.diagnostics.some((d) => d.code === "HTML_SECURITY_STRIPPED")).toBe(true);
      expect(JSON.stringify(tree).includes("phishing.site")).toBe(false);
    });

    it("debe despojar atributos de eventos ejecutables (onerror, onload, onclick)", () => {
      const maliciousHtml = `
        <img src="https://can.bo/valid.jpg" onerror="alert(document.cookie)" onload="fetch('/steal')" />
        <p onclick="executeEvilCode()">Párrafo con evento</p>
      `;

      const tree = normalizeDocumentSource(maliciousHtml);
      const treeJson = JSON.stringify(tree);

      expect(treeJson.includes("onerror")).toBe(false);
      expect(treeJson.includes("onload")).toBe(false);
      expect(treeJson.includes("onclick")).toBe(false);
      expect(treeJson.includes("document.cookie")).toBe(false);
    });

    it("debe neutralizar enlaces con esquema 'javascript:'", () => {
      const maliciousHtml = `
        <p><a href="javascript:alert(1)">Haz clic para ganar</a></p>
      `;

      const tree = normalizeDocumentSource(maliciousHtml);
      const treeJson = JSON.stringify(tree);

      expect(treeJson.includes("javascript:alert")).toBe(false);
    });

    it("debe procesar HTML anidado o malformado sin lanzar excepciones ni romper la ejecución", () => {
      const brokenHtml = "<div><p>Texto sin cerrar <strong>Negrita rota <i>Itálica sin fin";
      expect(() => {
        const tree = normalizeDocumentSource(brokenHtml);
        expect(tree.nodes.length).toBeGreaterThan(0);
      }).not.toThrow();
    });
  });

  // ==========================================================================
  // 4. PRESERVACIÓN Y DETERMINISMO
  // ==========================================================================
  describe("4. Preservación y Determinismo Estricto", () => {
    it("debe ser estrictamente determinista: dos ejecuciones sobre el mismo input producen árboles idénticos", () => {
      const input = `
        <h2>Título Determinista</h2>
        <p>Párrafo 1</p>
        <div class="editorial-grid editorial-grid--2cols editorial-grid--50-50">
          <div class="editorial-column"><p>Columna A</p></div>
          <div class="editorial-column"><p>Columna B</p></div>
        </div>
      `;

      const tree1 = normalizeDocumentSource(input);
      const tree2 = normalizeDocumentSource(input);

      expect(tree1).toEqual(tree2);
      expect(JSON.stringify(tree1)).toBe(JSON.stringify(tree2));
    });

    it("debe calcular métricas de palabras y tiempo de lectura con precisión", () => {
      // 400 palabras aprox -> 2 minutos
      const longText = Array.from({ length: 400 }, (_, i) => `palabra${i}`).join(" ");
      const doc = `<p>${longText}</p>`;

      const tree = normalizeDocumentSource(doc);
      expect(tree.metadata.wordCount).toBe(400);
      expect(tree.metadata.readingTimeMinutes).toBe(2);
    });

    it("debe preservar el orden secuencial original de los nodos sin inversión", () => {
      const sequence = `
        <h1>1. Encabezado</h1>
        <p>2. Párrafo</p>
        <hr />
        <blockquote>3. Cita</blockquote>
        <p>4. Párrafo final</p>
      `;

      const tree = normalizeDocumentSource(sequence);
      expect(tree.nodes).toHaveLength(5);
      expect(tree.nodes[0].type).toBe("heading");
      expect(tree.nodes[1].type).toBe("paragraph");
      expect(tree.nodes[2].type).toBe("divider");
      expect(tree.nodes[3].type).toBe("quote");
      expect(tree.nodes[4].type).toBe("paragraph");
    });
  });
});
