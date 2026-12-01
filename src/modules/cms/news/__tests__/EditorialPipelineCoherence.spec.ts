/**
 * @jest-environment jsdom
 */
/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars */
import React from "react";
import { render } from "@testing-library/react";
import "@testing-library/jest-dom";

jest.mock("next/font/google", () => ({
  Geist: () => ({ variable: "--font-geist-sans" }),
  Geist_Mono: () => ({ variable: "--font-geist-mono" }),
  Oswald: () => ({ variable: "--font-oswald" }),
}));

import {
  documentEditorToNewsPayload,
  newsToDocumentEditorContent,
} from "../adapters/document-news-adapter";
import { serverConfig } from "../components/puck/config.server";
import type { DocumentJSON } from "@/ui/components/document-editor/types/document-schema";

describe("EditorialPipelineCoherence — Coherencia de Extremo a Extremo", () => {
  it("verifica el flujo completo: DocumentJSON -> Adaptador -> Bloques Puck -> Renderizado ServerConfig", () => {
    const canonicalDoc: DocumentJSON = {
      schemaVersion: 1,
      schemaType: "gestion360/document",
      createdAt: "2026-05-10T12:00:00.000Z",
      updatedAt: "2026-05-10T12:00:00.000Z",
      doc: {
        type: "doc",
        content: [
          // 1. Encabezado
          {
            type: "heading",
            attrs: { level: 2 },
            content: [{ type: "text", text: "Gran Victoria en el Clásico" }],
          },
          // 2. Párrafo con formato completo: márgenes, sangrías, interlineado y marcas
          {
            type: "paragraph",
            attrs: {
              textAlign: "justify",
              lineHeight: "1.75",
              marginTop: "16px",
              marginBottom: "20px",
              indentLeft: 2,
              firstLineIndent: "24px",
            },
            content: [
              { type: "text", text: "El equipo " },
              { type: "text", text: "Verdolaga", marks: [{ type: "bold" }] },
              { type: "text", text: " demostró " },
              { type: "text", text: "gran carácter", marks: [{ type: "italic" }] },
              { type: "text", text: " en el campo de juego. Ver " },
              {
                type: "text",
                text: "estadísticas",
                marks: [{ type: "link", attrs: { href: "https://gestion360.com/stats" } }],
              },
              { type: "text", text: "." },
            ],
          },
          // 3. Cita multipárrafo
          {
            type: "blockquote",
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: "Jugamos con el corazón en cada jugada." }],
              },
              {
                type: "paragraph",
                content: [{ type: "text", text: "La hinchada fue el jugador número doce." }],
              },
            ],
          },
          // 4. Imagen persistida
          {
            type: "documentImage",
            attrs: {
              src: "https://storage.gestion360.com/news/festejo.webp",
              assetId: "asset-festejo-01",
              alt: "Festejo del equipo",
              caption: "Minuto 90: Celebración del triunfo",
              layout: "block-center",
              width: "80%",
            },
          },
          // 5. Separador
          {
            type: "horizontalRule",
          },
        ],
      },
    };

    // 1. Transformación a payload de noticias
    const payload = documentEditorToNewsPayload({
      json: canonicalDoc,
      html: "<p>fallback</p>",
    });

    expect(payload.contentSchemaVersion).toBe(1);
    expect(payload.assetIds).toEqual(["asset-festejo-01"]);
    expect(payload.structuredContent.content.length).toBe(5);

    // 2. Renderizado de cada componente a través de serverConfig (utilizado por el portal y vista previa)
    const blocks = payload.structuredContent.content;

    // A. Heading
    const headingBlock = blocks[0];
    expect(headingBlock.type).toBe("Heading");
    const { container: headingContainer } = render(
      serverConfig.components.Heading.render(headingBlock.props as any),
    );
    const h2 = headingContainer.querySelector("h2");
    expect(h2).toBeInTheDocument();
    expect(h2).toHaveTextContent("Gran Victoria en el Clásico");

    // B. RichText (Párrafo con estilos inline)
    const richTextBlock = blocks[1];
    expect(richTextBlock.type).toBe("RichText");
    const { container: richTextContainer } = render(
      serverConfig.components.RichText.render(richTextBlock.props as any),
    );
    const p = richTextContainer.querySelector("p");
    expect(p).toBeInTheDocument();
    // Verificar que los estilos calculados y declarados están presentes en el DOM renderizado
    expect(p?.getAttribute("style")).toContain("text-align: justify");
    expect(p?.getAttribute("style")).toContain("line-height: 1.75");
    expect(p?.getAttribute("style")).toContain("margin-top: 16px");
    expect(p?.getAttribute("style")).toContain("margin-bottom: 20px");
    expect(p?.getAttribute("style")).toContain("margin-left: 48px");
    expect(p?.getAttribute("style")).toContain("text-indent: 24px");
    // Verificar marcas
    expect(p?.querySelector("strong")).toHaveTextContent("Verdolaga");
    expect(p?.querySelector("em")).toHaveTextContent("gran carácter");
    expect(p?.querySelector("a")).toHaveAttribute("href", "https://gestion360.com/stats");

    // C. Quote (Cita multipárrafo con whitespace-pre-line)
    const quoteBlock = blocks[2];
    expect(quoteBlock.type).toBe("Quote");
    expect(quoteBlock.props?.quote).toBe(
      "Jugamos con el corazón en cada jugada.\n\nLa hinchada fue el jugador número doce.",
    );
    const { container: quoteContainer } = render(
      serverConfig.components.Quote.render(quoteBlock.props as any),
    );
    const quoteSpan = quoteContainer.querySelector(".whitespace-pre-line");
    expect(quoteSpan).toBeInTheDocument();
    expect(quoteSpan?.textContent).toBe(
      "Jugamos con el corazón en cada jugada.\n\nLa hinchada fue el jugador número doce.",
    );

    // D. Image
    const imageBlock = blocks[3];
    expect(imageBlock.type).toBe("Image");
    const { container: imageContainer } = render(
      serverConfig.components.Image.render(imageBlock.props as any),
    );
    const img = imageContainer.querySelector("img");
    expect(img).toBeInTheDocument();
    expect(img).toHaveAttribute("src", "https://storage.gestion360.com/news/festejo.webp");
    expect(img).toHaveAttribute("alt", "Festejo del equipo");
    expect(imageContainer).toHaveTextContent("Minuto 90: Celebración del triunfo");

    // E. Divider
    const dividerBlock = blocks[4];
    expect(dividerBlock.type).toBe("Divider");
    const { container: dividerContainer } = render(
      serverConfig.components.Divider.render({} as any),
    );
    expect(dividerContainer.querySelector("hr")).toBeInTheDocument();

    // 3. Re-hidratación hacia DocumentEditor
    const restored = newsToDocumentEditorContent({
      structuredContent: payload.structuredContent,
    });
    expect(restored.isStructured).toBe(true);
    // Debe restaurar directamente el AST canónico
    expect(restored.initialContent).toEqual(canonicalDoc);
  });

  describe("Fase 4.1 — Preservación de Layouts de Imagen y Wrapping en Todo el Pipeline", () => {
    it("preserva layout 'float-left' desde DocumentEditor hasta el renderizado de Puck y re-hidratación", () => {
      const docWithFloatLeft: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        createdAt: "2026-05-10T12:00:00.000Z",
        updatedAt: "2026-05-10T12:00:00.000Z",
        doc: {
          type: "doc",
          content: [
            {
              type: "documentImage",
              attrs: {
                assetId: "ast-fl-1",
                src: "https://storage.gestion360.com/fl.webp",
                alt: "Foto flotante izquierda",
                caption: "Capitán en acción",
                layout: "float-left",
                width: 320,
              },
            },
            {
              type: "paragraph",
              content: [{ type: "text", text: "Texto que envuelve la imagen por la derecha." }],
            },
          ],
        },
      };

      const payload = documentEditorToNewsPayload({
        json: docWithFloatLeft,
        html: "",
      });

      const imgBlock = payload.structuredContent.content.find((b) => b.type === "Image");
      expect(imgBlock).toBeDefined();
      expect(imgBlock?.props?.alignment).toBe("flex-start");
      expect(imgBlock?.props?.layout).toBe("float-left");

      // Renderizado a través de serverConfig (Puck / Portal)
      const { container } = render(serverConfig.components.Image.render(imgBlock?.props as any));
      const figure = container.querySelector("figure");
      expect(figure).toBeInTheDocument();
      expect(figure).toHaveClass("doc-image--float-left");
      expect(figure).toHaveClass("float-left");
      expect(figure).toHaveAttribute("data-layout", "float-left");
      expect(figure?.querySelector("figcaption")).toHaveTextContent("Capitán en acción");

      // Re-hidratación de fallback (simulando que el backend limpió root.props)
      const fallbackRestored = newsToDocumentEditorContent({
        structuredContent: {
          root: {},
          content: payload.structuredContent.content,
        },
      });
      expect(fallbackRestored.isStructured).toBe(true);
      const html = fallbackRestored.initialContent as string;
      expect(html).toContain('doc-image--float-left');
      expect(html).toContain('data-layout="float-left"');
    });

    it("preserva layout 'float-right' desde DocumentEditor hasta el renderizado de Puck y re-hidratación", () => {
      const docWithFloatRight: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        createdAt: "2026-05-10T12:00:00.000Z",
        updatedAt: "2026-05-10T12:00:00.000Z",
        doc: {
          type: "doc",
          content: [
            {
              type: "documentImage",
              attrs: {
                assetId: "ast-fr-1",
                src: "https://storage.gestion360.com/fr.webp",
                alt: "Foto flotante derecha",
                caption: "Jugada final",
                layout: "float-right",
                width: 300,
              },
            },
          ],
        },
      };

      const payload = documentEditorToNewsPayload({
        json: docWithFloatRight,
        html: "",
      });

      const imgBlock = payload.structuredContent.content.find((b) => b.type === "Image");
      expect(imgBlock?.props?.alignment).toBe("flex-end");
      expect(imgBlock?.props?.layout).toBe("float-right");

      const { container } = render(serverConfig.components.Image.render(imgBlock?.props as any));
      const figure = container.querySelector("figure");
      expect(figure).toBeInTheDocument();
      expect(figure).toHaveClass("doc-image--float-right");
      expect(figure).toHaveClass("float-right");
      expect(figure).toHaveAttribute("data-layout", "float-right");
    });

    it("preserva layout 'full-width' con separación vertical adecuada y limpieza de floats", () => {
      const docWithFullWidth: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        createdAt: "2026-05-10T12:00:00.000Z",
        updatedAt: "2026-05-10T12:00:00.000Z",
        doc: {
          type: "doc",
          content: [
            {
              type: "documentImage",
              attrs: {
                assetId: "ast-fw-1",
                src: "https://storage.gestion360.com/fw.webp",
                alt: "Foto panorámica",
                layout: "full-width",
              },
            },
          ],
        },
      };

      const payload = documentEditorToNewsPayload({
        json: docWithFullWidth,
        html: "",
      });

      const imgBlock = payload.structuredContent.content.find((b) => b.type === "Image");
      expect(imgBlock?.props?.layout).toBe("full-width");

      const { container } = render(serverConfig.components.Image.render(imgBlock?.props as any));
      const figure = container.querySelector("figure");
      expect(figure).toBeInTheDocument();
      expect(figure).toHaveClass("doc-image--full-width");
      expect(figure).toHaveAttribute("data-layout", "full-width");
    });
  });
});
