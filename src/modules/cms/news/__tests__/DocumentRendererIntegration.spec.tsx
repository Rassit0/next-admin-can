/**
 * @jest-environment jsdom
 */

import React from "react";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";

// Mock @heroui/react para resolver importaciones ESM en ts-jest
jest.mock(
  "@heroui/react",
  () => ({
    Button: ({
      children,
      onPress,
      onClick,
      isIconOnly: _isIconOnly,
      variant: _variant,
      size: _size,
      ...props
    }: {
      children?: React.ReactNode;
      onPress?: () => void;
      onClick?: () => void;
      isIconOnly?: boolean;
      variant?: string;
      size?: string;
      [key: string]: unknown;
    }) => {
      void _isIconOnly;
      void _variant;
      void _size;
      return React.createElement(
        "button",
        { type: "button", onClick: onPress || onClick, ...props },
        children,
      );
    },
  }),
  { virtual: true },
);

// Mock @puckeditor/core para aislar el renderizado de DocumentRenderer
jest.mock("@puckeditor/core", () => ({
  Render: () => React.createElement("div", { "data-testid": "puck-fallback-render" }),
}));

jest.mock("next/font/google", () => ({
  Geist: () => ({ variable: "--font-geist-sans", className: "mock-geist" }),
  Geist_Mono: () => ({ variable: "--font-geist-mono", className: "mock-geist-mono" }),
  Oswald: () => ({ variable: "--font-oswald", className: "mock-oswald" }),
}));

import { NewsDetail } from "@/app/(web)/present/[slug]/news-detail";
import { NewsPreview } from "@/modules/cms/news/components/puck/NewsPreview";
import {
  RichTextBlock,
  HeadingBlock,
  QuoteBlock,
  TextImageBlock,
  ImageTextBlock,
} from "@/modules/cms/news/components/puck/shared-blocks";
import { documentEditorToNewsPayload } from "@/modules/cms/news/adapters/document-news-adapter";
import {
  normalizeDocumentSource,
  DocumentRenderer,
  type DocumentJSON,
} from "@/ui/components/document-editor";
import type { PublicNewsDetail } from "@/modules/portal/news/actions/news.action";

describe("Fase 4.4.2 — Integración CMS Noticias, Seguridad XSS y DocumentRenderer", () => {
  const baseArticle: PublicNewsDetail = {
    id: "news-int-1",
    slug: "integracion-document-renderer",
    title: "Integración de DocumentRenderer Unificado",
    excerpt: "Resumen editorial de prueba.",
    imageUrl: "https://example.com/hero.jpg",
    category: "Institucional",
    categoryId: "cat-1",
    publishedAt: "2026-11-30T15:00:00.000Z",
    content: "",
    tags: ["CAN", "Editorial"],
    authorName: "Prensa CAN",
    contentSchemaVersion: 1,
    structuredContent: null,
  };

  describe("1. Integración en NewsDetail y NewsPreview con Contenido Estructurado Puck v1", () => {
    const structuredArticle: PublicNewsDetail = {
      ...baseArticle,
      contentSchemaVersion: 1,
      structuredContent: {
        root: {},
        content: [
          {
            type: "Heading",
            props: { id: "h-1", text: "Sección Principal", level: "h2" },
          },
          {
            type: "RichText",
            props: {
              id: "rt-1",
              text: '<p>Texto enriquecido con <strong>negrita</strong> y <a href="https://can.org" target="_blank">enlace oficial</a>.</p>',
            },
          },
          {
            type: "Gallery",
            props: {
              id: "gal-grid-4",
              layout: "grid",
              columns: 4,
              gap: "medium",
              images: [
                { id: "i1", url: "https://example.com/1.jpg", alt: "Img 1", caption: "Pie 1" },
                { id: "i2", url: "https://example.com/2.jpg", alt: "Img 2" },
                { id: "i3", url: "https://example.com/3.jpg", alt: "Img 3" },
                { id: "i4", url: "https://example.com/4.jpg", alt: "Img 4" },
              ],
            },
          },
          {
            type: "TextImage",
            props: {
              id: "ti-1",
              text: "<p>Texto lateral en columna.</p>",
              url: "https://example.com/side.jpg",
              alt: "Imagen lateral",
              layout: "60-40",
            },
          },
          {
            type: "Quote",
            props: {
              id: "q-1",
              quote: "Un paso clave hacia la unificación editorial.",
              author: "Dirección de Sistemas",
            },
          },
          {
            type: "Divider",
            props: { id: "d-1" },
          },
        ],
      },
    };

    it("NewsDetail renderiza contenido estructurado mediante DocumentRenderer sin depender del runtime de Puck", () => {
      const { container } = render(<NewsDetail article={structuredArticle} />);

      // No debe haber utilizado el fallback de Puck <Render>
      expect(screen.queryByTestId("puck-fallback-render")).toBeNull();
      // Debe haber renderizado mediante DocumentRenderer
      expect(container.querySelector(".document-renderer")).toBeInTheDocument();
      expect(screen.getByText("Sección Principal")).toBeInTheDocument();
      expect(screen.getByText("negrita")).toBeInTheDocument();
      expect(screen.getByText("Pie 1")).toBeInTheDocument();
      expect(screen.getByText("Texto lateral en columna.")).toBeInTheDocument();
      expect(screen.getByText(/Un paso clave hacia la unificación editorial/)).toBeInTheDocument();

      // Verificar preservación de galería de 4 columnas
      const gallery = container.querySelector('[data-node="editorialGallery"]');
      expect(gallery).toHaveAttribute("data-columns", "4");
      expect(gallery?.querySelector(".editorial-gallery__items")?.className).toContain("lg:grid-cols-4");

      // Verificar preservación de composición de columnas 60-40
      const cols = container.querySelector('[data-node="editorialColumns"]');
      expect(cols).toHaveAttribute("data-ratio", "60-40");
    });

    it("NewsPreview renderiza el mismo árbol documental unificado que NewsDetail", () => {
      const onClose = jest.fn();
      const { container } = render(
        <NewsPreview article={structuredArticle} isDirty={false} onClose={onClose} />,
      );

      expect(screen.queryByTestId("puck-fallback-render")).toBeNull();
      expect(container.querySelector(".document-renderer")).toBeInTheDocument();
      expect(screen.getByText("Sección Principal")).toBeInTheDocument();
      expect(screen.getByText("Pie 1")).toBeInTheDocument();
    });
  });

  describe("2. Protección XSS en Noticias Históricas (HTML Legado)", () => {
    it("NewsDetail neutraliza todos los payloads XSS en HTML legado preservando contenido editorial legítimo", () => {
      const legacyAttackArticle: PublicNewsDetail = {
        ...baseArticle,
        contentSchemaVersion: 0,
        structuredContent: null,
        content: `
          <h2>Crónica Histórica 2024</h2>
          <script>window.__xssExecuted = true; alert("XSS")</script>
          <p>El equipo venció en la final con <strong onclick="alert(1)">determinación</strong>.</p>
          <img src="https://example.com/final.jpg" alt="Final 2024" onerror="alert(2)" />
          <svg onload="alert(3)"><circle r="10"/></svg>
          <iframe src="https://evil.example/steal"></iframe>
          <a href="javascript:alert(4)">Enlace peligroso</a>
          <a href="https://can.org/historia" target="_blank">Archivo oficial</a>
          <table>
            <thead><tr><th>Equipo</th><th>Puntos</th></tr></thead>
            <tbody><tr><td>CAN</td><td>45</td></tr></tbody>
          </table>
        `,
      };

      const { container } = render(<NewsDetail article={legacyAttackArticle} />);

      // Contenido legítimo conservado
      expect(screen.getByText("Crónica Histórica 2024")).toBeInTheDocument();
      expect(screen.getByText("determinación")).toBeInTheDocument();
      expect(container.querySelector('img[src="https://example.com/final.jpg"]')).toBeInTheDocument();
      expect(screen.getByText("Archivo oficial")).toHaveAttribute("rel", "noopener noreferrer");
      expect(container.querySelector("table")).toBeInTheDocument();
      expect(screen.getByText("45")).toBeInTheDocument();

      // Vectores XSS 100% eliminados del DOM del documento
      const rendererRoot = container.querySelector(".document-renderer");
      expect(rendererRoot).toBeInTheDocument();
      expect(rendererRoot?.querySelector("script")).toBeNull();
      expect(rendererRoot?.querySelector("iframe")).toBeNull();
      expect(rendererRoot?.querySelector("svg")).toBeNull();
      expect(container.querySelector("script")).toBeNull();
      expect(container.querySelector("iframe")).toBeNull();
      expect(rendererRoot?.innerHTML.toLowerCase()).not.toContain("onerror");
      expect(rendererRoot?.innerHTML.toLowerCase()).not.toContain("onclick");
      expect(rendererRoot?.innerHTML.toLowerCase()).not.toContain("onload");
      expect(rendererRoot?.innerHTML.toLowerCase()).not.toContain("javascript:");
    });
  });

  describe("3. Protección XSS en Bloques Puck de Compatibilidad Temporal (shared-blocks.tsx)", () => {
    it("sanitiza payloads XSS en RichTextBlock, TextImageBlock, ImageTextBlock, HeadingBlock y QuoteBlock", () => {
      const xssHtml =
        '<p>Seguro</p><script>alert(1)</script><img src="https://example.com/a.jpg" onerror="alert(2)" /><a href="javascript:alert(3)">x</a>';

      const { container } = render(
        <div>
          <RichTextBlock text={xssHtml} />
          <TextImageBlock text={xssHtml} url="https://example.com/b.jpg" layout="50-50" />
          <ImageTextBlock text={xssHtml} url="https://example.com/c.jpg" layout="60-40" />
          <HeadingBlock text='Título <script>alert(4)</script><img src=x onerror=alert(5)>' level="h2" />
          <QuoteBlock quote='Cita <svg onload="alert(6)"></svg><strong>válida</strong>' author="Autor" />
        </div>,
      );

      expect(container.querySelector("script")).toBeNull();
      expect(container.querySelector("svg")).toBeNull();
      expect(container.innerHTML.toLowerCase()).not.toContain("onerror");
      expect(container.innerHTML.toLowerCase()).not.toContain("onload");
      expect(container.innerHTML.toLowerCase()).not.toContain("javascript:");
      expect(screen.getAllByText("Seguro")).toHaveLength(3);
      expect(screen.getByText("válida")).toBeInTheDocument();
    });
  });

  describe("4. Roundtrip Completo: DocumentJSON → document-news-adapter → normalizeDocumentSource → DocumentRenderer", () => {
    it("preserva columnas editoriales y galerías Grid/Mosaic/Strip sin pérdida de atributos ni orden", () => {
      const docJson: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        doc: {
          type: "doc",
          content: [
            {
              type: "editorialColumns",
              attrs: { columns: 3, ratio: "33-33-33", gap: "compact" },
              content: [
                {
                  type: "editorialColumn",
                  content: [{ type: "paragraph", content: [{ type: "text", text: "Columna A" }] }],
                },
                {
                  type: "editorialColumn",
                  content: [{ type: "paragraph", content: [{ type: "text", text: "Columna B" }] }],
                },
                {
                  type: "editorialColumn",
                  content: [{ type: "paragraph", content: [{ type: "text", text: "Columna C" }] }],
                },
              ],
            },
            {
              type: "editorialGallery",
              attrs: {
                layout: "grid",
                columns: 4,
                gap: "wide",
                images: [
                  { id: "g1", assetId: "asset-1", src: "https://example.com/1.jpg", alt: "Uno", caption: "Cap 1" },
                  { id: "g2", assetId: "asset-2", src: "https://example.com/2.jpg", alt: "Dos", caption: "Cap 2" },
                  { id: "g3", assetId: "asset-3", src: "https://example.com/3.jpg", alt: "Tres", caption: "Cap 3" },
                  { id: "g4", assetId: "asset-4", src: "https://example.com/4.jpg", alt: "Cuatro", caption: "Cap 4" },
                ],
              },
            },
          ],
        },
      };

      // Simular persistencia backend (solo se conserva structuredContent.content, sin root.props.documentJSON)
      const adapted = documentEditorToNewsPayload({ json: docJson, html: "" });
      const persistedWithoutRootAst = {
        root: {},
        content: adapted.structuredContent.content,
      };

      const tree = normalizeDocumentSource(persistedWithoutRootAst);
      const { container } = render(<DocumentRenderer tree={tree} />);

      expect(screen.getByText("Columna A")).toBeInTheDocument();
      expect(screen.getByText("Columna B")).toBeInTheDocument();
      expect(screen.getByText("Columna C")).toBeInTheDocument();

      const colsEl = container.querySelector('[data-node="editorialColumns"]');
      expect(colsEl).toHaveAttribute("data-columns", "3");
      expect(colsEl).toHaveAttribute("data-ratio", "33-33-33");
      expect(colsEl).toHaveAttribute("data-gap", "compact");

      const galEl = container.querySelector('[data-node="editorialGallery"]');
      expect(galEl).toHaveAttribute("data-layout", "grid");
      expect(galEl).toHaveAttribute("data-columns", "4");
      expect(galEl).toHaveAttribute("data-gap", "wide");
      expect(container.querySelectorAll(".editorial-gallery__item")).toHaveLength(4);
      expect(screen.getByText("Cap 4")).toBeInTheDocument();
    });
  });
});
