/**
 * @jest-environment jsdom
 */

import React from "react";
import { render, screen } from "@testing-library/react";
import { renderToStaticMarkup, renderToString } from "react-dom/server";
import "@testing-library/jest-dom";
import { DocumentRenderer } from "../DocumentRenderer";
import type {
  NormalizedDocumentTree,
  DocumentJSON,
} from "../../index";

describe("Fase 4.4.2.2 — DocumentRenderer Unificado", () => {
  describe("1. Renderizado de Nodos de Texto, Encabezados y Marcas", () => {
    it("renderiza párrafos con marcas semánticas: bold, italic, underline, strike, color y sangría", () => {
      const tree: NormalizedDocumentTree = {
        version: 1,
        sourceType: "canonical-ast",
        metadata: {
          wordCount: 15,
          readingTimeMinutes: 1,
          hasImages: false,
          hasGalleries: false,
          hasColumns: false,
          hasTables: false,
        },
        diagnostics: [],
        nodes: [
          {
            type: "paragraph",
            id: "p-1",
            attrs: { textAlign: "center", lineHeight: "1.8", firstLineIndent: "24px" },
            content: [
              { type: "text", text: "Texto normal y " },
              { type: "text", text: "negrita ", marks: [{ type: "bold" }] },
              { type: "text", text: "cursiva ", marks: [{ type: "italic" }] },
              { type: "text", text: "subrayada ", marks: [{ type: "underline" }] },
              { type: "text", text: "tachada ", marks: [{ type: "strike" }] },
              {
                type: "text",
                text: "coloreada",
                marks: [{ type: "textColor", attrs: { color: "#ff0000" } }],
              },
            ],
          },
        ],
      };

      const { container } = render(<DocumentRenderer tree={tree} />);
      const p = container.querySelector("p");
      expect(p).toBeInTheDocument();
      expect(p).toHaveStyle("text-align: center");
      expect(p).toHaveStyle("line-height: 1.8");
      expect(p).toHaveStyle("text-indent: 24px");

      expect(container.querySelector("strong")).toHaveTextContent("negrita");
      expect(container.querySelector("em")).toHaveTextContent("cursiva");
      expect(container.querySelector("u")).toHaveTextContent("subrayada");
      expect(container.querySelector("s")).toHaveTextContent("tachada");
      expect(container.querySelector("span")).toHaveStyle("color: rgb(255, 0, 0)");
    });

    it("renderiza encabezados de H1 a H6 con clases tipográficas de Gestión360", () => {
      const tree: NormalizedDocumentTree = {
        version: 1,
        sourceType: "canonical-ast",
        metadata: {
          wordCount: 6,
          readingTimeMinutes: 1,
          hasImages: false,
          hasGalleries: false,
          hasColumns: false,
          hasTables: false,
        },
        diagnostics: [],
        nodes: [
          {
            type: "heading",
            id: "h-1",
            attrs: { level: 1, textAlign: "left" },
            content: [{ type: "text", text: "Encabezado Principal" }],
          },
          {
            type: "heading",
            id: "h-2",
            attrs: { level: 2 },
            content: [{ type: "text", text: "Subtítulo de Sección" }],
          },
          {
            type: "heading",
            id: "h-6",
            attrs: { level: 6 },
            content: [{ type: "text", text: "Nota Menor" }],
          },
        ],
      };

      const { container } = render(<DocumentRenderer tree={tree} />);
      const h1 = container.querySelector("h1");
      const h2 = container.querySelector("h2");
      const h6 = container.querySelector("h6");

      expect(h1).toBeInTheDocument();
      expect(h1).toHaveTextContent("Encabezado Principal");
      expect(h1?.className).toContain("font-heading");
      expect(h1?.className).toContain("text-4xl");

      expect(h2).toBeInTheDocument();
      expect(h2).toHaveTextContent("Subtítulo de Sección");
      expect(h2?.className).toContain("font-heading");
      expect(h2?.className).toContain("text-3xl");

      expect(h6).toBeInTheDocument();
      expect(h6).toHaveTextContent("Nota Menor");
    });

    it("renderiza enlaces con href seguro y neutraliza protocolos javascript: y vbscript:", () => {
      const tree: NormalizedDocumentTree = {
        version: 1,
        sourceType: "canonical-ast",
        metadata: {
          wordCount: 5,
          readingTimeMinutes: 1,
          hasImages: false,
          hasGalleries: false,
          hasColumns: false,
          hasTables: false,
        },
        diagnostics: [],
        nodes: [
          {
            type: "paragraph",
            id: "p-links",
            attrs: {},
            content: [
              {
                type: "text",
                text: "Enlace Seguro",
                marks: [
                  {
                    type: "link",
                    attrs: {
                      href: "https://can.org",
                      target: "_blank",
                    },
                  },
                ],
              },
              {
                type: "text",
                text: "Enlace Malicioso",
                marks: [
                  {
                    type: "link",
                    attrs: {
                      href: "javascript:alert(1)",
                    },
                  },
                ],
              },
            ],
          },
        ],
      };

      const { container } = render(<DocumentRenderer tree={tree} />);
      const links = container.querySelectorAll("a");
      expect(links).toHaveLength(1);

      expect(links[0]).toHaveAttribute("href", "https://can.org");
      expect(links[0]).toHaveAttribute("target", "_blank");
      expect(links[0]).toHaveAttribute("rel", "noopener noreferrer");

      // El enlace con javascript: debe ser neutralizado sin generar <a href="javascript:...">
      expect(screen.getByText("Enlace Malicioso")).toBeInTheDocument();
      expect(container.innerHTML).not.toContain("javascript:");
    });
  });

  describe("2. Renderizado de Elementos Estructurales, Imágenes, Tablas y Nodos Desconocidos", () => {
    it("renderiza imágenes individuales con layouts float y bloquea URLs maliciosas en src", () => {
      const tree: NormalizedDocumentTree = {
        version: 1,
        sourceType: "canonical-ast",
        metadata: {
          wordCount: 0,
          readingTimeMinutes: 1,
          hasImages: true,
          hasGalleries: false,
          hasColumns: false,
          hasTables: false,
        },
        diagnostics: [],
        nodes: [
          {
            type: "image",
            id: "img-1",
            attrs: {
              src: "https://example.com/foto.jpg",
              alt: "Foto del partido",
              caption: "Equipo celebrando el triunfo",
              layout: "float-left",
              assetId: "asset-123",
            },
          },
          {
            type: "image",
            id: "img-evil",
            attrs: {
              src: "javascript:alert(1)",
              alt: "Maliciosa",
              layout: "block-center",
            },
          },
        ],
      };

      const { container } = render(<DocumentRenderer tree={tree} />);
      const figures = container.querySelectorAll("figure");
      expect(figures).toHaveLength(2);
      expect(figures[0].className).toContain("doc-image--float-left");
      expect(figures[0]).toHaveAttribute("data-asset-id", "asset-123");

      const imgs = container.querySelectorAll("img");
      expect(imgs).toHaveLength(1);
      expect(imgs[0]).toHaveAttribute("src", "https://example.com/foto.jpg");
      expect(imgs[0]).toHaveAttribute("alt", "Foto del partido");
      expect(container.querySelector("figcaption")).toHaveTextContent("Equipo celebrando el triunfo");

      // La segunda imagen maliciosa no debe inyectar javascript: en el DOM
      expect(container.innerHTML).not.toContain("javascript:");
      expect(screen.getByText("Imagen no disponible")).toBeInTheDocument();
    });

    it("renderiza citas editoriales (quote) con comillas decorativas, saltos de línea y autor", () => {
      const tree: NormalizedDocumentTree = {
        version: 1,
        sourceType: "canonical-ast",
        metadata: {
          wordCount: 8,
          readingTimeMinutes: 1,
          hasImages: false,
          hasGalleries: false,
          hasColumns: false,
          hasTables: false,
        },
        diagnostics: [],
        nodes: [
          {
            type: "quote",
            id: "quote-1",
            attrs: { author: "Capitán del Club" },
            quoteText: "Dejamos todo en la cancha.\n\nPor la camiseta.",
            content: [],
          },
        ],
      };

      const { container } = render(<DocumentRenderer tree={tree} />);
      const blockquote = container.querySelector("blockquote");
      expect(blockquote).toBeInTheDocument();
      expect(blockquote).toHaveTextContent("Dejamos todo en la cancha.");
      expect(container.querySelector(".whitespace-pre-line")).toBeInTheDocument();
      expect(container.querySelector("footer")).toHaveTextContent("— Capitán del Club");
    });

    it("renderiza divisores horizontales (<hr />) y listas ordenadas/desordenadas", () => {
      const tree: NormalizedDocumentTree = {
        version: 1,
        sourceType: "canonical-ast",
        metadata: {
          wordCount: 4,
          readingTimeMinutes: 1,
          hasImages: false,
          hasGalleries: false,
          hasColumns: false,
          hasTables: false,
        },
        diagnostics: [],
        nodes: [
          { type: "divider", id: "div-1" },
          {
            type: "list",
            id: "ol-1",
            attrs: { listType: "ordered", start: 2 },
            items: [
              {
                type: "listItem",
                id: "li-1",
                content: [
                  {
                    type: "paragraph",
                    id: "p-li-1",
                    attrs: {},
                    content: [{ type: "text", text: "Ítem ordenado" }],
                  },
                ],
              },
            ],
          },
        ],
      };

      const { container } = render(<DocumentRenderer tree={tree} />);
      expect(container.querySelector("hr")).toBeInTheDocument();
      const ol = container.querySelector("ol");
      expect(ol).toHaveAttribute("start", "2");
      expect(container.querySelector("li")).toHaveTextContent("Ítem ordenado");
    });

    it("renderiza tablas históricas semánticas con thead, tbody, th y td", () => {
      const tree: NormalizedDocumentTree = {
        version: 1,
        sourceType: "legacy-html",
        metadata: {
          wordCount: 4,
          readingTimeMinutes: 1,
          hasImages: false,
          hasGalleries: false,
          hasColumns: false,
          hasTables: true,
        },
        diagnostics: [],
        nodes: [
          {
            type: "table",
            id: "tbl-1",
            rows: [
              {
                type: "tableRow",
                id: "r-0",
                cells: [
                  {
                    type: "tableCell",
                    id: "c-0-0",
                    attrs: { isHeader: true, colspan: 2 },
                    content: [
                      {
                        type: "paragraph",
                        id: "p-h",
                        attrs: {},
                        content: [{ type: "text", text: "Tabla de Posiciones" }],
                      },
                    ],
                  },
                ],
              },
              {
                type: "tableRow",
                id: "r-1",
                cells: [
                  {
                    type: "tableCell",
                    id: "c-1-0",
                    attrs: { isHeader: false },
                    content: [
                      {
                        type: "paragraph",
                        id: "p-c1",
                        attrs: {},
                        content: [{ type: "text", text: "CAN" }],
                      },
                    ],
                  },
                  {
                    type: "tableCell",
                    id: "c-1-1",
                    attrs: { isHeader: false, align: "right" },
                    content: [
                      {
                        type: "paragraph",
                        id: "p-c2",
                        attrs: {},
                        content: [{ type: "text", text: "32 pts" }],
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      };

      const { container } = render(<DocumentRenderer tree={tree} />);
      expect(container.querySelector("table")).toBeInTheDocument();
      expect(container.querySelector("thead th")).toHaveAttribute("colspan", "2");
      expect(container.querySelector("thead th")).toHaveTextContent("Tabla de Posiciones");
      expect(container.querySelectorAll("tbody td")).toHaveLength(2);
      expect(container.querySelectorAll("tbody td")[1]).toHaveStyle("text-align: right");
    });

    it("renderiza nodos desconocidos (unsupported) mediante fallback seguro sin ejecutar HTML", () => {
      const tree: NormalizedDocumentTree = {
        version: 1,
        sourceType: "puck-v1",
        metadata: {
          wordCount: 3,
          readingTimeMinutes: 1,
          hasImages: false,
          hasGalleries: false,
          hasColumns: false,
          hasTables: false,
        },
        diagnostics: [],
        nodes: [
          {
            type: "unsupported",
            id: "unk-1",
            attrs: {
              originalType: "LegacyWidget",
              reason: "Tipo de bloque no soportado",
              recoverableText: '<script>alert(1)</script> Texto recuperado',
            },
          },
        ],
      };

      const { container } = render(<DocumentRenderer tree={tree} />);
      expect(container.querySelector("script")).toBeNull();
      expect(container.querySelector('[data-unsupported-type="LegacyWidget"]')).toBeInTheDocument();
      expect(container.textContent).toContain("Texto recuperado");
    });
  });

  describe("3. Renderizado de Columnas Editoriales y Galerías (2, 3, 4 columnas, Mosaic, Strip)", () => {
    it("renderiza composiciones de 2 y 3 columnas respetando ratios y gaps", () => {
      const tree: NormalizedDocumentTree = {
        version: 1,
        sourceType: "canonical-ast",
        metadata: {
          wordCount: 6,
          readingTimeMinutes: 1,
          hasImages: false,
          hasGalleries: false,
          hasColumns: true,
          hasTables: false,
        },
        diagnostics: [],
        nodes: [
          {
            type: "columns",
            id: "cols-1",
            attrs: {
              columnsCount: 2,
              ratio: "60-40",
              gap: "wide",
            },
            columns: [
              {
                type: "column",
                id: "col-1",
                content: [
                  {
                    type: "paragraph",
                    id: "p-c1",
                    attrs: {},
                    content: [{ type: "text", text: "Columna Principal" }],
                  },
                ],
              },
              {
                type: "column",
                id: "col-2",
                content: [
                  {
                    type: "paragraph",
                    id: "p-c2",
                    attrs: {},
                    content: [{ type: "text", text: "Columna Lateral" }],
                  },
                ],
              },
            ],
          },
        ],
      };

      const { container } = render(<DocumentRenderer tree={tree} />);
      const grid = container.querySelector(".editorial-grid");
      expect(grid).toBeInTheDocument();
      expect(grid?.className).toContain("editorial-grid--2cols");
      expect(grid?.className).toContain("editorial-grid--60-40");
      expect(grid?.className).toContain("editorial-grid--gap-wide");
      expect(container.querySelectorAll(".editorial-column")).toHaveLength(2);
    });

    it("renderiza galerías editoriales Grid 4 columnas, Mosaic y Strip reutilizando gallery-layout.ts", () => {
      const makeGallery = (
        id: string,
        layout: "grid" | "mosaic" | "strip",
        columnsCount: 2 | 3 | 4,
      ) => ({
        type: "gallery" as const,
        id,
        attrs: {
          layout,
          columnsCount,
          gap: "medium" as const,
          totalImagesCount: 4,
          images: [
            { id: `${id}-1`, src: "https://example.com/1.jpg", alt: "Foto 1", caption: "Epígrafe 1" },
            { id: `${id}-2`, src: "https://example.com/2.jpg", alt: "Foto 2" },
            { id: `${id}-3`, src: "https://example.com/3.jpg", alt: "Foto 3" },
            { id: `${id}-4`, src: "https://example.com/4.jpg", alt: "Foto 4" },
          ],
        },
      });

      const tree: NormalizedDocumentTree = {
        version: 1,
        sourceType: "canonical-ast",
        metadata: {
          wordCount: 0,
          readingTimeMinutes: 1,
          hasImages: true,
          hasGalleries: true,
          hasColumns: false,
          hasTables: false,
        },
        diagnostics: [],
        nodes: [
          makeGallery("gal-grid4", "grid", 4),
          makeGallery("gal-mosaic", "mosaic", 2),
          makeGallery("gal-strip", "strip", 2),
        ],
      };

      const { container } = render(<DocumentRenderer tree={tree} />);
      const grid4 = container.querySelector("#gal-grid4");
      expect(grid4).toHaveAttribute("data-layout", "grid");
      expect(grid4).toHaveAttribute("data-columns", "4");
      expect(grid4?.querySelector(".editorial-gallery__items")?.className).toContain("lg:grid-cols-4");

      const mosaic = container.querySelector("#gal-mosaic");
      expect(mosaic).toHaveAttribute("data-layout", "mosaic");
      expect(mosaic?.querySelector(".editorial-gallery__items")?.className).toContain("sm:grid-cols-6");

      const strip = container.querySelector("#gal-strip");
      expect(strip).toHaveAttribute("data-layout", "strip");
      expect(strip?.querySelector(".editorial-gallery__items")?.className).toContain("overflow-x-auto");
    });
  });

  describe("4. Resolución Polimórfica, Seguridad Legacy HTML y Consistencia SSR / CSR", () => {
    it("resuelve automáticamente DocumentJSON al pasarlo por prop 'source'", () => {
      const docJson: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        doc: {
          type: "doc",
          content: [
            {
              type: "heading",
              attrs: { level: 2 },
              content: [{ type: "text", text: "Título desde DocumentJSON" }],
            },
            {
              type: "paragraph",
              content: [{ type: "text", text: "Párrafo resuelto por normalizador." }],
            },
          ],
        },
      };

      render(<DocumentRenderer source={docJson} />);
      expect(screen.getByText("Título desde DocumentJSON")).toBeInTheDocument();
      expect(screen.getByText("Párrafo resuelto por normalizador.")).toBeInTheDocument();
    });

    it("resuelve HTML legado neutralizando payloads XSS al pasarlo por prop 'source'", () => {
      const legacyHtml =
        '<h3>Noticia Antigua</h3><script>alert("xss")</script><p>Contenido histórico seguro con <a href="javascript:alert(1)">link malo</a> y <img src="https://example.com/ok.jpg" onerror="alert(2)" alt="ok" /></p>';
      const { container } = render(<DocumentRenderer source={legacyHtml} />);
      expect(screen.getByText("Noticia Antigua")).toBeInTheDocument();
      expect(container.querySelector("script")).toBeNull();
      expect(container.innerHTML).not.toContain("onerror");
      expect(container.innerHTML).not.toContain("javascript:");
      expect(container.querySelector("img")).toHaveAttribute("src", "https://example.com/ok.jpg");
    });

    it("produce salida idéntica y libre de discrepancias entre SSR (renderToString) y CSR", () => {
      const docJson: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        doc: {
          type: "doc",
          content: [
            {
              type: "heading",
              attrs: { level: 2 },
              content: [{ type: "text", text: "Consistencia SSR" }],
            },
            {
              type: "paragraph",
              content: [
                { type: "text", text: "Texto " },
                { type: "text", text: "enfatizado", marks: [{ type: "bold" }] },
              ],
            },
          ],
        },
      };

      const ssrStatic = renderToStaticMarkup(<DocumentRenderer source={docJson} />);
      const ssrString = renderToString(<DocumentRenderer source={docJson} />);
      const { container } = render(<DocumentRenderer source={docJson} />);

      expect(ssrStatic).toContain("Consistencia SSR");
      expect(ssrStatic).toContain("<strong>enfatizado</strong>");
      expect(ssrString).toContain('data-source-type="canonical-ast"');
      expect(container.innerHTML).toBe(ssrStatic);
    });

    it("no renderiza nada cuando el contenido o árbol es nulo o vacío", () => {
      const { container: c1 } = render(<DocumentRenderer source={null} />);
      expect(c1).toBeEmptyDOMElement();

      const { container: c2 } = render(<DocumentRenderer source="" />);
      expect(c2).toBeEmptyDOMElement();
    });
  });
});
