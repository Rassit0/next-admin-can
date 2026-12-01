/**
 * @jest-environment jsdom
 */
/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */

import React from "react";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import "@testing-library/jest-dom";

// Mock de @heroui/react para resolver importaciones ESM en ts-jest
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
          isOpen ? R.createElement("div", null, children) : null,
        Container: ({ children }: any) => R.createElement("div", null, children),
        Dialog: ({ children }: any) => R.createElement("div", null, children),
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

import { toast } from "sonner";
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

// Polyfills para JSDOM y ProseMirror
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

describe("NewsEditorForm — Integración con DocumentEditor", () => {
  const emitDocChange = (
    hash: string,
    revision = 1,
    html = "<p>Contenido</p>",
    customJson?: any,
  ) => {
    const json = customJson || {
      schemaVersion: 1,
      schemaType: "gestion360/document",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      doc: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: html }] }] },
    };
    if (capturedEditorProps?.editorRef?.current && customJson) {
      jest.spyOn(capturedEditorProps.editorRef.current, "getJSON").mockReturnValue(customJson);
    }
    capturedEditorProps?.onChange?.({
      json,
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
    mockAddNews.mockResolvedValue({ error: false, data: { id: "new-id" } });
    mockEditNews.mockResolvedValue({ error: false, data: { id: "edit-id" } });
    mockUploadNewsAsset.mockResolvedValue({
      error: false,
      data: { id: "asset-999", url: "https://storage.gestion360.com/foto.jpg" },
    });
    mockCancelNewsUploadSession.mockResolvedValue({ error: false });
  });

  it("Modo Creación: Renderiza campos generales y el lienzo DocumentEditor continuo sustituyendo Puck", async () => {
    await act(async () => {
      render(
        React.createElement(NewsEditorForm, {
          mode: "create",
          uploadSessionId: "session-test-create-123",
        }),
      );
    });

    // Campos de información general intactos
    expect(screen.getByText("Información General")).toBeInTheDocument();
    expect(screen.getByText("Título")).toBeInTheDocument();
    expect(screen.getByText("Extracto (Resumen)")).toBeInTheDocument();
    expect(screen.getByText("Categoría")).toBeInTheDocument();
    expect(screen.getByText("Autor")).toBeInTheDocument();
    expect(screen.getByText("Estado")).toBeInTheDocument();
    expect(screen.getByText("Portada")).toBeInTheDocument();

    // Sección editorial sustituida: DocumentEditor
    expect(screen.getByText("Contenido del Artículo")).toBeInTheDocument();
    expect(
      screen.getByText(/Lienzo editorial continuo tipo Word/),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Crear Noticia/i })).toBeInTheDocument();

    // Asegurar que Puck NO está presente
    expect(screen.queryByText(/Editor Puck/i)).not.toBeInTheDocument();
    expect(screen.queryByText("Heading")).not.toBeInTheDocument();
    expect(screen.queryByText("TextImage")).not.toBeInTheDocument();
    expect(screen.queryByText("ImageText")).not.toBeInTheDocument();

    // DocumentEditor Ribbon y Workbench presentes
    expect(screen.getByRole("toolbar")).toBeInTheDocument();
    expect(screen.getByTestId("document-workbench")).toBeInTheDocument();
    expect(screen.getByTestId("document-status-bar")).toBeInTheDocument();
  });

  it("Modo Creación: Valida campos requeridos antes de llamar a addNews", async () => {
    await act(async () => {
      render(
        React.createElement(NewsEditorForm, {
          mode: "create",
          uploadSessionId: "session-test-create-456",
        }),
      );
    });

    const createBtn = screen.getByRole("button", { name: /Crear Noticia/i });
    await act(async () => {
      fireEvent.click(createBtn);
    });

    // Sin título ni extracto, no debe llamar a addNews
    expect(mockAddNews).not.toHaveBeenCalled();
  });

  it("Modo Creación: Envía payload con structuredContent versionado al crear", async () => {
    await act(async () => {
      render(
        React.createElement(NewsEditorForm, {
          mode: "create",
          uploadSessionId: "session-test-create-789",
        }),
      );
    });

    // Rellenar título y extracto
    const inputs = screen.getAllByRole("textbox");
    // inputs[0] = título, inputs[1] = extracto
    await act(async () => {
      fireEvent.change(inputs[0], { target: { value: "Nueva Victoria Verde" } });
      fireEvent.change(inputs[1], { target: { value: "Resumen de la gran victoria" } });
    });

    const createBtn = screen.getByRole("button", { name: /Crear Noticia/i });
    await act(async () => {
      fireEvent.click(createBtn);
    });

    await waitFor(() => {
      expect(mockAddNews).toHaveBeenCalledTimes(1);
    });

    const formData = mockAddNews.mock.calls[0][0] as FormData;
    expect(formData.get("title")).toBe("Nueva Victoria Verde");
    expect(formData.get("excerpt")).toBe("Resumen de la gran victoria");
    expect(formData.get("uploadSessionId")).toBe("session-test-create-789");
    expect(formData.get("contentSchemaVersion")).toBe("1");

    const structuredRaw = formData.get("structuredContent") as string;
    expect(structuredRaw).toBeTruthy();
    const structured = JSON.parse(structuredRaw);
    expect(structured).toHaveProperty("root");
    expect(structured).toHaveProperty("content");
    expect(Array.isArray(structured.content)).toBe(true);

    expect(mockPush).toHaveBeenCalledWith("/admin/web/news");
  });

  it("Modo Edición: Carga artículo con contenido histórico legacy en HTML", async () => {
    const legacyNews: INews = {
      id: "news-legacy-1",
      slug: "victoria-clasico",
      title: "Victoria en el Clásico",
      excerpt: "Triunfo contundente.",
      content: "<p>El equipo verdolaga triunfó en el estadio.</p>",
      imageUrl: "https://storage.gestion360.com/cover.webp",
      category: { id: "cat-1", name: "Fútbol Masculino", slug: "futbol-masculino" },
      categoryId: "cat-1",
      tags: ["clásico", "victoria"],
      authorName: "Redacción CAN",
      status: "PUBLISHED",
      publishedAt: "2026-05-10T15:00:00.000Z",
      createdAt: "2026-05-10T12:00:00.000Z",
      updatedAt: "2026-05-10T12:00:00.000Z",
    };

    await act(async () => {
      render(
        React.createElement(NewsEditorForm, {
          mode: "edit",
          uploadSessionId: "session-edit-1",
          initialData: legacyNews,
        }),
      );
    });

    expect(screen.getByDisplayValue("Victoria en el Clásico")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Triunfo contundente.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Guardar contenido/i })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /Descartar cambios/i })).toHaveLength(2);

    // Botones de descarte y guardado de contenido inician deshabilitados porque no hay cambios
    const saveContentBtn = screen.getByRole("button", { name: /Guardar contenido/i });
    expect(saveContentBtn).toBeDisabled();
  });

  it("Modo Edición: Carga artículo con bloques Puck v1 y permite guardar contenido", async () => {
    const puckNews: INews = {
      id: "news-puck-1",
      slug: "noticia-puck",
      title: "Noticia Puck v1",
      excerpt: "Extracto noticia.",
      content: "Derivado",
      imageUrl: null,
      category: null,
      categoryId: null,
      tags: [],
      authorName: "Editor",
      status: "DRAFT",
      publishedAt: null,
      createdAt: "2026-05-10T12:00:00.000Z",
      updatedAt: "2026-05-10T12:00:00.000Z",
      contentSchemaVersion: 1,
      structuredContent: {
        root: { props: {} },
        content: [
          {
            type: "Heading",
            props: { id: "h-1", text: "Subtítulo Principal", level: "h2" },
          },
          {
            type: "RichText",
            props: { id: "r-1", text: "<p>Párrafo inicial del artículo.</p>" },
          },
        ],
        zones: {},
      },
    };

    await act(async () => {
      render(
        React.createElement(NewsEditorForm, {
          mode: "edit",
          uploadSessionId: "session-edit-puck",
          initialData: puckNews,
        }),
      );
    });

    expect(screen.getByDisplayValue("Noticia Puck v1")).toBeInTheDocument();
    expect(screen.getByText("Subtítulo Principal")).toBeInTheDocument();
  });

  it("Modo Edición: Guarda información general independientemente del contenido", async () => {
    const initialNews: INews = {
      id: "news-meta-1",
      slug: "noticia-meta",
      title: "Título Original",
      excerpt: "Extracto Original",
      content: "<p>Contenido</p>",
      imageUrl: null,
      category: null,
      categoryId: null,
      tags: [],
      authorName: "Autor Original",
      status: "DRAFT",
      publishedAt: null,
      createdAt: "2026-05-10T12:00:00.000Z",
      updatedAt: "2026-05-10T12:00:00.000Z",
    };

    await act(async () => {
      render(
        React.createElement(NewsEditorForm, {
          mode: "edit",
          uploadSessionId: "session-edit-meta",
          initialData: initialNews,
        }),
      );
    });

    const inputs = screen.getAllByRole("textbox");
    // Modificar título general
    await act(async () => {
      fireEvent.change(inputs[0], { target: { value: "Título Actualizado" } });
    });

    const saveMetaBtn = screen.getByRole("button", { name: /Guardar cambios/i });
    expect(saveMetaBtn).not.toBeDisabled();

    await act(async () => {
      fireEvent.click(saveMetaBtn);
    });

    await waitFor(() => {
      expect(mockEditNews).toHaveBeenCalledTimes(1);
    });

    const callArgs = mockEditNews.mock.calls[0];
    expect(callArgs[0]).toBe("news-meta-1");
    expect(callArgs[1]).toBe("noticia-meta");
    const formData = callArgs[2] as FormData;
    expect(formData.get("title")).toBe("Título Actualizado");
  });

  it("Previene el guardado de la noticia si hay imágenes con errores de carga en el DocumentEditor", async () => {
    const editNewsData: INews = {
      id: "news-err-img",
      slug: "noticia-err-img",
      title: "Título con Imagen Fallida",
      excerpt: "Extracto noticia.",
      content: "Derivado",
      imageUrl: null,
      category: null,
      categoryId: null,
      tags: [],
      authorName: "Editor",
      status: "DRAFT",
      publishedAt: null,
      createdAt: "2026-05-10T12:00:00.000Z",
      updatedAt: "2026-05-10T12:00:00.000Z",
      contentSchemaVersion: 1,
      structuredContent: {
        root: { props: {} },
        content: [{ type: "RichText", props: { id: "r-1", text: "<p>Texto base</p>" } }],
      },
    };

    await act(async () => {
      render(
        React.createElement(NewsEditorForm, {
          mode: "edit",
          uploadSessionId: "session-err-img",
          initialData: editNewsData,
        }),
      );
    });

    await act(async () => {
      emitDocChange("hash-baseline-err", 0);
      emitDocChange("hash-img-err", 1, "<p>Edición</p>");
    });

    if (capturedEditorProps?.editorRef?.current) {
      jest.spyOn(capturedEditorProps.editorRef.current, "hasUploadErrors").mockReturnValue(true);
    }

    const saveContentBtn = screen.getByRole("button", { name: /Guardar contenido/i });
    expect(saveContentBtn).not.toBeDisabled();

    await act(async () => {
      fireEvent.click(saveContentBtn);
    });

    expect(toast.error).toHaveBeenCalledWith(
      "Hay imágenes con errores de carga en el documento. Reintenta su carga o elimínalas antes de guardar la noticia.",
    );
    expect(mockEditNews).not.toHaveBeenCalled();
  });

  it("Previene el guardado de la noticia si hay subidas de imágenes pendientes en el editor", async () => {
    const editNewsData: INews = {
      id: "news-pending-img",
      slug: "noticia-pending-img",
      title: "Título con Subida Pendiente",
      excerpt: "Extracto noticia.",
      content: "Derivado",
      imageUrl: null,
      category: null,
      categoryId: null,
      tags: [],
      authorName: "Editor",
      status: "DRAFT",
      publishedAt: null,
      createdAt: "2026-05-10T12:00:00.000Z",
      updatedAt: "2026-05-10T12:00:00.000Z",
      contentSchemaVersion: 1,
      structuredContent: {
        root: { props: {} },
        content: [{ type: "RichText", props: { id: "r-1", text: "<p>Texto base</p>" } }],
      },
    };

    await act(async () => {
      render(
        React.createElement(NewsEditorForm, {
          mode: "edit",
          uploadSessionId: "session-pending-img",
          initialData: editNewsData,
        }),
      );
    });

    await act(async () => {
      emitDocChange("hash-baseline-pending", 0);
      emitDocChange("hash-uploading", 1, "<p>Subiendo foto</p>");
    });

    if (capturedEditorProps?.editorRef?.current) {
      jest.spyOn(capturedEditorProps.editorRef.current, "hasPendingUploads").mockReturnValue(true);
    }

    const saveContentBtn = screen.getByRole("button", { name: /Guardar contenido/i });
    expect(saveContentBtn).not.toBeDisabled();

    await act(async () => {
      fireEvent.click(saveContentBtn);
    });

    expect(toast.error).toHaveBeenCalledWith(
      "Hay subidas de archivos en curso, por favor espere a que finalicen.",
    );
    expect(mockEditNews).not.toHaveBeenCalled();
  });

  it("Concurrencia: Durante el guardado en vuelo, si el usuario continúa redactando, mantiene estado sucio y confirma únicamente la revisión previa", async () => {
    let resolveEdit: ((val: unknown) => void) | null = null;
    mockEditNews.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveEdit = resolve;
        }),
    );

    const editNewsData: INews = {
      id: "news-concurrent-1",
      slug: "noticia-concurrente",
      title: "Noticia Concurrente",
      excerpt: "Extracto.",
      content: "Derivado",
      imageUrl: null,
      category: null,
      categoryId: null,
      tags: [],
      authorName: "Editor",
      status: "DRAFT",
      publishedAt: null,
      createdAt: "2026-05-10T12:00:00.000Z",
      updatedAt: "2026-05-10T12:00:00.000Z",
      contentSchemaVersion: 1,
      structuredContent: {
        root: { props: {} },
        content: [{ type: "RichText", props: { id: "r-1", text: "<p>Inicio</p>" } }],
      },
    };

    await act(async () => {
      render(
        React.createElement(NewsEditorForm, {
          mode: "edit",
          uploadSessionId: "session-concurrent",
          initialData: editNewsData,
        }),
      );
    });

    // 1. Modificación inicial (Revisión 1)
    await act(async () => {
      emitDocChange("hash-baseline-concurrent", 0);
      emitDocChange("hash-revision-1", 1, "<p>Revisión 1</p>");
    });

    const saveContentBtn = screen.getByRole("button", { name: /Guardar contenido/i });
    expect(saveContentBtn).not.toBeDisabled();

    const ackSpy = jest.spyOn(capturedEditorProps.editorRef.current, "acknowledgeSave");

    // 2. Disparar guardado de contenido (queda en vuelo)
    act(() => {
      fireEvent.click(saveContentBtn);
    });

    // 3. Usuario continúa escribiendo durante la espera de red (Revisión 2)
    act(() => {
      emitDocChange("hash-revision-2", 2, "<p>Revisión 2 posterior</p>");
    });

    // 4. La llamada de red responde satisfactoriamente
    await act(async () => {
      resolveEdit?.({ error: false, data: { id: "news-concurrent-1" } });
    });

    // 5. AcknowledgeSave debe haberse llamado con revisión 1, nunca con revisión 2
    expect(ackSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        acknowledgedLocalRevision: 1,
      }),
    );
    expect(ackSpy).not.toHaveBeenCalledWith(
      expect.objectContaining({
        acknowledgedLocalRevision: 2,
      }),
    );

    // 6. El estado continúa dirty ("Cambios sin guardar") porque se escribió durante el guardado
    expect(screen.getAllByText(/Cambios sin guardar/i).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: /Guardar contenido/i })).not.toBeDisabled();
  });

  it("Fase 4.3.1: CMS intenta guardar una galería de 21 imágenes -> Bloquea el guardado", async () => {
    const editNewsData: INews = {
      id: "news-gal-21",
      slug: "noticia-gal-21",
      title: "Título con Galería de 21",
      excerpt: "Extracto noticia.",
      content: "Derivado",
      imageUrl: null,
      category: null,
      categoryId: null,
      tags: [],
      authorName: "Editor",
      status: "DRAFT",
      publishedAt: null,
      createdAt: "2026-05-10T12:00:00.000Z",
      updatedAt: "2026-05-10T12:00:00.000Z",
      contentSchemaVersion: 1,
      structuredContent: {
        root: { props: {} },
        content: [{ type: "RichText", props: { id: "r-1", text: "<p>Texto base</p>" } }],
      },
    };

    await act(async () => {
      render(
        React.createElement(NewsEditorForm, {
          mode: "edit",
          uploadSessionId: "session-gal-21",
          initialData: editNewsData,
        }),
      );
    });

    const docWith21Images = {
      schemaVersion: 1,
      schemaType: "gestion360/document" as const,
      doc: {
        type: "doc",
        content: [
          {
            type: "editorialGallery",
            attrs: {
              layout: "grid",
              columns: 2,
              gap: "medium",
              images: Array.from({ length: 21 }, (_, i) => ({
                id: `img-${i + 1}`,
                assetId: `ast-${i + 1}`,
                src: `https://test/${i + 1}.jpg`,
                alt: `Alt ${i + 1}`,
                caption: `Cap ${i + 1}`,
                status: "completed" as const,
              })),
            },
          },
        ],
      },
    };

    await act(async () => {
      emitDocChange("hash-baseline-gal", 0);
      emitDocChange("hash-gal-21", 1, "<p>Galería 21</p>", docWith21Images);
    });

    const saveContentBtn = screen.getByRole("button", { name: /Guardar contenido/i });
    expect(saveContentBtn).not.toBeDisabled();

    await act(async () => {
      fireEvent.click(saveContentBtn);
    });

    // Bloquea el guardado: no llama a editNews y muestra toast.error
    expect(mockEditNews).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(
      expect.stringContaining("Una galería editorial contiene 21 imágenes, superando el límite máximo permitido de 20"),
    );
  });
});
