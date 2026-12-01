/**
 * @jest-environment jsdom
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import React from "react";
import { render, act, fireEvent, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import {
  DocumentEditor,
  DocumentImageView,
  type DocumentEditorRef,
  isDocumentJSON,
  type DocumentJSON,
  isValidLinkHref,
  validateDocumentNodesRecursively,
} from "./index";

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

describe("DocumentEditor — Consolidación Visual de Imágenes y Cierre Fase B", () => {
  // ==========================================================================
  // GRUPO 1: Auditoría de Fase B (Enlaces, Robustez y Validación Recursiva)
  // ==========================================================================
  describe("1. Auditoría de Fase B: Enlaces, Sanitización y Validación de Esquema", () => {
    it("1.1 — isValidLinkHref rechaza variantes ofuscadas, caracteres de control y esquemas inseguros", () => {
      // Esquemas prohibidos directos
      expect(isValidLinkHref("javascript:alert(1)")).toBe(false);
      expect(isValidLinkHref("data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==")).toBe(false);
      expect(isValidLinkHref("vbscript:msgbox(1)")).toBe(false);

      // Ofuscación con caracteres de control ASCII (0-31, 127) y espacios en blanco
      expect(isValidLinkHref("java\0script:alert(1)")).toBe(false);
      expect(isValidLinkHref("java\x01script:alert(1)")).toBe(false);
      expect(isValidLinkHref("java\tscript:alert(1)")).toBe(false);
      expect(isValidLinkHref("java\nscript:alert(1)")).toBe(false);
      expect(isValidLinkHref("  javascript:alert(1)  ")).toBe(false);

      // Ofuscación con espacios de ancho cero (Zero-width characters)
      expect(isValidLinkHref("java\u200Bscript:alert(1)")).toBe(false);
      expect(isValidLinkHref("java\u200Cscript:alert(1)")).toBe(false);
      expect(isValidLinkHref("java\u200Dscript:alert(1)")).toBe(false);
      expect(isValidLinkHref("java\uFEFFscript:alert(1)")).toBe(false);

      // Ofuscación mediante codificación porcentual de dos puntos (javascript%3A)
      expect(isValidLinkHref("javascript%3Aalert(1)")).toBe(false);
      expect(isValidLinkHref("JAVASCRIPT%3Aalert(1)")).toBe(false);

      // Protocolos legítimos permitidos
      expect(isValidLinkHref("https://gestion360.can.gob.bo/noticias")).toBe(true);
      expect(isValidLinkHref("http://localhost:3000/articulos")).toBe(true);
      expect(isValidLinkHref("mailto:contacto@can.gob.bo")).toBe(true);
      expect(isValidLinkHref("tel:+59122123456")).toBe(true);
      expect(isValidLinkHref("/portal/noticias/resolucion-123")).toBe(true);
      expect(isValidLinkHref("#seccion-editorial")).toBe(true);
    });

    it("1.2 — validateDocumentNodesRecursively e isDocumentJSON rechazan documentos con enlaces inseguros", () => {
      const maliciousDoc: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        doc: {
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [
                {
                  type: "text",
                  text: "Haz clic aquí",
                  marks: [
                    {
                      type: "link",
                      attrs: {
                        href: "javascript:alert(document.cookie)",
                      },
                    },
                  ],
                },
              ],
            },
          ],
        },
      };

      expect(validateDocumentNodesRecursively(maliciousDoc.doc)).toBe(false);
      expect(isDocumentJSON(maliciousDoc)).toBe(false);
    });

    it("1.3 — validateDocumentNodesRecursively e isDocumentJSON aceptan documentos con enlaces legítimos", () => {
      const validDoc: DocumentJSON = {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        doc: {
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [
                {
                  type: "text",
                  text: "Enlace legítimo",
                  marks: [
                    {
                      type: "link",
                      attrs: {
                        href: "https://gestion360.can.gob.bo",
                        target: "_blank",
                      },
                    },
                  ],
                },
              ],
            },
          ],
        },
      };

      expect(validateDocumentNodesRecursively(validDoc.doc)).toBe(true);
      expect(isDocumentJSON(validDoc)).toBe(true);
    });

    it("1.4 — Top Ribbon: Inserción de enlace con selección vacía solicita texto y lo inserta", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const { container } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: "<p></p>",
        }),
      );

      const linkBtn = container.querySelector('button[aria-label="Insertar o editar enlace"]') as HTMLButtonElement;
      expect(linkBtn).not.toBeNull();

      act(() => {
        fireEvent.click(linkBtn);
      });

      // Al no haber texto seleccionado, se despliega el input de texto del enlace
      const textInput = container.querySelector('input[placeholder="Texto para mostrar (opcional)"]') as HTMLInputElement;
      const urlInput = container.querySelector('input[placeholder="https://ejemplo.com o /ruta"]') as HTMLInputElement;
      expect(textInput).not.toBeNull();
      expect(urlInput).not.toBeNull();

      // Completar campos y enviar
      act(() => {
        fireEvent.change(textInput, { target: { value: "Portal Institucional" } });
        fireEvent.change(urlInput, { target: { value: "https://can.gob.bo" } });
      });

      const applyBtn = container.querySelector('button[type="submit"]') as HTMLButtonElement;
      expect(applyBtn).not.toBeNull();

      act(() => {
        fireEvent.click(applyBtn);
      });

      const html = ref.current?.getHTML() || "";
      expect(html).toContain('href="https://can.gob.bo"');
      expect(html).toContain("Portal Institucional");
    });

    it("1.5 — Top Ribbon: Popover de enlace muestra error si la URL ingresada es inválida", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const { container } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: "<p>Texto base</p>",
        }),
      );

      const linkBtn = container.querySelector('button[aria-label="Insertar o editar enlace"]') as HTMLButtonElement;
      act(() => {
        fireEvent.click(linkBtn);
      });

      const urlInput = container.querySelector('input[placeholder="https://ejemplo.com o /ruta"]') as HTMLInputElement;
      act(() => {
        fireEvent.change(urlInput, { target: { value: "javascript:void(0)" } });
      });

      const applyBtn = container.querySelector('button[type="submit"]') as HTMLButtonElement;
      act(() => {
        fireEvent.click(applyBtn);
      });

      // El popover permanece abierto mostrando el mensaje de error
      expect(container.textContent).toContain("URL no válida");
    });
  });

  // ==========================================================================
  // GRUPO 2: Inserción de Imágenes desde Ribbon y Flujo Completo
  // ==========================================================================
  describe("2. Top Ribbon: Inserción de Imágenes e Integración de Archivo", () => {
    it("2.1 — El Ribbon contiene el botón de imagen con accesibilidad y su input de archivo", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const { container } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: "<p>Inicio</p>",
        }),
      );

      const imageBtn = container.querySelector('button[aria-label="Insertar imagen"]') as HTMLButtonElement;
      expect(imageBtn).not.toBeNull();

      const fileInput = container.querySelector('input[type="file"][accept*="image/"]') as HTMLInputElement;
      expect(fileInput).not.toBeNull();
    });

    it("2.2 — Seleccionar una imagen válida en el file input ejecuta la carga y renderiza NodeView", async () => {
      const ref = React.createRef<DocumentEditorRef>();
      const uploadHandler = jest.fn(async () => ({
        src: "https://cdn.gestion360.com/noticia-editorial.jpg",
        width: 800,
        height: 600,
        alt: "Fotografía oficial",
        caption: "Reunión de cancilleres",
      }));

      const { container } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: "<p>Inicio</p>",
          onImageUpload: uploadHandler,
        }),
      );

      const fileInput = container.querySelector('input[type="file"][accept*="image/"]') as HTMLInputElement;
      const file = new File(["imagen-binaria"], "cancilleres.jpg", { type: "image/jpeg" });

      await act(async () => {
        fireEvent.change(fileInput, { target: { files: [file] } });
      });

      expect(uploadHandler).toHaveBeenCalledTimes(1);
      const html = ref.current?.getHTML() || "";
      expect(html).toContain("https://cdn.gestion360.com/noticia-editorial.jpg");
    });

    it("2.3 — Seleccionar un archivo inválido invoca onImageUploadError y no altera el documento", async () => {
      const ref = React.createRef<DocumentEditorRef>();
      const errorHandler = jest.fn();
      const uploadHandler = jest.fn();

      const { container } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: "<p>Inicio</p>",
          onImageUpload: uploadHandler,
          onImageUploadError: errorHandler,
        }),
      );

      const fileInput = container.querySelector('input[type="file"][accept*="image/"]') as HTMLInputElement;
      const invalidFile = new File(["script"], "malware.exe", { type: "application/x-msdownload" });

      await act(async () => {
        fireEvent.change(fileInput, { target: { files: [invalidFile] } });
      });

      expect(errorHandler).toHaveBeenCalledTimes(1);
      expect(uploadHandler).not.toHaveBeenCalled();
      expect(ref.current?.getHTML()).not.toContain("malware.exe");
    });
  });

  // ==========================================================================
  // GRUPO 3: Estados Visuales de DocumentImageView (Uploading, Error, Persisted)
  // ==========================================================================
  describe("3. DocumentImageView: Estados Visuales Reactivos", () => {
    it("3.1 — Estado Uploading: Muestra barra de progreso, porcentaje y botón de cancelación", () => {
      const mockCancel = jest.fn();
      const mockStorage = {
        documentImage: {
          getUploadRecord: jest.fn(() => ({
            uploadId: "upl-1",
            sessionId: "sess-1",
            file: new File([], "test.jpg"),
            state: "uploading" as const,
            progress: 45,
            error: null,
            abortController: new AbortController(),
            result: null,
            displaySrc: "blob:http://localhost/test",
            createdAt: Date.now(),
            updatedAt: Date.now(),
          })),
          cancelUpload: mockCancel,
        },
      };

      const mockNode = {
        attrs: {
          uploadId: "upl-1",
          displaySrc: "blob:http://localhost/test",
          src: "",
          layout: "block-center" as const,
        },
      };

      const { getByTestId, getByLabelText } = render(
        React.createElement(DocumentImageView, {
          editor: { storage: mockStorage } as any,
          node: mockNode as any,
          updateAttributes: jest.fn(),
          deleteNode: jest.fn(),
          selected: false,
        } as any),
      );

      expect(getByTestId("image-state-uploading")).toBeInTheDocument();
      expect(screen.getByText(/45\s*%/)).toBeInTheDocument();

      const cancelBtn = getByLabelText("Cancelar subida");
      expect(cancelBtn).toBeInTheDocument();

      act(() => {
        fireEvent.click(cancelBtn);
      });
      expect(mockCancel).toHaveBeenCalledWith("upl-1");
    });

    it("3.2 — Estado Error: Muestra contenedor de alerta, mensaje de error, reintentar y eliminar", () => {
      const mockRetry = jest.fn();
      const mockDelete = jest.fn();
      const mockStorage = {
        documentImage: {
          getUploadRecord: jest.fn(() => ({
            uploadId: "upl-err",
            sessionId: "sess-1",
            file: new File([], "error.jpg"),
            state: "error" as const,
            progress: 0,
            error: new Error("Fallo de red o servidor no disponible"),
            abortController: new AbortController(),
            result: null,
            displaySrc: "blob:http://localhost/error",
            createdAt: Date.now(),
            updatedAt: Date.now(),
          })),
          retryUpload: mockRetry,
        },
      };

      const mockNode = {
        attrs: {
          uploadId: "upl-err",
          displaySrc: "blob:http://localhost/error",
          src: "",
          layout: "block-center" as const,
        },
      };

      const { getByTestId, getByLabelText } = render(
        React.createElement(DocumentImageView, {
          editor: { storage: mockStorage } as any,
          node: mockNode as any,
          updateAttributes: jest.fn(),
          deleteNode: mockDelete,
          selected: false,
        } as any),
      );

      expect(getByTestId("image-state-error")).toBeInTheDocument();
      expect(screen.getByText("Fallo de red o servidor no disponible")).toBeInTheDocument();

      const retryBtn = getByLabelText("Reintentar subida");
      expect(retryBtn).toBeInTheDocument();
      act(() => {
        fireEvent.click(retryBtn);
      });
      expect(mockRetry).toHaveBeenCalledWith("upl-err");

      const deleteBtn = getByLabelText("Eliminar imagen fallida");
      expect(deleteBtn).toBeInTheDocument();
      act(() => {
        fireEvent.click(deleteBtn);
      });
      expect(mockDelete).toHaveBeenCalled();
    });

    it("3.3 — Estado Persisted: Muestra la imagen final, clases de layout y caption semántico", () => {
      const mockNode = {
        attrs: {
          src: "https://cdn.gestion360.com/foto-final.webp",
          alt: "Fotografía de la asamblea",
          caption: "Sesión plenaria del organismo",
          layout: "block-center" as const,
          width: 720,
        },
      };

      const { container } = render(
        React.createElement(DocumentImageView, {
          editor: { storage: {} } as any,
          node: mockNode as any,
          updateAttributes: jest.fn(),
          deleteNode: jest.fn(),
          selected: false,
        } as any),
      );

      const img = container.querySelector("img") as HTMLImageElement;
      expect(img).not.toBeNull();
      expect(img.src).toBe("https://cdn.gestion360.com/foto-final.webp");
      expect(img.alt).toBe("Fotografía de la asamblea");

      const figcaption = container.querySelector("figcaption");
      expect(figcaption).not.toBeNull();
      expect(figcaption?.textContent).toContain("Sesión plenaria del organismo");
    });
  });

  // ==========================================================================
  // GRUPO 4: Toolbar Contextual Flotante de Imagen
  // ==========================================================================
  describe("4. DocumentImageView: Toolbar Contextual Flotante en Selección", () => {
    it("4.1 — Al estar seleccionada (selected: true), renderiza el toolbar flotante con todos sus controles", () => {
      const mockNode = {
        attrs: {
          src: "https://cdn.gestion360.com/foto.jpg",
          alt: "Foto descriptiva",
          layout: "block-center" as const,
        },
      };

      const { getByTestId, getByLabelText } = render(
        React.createElement(DocumentImageView, {
          editor: { storage: {} } as any,
          node: mockNode as any,
          updateAttributes: jest.fn(),
          deleteNode: jest.fn(),
          selected: true,
        } as any),
      );

      const toolbar = getByTestId("document-image-toolbar");
      expect(toolbar).toBeInTheDocument();

      // Botones de alineación / layout
      expect(getByLabelText("Alinear a la izquierda")).toBeInTheDocument();
      expect(getByLabelText("Centrar")).toBeInTheDocument();
      expect(getByLabelText("Alinear a la derecha")).toBeInTheDocument();
      expect(getByLabelText("Ancho completo")).toBeInTheDocument();

      // Presets de tamaño
      expect(screen.getByText("25%")).toBeInTheDocument();
      expect(screen.getByText("50%")).toBeInTheDocument();
      expect(screen.getByText("75%")).toBeInTheDocument();
      expect(screen.getByText("100%")).toBeInTheDocument();

      // Metadatos y eliminación
      expect(getByLabelText("Editar texto alternativo")).toBeInTheDocument();
      expect(getByLabelText("Eliminar imagen")).toBeInTheDocument();
    });

    it("4.2 — Cambiar la alineación invoca updateAttributes con el layout correspondiente", () => {
      const mockUpdate = jest.fn();
      const mockNode = {
        attrs: {
          src: "https://cdn.gestion360.com/foto.jpg",
          layout: "block-center" as const,
        },
      };

      const { getByLabelText } = render(
        React.createElement(DocumentImageView, {
          editor: { storage: {} } as any,
          node: mockNode as any,
          updateAttributes: mockUpdate,
          deleteNode: jest.fn(),
          selected: true,
        } as any),
      );

      const leftBtn = getByLabelText("Alinear a la izquierda");
      act(() => {
        fireEvent.click(leftBtn);
      });
      expect(mockUpdate).toHaveBeenCalledWith({ layout: "float-left" });

      const fullWidthBtn = getByLabelText("Ancho completo");
      act(() => {
        fireEvent.click(fullWidthBtn);
      });
      expect(mockUpdate).toHaveBeenCalledWith({ layout: "full-width" });
    });

    it("4.3 — Los presets de tamaño invocan updateAttributes con anchos porcentuales", () => {
      const mockUpdate = jest.fn();
      const mockNode = {
        attrs: {
          src: "https://cdn.gestion360.com/foto.jpg",
          layout: "block-center" as const,
        },
      };

      const { getByText } = render(
        React.createElement(DocumentImageView, {
          editor: { storage: {} } as any,
          node: mockNode as any,
          updateAttributes: mockUpdate,
          deleteNode: jest.fn(),
          selected: true,
        } as any),
      );

      act(() => {
        fireEvent.click(getByText("50%"));
      });
      expect(mockUpdate).toHaveBeenCalledWith({ width: "50%", height: null });
    });

    it("4.4 — El popover de texto alternativo actualiza el atributo alt", () => {
      const mockUpdate = jest.fn();
      const mockNode = {
        attrs: {
          src: "https://cdn.gestion360.com/foto.jpg",
          alt: "Antiguo alt",
          layout: "block-center" as const,
        },
      };

      const { getByLabelText, getByTestId } = render(
        React.createElement(DocumentImageView, {
          editor: { storage: {} } as any,
          node: mockNode as any,
          updateAttributes: mockUpdate,
          deleteNode: jest.fn(),
          selected: true,
        } as any),
      );

      const altBtn = getByLabelText("Editar texto alternativo");
      act(() => {
        fireEvent.click(altBtn);
      });

      const altInput = getByTestId("image-alt-input");
      act(() => {
        fireEvent.change(altInput, { target: { value: "Nuevo texto accesible" } });
      });

      const confirmBtn = getByTestId("image-alt-save-btn");
      act(() => {
        fireEvent.click(confirmBtn);
      });

      expect(mockUpdate).toHaveBeenCalledWith({ alt: "Nuevo texto accesible" });
    });

    it("4.5 — El botón de eliminar imagen ejecuta deleteNode", () => {
      const mockDelete = jest.fn();
      const mockNode = {
        attrs: {
          src: "https://cdn.gestion360.com/foto.jpg",
          layout: "block-center" as const,
        },
      };

      const { getByLabelText } = render(
        React.createElement(DocumentImageView, {
          editor: { storage: {} } as any,
          node: mockNode as any,
          updateAttributes: jest.fn(),
          deleteNode: mockDelete,
          selected: true,
        } as any),
      );

      const deleteBtn = getByLabelText("Eliminar imagen");
      act(() => {
        fireEvent.click(deleteBtn);
      });

      expect(mockDelete).toHaveBeenCalled();
    });
  });

  // ==========================================================================
  // GRUPO 5: Redimensionamiento y Undo/Redo Consistente
  // ==========================================================================
  describe("5. DocumentImageView: Redimensionamiento Interactivo", () => {
    it("5.1 — Presenta el control de redimensionamiento (handle) cuando está seleccionada", () => {
      const mockNode = {
        attrs: {
          src: "https://cdn.gestion360.com/foto.jpg",
          layout: "block-center" as const,
        },
      };

      const { getByTestId } = render(
        React.createElement(DocumentImageView, {
          editor: { storage: {} } as any,
          node: mockNode as any,
          updateAttributes: jest.fn(),
          deleteNode: jest.fn(),
          selected: true,
        } as any),
      );

      expect(getByTestId("image-resize-handle")).toBeInTheDocument();
    });
  });
});
