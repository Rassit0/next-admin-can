/**
 * @jest-environment jsdom
 */
import React from "react";
import { render } from "@testing-library/react";
import "@testing-library/jest-dom";
import { QuoteBlock } from "../components/puck/shared-blocks";

describe("QuoteBlock — Renderizado de Citas y Fidelidad Multipárrafo", () => {
  it("renderiza una cita de un solo párrafo conservando comillas decorativas y autor", () => {
    const { container } = render(
      React.createElement(QuoteBlock, {
        quote: "Una sola línea inspiradora",
        author: "Bielsa",
      }),
    );

    const blockquote = container.querySelector("blockquote");
    expect(blockquote).toBeInTheDocument();
    expect(blockquote).toHaveTextContent("Una sola línea inspiradora");
    expect(blockquote).toHaveTextContent("— Bielsa");

    const contentSpan = container.querySelector(".whitespace-pre-line");
    expect(contentSpan).toBeInTheDocument();
    expect(contentSpan).toHaveClass("whitespace-pre-line");
    expect(contentSpan?.textContent).toBe("Una sola línea inspiradora");
  });

  it("renderiza una cita de dos párrafos preservando los saltos de línea \\n\\n con whitespace-pre-line", () => {
    const multiQuote = "Primer párrafo con reflexión profunda.\n\nSegundo párrafo que complementa la idea.";
    const { container } = render(
      React.createElement(QuoteBlock, {
        quote: multiQuote,
        author: "César Luis Menotti",
      }),
    );

    const contentSpan = container.querySelector(".whitespace-pre-line");
    expect(contentSpan).toBeInTheDocument();
    expect(contentSpan).toHaveClass("whitespace-pre-line");
    // Verifica que el contenido preserva exactamente los saltos \n\n
    expect(contentSpan?.textContent).toBe(multiQuote);
    // Verifica que no se introducen etiquetas <p> prohibidas en Quote
    expect(contentSpan?.querySelector("p")).toBeNull();
  });

  it("renderiza una cita de tres o más párrafos sin colapso ni saltos duplicados", () => {
    const threeParagraphQuote = "Párrafo uno inicial.\n\nPárrafo dos intermedio.\n\nPárrafo tres conclusivo.";
    const { container } = render(
      React.createElement(QuoteBlock, {
        quote: threeParagraphQuote,
      }),
    );

    const contentSpan = container.querySelector(".whitespace-pre-line");
    expect(contentSpan).toBeInTheDocument();
    expect(contentSpan?.textContent).toBe(threeParagraphQuote);
    expect(contentSpan?.textContent?.split("\n\n").length).toBe(3);
  });

  it("preserva saltos de línea simples dentro de una estrofa o poema", () => {
    const poemQuote = "Verso uno\nVerso dos\nVerso tres";
    const { container } = render(
      React.createElement(QuoteBlock, {
        quote: poemQuote,
        author: "Poeta",
      }),
    );

    const contentSpan = container.querySelector(".whitespace-pre-line");
    expect(contentSpan).toBeInTheDocument();
    expect(contentSpan?.textContent).toBe(poemQuote);
    expect(contentSpan?.textContent?.split("\n").length).toBe(3);
  });

  it("bloquea y despoja etiquetas HTML no permitidas o scripts dentro de la cita", () => {
    const xssQuote = '<script>alert("hack")</script>Cita con <strong>negrita</strong> y <img src="x" onerror="evil()"/>';
    const { container } = render(
      React.createElement(QuoteBlock, {
        quote: xssQuote,
      }),
    );

    const contentSpan = container.querySelector(".whitespace-pre-line");
    expect(contentSpan).toBeInTheDocument();
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
    // sanitizeInlineHtml conserva <strong>
    expect(contentSpan?.querySelector("strong")).toBeInTheDocument();
  });

  it("renderiza correctamente cuando quote es un ReactNode", () => {
    const nodeQuote = React.createElement("span", { "data-testid": "custom-quote-node" }, "Contenido reactivo");
    const { container } = render(
      React.createElement(QuoteBlock, {
        quote: nodeQuote,
      }),
    );

    const contentSpan = container.querySelector(".whitespace-pre-line");
    expect(contentSpan).toBeInTheDocument();
    expect(contentSpan).toHaveClass("inline-block", "whitespace-pre-line");
    expect(container.querySelector('[data-testid="custom-quote-node"]')).toBeInTheDocument();
  });
});
