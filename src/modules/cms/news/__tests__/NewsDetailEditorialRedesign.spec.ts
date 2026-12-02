/**
 * @jest-environment jsdom
 */
import React from "react";
import { render, screen, fireEvent, act } from "@testing-library/react";
import "@testing-library/jest-dom";

// Mock @puckeditor/core to avoid ESM import issues in Jest test environment
jest.mock("@puckeditor/core", () => ({
  Render: ({
    data,
  }: {
    data?: { content?: Array<{ props?: { text?: string; quote?: string } }> };
  }) => {
    return React.createElement(
      "div",
      { "data-testid": "puck-render" },
      data?.content?.map((b, idx: number) =>
        React.createElement("div", { key: idx }, b.props?.text || b.props?.quote || "")
      )
    );
  },
}));

// Mock next/font/google for Jest environment
jest.mock("next/font/google", () => ({
  Geist: () => ({ variable: "--font-geist-sans", className: "mock-geist" }),
  Geist_Mono: () => ({ variable: "--font-geist-mono", className: "mock-geist-mono" }),
  Oswald: () => ({ variable: "--font-oswald", className: "mock-oswald" }),
}));

import {
  NewsDetail,
  calculateReadingTime,
  formatPublicationDate,
  formatPublicationTime,
} from "@/app/(web)/present/[slug]/news-detail";
import { PublicNewsDetail, PublicNews } from "@/modules/portal/news/actions/news.action";

describe("Gestión360 — Fase 2: Rediseño Editorial de NewsDetail y NewsPreview", () => {
  const mockArticle: PublicNewsDetail = {
    id: "news-test-1",
    slug: "victoria-historica-can",
    title: "Victoria Histórica del Club Atlético Nacional en el Clásico",
    excerpt: "El primer equipo logró un triunfo inolvidable frente a su clásico rival en una jornada llena de emoción.",
    imageUrl: "https://images.unsplash.com/photo-1574629810360-7efbbe195018",
    category: "Fútbol Profesional",
    categoryId: "cat-futbol-1",
    publishedAt: "2026-11-27T14:30:00.000Z",
    content: "<p>Un partido disputado de principio a fin con gran despliegue táctico.</p>",
    tags: ["Fútbol", "Primera División", "Clásico"],
    authorName: "Prensa CAN",
    contentSchemaVersion: 1,
    structuredContent: {
      content: [
        {
          type: "Heading",
          props: { text: "Un triunfo para el recuerdo", level: "h2" },
        },
        {
          type: "RichText",
          props: {
            text: "<p>El planteamiento del cuerpo técnico fue impecable desde el primer minuto de juego.</p>",
          },
        },
        {
          type: "Quote",
          props: {
            quote: "Dedicamos esta victoria a toda nuestra fiel hinchada.",
            author: "Capitán del equipo",
          },
        },
      ],
      root: {},
    },
  };

  const mockRelatedNews: PublicNews[] = [
    {
      id: "rel-1",
      slug: "nuevo-refuerzo-temporada",
      title: "Se confirma el nuevo refuerzo para la próxima temporada",
      excerpt: "La dirigencia selló la contratación del delantero internacional.",
      imageUrl: "https://images.unsplash.com/photo-1508098682722-e99c43a406b2",
      category: "Fútbol Profesional",
      categoryId: "cat-futbol-1",
      publishedAt: "2026-11-25T10:00:00.000Z",
    },
    {
      id: "rel-2",
      slug: "renovacion-estadio-can",
      title: "Avanzan las obras de modernización del estadio principal",
      excerpt: "Nuevas luminarias LED y mejoras en las tribunas para mayor comodidad.",
      imageUrl: null,
      category: "Institucional",
      categoryId: "cat-inst-1",
      publishedAt: "2026-11-24T18:00:00.000Z",
    },
  ];

  // ========================================================
  // 1. TIEMPO ESTIMADO DE LECTURA
  // ========================================================
  describe("Cálculo del tiempo estimado de lectura", () => {
    it("asigna un mínimo de 1 minuto para textos cortos", () => {
      const shortArticle = {
        excerpt: "Breve noticia.",
        content: "<p>Texto con muy pocas palabras.</p>",
      };
      const result = calculateReadingTime(shortArticle);
      expect(result.minutes).toBe(1);
      expect(result.text).toBe("1 min de lectura");
    });

    it("no cuenta etiquetas HTML como palabras", () => {
      // 10 palabras rodeadas de muchas etiquetas
      const taggedArticle = {
        content:
          "<div><p><span><strong>Palabra1 Palabra2 Palabra3 Palabra4 Palabra5 Palabra6 Palabra7 Palabra8 Palabra9 Palabra10</strong></span></p></div>",
      };
      const result = calculateReadingTime(taggedArticle);
      expect(result.minutes).toBe(1);
    });

    it("extrae palabras del contenido estructurado de Puck correctamente", () => {
      // Generar 450 palabras en bloques estructurados -> 450 / 200 = 2.25 -> 3 minutos
      const longWords = Array.from({ length: 450 }, (_, i) => `palabra${i}`).join(" ");
      const structuredArticle = {
        structuredContent: {
          content: [
            {
              type: "RichText",
              props: { text: `<p>${longWords}</p>` },
            },
          ],
        },
      };
      const result = calculateReadingTime(structuredArticle);
      expect(result.minutes).toBe(3);
      expect(result.text).toBe("3 min de lectura");
    });

    it("maneja de forma segura artículos vacíos o sin contenido", () => {
      const emptyArticle = {};
      const result = calculateReadingTime(emptyArticle);
      expect(result.minutes).toBe(1);
      expect(result.text).toBe("1 min de lectura");
    });
  });

  // ========================================================
  // 2. FORMATEO DE FECHAS Y ESTADO DE BORRADORES
  // ========================================================
  describe("Formateo de fechas y manejo de borradores", () => {
    it("formatea fechas ISO válidas en español sin errores técnicos", () => {
      const dateStr = "2026-11-27T14:30:00.000Z";
      const formatted = formatPublicationDate(dateStr, false);
      expect(formatted).toContain("27");
      expect(formatted).toContain("noviembre");
      expect(formatted).toContain("2026");
      expect(formatted).not.toContain("NaN");
      expect(formatted).not.toContain("Invalid");
    });

    it("retorna estado de borrador apropiado en modo preview si la fecha no existe", () => {
      const formatted = formatPublicationDate(null, true);
      expect(formatted).toBe("Borrador — Pendiente de publicación");
    });

    it("retorna estado de borrador apropiado en modo preview si la fecha es inválida", () => {
      const formatted = formatPublicationDate("fecha-invalida", true);
      expect(formatted).toBe("Borrador — Pendiente de publicación");
    });

    it("retorna 'Fecha no disponible' en portal público si la fecha es inválida", () => {
      const formatted = formatPublicationDate(undefined, false);
      expect(formatted).toBe("Fecha no disponible");
    });

    it("extrae la hora de publicación válida", () => {
      const time = formatPublicationTime("2026-11-27T14:30:00.000Z");
      expect(time).not.toBeNull();
      expect(time).toMatch(/\d{2}:\d{2}/);
    });

    it("retorna null para hora de publicación inválida o ausente", () => {
      expect(formatPublicationTime(null)).toBeNull();
      expect(formatPublicationTime("invalid")).toBeNull();
    });
  });

  // ========================================================
  // 3. RENDERIZADO EDITORIAL EN PORTAL PÚBLICO
  // ========================================================
  describe("Renderizado editorial en portal público (isPreview = false)", () => {
    it("renderiza la cabecera completa con categoría, autor, fecha y tiempo de lectura", () => {
      render(React.createElement(NewsDetail, { article: mockArticle }));

      // Categoría
      expect(screen.getByText("Fútbol Profesional")).toBeInTheDocument();

      // Autor
      expect(screen.getByText("Prensa CAN")).toBeInTheDocument();

      // Título
      const heading = screen.getByRole("heading", { level: 1 });
      expect(heading).toHaveTextContent(mockArticle.title);
      expect(heading).toHaveClass("font-heading");

      // Extracto
      expect(screen.getByText(mockArticle.excerpt)).toBeInTheDocument();

      // Tiempo de lectura
      expect(screen.getByText(/min de lectura/i)).toBeInTheDocument();
    });

    it("renderiza el enlace de regreso a Actualidad en modo público", () => {
      render(React.createElement(NewsDetail, { article: mockArticle }));
      const backLink = screen.getByRole("link", { name: /Volver a Actualidad/i });
      expect(backLink).toBeInTheDocument();
      expect(backLink).toHaveAttribute("href", "/present");
    });

    it("renderiza la imagen principal con texto alternativo y botón de ampliación", () => {
      render(React.createElement(NewsDetail, { article: mockArticle }));
      const images = screen.getAllByAltText(mockArticle.title);
      expect(images.length).toBeGreaterThanOrEqual(1);

      const expandBtn = screen.getByRole("button", { name: /Ver imagen completa/i });
      expect(expandBtn).toBeInTheDocument();
    });

    it("renderiza las herramientas de compartir en modo público", () => {
      render(React.createElement(NewsDetail, { article: mockArticle }));
      expect(screen.getAllByTitle(/Compartir en WhatsApp/i).length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByTitle(/Compartir en Facebook/i).length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByTitle(/Compartir en X/i).length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByTitle(/Copiar enlace/i).length).toBeGreaterThanOrEqual(1);
    });

    it("renderiza las tarjetas de noticias relacionadas cuando están provistas", () => {
      render(
        React.createElement(NewsDetail, {
          article: mockArticle,
          relatedNews: mockRelatedNews,
        })
      );

      expect(screen.getByText("Noticias Relacionadas")).toBeInTheDocument();
      const firstRelatedLink = screen.getByRole("link", {
        name: /Se confirma el nuevo refuerzo para la próxima temporada/i,
      });
      const secondRelatedLink = screen.getByRole("link", {
        name: /Avanzan las obras de modernización del estadio principal/i,
      });
      expect(firstRelatedLink).toHaveAttribute("href", "/present/nuevo-refuerzo-temporada");
      expect(secondRelatedLink).toHaveAttribute("href", "/present/renovacion-estadio-can");
    });

    it("renderiza etiquetas asociadas al artículo", () => {
      render(React.createElement(NewsDetail, { article: mockArticle }));
      expect(screen.getByText("Fútbol")).toBeInTheDocument();
      expect(screen.getByText("Primera División")).toBeInTheDocument();
      expect(screen.getByText("Clásico")).toBeInTheDocument();
    });
  });

  // ========================================================
  // 4. MODO DE PREVISUALIZACIÓN (isPreview = true)
  // ========================================================
  describe("Modo de previsualización editorial (isPreview = true)", () => {
    const draftArticle: PublicNewsDetail = {
      ...mockArticle,
      publishedAt: "", // Draft sin fecha
    };

    it("muestra la insignia de 'Vista Previa Editorial'", () => {
      render(
        React.createElement(NewsDetail, {
          article: draftArticle,
          isPreview: true,
        })
      );

      expect(screen.getByText("Vista Previa Editorial")).toBeInTheDocument();
    });

    it("NO renderiza el enlace 'Volver a Actualidad' para evitar navegación fuera del CMS", () => {
      render(
        React.createElement(NewsDetail, {
          article: draftArticle,
          isPreview: true,
        })
      );

      const backLink = screen.queryByRole("link", { name: /Volver a Actualidad/i });
      expect(backLink).toBeNull();
    });

    it("muestra 'Borrador — Pendiente de publicación' para artículos sin fecha", () => {
      render(
        React.createElement(NewsDetail, {
          article: draftArticle,
          isPreview: true,
        })
      );

      expect(
        screen.getByText("Borrador — Pendiente de publicación")
      ).toBeInTheDocument();
      expect(screen.queryByText(/NaN/i)).toBeNull();
      expect(screen.queryByText(/Invalid Date/i)).toBeNull();
    });

    it("desactiva las herramientas de compartir en modo vista previa con estado no operativo", () => {
      render(
        React.createElement(NewsDetail, {
          article: draftArticle,
          isPreview: true,
        })
      );

      // Los botones se renderizan con título indicativo y deshabilitados
      const disabledButtons = screen.getAllByTitle(/Herramientas de compartir desactivadas en modo vista previa/i);
      expect(disabledButtons.length).toBeGreaterThanOrEqual(1);

      // Verificamos que los botones de compartir tienen aria-disabled='true'
      const whatsappBtn = disabledButtons.find((el) => el.textContent?.includes("WhatsApp"));
      expect(whatsappBtn).toHaveAttribute("aria-disabled", "true");

      // No se muestran enlaces directos navegables a redes sociales con títulos estándar de producción
      expect(screen.queryByTitle(/^Compartir en WhatsApp$/i)).toBeNull();
      expect(screen.queryByTitle(/^Compartir en Facebook$/i)).toBeNull();
      expect(screen.queryByTitle(/^Compartir en X$/i)).toBeNull();
    });

    it("NO renderiza la sección de noticias relacionadas en modo preview", () => {
      render(
        React.createElement(NewsDetail, {
          article: draftArticle,
          isPreview: true,
          relatedNews: mockRelatedNews,
        })
      );

      expect(screen.queryByText("Noticias Relacionadas")).toBeNull();
    });

    it("NO renderiza la barra de compartir inferior en artículos vacíos para evitar duplicidad visual", () => {
      const emptyArticle: PublicNewsDetail = {
        ...mockArticle,
        content: "",
        structuredContent: {
          root: {},
          content: [],
        },
      };

      const { container } = render(
        React.createElement(NewsDetail, {
          article: emptyArticle,
          isPreview: true,
        })
      );

      // Solo debe existir una única barra de compartir (la superior), evitando la doble barra apilada
      const shareBars = container.querySelectorAll(".border-y");
      expect(shareBars.length).toBe(1);
    });

    it("NUNCA duplica la barra de compartir en modo vista previa aunque el artículo sea largo", () => {
      const longArticle: PublicNewsDetail = {
        ...mockArticle,
        content: "<p>" + "Contenido editorial de prueba con muchas palabras para superar el umbral de 60 palabras y validar la vista previa sin duplicidad. ".repeat(10) + "</p>",
      };

      const { container } = render(
        React.createElement(NewsDetail, {
          article: longArticle,
          isPreview: true,
        })
      );

      // En modo vista previa nunca debe haber barra inferior duplicada
      const shareBars = container.querySelectorAll(".border-y");
      expect(shareBars.length).toBe(1);
    });
  });

  // ========================================================
  // 5. INTERACCIÓN CON LIGHTBOX DE IMAGEN
  // ========================================================
  describe("Interacción con visualizador ampliado de imagen", () => {
    it("abre el modal de imagen ampliada al hacer clic en expandir y lo cierra con el botón X", () => {
      render(React.createElement(NewsDetail, { article: mockArticle }));

      const expandBtn = screen.getByRole("button", { name: /Ver imagen completa/i });
      fireEvent.click(expandBtn);

      const dialog = screen.getByRole("dialog", { name: /Imagen ampliada/i });
      expect(dialog).toBeInTheDocument();

      const closeBtn = screen.getByRole("button", { name: /Cerrar vista previa/i });
      fireEvent.click(closeBtn);

      expect(screen.queryByRole("dialog", { name: /Imagen ampliada/i })).toBeNull();
    });

    it("cierra el modal al presionar la tecla Escape", () => {
      render(React.createElement(NewsDetail, { article: mockArticle }));

      const expandBtn = screen.getByRole("button", { name: /Ver imagen completa/i });
      fireEvent.click(expandBtn);

      expect(screen.getByRole("dialog", { name: /Imagen ampliada/i })).toBeInTheDocument();

      fireEvent.keyDown(window, { key: "Escape" });
      expect(screen.queryByRole("dialog", { name: /Imagen ampliada/i })).toBeNull();
    });
  });

  // ========================================================
  // 6. ACCIÓN DE COPIAR ENLACE
  // ========================================================
  describe("Acción de copiar enlace", () => {
    beforeEach(() => {
      Object.assign(navigator, {
        clipboard: {
          writeText: jest.fn().mockImplementation(() => Promise.resolve()),
        },
      });
    });

    it("muestra confirmación '¡Enlace copiado!' al hacer clic en copiar enlace", async () => {
      render(React.createElement(NewsDetail, { article: mockArticle }));

      const copyBtn = screen.getAllByTitle(/Copiar enlace/i)[0];
      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(navigator.clipboard.writeText).toHaveBeenCalled();
      expect(screen.getAllByText("¡Enlace copiado!").length).toBeGreaterThanOrEqual(1);
    });
  });
});
