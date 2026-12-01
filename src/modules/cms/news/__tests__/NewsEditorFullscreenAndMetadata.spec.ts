/**
 * @jest-environment jsdom
 */
/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */

import React from "react";
import { render, screen, fireEvent, waitFor, act, within } from "@testing-library/react";
import "@testing-library/jest-dom";

// Mock de @heroui/react
jest.mock(
  "@heroui/react",
  () => {
    const R = require("react");
    return {
      Input: ({ onChange, value, ...props }: any) =>
        R.createElement("input", {
          role: "textbox",
          value: value ?? "",
          onChange,
          ...props,
        }),
      TextArea: ({ onChange, value, ...props }: any) =>
        R.createElement("textarea", {
          role: "textbox",
          value: value ?? "",
          onChange,
          ...props,
        }),
      TextField: ({ children, ...props }: any) =>
        R.createElement("div", props, children),
      Label: ({ children, ...props }: any) =>
        R.createElement("label", props, children),
      Button: ({ children, onPress, onClick, isDisabled, isPending, ...props }: any) =>
        R.createElement(
          "button",
          {
            disabled: Boolean(isDisabled || isPending),
            onClick: onPress || onClick,
            ...props,
          },
          children,
        ),
      Select: Object.assign(
        ({ children, ...props }: any) => R.createElement("div", props, children),
        {
          Trigger: ({ children, ...props }: any) => R.createElement("div", props, children),
          Value: () => null,
          Indicator: () => null,
          Popover: ({ children, ...props }: any) => R.createElement("div", props, children),
        },
      ),
      ListBox: Object.assign(
        ({ children, items }: any) =>
          R.createElement(
            "ul",
            null,
            Array.isArray(items) && typeof children === "function"
              ? items.map(children)
              : children,
          ),
        {
          Item: ({ children, ...props }: any) => R.createElement("li", props, children),
        },
      ),
      Modal: {
        Backdrop: ({ children, isOpen }: any) =>
          isOpen ? R.createElement("div", { "data-testid": "modal-backdrop" }, children) : null,
        Container: ({ children }: any) => R.createElement("div", null, children),
        Dialog: ({ children }: any) => R.createElement("div", { role: "dialog" }, children),
        CloseTrigger: () => null,
        Header: ({ children }: any) => R.createElement("div", null, children),
        Icon: ({ children }: any) => R.createElement("div", null, children),
        Heading: ({ children }: any) => R.createElement("h3", null, children),
        Body: ({ children }: any) => R.createElement("div", null, children),
        Footer: ({ children }: any) => R.createElement("div", null, children),
      },
      Spinner: () => null,
    };
  },
  { virtual: true },
);

jest.mock("@/ui/components/file-uploader/FileUploader", () => ({
  FileUploader: () => React.createElement("div", { "data-testid": "file-uploader-stub" }, "FileUploader"),
}));

jest.mock("../components/puck/NewsPreview", () => ({
  NewsPreview: () => null,
}));

jest.mock("../components/puck/config.server", () => ({
  serverConfig: {},
}));

jest.mock("sonner", () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
  },
}));

let capturedEditorProps: any = null;
jest.mock("@/ui/components/document-editor", () => {
  const actual = jest.requireActual("@/ui/components/document-editor");
  return {
    ...actual,
    DocumentEditor: (props: any) => {
      capturedEditorProps = props;
      return actual.DocumentEditor ? React.createElement(actual.DocumentEditor, props) : null;
    },
  };
});

import { NewsEditorForm } from "../components/puck/NewsEditorForm";
import type { INews } from "../interfaces/news.interface";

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
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect;
  }
  window.matchMedia =
    window.matchMedia ||
    function () {
      return {
        matches: false,
        addListener: () => {},
        removeListener: () => {},
      };
    };
});

const mockPush = jest.fn();
jest.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
  }),
}));

const mockAddNews = jest.fn();
jest.mock("../actions/add", () => ({
  addNews: (...args: unknown[]) => mockAddNews(...args),
}));

const mockEditNews = jest.fn();
jest.mock("../actions/edit", () => ({
  editNews: (...args: unknown[]) => mockEditNews(...args),
}));

const mockUploadNewsAsset = jest.fn();
const mockCancelNewsUploadSession = jest.fn();
jest.mock("../actions/assets", () => ({
  uploadNewsAsset: (...args: unknown[]) => mockUploadNewsAsset(...args),
  cancelNewsUploadSession: (...args: unknown[]) =>
    mockCancelNewsUploadSession(...args),
}));

jest.mock("@/modules/cms/news-categories", () => ({
  getNewsCategories: jest.fn().mockResolvedValue({
    error: false,
    data: [
      { id: "cat-1", name: "Fútbol Masculino", slug: "futbol-masculino" },
      { id: "cat-2", name: "Institucional", slug: "institucional" },
    ],
  }),
}));

describe("NewsEditorForm — Continuación Fase 3: Pantalla Completa, Metadatos y Lienzo Continuo", () => {
  const baseNews: INews = {
    id: "news-test-1",
    title: "Gran Victoria de Nacional en el Clásico",
    excerpt: "El tricolor se impuso por 2 a 1 en el Gran Parque Central.",
    slug: "gran-victoria-de-nacional-en-el-clasico",
    content: "<p>Párrafo de inicio del partido con excelente juego colectivo.</p>",
    imageUrl: "/images/clasico.jpg",
    status: "DRAFT",
    categoryId: "cat-1",
    category: {
      id: "cat-1",
      name: "Fútbol Masculino",
      slug: "futbol-masculino",
    },
    publishedAt: "2026-03-29T19:00:00.000Z",
    tags: ["clásico", "nacional"],
    authorName: "Redacción CAN",
    structuredContent: null,
    contentSchemaVersion: 1,
    createdAt: "2026-03-29T10:00:00.000Z",
    updatedAt: "2026-03-29T10:00:00.000Z",
  };

  const emitDocChange = (hash: string, revision = 1, html = "<p>Contenido</p>") => {
    capturedEditorProps?.onChange?.({
      json: {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        doc: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: html }] }] },
      },
      html,
      contentHash: hash,
      localRevision: revision,
      serverVersion: 0,
      stats: { characters: 10, words: 2, readingTimeMinutes: 1, paragraphs: 1, images: 0 },
      isBlank: false,
    });
  };

  beforeEach(() => {
    jest.clearAllMocks();
    capturedEditorProps = null;
    mockEditNews.mockResolvedValue({ error: false, data: { ...baseNews } });
    mockAddNews.mockResolvedValue({ error: false, data: { ...baseNews } });
  });

  it("1. Permite alternar a pantalla completa y editar el titular directamente desde la barra superior", async () => {
    render(
      React.createElement(NewsEditorForm, {
        mode: "edit",
        uploadSessionId: "session-1",
        initialData: baseNews,
      })
    );

    // Esperar a que carguen categorías
    await waitFor(() => {
      expect(screen.getByText("Información General")).toBeInTheDocument();
    });

    // Activar pantalla completa
    const fullscreenBtn = screen.getByRole("button", { name: /Pantalla completa/i });
    fireEvent.click(fullscreenBtn);

    // Debe mostrarse el campo de título editable en la barra superior de fullscreen
    const fullscreenTitleInput = screen.getByLabelText("Título de la noticia en pantalla completa");
    expect(fullscreenTitleInput).toBeInTheDocument();
    expect(fullscreenTitleInput).toHaveValue("Gran Victoria de Nacional en el Clásico");

    // Modificar el título en pantalla completa
    fireEvent.change(fullscreenTitleInput, {
      target: { value: "Nacional Campeón Invencible" },
    });

    // El input refleja el nuevo valor
    expect(fullscreenTitleInput).toHaveValue("Nacional Campeón Invencible");

    // Botón de metadatos presente en la barra superior con indicador de cambios
    const metadataBtn = screen.getByRole("button", { name: /Editar metadatos y publicación/i });
    expect(metadataBtn).toBeInTheDocument();
  });

  it("2. Abre el modal de metadatos en pantalla completa y sincroniza cambios con la noticia", async () => {
    render(
      React.createElement(NewsEditorForm, {
        mode: "edit",
        uploadSessionId: "session-1",
        initialData: baseNews,
      })
    );

    await waitFor(() => {
      expect(screen.getByText("Información General")).toBeInTheDocument();
    });

    // Activar pantalla completa
    fireEvent.click(screen.getByRole("button", { name: /Pantalla completa/i }));

    // Abrir modal de metadatos
    const metadataBtn = screen.getByRole("button", { name: /Editar metadatos y publicación/i });
    fireEvent.click(metadataBtn);

    // El modal debe estar en pantalla con su encabezado
    const modalDialog = screen.getByRole("dialog");
    expect(
      within(modalDialog).getByText("Metadatos y Configuración de Publicación")
    ).toBeInTheDocument();

    // Modificar el extracto dentro del modal
    const excerptInput = within(modalDialog).getByPlaceholderText("Resumen o bajada editorial");
    expect(excerptInput).toHaveValue(baseNews.excerpt);

    fireEvent.change(excerptInput, {
      target: { value: "Nueva bajada actualizada desde el modal de fullscreen." },
    });

    // Guardar cambios desde el modal
    const saveMetadataBtn = within(modalDialog).getByRole("button", { name: /Guardar cambios/i });
    await act(async () => {
      fireEvent.click(saveMetadataBtn);
    });

    // Debe haberse invocado editNews con el payload de metadatos
    expect(mockEditNews).toHaveBeenCalled();
  });

  it("3. Soporta colapsar y expandir la tarjeta de metadatos en modo estándar", async () => {
    render(
      React.createElement(NewsEditorForm, {
        mode: "edit",
        uploadSessionId: "session-1",
        initialData: baseNews,
      })
    );

    await waitFor(() => {
      expect(screen.getAllByText("Fútbol Masculino").length).toBeGreaterThan(0);
    });
    expect(screen.getAllByText("Borrador").length).toBeGreaterThan(0);
    expect(screen.getByText("Con portada")).toBeInTheDocument();

    // Botón para contraer
    const collapseBtn = screen.getByRole("button", { name: /Contraer metadatos/i });
    expect(collapseBtn).toBeInTheDocument();

    // Contraer la sección
    fireEvent.click(collapseBtn);

    // Ahora el botón debe indicar "Expandir metadatos"
    expect(screen.getByRole("button", { name: /Expandir metadatos/i })).toBeInTheDocument();

    // Re-expandir la sección
    fireEvent.click(screen.getByRole("button", { name: /Expandir metadatos/i }));
    expect(screen.getByRole("button", { name: /Contraer metadatos/i })).toBeInTheDocument();
  });

  it("4. Habilita 'Guardar todo' cuando metadatos y contenido tienen cambios pendientes simultáneamente", async () => {
    render(
      React.createElement(NewsEditorForm, {
        mode: "edit",
        uploadSessionId: "session-1",
        initialData: baseNews,
      })
    );

    await waitFor(() => {
      expect(screen.getByText("Información General")).toBeInTheDocument();
    });

    // Inicialmente no debe haber botón "Guardar todo"
    expect(screen.queryByRole("button", { name: /Guardar todo/i })).not.toBeInTheDocument();

    // 1. Modificar metadatos (título)
    const titleInputs = screen.getAllByRole("textbox");
    fireEvent.change(titleInputs[0], { target: { value: "Título Modificado" } });

    // 2. Modificar contenido simulando evento inicial y luego cambio en DocumentEditor
    act(() => {
      emitDocChange("baseline-content-hash", 1);
    });
    act(() => {
      emitDocChange("modified-content-hash", 2, "<p>Párrafo de inicio modificado</p>");
    });

    // Ahora que ambos están dirty, debe aparecer el botón "Guardar todo"
    const saveAllBtn = await screen.findByRole("button", { name: /Guardar todo/i });
    expect(saveAllBtn).toBeInTheDocument();

    // Ejecutar Guardar todo
    await act(async () => {
      fireEvent.click(saveAllBtn);
    });

    // Se debe haber ejecutado editNews
    expect(mockEditNews).toHaveBeenCalled();
  });

  describe("Validación exhaustiva de los escenarios de 'Guardar todo'", () => {
    it("Escenario A — Éxito completo: guarda metadatos y contenido y limpia ambas banderas dirty", async () => {
      render(
        React.createElement(NewsEditorForm, {
          mode: "edit",
          uploadSessionId: "session-1",
          initialData: baseNews,
        })
      );

      await waitFor(() => {
        expect(screen.getByText("Información General")).toBeInTheDocument();
      });

      // Modificar metadatos
      const titleInput = screen.getAllByRole("textbox")[0];
      fireEvent.change(titleInput, { target: { value: "Nuevo Título Escenario A" } });

      // Modificar contenido
      act(() => {
        emitDocChange("hash-init", 1);
      });
      act(() => {
        emitDocChange("hash-mod-a", 2, "<p>Contenido modificado A</p>");
      });

      const saveAllBtn = await screen.findByRole("button", { name: /Guardar todo/i });
      await act(async () => {
        fireEvent.click(saveAllBtn);
      });

      // Se debieron ejecutar 2 llamadas a editNews: 1 para metadatos, 1 para contenido
      expect(mockEditNews).toHaveBeenCalledTimes(2);

      // Una vez guardado todo con éxito, ya no debe mostrarse "Guardar todo"
      await waitFor(() => {
        expect(screen.queryByRole("button", { name: /Guardar todo/i })).not.toBeInTheDocument();
      });
    });

    it("Escenario B — Error al guardar metadatos: aborta antes de persistir contenido y no comunica éxito global", async () => {
      mockEditNews.mockResolvedValueOnce({
        error: true,
        message: "Error de validación en metadatos",
      });

      render(
        React.createElement(NewsEditorForm, {
          mode: "edit",
          uploadSessionId: "session-1",
          initialData: baseNews,
        })
      );

      await waitFor(() => {
        expect(screen.getByText("Información General")).toBeInTheDocument();
      });

      const titleInput = screen.getAllByRole("textbox")[0];
      fireEvent.change(titleInput, { target: { value: "Título con Error B" } });

      act(() => {
        emitDocChange("hash-init-b", 1);
      });
      act(() => {
        emitDocChange("hash-mod-b", 2, "<p>Contenido pendiente B</p>");
      });

      const saveAllBtn = await screen.findByRole("button", { name: /Guardar todo/i });
      await act(async () => {
        fireEvent.click(saveAllBtn);
      });

      // Solo se llamó una vez (metadatos fallaron)
      expect(mockEditNews).toHaveBeenCalledTimes(1);

      // El contenido no se guardó y las banderas siguen activas
      expect(screen.getByRole("button", { name: /Guardar todo/i })).toBeInTheDocument();
    });

    it("Escenario C — Error al guardar contenido: reconoce metadatos y mantiene el contenido pendiente", async () => {
      // Primera llamada (metadatos) exitosa, segunda llamada (contenido) falla
      mockEditNews
        .mockResolvedValueOnce({ error: false, data: { ...baseNews, title: "Metadatos Guardados C" } })
        .mockResolvedValueOnce({ error: true, message: "Error al guardar contenido en servidor" });

      render(
        React.createElement(NewsEditorForm, {
          mode: "edit",
          uploadSessionId: "session-1",
          initialData: baseNews,
        })
      );

      await waitFor(() => {
        expect(screen.getByText("Información General")).toBeInTheDocument();
      });

      const titleInput = screen.getAllByRole("textbox")[0];
      fireEvent.change(titleInput, { target: { value: "Metadatos Guardados C" } });

      act(() => {
        emitDocChange("hash-init-c", 1);
      });
      act(() => {
        emitDocChange("hash-mod-c", 2, "<p>Contenido pendiente C</p>");
      });

      const saveAllBtn = await screen.findByRole("button", { name: /Guardar todo/i });
      await act(async () => {
        fireEvent.click(saveAllBtn);
      });

      // Ambas llamadas ocurrieron
      expect(mockEditNews).toHaveBeenCalledTimes(2);

      // Como los metadatos ya se guardaron pero el contenido falló, ahora debe mostrarse "Guardar contenido"
      await waitFor(() => {
        expect(screen.getByRole("button", { name: /Guardar contenido/i })).toBeInTheDocument();
      });
    });

    it("Escenario D — Edición durante el guardado: no reconoce revisiones posteriores como guardadas", async () => {
      let resolveContentSave: (value: any) => void;
      const contentSavePromise = new Promise((resolve) => {
        resolveContentSave = resolve;
      });

      // Metadatos resuelven inmediato; contenido queda pendiente simulando latencia de red
      mockEditNews
        .mockResolvedValueOnce({ error: false, data: { ...baseNews } })
        .mockImplementationOnce(() => contentSavePromise);

      render(
        React.createElement(NewsEditorForm, {
          mode: "edit",
          uploadSessionId: "session-1",
          initialData: baseNews,
        })
      );

      await waitFor(() => {
        expect(screen.getByText("Información General")).toBeInTheDocument();
      });

      const titleInput = screen.getAllByRole("textbox")[0];
      fireEvent.change(titleInput, { target: { value: "Título D" } });

      act(() => {
        emitDocChange("hash-rev-1", 1, "<p>Revisión 1</p>");
      });
      act(() => {
        emitDocChange("hash-rev-2", 2, "<p>Revisión 2 a guardar</p>");
      });

      const saveAllBtn = await screen.findByRole("button", { name: /Guardar todo/i });
      fireEvent.click(saveAllBtn);

      // Simular que el usuario realiza otra edición en DocumentEditor mientras la petición de red está en vuelo
      act(() => {
        emitDocChange("hash-rev-3", 3, "<p>Revisión 3 escrita durante la red</p>");
      });

      // Ahora responde el servidor para la petición de revisión 2
      await act(async () => {
        resolveContentSave!({ error: false, data: { ...baseNews } });
      });

      // El contenido NO debe quedar como limpio porque la revisión 3 aún no fue guardada
      await waitFor(() => {
        expect(screen.getByRole("button", { name: /Guardar contenido/i })).toBeInTheDocument();
      });
    });

    it("Escenario E — Doble ejecución: clics rápidos concurrentes no duplican peticiones", async () => {
      let resolveFirstCall: (value: any) => void;
      const firstCallPromise = new Promise((resolve) => {
        resolveFirstCall = resolve;
      });

      mockEditNews.mockImplementation(() => firstCallPromise);

      render(
        React.createElement(NewsEditorForm, {
          mode: "edit",
          uploadSessionId: "session-1",
          initialData: baseNews,
        })
      );

      await waitFor(() => {
        expect(screen.getByText("Información General")).toBeInTheDocument();
      });

      const titleInput = screen.getAllByRole("textbox")[0];
      fireEvent.change(titleInput, { target: { value: "Título E" } });

      act(() => {
        emitDocChange("hash-init-e", 1);
      });
      act(() => {
        emitDocChange("hash-mod-e", 2, "<p>Contenido E</p>");
      });

      const saveAllBtn = await screen.findByRole("button", { name: /Guardar todo/i });

      // Doble clic rápido
      fireEvent.click(saveAllBtn);
      fireEvent.click(saveAllBtn);

      // Solo 1 llamada a editNews iniciada porque el guard de isAnySaving bloqueó el segundo clic
      expect(mockEditNews).toHaveBeenCalledTimes(1);

      await act(async () => {
        resolveFirstCall!({ error: false, data: { ...baseNews } });
      });
    });
  });

  describe("Validación del flujo de creación y descarte", () => {
    it("Crea una noticia en modo 'create' enviando el payload unificado con structuredContent", async () => {
      render(
        React.createElement(NewsEditorForm, {
          mode: "create",
          uploadSessionId: "session-create-1",
        })
      );

      await waitFor(() => {
        expect(screen.getByText("Información General")).toBeInTheDocument();
      });

      // Llenar título y extracto
      const inputs = screen.getAllByRole("textbox");
      fireEvent.change(inputs[0], { target: { value: "Nueva Noticia Creada" } });
      fireEvent.change(inputs[1], { target: { value: "Resumen de la nueva noticia" } });

      // Modificar contenido en DocumentEditor
      act(() => {
        emitDocChange("hash-create", 1, "<p>Cuerpo de la noticia nueva</p>");
      });

      const createBtn = screen.getByRole("button", { name: /Crear Noticia/i });
      await act(async () => {
        fireEvent.click(createBtn);
      });

      // Se debió invocar addNews
      expect(mockAddNews).toHaveBeenCalledTimes(1);
      expect(mockPush).toHaveBeenCalledWith("/admin/web/news");
    });

    it("Permite descartar únicamente modificaciones en el contenido", async () => {
      render(
        React.createElement(NewsEditorForm, {
          mode: "edit",
          uploadSessionId: "session-1",
          initialData: baseNews,
        })
      );

      await waitFor(() => {
        expect(screen.getByText("Información General")).toBeInTheDocument();
      });

      // Modificar solo contenido
      act(() => {
        emitDocChange("hash-base", 1);
      });
      act(() => {
        emitDocChange("hash-edit-to-discard", 2, "<p>Texto a descartar</p>");
      });

      const discardBtns = await screen.findAllByRole("button", { name: /Descartar cambios/i });
      fireEvent.click(discardBtns[discardBtns.length - 1]);

      // Debe abrirse el modal de confirmación
      expect(screen.getByText("Descartar cambios del contenido")).toBeInTheDocument();

      // Confirmar descarte
      const confirmBtn = within(screen.getByRole("dialog")).getByRole("button", {
        name: /^Descartar cambios$/i,
      });
      act(() => {
        fireEvent.click(confirmBtn);
      });

      // Contenido vuelve a estar no sucio
      expect(screen.queryByText("Descartar cambios del contenido")).not.toBeInTheDocument();
    });
  });

  describe("Validación visual y estructural del lienzo en pantalla completa y modo normal", () => {
    it("5. Verifica que DocumentEditor tiene altura continua (h-auto) y EditorContent flex-1 sin truncamiento", () => {
      const { container } = render(
        React.createElement(NewsEditorForm, {
          mode: "edit",
          uploadSessionId: "session-1",
          initialData: baseNews,
        })
      );

      const sheet = container.querySelector(".document-canvas-sheet");
      expect(sheet).toBeInTheDocument();
      // La hoja debe ser h-auto y shrink-0 para acomodar cualquier longitud de texto
      expect(sheet?.className).toContain("h-auto");
      expect(sheet?.className).toContain("shrink-0");

      const editorContent = container.querySelector(".document-editor-content");
      expect(editorContent).toBeInTheDocument();
      // El contenido debe ser flex-1 flex flex-col sin h-full rígido
      expect(editorContent?.className).toContain("flex-1");
      expect(editorContent?.className).not.toContain("h-full");
    });

    it("6. Artículo largo: el lienzo y el workbench mantienen scroll único continuo y cobertura del fondo", async () => {
      const longHtml = Array.from({ length: 25 }, (_, i) => `<p>Párrafo de desarrollo editorial extenso número ${i + 1} con análisis detallado del partido y estadísticas completas.</p>`).join("");
      const articleWithLongContent: INews = {
        ...baseNews,
        content: `<h2>Crónica del Encuentro</h2>${longHtml}<blockquote>Una actuación memorable del equipo tricolor.</blockquote><p>Párrafo final de cierre del artículo.</p>`,
      };

      const { container } = render(
        React.createElement(NewsEditorForm, {
          mode: "edit",
          uploadSessionId: "session-1",
          initialData: articleWithLongContent,
        })
      );

      await waitFor(() => {
        expect(screen.getByText("Información General")).toBeInTheDocument();
      });

      // Workbench es el único contenedor de scroll vertical
      const workbench = container.querySelector(".document-workbench");
      expect(workbench).toBeInTheDocument();
      expect(workbench?.className).toContain("overflow-y-auto");
      expect(workbench?.className).toContain("flex-1");
      expect(workbench?.className).toContain("min-h-0");

      // La hoja central contiene todo el contenido sin clases que corten o fijen su altura
      const sheet = container.querySelector(".document-canvas-sheet");
      expect(sheet?.className).toContain("h-auto");
      expect(sheet?.className).toContain("shrink-0");
      expect(sheet?.className).not.toContain("overflow-hidden");

      // ProseMirror no tiene restricciones de altura fija
      const proseMirror = container.querySelector(".ProseMirror");
      expect(proseMirror).toBeInTheDocument();
      expect(proseMirror?.className).toContain("min-h-[inherit]");
      expect(proseMirror?.className).toContain("w-full");
      expect(proseMirror?.className).toContain("flex-1");
    });

    it("7. Transición fluida a pantalla completa: elimina bordes de tarjeta y expande a pantalla completa sin scroll doble", async () => {
      const { container } = render(
        React.createElement(NewsEditorForm, {
          mode: "edit",
          uploadSessionId: "session-1",
          initialData: baseNews,
        })
      );

      await waitFor(() => {
        expect(screen.getByText("Información General")).toBeInTheDocument();
      });

      // Activar pantalla completa
      fireEvent.click(screen.getByRole("button", { name: /Pantalla completa/i }));

      // El contenedor en pantalla completa tiene z-50, fixed inset-0 y h-dvh
      const fullscreenWrapper = container.querySelector(".fixed.inset-0.z-50");
      expect(fullscreenWrapper).toBeInTheDocument();
      expect(fullscreenWrapper?.className).toContain("h-dvh");
      expect(fullscreenWrapper?.className).toContain("overflow-hidden");

      // El workbench interior es el único scrollbar disponible
      const workbench = fullscreenWrapper?.querySelector(".document-workbench");
      expect(workbench).toBeInTheDocument();
      expect(workbench?.className).toContain("overflow-y-auto");

      // Volver a modo normal
      fireEvent.click(screen.getByRole("button", { name: /Salir de pantalla completa/i }));
      expect(container.querySelector(".fixed.inset-0.z-50")).toBeNull();
    });
  });
});
