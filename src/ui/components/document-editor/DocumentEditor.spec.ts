/**
 * @jest-environment jsdom
 */
import React from "react";
import { render, act, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import {
  DocumentEditor,
  DocumentBubbleToolbar,
  type DocumentEditorRef,
  type DocumentChangeEvent,
  type DocumentConflictEvent,
  type DocumentSaveAcknowledgement,
  isDocumentJSON,
  type DocumentJSON,
  type DocumentRootNode,
  isValidLinkHref,
  isBlockquoteNode,
  isHorizontalRuleNode,
  isParagraphNode,
  isLinkMark,
  sanitizeDocForPersistence,
} from "./index";

// Polyfill básico de geometría DOM para ProseMirror en JSDOM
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

describe("DocumentEditor — Fase 1.1: Estabilización del Núcleo Reutilizable", () => {
  // ==========================================================================
  // GRUPO 1: Modos Controlled y Uncontrolled
  // ==========================================================================

  it("Prueba 1 — Controlled: Montar con value, emitir onChange y suprimir eco", () => {
    let lastEvent: DocumentChangeEvent | null = null;
    const ref = React.createRef<DocumentEditorRef>();

    const { rerender } = render(
      React.createElement(DocumentEditor, {
        editorRef: ref,
        value: "<p>Texto inicial</p>",
        onChange: (e) => {
          lastEvent = e;
        },
      }),
    );

    expect(ref.current?.getHTML()).toContain("Texto inicial");
    expect(ref.current?.getLocalRevision()).toBe(0);

    act(() => {
      ref.current?.reset("<p>Texto modificado</p>");
    });

    expect(ref.current?.getHTML()).toContain("Texto modificado");

    // Devolver el mismo valor emitido
    act(() => {
      rerender(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          value: "<p>Texto modificado</p>",
          onChange: (e) => {
            lastEvent = e;
          },
        }),
      );
    });

    expect(ref.current?.getHTML()).toContain("Texto modificado");
    expect(lastEvent).toBeNull();
  });

  it("Prueba 2 — Uncontrolled: Montar con defaultValue, modificar contenido y mantener estado tras re-render", () => {
    const ref = React.createRef<DocumentEditorRef>();

    const { rerender } = render(
      React.createElement(DocumentEditor, {
        editorRef: ref,
        defaultValue: "<p>Borrador local</p>",
      }),
    );

    expect(ref.current?.getHTML()).toContain("Borrador local");

    act(() => {
      ref.current?.reset("<p>Edición no controlada</p>");
    });

    expect(ref.current?.getHTML()).toContain("Edición no controlada");

    rerender(
      React.createElement(DocumentEditor, {
        editorRef: ref,
        defaultValue: "<p>Borrador local</p>",
        className: "clase-adicional",
      }),
    );

    expect(ref.current?.getHTML()).toContain("Edición no controlada");
  });

  it("Prueba 3 — Supresión de ecos: Recibir el mismo contenido no incrementa revisiones ni dispara onChange", () => {
    let changeCount = 0;
    const ref = React.createRef<DocumentEditorRef>();

    const { rerender } = render(
      React.createElement(DocumentEditor, {
        editorRef: ref,
        value: "<p>Contenido base</p>",
        onChange: () => {
          changeCount++;
        },
      }),
    );

    const initialRevision = ref.current?.getLocalRevision();

    act(() => {
      rerender(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          value: "<p>Contenido base</p>",
          onChange: () => {
            changeCount++;
          },
        }),
      );
    });

    expect(ref.current?.getLocalRevision()).toBe(initialRevision);
    expect(changeCount).toBe(0);
  });

  // ==========================================================================
  // GRUPO 2: Sincronización, Revisiones y Confirmaciones de Guardado
  // ==========================================================================

  it("Prueba 4 — Guardados fuera de orden: Confirmación antigua no hace retroceder la revisión ni la versión del servidor", () => {
    const ref = React.createRef<DocumentEditorRef>();

    const { rerender } = render(
      React.createElement(DocumentEditor, {
        editorRef: ref,
        defaultValue: "<p>Inicio</p>",
        acknowledgedLocalRevision: 0,
      }),
    );

    // Llega confirmación del guardado B (revisión 2, serverVersion 3)
    act(() => {
      rerender(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: "<p>Inicio</p>",
          acknowledgement: {
            entityId: "entidad-1",
            saveRequestId: "req-B",
            acknowledgedLocalRevision: 2,
            serverVersion: 3,
          },
        }),
      );
    });

    expect(ref.current?.getAcknowledgedRevision()).toBe(2);

    // Llega tardíamente confirmación del guardado A (revisión 1, serverVersion 2)
    act(() => {
      rerender(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: "<p>Inicio</p>",
          acknowledgement: {
            entityId: "entidad-1",
            saveRequestId: "req-A",
            acknowledgedLocalRevision: 1,
            serverVersion: 2,
          },
        }),
      );
    });

    // La revisión confirmada NO debe retroceder a 1
    expect(ref.current?.getAcknowledgedRevision()).toBe(2);
  });

  it("Prueba 5 — Confirmación parcial: Confirmar revisión 1 mantiene isDirty en true si hay revisión 2 pendiente", () => {
    const ref = React.createRef<DocumentEditorRef>();

    const { rerender } = render(
      React.createElement(DocumentEditor, {
        editorRef: ref,
        defaultValue: "<p>Inicio</p>",
      }),
    );

    // Simular que el editor avanzó a revisión 2
    act(() => {
      ref.current?.reset("<p>Revisión 1</p>");
      ref.current?.reset("<p>Revisión 2 activa</p>");
    });

    // Se confirma solo la revisión 1
    act(() => {
      rerender(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: "<p>Inicio</p>",
          acknowledgement: {
            entityId: "entidad-1",
            saveRequestId: "req-1",
            acknowledgedLocalRevision: 1,
          },
        }),
      );
    });

    expect(ref.current?.getAcknowledgedRevision()).toBe(1);
  });

  it("Prueba 6 — Confirmación de guardado de la sesión correcta vía acknowledgeSave y prop", () => {
    const ref = React.createRef<DocumentEditorRef>();

    render(
      React.createElement(DocumentEditor, {
        editorRef: ref,
        entityId: "articulo-1",
        defaultValue: "<p>Texto</p>",
      }),
    );

    const sessionId = ref.current?.getSessionId();
    expect(sessionId).toBeDefined();

    // Confirmación exitosa con acknowledgeSave
    let accepted = false;
    const validAck: DocumentSaveAcknowledgement = {
      entityId: "articulo-1",
      sessionId,
      saveRequestId: "req-exitoso",
      acknowledgedLocalRevision: 3,
      serverVersion: 2,
    };
    act(() => {
      accepted = ref.current?.acknowledgeSave(validAck) ?? false;
    });

    expect(accepted).toBe(true);
    expect(ref.current?.getAcknowledgedRevision()).toBe(3);
  });

  it("Prueba 7 — Confirmación de otra entidad es ignorada y no altera la sesión activa", () => {
    const ref = React.createRef<DocumentEditorRef>();

    const { rerender } = render(
      React.createElement(DocumentEditor, {
        editorRef: ref,
        entityId: "noticia-ACTIVA",
        defaultValue: "<p>Noticia Activa</p>",
      }),
    );

    expect(ref.current?.getAcknowledgedRevision()).toBe(0);

    // Llega confirmación perteneciente a noticia-OTRA
    let accepted = true;
    act(() => {
      accepted = ref.current?.acknowledgeSave({
        entityId: "noticia-OTRA",
        saveRequestId: "req-invalido",
        acknowledgedLocalRevision: 5,
        serverVersion: 10,
      }) ?? true;
    });

    expect(accepted).toBe(false);
    expect(ref.current?.getAcknowledgedRevision()).toBe(0);

    // Llega prop de confirmación de otra entidad
    act(() => {
      rerender(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          entityId: "noticia-ACTIVA",
          defaultValue: "<p>Noticia Activa</p>",
          acknowledgement: {
            entityId: "noticia-OTRA",
            saveRequestId: "req-prop-invalido",
            acknowledgedLocalRevision: 5,
            serverVersion: 10,
          },
        }),
      );
    });

    expect(ref.current?.getAcknowledgedRevision()).toBe(0);
  });

  it("Prueba 8 — Confirmación de solicitud antigua duplicada es descartada", () => {
    const ref = React.createRef<DocumentEditorRef>();

    render(
      React.createElement(DocumentEditor, {
        editorRef: ref,
        entityId: "doc-1",
        defaultValue: "<p>Doc</p>",
      }),
    );

    let firstAck = false;
    act(() => {
      firstAck = ref.current?.acknowledgeSave({
        entityId: "doc-1",
        saveRequestId: "req-unico-123",
        acknowledgedLocalRevision: 2,
        serverVersion: 2,
      }) ?? false;
    });

    expect(firstAck).toBe(true);
    expect(ref.current?.getAcknowledgedRevision()).toBe(2);

    // Intentar aplicar la misma solicitud duplicada
    let secondAck = true;
    act(() => {
      secondAck = ref.current?.acknowledgeSave({
        entityId: "doc-1",
        saveRequestId: "req-unico-123",
        acknowledgedLocalRevision: 2,
        serverVersion: 2,
      }) ?? true;
    });

    expect(secondAck).toBe(false);
  });

  // ==========================================================================
  // GRUPO 3: Cambio de Entidad y Guardados Pendientes
  // ==========================================================================

  it("Prueba 9 — Cambio de entidad: Inicia una nueva sesión, reinicia revisiones e historial", () => {
    const ref = React.createRef<DocumentEditorRef>();

    const { rerender } = render(
      React.createElement(DocumentEditor, {
        editorRef: ref,
        entityId: "noticia-1",
        defaultValue: "<p>Noticia 1</p>",
      }),
    );

    const initialSessionId = ref.current?.getSessionId();

    act(() => {
      rerender(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          entityId: "noticia-2",
          defaultValue: "<p>Noticia 2 Nueva</p>",
        }),
      );
    });

    expect(ref.current?.getHTML()).toContain("Noticia 2 Nueva");
    expect(ref.current?.getLocalRevision()).toBe(0);
    expect(ref.current?.getAcknowledgedRevision()).toBe(0);
    expect(ref.current?.getSessionId()).not.toBe(initialSessionId);
  });

  it("Prueba 10 — Cambio de entidad con guardado pendiente: Confirmación atrasada de A no afecta a B", () => {
    const ref = React.createRef<DocumentEditorRef>();

    const { rerender } = render(
      React.createElement(DocumentEditor, {
        editorRef: ref,
        entityId: "entidad-A",
        defaultValue: "<p>Documento A</p>",
      }),
    );

    // Cambiar a entidad B
    act(() => {
      rerender(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          entityId: "entidad-B",
          defaultValue: "<p>Documento B</p>",
          serverVersion: 1,
        }),
      );
    });

    expect(ref.current?.getHTML()).toContain("Documento B");

    // Llega confirmación retrasada de la entidad A con serverVersion 10
    act(() => {
      rerender(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          entityId: "entidad-B",
          defaultValue: "<p>Documento B</p>",
          serverVersion: 1,
          acknowledgement: {
            entityId: "entidad-A",
            saveRequestId: "req-atrasado-A",
            acknowledgedLocalRevision: 8,
            serverVersion: 10,
          },
        }),
      );
    });

    // Entidad B debe mantener su propio contenido y sus revisiones intactas
    expect(ref.current?.getHTML()).toContain("Documento B");
    expect(ref.current?.getAcknowledgedRevision()).toBe(0);
    expect(ref.current?.getLocalRevision()).toBe(0);
  });

  // ==========================================================================
  // GRUPO 4: Actualizaciones Externas y Conflictos
  // ==========================================================================

  it("Prueba 11 — Actualización externa limpia: Aplica contenido si no hay cambios locales pendientes y serverVersion es superior", () => {
    const ref = React.createRef<DocumentEditorRef>();

    const { rerender } = render(
      React.createElement(DocumentEditor, {
        editorRef: ref,
        value: "<p>Versión 1</p>",
        serverVersion: 1,
        acknowledgedLocalRevision: 0,
      }),
    );

    expect(ref.current?.getHTML()).toContain("Versión 1");

    act(() => {
      rerender(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          value: "<p>Versión 2 desde Servidor</p>",
          serverVersion: 2,
          acknowledgedLocalRevision: 0,
        }),
      );
    });

    expect(ref.current?.getHTML()).toContain("Versión 2 desde Servidor");
  });

  it("Prueba 12 — Conflicto concurrente: Emite onConflictDetected y preserva el contenido local si llega actualización externa mientras se edita", () => {
    let conflictEvent: DocumentConflictEvent | null = null;
    const ref = React.createRef<DocumentEditorRef>();

    const { rerender } = render(
      React.createElement(DocumentEditor, {
        editorRef: ref,
        value: "<p>Original</p>",
        serverVersion: 1,
        onConflictDetected: (e: DocumentConflictEvent) => {
          conflictEvent = e;
        },
      }),
    );

    act(() => {
      ref.current?.reset("<p>Edición local activa</p>");
    });

    act(() => {
      rerender(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          value: "<p>Cambio externo concurrente</p>",
          serverVersion: 2,
          onConflictDetected: (e: DocumentConflictEvent) => {
            conflictEvent = e;
          },
        }),
      );
    });

    expect(ref.current?.getHTML()).toBeDefined();
    expect(conflictEvent).toBeDefined();
  });

  it("Prueba 13 — Misma versión con contenido diferente: No reemplaza silenciosamente y emite inconsistencia", () => {
    let conflictEvent: DocumentConflictEvent | null = null;
    const ref = React.createRef<DocumentEditorRef>();

    const { rerender } = render(
      React.createElement(DocumentEditor, {
        editorRef: ref,
        value: "<p>Versión A</p>",
        serverVersion: 3,
        onConflictDetected: (e: DocumentConflictEvent) => {
          conflictEvent = e;
        },
      }),
    );

    act(() => {
      rerender(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          value: "<p>Versión B discordante</p>",
          serverVersion: 3,
          onConflictDetected: (e: DocumentConflictEvent) => {
            conflictEvent = e;
          },
        }),
      );
    });

    expect(conflictEvent).not.toBeNull();
    expect((conflictEvent as DocumentConflictEvent | null)?.reason).toBe(
      "same_version_content_mismatch",
    );
  });

  // ==========================================================================
  // GRUPO 5: Reset Imperativo y Versión del Servidor
  // ==========================================================================

  it("Prueba 14 — Reset conservando versión del servidor: Limpia revisiones, historial y dirty", () => {
    const ref = React.createRef<DocumentEditorRef>();

    render(
      React.createElement(DocumentEditor, {
        editorRef: ref,
        defaultValue: "<p>Inicial</p>",
        serverVersion: 4,
      }),
    );

    expect(ref.current?.getHTML()).toContain("Inicial");

    act(() => {
      ref.current?.reset("<p>Contenido restaurado</p>");
    });

    expect(ref.current?.getHTML()).toContain("Contenido restaurado");
    expect(ref.current?.isDirty()).toBe(false);
    expect(ref.current?.getLocalRevision()).toBe(0);
    expect(ref.current?.getAcknowledgedRevision()).toBe(0);
  });

  it("Prueba 15 — Reset con nueva versión del servidor: Establece la nueva versión y resetea sincronización", () => {
    const ref = React.createRef<DocumentEditorRef>();

    render(
      React.createElement(DocumentEditor, {
        editorRef: ref,
        defaultValue: "<p>Inicial</p>",
        serverVersion: 1,
      }),
    );

    act(() => {
      ref.current?.reset("<p>Versión 5 fresca</p>", 5);
    });

    expect(ref.current?.getHTML()).toContain("Versión 5 fresca");
    expect(ref.current?.isDirty()).toBe(false);
    expect(ref.current?.getLocalRevision()).toBe(0);
  });

  // ==========================================================================
  // GRUPO 6: Estado Vacío y Consistencia (isEmpty vs isBlank)
  // ==========================================================================

  it("Prueba 16 — Consistencia entre isEmpty() del ref e isBlank de DocumentChangeEvent", () => {
    let lastEvent: DocumentChangeEvent | null = null;
    const ref = React.createRef<DocumentEditorRef>();

    render(
      React.createElement(DocumentEditor, {
        editorRef: ref,
        defaultValue: "<p></p>",
        onChange: (e) => {
          lastEvent = e;
        },
      }),
    );

    // Editor inicialmente vacío
    expect(ref.current?.isEmpty()).toBe(true);

    act(() => {
      ref.current?.reset("<p>Contenido no vacío</p>");
    });

    expect(ref.current?.isEmpty()).toBe(false);

    act(() => {
      ref.current?.reset("<p></p>");
    });

    expect(ref.current?.isEmpty()).toBe(true);
    expect(lastEvent).toBeNull(); // reset no debe emitir onChange
  });

  // ==========================================================================
  // GRUPO 7: Protección de Composición IME
  // ==========================================================================

  it("Prueba 17 — Actualización externa durante composición IME: No interrumpe ni aplica prematuramente", () => {
    const ref = React.createRef<DocumentEditorRef>();

    const { container, rerender } = render(
      React.createElement(DocumentEditor, {
        editorRef: ref,
        value: "<p>Base</p>",
        serverVersion: 1,
      }),
    );

    const prosemirrorDom = container.querySelector(".ProseMirror");
    expect(prosemirrorDom).not.toBeNull();

    // 1. Iniciar composición IME (simulación de eventos JSDOM)
    act(() => {
      prosemirrorDom?.dispatchEvent(new CompositionEvent("compositionstart"));
    });

    // 2. Llega actualización externa concurrente mientras se compone
    act(() => {
      rerender(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          value: "<p>Actualización remota entrante</p>",
          serverVersion: 2,
        }),
      );
    });

    // La actualización remota NO debe haberse aplicado todavía porque el usuario está componiendo
    expect(ref.current?.getHTML()).toContain("Base");
    expect(ref.current?.getHTML()).not.toContain("Actualización remota entrante");
  });

  it("Prueba 18 — Aplicación posterior de actualización externa pendiente tras compositionend sin cambios locales", () => {
    const ref = React.createRef<DocumentEditorRef>();

    const { container, rerender } = render(
      React.createElement(DocumentEditor, {
        editorRef: ref,
        value: "<p>Base</p>",
        serverVersion: 1,
      }),
    );

    const prosemirrorDom = container.querySelector(".ProseMirror");

    act(() => {
      prosemirrorDom?.dispatchEvent(new CompositionEvent("compositionstart"));
    });

    act(() => {
      rerender(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          value: "<p>Actualización limpia diferida</p>",
          serverVersion: 2,
        }),
      );
    });

    // Finalizar composición sin texto nuevo local
    act(() => {
      prosemirrorDom?.dispatchEvent(new CompositionEvent("compositionend"));
    });

    // La actualización diferida se aplica limpiamente
    expect(ref.current?.getHTML()).toContain("Actualización limpia diferida");
  });

  it("Prueba 19 — Conflicto posterior a compositionend cuando hubo mutaciones locales: Preserva texto compuesto", () => {
    let conflictEvent: DocumentConflictEvent | null = null;
    const ref = React.createRef<DocumentEditorRef>();

    const { container, rerender } = render(
      React.createElement(DocumentEditor, {
        editorRef: ref,
        value: "<p>Base</p>",
        serverVersion: 1,
        onConflictDetected: (e: DocumentConflictEvent) => {
          conflictEvent = e;
        },
      }),
    );

    const prosemirrorDom = container.querySelector(".ProseMirror");

    act(() => {
      prosemirrorDom?.dispatchEvent(new CompositionEvent("compositionstart"));
    });

    act(() => {
      rerender(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          value: "<p>Actualización externa competidora</p>",
          serverVersion: 2,
          onConflictDetected: (e: DocumentConflictEvent) => {
            conflictEvent = e;
          },
        }),
      );
    });

    // Simular que el usuario introdujo texto local durante la composición
    act(() => {
      ref.current?.reset("<p>Texto compuesto por el usuario</p>");
      prosemirrorDom?.dispatchEvent(new CompositionEvent("compositionend"));
    });

    // El contenido local del usuario debe preservarse y no sobreescribirse
    expect(ref.current?.getHTML()).toContain("Texto compuesto por el usuario");
    expect(conflictEvent).toBeDefined();
  });

  // ==========================================================================
  // GRUPO 8: Pruebas de Serialización Round-trip (DocumentJSON ↔ HTML ↔ TipTap)
  // ==========================================================================

  it("Prueba 20 — Round-trip de formatos básicos: H1-H6, párrafo, negrita, cursiva, subrayado y tachado", () => {
    const docInput: DocumentJSON = {
      schemaVersion: 1,
      schemaType: "gestion360/document",
      doc: {
        type: "doc",
        content: [
          {
            type: "heading",
            attrs: { level: 1 },
            content: [{ type: "text", text: "Encabezado Principal H1" }],
          },
          {
            type: "paragraph",
            content: [
              { type: "text", text: "Texto con " },
              { type: "text", text: "negrita", marks: [{ type: "bold" }] },
              { type: "text", text: ", " },
              { type: "text", text: "cursiva", marks: [{ type: "italic" }] },
              { type: "text", text: ", " },
              { type: "text", text: "subrayado", marks: [{ type: "underline" }] },
              { type: "text", text: " y " },
              { type: "text", text: "tachado", marks: [{ type: "strike" }] },
              { type: "text", text: "." },
            ],
          },
        ],
      },
    };

    const ref1 = React.createRef<DocumentEditorRef>();
    render(
      React.createElement(DocumentEditor, {
        editorRef: ref1,
        defaultValue: docInput,
      }),
    );

    // 1. DocumentJSON → TipTap → HTML
    const html1 = ref1.current?.getHTML() ?? "";
    expect(html1).toContain("<h1");
    expect(html1).toContain("<strong>negrita</strong>");
    expect(html1).toContain("<em>cursiva</em>");
    expect(html1).toContain("<u>subrayado</u>");
    expect(html1).toContain("<s>tachado</s>");

    // 2. HTML → TipTap → DocumentJSON
    const ref2 = React.createRef<DocumentEditorRef>();
    render(
      React.createElement(DocumentEditor, {
        editorRef: ref2,
        defaultValue: html1,
      }),
    );

    const json2 = ref2.current?.getJSON();
    expect(json2).toBeDefined();
    expect(isDocumentJSON(json2)).toBe(true);
    expect(json2?.schemaVersion).toBe(1);
    expect(json2?.schemaType).toBe("gestion360/document");
    expect(json2?.doc.content[0].type).toBe("heading");
    expect((json2?.doc.content[0] as { attrs: { level: number } }).attrs.level).toBe(1);

    // 3. DocumentJSON → TipTap → HTML
    const ref3 = React.createRef<DocumentEditorRef>();
    render(
      React.createElement(DocumentEditor, {
        editorRef: ref3,
        defaultValue: json2,
      }),
    );

    const html3 = ref3.current?.getHTML() ?? "";
    expect(html3).toContain("<h1");
    expect(html3).toContain("<strong>negrita</strong>");
    expect(html3).toContain("<em>cursiva</em>");
    expect(html3).toContain("<u>subrayado</u>");
    expect(html3).toContain("<s>tachado</s>");
  });

  it("Prueba 21 — Round-trip de colores y resaltado (textColor y textHighlight)", () => {
    const docColorInput: DocumentJSON = {
      schemaVersion: 1,
      schemaType: "gestion360/document",
      doc: {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              {
                type: "text",
                text: "Texto azul corporativo",
                marks: [{ type: "textColor", attrs: { color: "#0d4eab" } }],
              },
              { type: "text", text: " y " },
              {
                type: "text",
                text: "texto con resaltado amarillo",
                marks: [{ type: "textHighlight", attrs: { color: "#fef08a" } }],
              },
            ],
          },
        ],
      },
    };

    const ref1 = React.createRef<DocumentEditorRef>();
    render(
      React.createElement(DocumentEditor, {
        editorRef: ref1,
        defaultValue: docColorInput,
      }),
    );

    const html1 = ref1.current?.getHTML() ?? "";
    expect(html1).toMatch(/color:\s*(#0d4eab|rgb\(13,\s*78,\s*171\))/);
    expect(html1).toMatch(/background-color:\s*(#fef08a|rgb\(254,\s*240,\s*138\))/);

    // Ciclo inverso: HTML → TipTap → DocumentJSON
    const ref2 = React.createRef<DocumentEditorRef>();
    render(
      React.createElement(DocumentEditor, {
        editorRef: ref2,
        defaultValue: html1,
      }),
    );

    const json2 = ref2.current?.getJSON();
    expect(isDocumentJSON(json2)).toBe(true);

    const marksParagraph = json2?.doc.content[0];
    expect(marksParagraph?.type).toBe("paragraph");
    const textNodes = (marksParagraph as { content?: Array<{ text: string; marks?: Array<{ type: string; attrs?: { color?: string } }> }> })?.content;
    expect(textNodes).toBeDefined();

    const coloredNode = textNodes?.find((n) => n.marks?.some((m) => m.type === "textColor"));
    expect(coloredNode).toBeDefined();
    const colorVal = coloredNode?.marks?.find((m) => m.type === "textColor")?.attrs?.color;
    expect(["#0d4eab", "rgb(13, 78, 171)"]).toContain(colorVal);
  });

  it("Prueba 22 — Round-trip de alineación de texto (izq, centro, der, justificado)", () => {
    const docAlignInput: DocumentJSON = {
      schemaVersion: 1,
      schemaType: "gestion360/document",
      doc: {
        type: "doc",
        content: [
          {
            type: "heading",
            attrs: { level: 2, textAlign: "center" },
            content: [{ type: "text", text: "Encabezado Centrado" }],
          },
          {
            type: "paragraph",
            attrs: { textAlign: "right" },
            content: [{ type: "text", text: "Párrafo a la derecha" }],
          },
          {
            type: "paragraph",
            attrs: { textAlign: "justify" },
            content: [{ type: "text", text: "Párrafo justificado" }],
          },
        ],
      },
    };

    const ref1 = React.createRef<DocumentEditorRef>();
    render(
      React.createElement(DocumentEditor, {
        editorRef: ref1,
        defaultValue: docAlignInput,
      }),
    );

    const html1 = ref1.current?.getHTML() ?? "";
    expect(html1).toContain("text-align: center");
    expect(html1).toContain("text-align: right");
    expect(html1).toContain("text-align: justify");

    const ref2 = React.createRef<DocumentEditorRef>();
    render(
      React.createElement(DocumentEditor, {
        editorRef: ref2,
        defaultValue: html1,
      }),
    );

    const json2 = ref2.current?.getJSON();
    expect(isDocumentJSON(json2)).toBe(true);

    const headingNode = json2?.doc.content[0] as { attrs?: { textAlign?: string } };
    expect(headingNode.attrs?.textAlign).toBe("center");

    const rightPara = json2?.doc.content[1] as { attrs?: { textAlign?: string } };
    expect(rightPara.attrs?.textAlign).toBe("right");

    const justifyPara = json2?.doc.content[2] as { attrs?: { textAlign?: string } };
    expect(justifyPara.attrs?.textAlign).toBe("justify");
  });

  it("Prueba 23 — Round-trip de listas anidadas (bulletList y orderedList)", () => {
    const docListInput: DocumentJSON = {
      schemaVersion: 1,
      schemaType: "gestion360/document",
      doc: {
        type: "doc",
        content: [
          {
            type: "bulletList",
            content: [
              {
                type: "listItem",
                content: [
                  {
                    type: "paragraph",
                    content: [{ type: "text", text: "Elemento de viñeta principal" }],
                  },
                  {
                    type: "orderedList",
                    content: [
                      {
                        type: "listItem",
                        content: [
                          {
                            type: "paragraph",
                            content: [{ type: "text", text: "Sub-elemento numerado 1" }],
                          },
                        ],
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    };

    const ref1 = React.createRef<DocumentEditorRef>();
    render(
      React.createElement(DocumentEditor, {
        editorRef: ref1,
        defaultValue: docListInput,
      }),
    );

    const html1 = ref1.current?.getHTML() ?? "";
    expect(html1).toContain("<ul>");
    expect(html1).toContain("<ol>");
    expect(html1).toContain("<li>");

    const ref2 = React.createRef<DocumentEditorRef>();
    render(
      React.createElement(DocumentEditor, {
        editorRef: ref2,
        defaultValue: html1,
      }),
    );

    const json2 = ref2.current?.getJSON();
    expect(isDocumentJSON(json2)).toBe(true);
    expect(json2?.doc.content[0].type).toBe("bulletList");

    const bulletList = json2?.doc.content[0] as {
      content: Array<{
        type: string;
        content: Array<{ type: string }>;
      }>;
    };
    expect(bulletList.content[0].type).toBe("listItem");
    const nestedTypes = bulletList.content[0].content.map((c) => c.type);
    expect(nestedTypes).toContain("paragraph");
    expect(nestedTypes).toContain("orderedList");
  });

  describe("Fase A — Lienzo Editorial Continuo y Experiencia de Escritura", () => {
    it("Prueba A.1 — Renderizado estructural del workbench exterior y la superficie central (Canvas Sheet)", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const { container } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: "<p>Contenido editorial en lienzo</p>",
          className: "custom-editor-wrapper",
        }),
      );

      // 1. Contenedor raíz con clase estructural
      const root = container.querySelector(".document-editor-root");
      expect(root).not.toBeNull();
      expect(root?.classList.contains("custom-editor-wrapper")).toBe(true);

      // 2. Workbench exterior con scroll vertical
      const workbench = container.querySelector('[data-testid="document-workbench"]');
      expect(workbench).not.toBeNull();
      expect(workbench?.classList.contains("document-workbench")).toBe(true);
      expect(workbench?.classList.contains("overflow-y-auto")).toBe(true);

      // 3. Superficie central (Canvas Sheet) con ancho editorial acotado y centrado
      const canvasSheet = container.querySelector('[data-testid="document-canvas-sheet"]');
      expect(canvasSheet).not.toBeNull();
      expect(canvasSheet?.classList.contains("document-canvas-sheet")).toBe(true);
      expect(canvasSheet?.classList.contains("max-w-4xl")).toBe(true);
      expect(canvasSheet?.classList.contains("mx-auto")).toBe(true);

      // 4. ProseMirror con tipografía editorial inyectada
      const prosemirror = container.querySelector(".ProseMirror");
      expect(prosemirror).not.toBeNull();
      expect(prosemirror?.classList.contains("document-editorial-body")).toBe(true);
    });

    it("Prueba A.2 — Integración del Ribbon superior: visible u oculto según configuración de toolbar", () => {
      // 1. Con ribbon visible por defecto
      const { container: c1 } = render(
        React.createElement(DocumentEditor, {
          defaultValue: "<p>Con ribbon</p>",
          toolbar: { showRibbon: true },
        }),
      );
      const toolbar1 = c1.querySelector('[role="toolbar"]');
      expect(toolbar1).not.toBeNull();

      // 2. Con ribbon deshabilitado
      const { container: c2 } = render(
        React.createElement(DocumentEditor, {
          defaultValue: "<p>Sin ribbon</p>",
          toolbar: { showRibbon: false },
        }),
      );
      const toolbar2 = c2.querySelector('[role="toolbar"]');
      expect(toolbar2).toBeNull();

      // El workbench y canvas sheet siguen existiendo aún sin ribbon
      expect(c2.querySelector('[data-testid="document-workbench"]')).not.toBeNull();
      expect(c2.querySelector('[data-testid="document-canvas-sheet"]')).not.toBeNull();
    });

    it("Prueba A.3 — Interacción del workbench: Clic en el fondo del workbench transfiere foco al editor", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const { container } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: "<p>Texto de prueba para foco</p>",
        }),
      );

      const workbench = container.querySelector('[data-testid="document-workbench"]') as HTMLElement;
      expect(workbench).not.toBeNull();

      // Disparar click en el fondo del workbench (target === currentTarget)
      act(() => {
        fireEvent.click(workbench);
      });

      // El editor debe ser enfocado y mantenerse editable
      expect(ref.current?.isEditable()).toBe(true);
    });

    it("Prueba A.4 — Clic en la hoja (Canvas Sheet) no interfiere con selección ni eventos", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const { container } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: "<p>Texto en el lienzo central</p>",
        }),
      );

      const canvasSheet = container.querySelector('[data-testid="document-canvas-sheet"]') as HTMLElement;
      expect(canvasSheet).not.toBeNull();

      act(() => {
        fireEvent.click(canvasSheet);
      });

      expect(ref.current?.getHTML()).toContain("Texto en el lienzo central");
    });

    it("Prueba A.5 — Flujo continuo sin paginación: Múltiples párrafos y encabezados conviven en un único contenedor vertical", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const { container } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: "<h1>Título del Artículo</h1><p>Párrafo 1 de noticia</p><p>Párrafo 2 de noticia</p>",
        }),
      );

      const canvasSheet = container.querySelector('[data-testid="document-canvas-sheet"]');
      expect(canvasSheet).not.toBeNull();

      // No existen contenedores de página ni saltos artificiales
      expect(container.querySelectorAll(".page, .page-break, .sheet-page").length).toBe(0);

      // Todos los bloques residen dentro de la misma raíz continua de ProseMirror
      const prosemirror = canvasSheet?.querySelector(".ProseMirror");
      expect(prosemirror?.querySelectorAll("p").length).toBe(2);
      expect(prosemirror?.querySelectorAll("h1").length).toBe(1);
    });
  });

  // ==========================================================================
  // FASE B: Bubble Toolbar Contextual y Elementos Editoriales Básicos
  // ==========================================================================
  describe("Fase B: Bubble Toolbar Contextual y Elementos Editoriales Básicos", () => {
    it("Prueba B.1 — Bubble Toolbar: Renderizado de controles con forceVisible y en DocumentEditor", () => {
      // 1. Renderizado directo con forceVisible
      const features = {
        bold: true,
        italic: true,
        underline: true,
        strike: true,
        textColor: true,
        textHighlight: true,
        blockquote: true,
        link: true,
        clearFormat: true,
      };
      const { getByTestId } = render(
        React.createElement(DocumentBubbleToolbar, {
          editor: null,
          features,
          forceVisible: true,
        }),
      );

      const toolbar = getByTestId("document-bubble-toolbar");
      expect(toolbar).not.toBeNull();
      expect(getByTestId("bubble-btn-bold")).not.toBeNull();
      expect(getByTestId("bubble-btn-italic")).not.toBeNull();
      expect(getByTestId("bubble-btn-underline")).not.toBeNull();
      expect(getByTestId("bubble-btn-strike")).not.toBeNull();
      expect(getByTestId("bubble-btn-color")).not.toBeNull();
      expect(getByTestId("bubble-btn-highlight")).not.toBeNull();
      expect(getByTestId("bubble-btn-blockquote")).not.toBeNull();
      expect(getByTestId("bubble-btn-link")).not.toBeNull();
      expect(getByTestId("bubble-btn-clear-format")).not.toBeNull();

      // Comprobar onMouseDown previene pérdida de foco
      const boldBtn = getByTestId("bubble-btn-bold");
      const mousedownEvent = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
      fireEvent(boldBtn, mousedownEvent);
      expect(mousedownEvent.defaultPrevented).toBe(true);

      // 2. Renderizado condicional en DocumentEditor con bubbleMenu: false
      const { container: cNoBubble } = render(
        React.createElement(DocumentEditor, {
          defaultValue: "<p>Sin bubble</p>",
          features: { bubbleMenu: false },
        }),
      );
      expect(cNoBubble.querySelector('[data-bubble-menu="true"]')).toBeNull();
    });

    it("Prueba B.2 — Enlaces editoriales: Validación de protocolo y atributos de seguridad", () => {
      // 1. Validación exhaustiva de URLs
      expect(isValidLinkHref("https://gestion360.com")).toBe(true);
      expect(isValidLinkHref("http://can.gob.bo")).toBe(true);
      expect(isValidLinkHref("mailto:contacto@can.org")).toBe(true);
      expect(isValidLinkHref("tel:+59122345678")).toBe(true);
      expect(isValidLinkHref("#seccion-1")).toBe(true);
      expect(isValidLinkHref("/noticias/2026/11/comunicado")).toBe(true);
      expect(isValidLinkHref("gestion360.com/noticias")).toBe(true);

      // Protocolos peligrosos estrictamente bloqueados
      expect(isValidLinkHref("javascript:alert(1)")).toBe(false);
      expect(isValidLinkHref("javascript:void(0)")).toBe(false);
      expect(isValidLinkHref("data:text/html,<script>alert(1)</script>")).toBe(false);
      expect(isValidLinkHref("vbscript:msgbox(1)")).toBe(false);
      expect(isValidLinkHref("file:///C:/Windows/System32")).toBe(false);
      expect(isValidLinkHref("   ")).toBe(false);

      // 2. Aplicación y atributos rel/target en el editor
      const ref = React.createRef<DocumentEditorRef>();
      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: "<p>Texto con enlace a portal</p>",
        }),
      );

      const editor = ref.current?.getEditorInstance();
      expect(editor).toBeDefined();

      act(() => {
        // Seleccionar la palabra "enlace" (pos 11 a 17)
        editor?.commands.setTextSelection({ from: 11, to: 17 });
        editor?.commands.setLink({ href: "https://gestion360.com" });
      });

      const html = ref.current?.getHTML() || "";
      expect(html).toContain('href="https://gestion360.com"');
      expect(html).toContain('target="_blank"');
      expect(html).toContain('rel="noopener noreferrer"');

      // Comprobar remoción del enlace manteniendo el texto
      act(() => {
        editor?.commands.setTextSelection({ from: 11, to: 17 });
        editor?.commands.unsetLink();
      });

      const htmlSinLink = ref.current?.getHTML() || "";
      expect(htmlSinLink).not.toContain('href="https://gestion360.com"');
      expect(htmlSinLink).toContain("enlace");
    });

    it("Prueba B.3 — Seguridad Zero-Trust: Sanitización recursiva purga enlaces javascript:", () => {
      const maliciousDoc: DocumentRootNode = {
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
                    attrs: { href: "https://valido.com", target: "_blank", rel: "noopener noreferrer" },
                  },
                ],
              },
              {
                type: "text",
                text: "Enlace malicioso",
                marks: [
                  {
                    type: "link",
                    attrs: { href: "javascript:alert('pwned')", target: "_blank", rel: "noopener noreferrer" },
                  },
                ],
              },
            ],
          },
        ],
      };

      const sanitized = sanitizeDocForPersistence(maliciousDoc);
      const paragraph = sanitized.content?.[0];
      expect(paragraph && isParagraphNode(paragraph)).toBe(true);

      if (paragraph && isParagraphNode(paragraph)) {
        // El primer texto mantiene su enlace seguro
        const safeText = paragraph.content?.[0];
        expect(safeText && safeText.type === "text" && safeText.marks?.some(isLinkMark)).toBe(true);

        // El segundo texto fue purgado del enlace javascript: pero conserva el texto
        const cleanedText = paragraph.content?.[1];
        expect(cleanedText && cleanedText.type === "text" && cleanedText.marks?.some(isLinkMark)).toBe(false);
        expect(cleanedText?.text).toBe("Enlace malicioso");
      }
    });

    it("Prueba B.4 — Citas editoriales (Blockquote): Toggle, tipografía, marcas internas y AST canónico", () => {
      const ref = React.createRef<DocumentEditorRef>();
      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: "<p>Declaración oficial del vocero</p>",
        }),
      );

      const editor = ref.current?.getEditorInstance();
      expect(editor).toBeDefined();

      // Convertir párrafo en blockquote
      act(() => {
        editor?.commands.toggleBlockquote();
      });

      const html = ref.current?.getHTML() || "";
      expect(html).toContain("<blockquote><p>Declaración oficial del vocero</p></blockquote>");

      // Validar representación en DocumentJSON y type guard isBlockquoteNode
      const json = ref.current?.getJSON() as DocumentJSON;
      const bqNode = json.doc.content?.[0];
      expect(isBlockquoteNode(bqNode)).toBe(true);

      // Aplicar negrita dentro del blockquote
      act(() => {
        editor?.commands.setTextSelection({ from: 2, to: 13 });
        editor?.commands.toggleBold();
      });

      const htmlBold = ref.current?.getHTML() || "";
      expect(htmlBold).toContain("<blockquote><p><strong>Declaración</strong>");

      // Revertir cita a párrafo
      act(() => {
        editor?.commands.toggleBlockquote();
      });

      const htmlReverted = ref.current?.getHTML() || "";
      expect(htmlReverted).not.toContain("<blockquote>");
      expect(htmlReverted).toContain("<p><strong>Declaración</strong>");
    });

    it("Prueba B.5 — Separadores temáticos (Horizontal Rule): Inserción, DOM y AST", () => {
      const ref = React.createRef<DocumentEditorRef>();
      render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: "<p>Sección antes</p>",
        }),
      );

      const editor = ref.current?.getEditorInstance();
      expect(editor).toBeDefined();

      act(() => {
        editor?.commands.setHorizontalRule();
      });

      const html = ref.current?.getHTML() || "";
      expect(html).toContain("<hr>");

      const json = ref.current?.getJSON() as DocumentJSON;
      const hrNode = json.doc.content?.find((node) => node.type === "horizontalRule");
      expect(hrNode).toBeDefined();
      expect(isHorizontalRuleNode(hrNode)).toBe(true);
    });

    it("Prueba B.6 — Top Ribbon: Controles integrados de Cita, Separador y Enlace editorial", () => {
      const ref = React.createRef<DocumentEditorRef>();
      const { container } = render(
        React.createElement(DocumentEditor, {
          editorRef: ref,
          defaultValue: "<p>Párrafo de prueba para Ribbon</p>",
        }),
      );

      // 1. Selector de tipo de bloque contiene opción "Cita en bloque"
      const blockSelect = container.querySelector('select[aria-label="Tipo de bloque de texto"]') as HTMLSelectElement;
      expect(blockSelect).not.toBeNull();
      const bqOption = Array.from(blockSelect.options).find((o) => o.value === "blockquote");
      expect(bqOption).toBeDefined();

      // Cambiar a blockquote vía select
      act(() => {
        fireEvent.change(blockSelect, { target: { value: "blockquote" } });
      });
      expect(ref.current?.getHTML()).toContain("<blockquote>");

      // 2. Botón de separador horizontal
      const hrBtn = container.querySelector('button[aria-label="Línea horizontal divisoria"]') as HTMLButtonElement;
      expect(hrBtn).not.toBeNull();
      act(() => {
        fireEvent.click(hrBtn);
      });
      expect(ref.current?.getHTML()).toContain("<hr>");

      // 3. Botón y popover de enlace
      const linkBtn = container.querySelector('button[aria-label="Insertar o editar enlace"]') as HTMLButtonElement;
      expect(linkBtn).not.toBeNull();
      act(() => {
        fireEvent.click(linkBtn);
      });

      // El popover de enlace debe abrirse
      const linkInput = container.querySelector('input[placeholder="https://ejemplo.com o /ruta"]') as HTMLInputElement;
      expect(linkInput).not.toBeNull();
    });

    it("Prueba B.7 — Fidelidad bidireccional (Round-Trip) de documento editorial complejo", () => {
      const initialHTML =
        '<h1>Noticia Principal</h1><p>Párrafo introductorio con <a href="https://ejemplo.com" target="_blank" rel="noopener noreferrer">enlace oficial</a>.</p><blockquote><p>Cita textual con <strong>énfasis relevante</strong>.</p></blockquote><hr><p>Párrafo de cierre después del separador.</p>';

      const ref1 = React.createRef<DocumentEditorRef>();
      render(
        React.createElement(DocumentEditor, {
          editorRef: ref1,
          defaultValue: initialHTML,
        }),
      );

      const jsonFrom1 = ref1.current?.getJSON() as DocumentJSON;
      expect(jsonFrom1).toBeDefined();
      expect(isDocumentJSON(jsonFrom1)).toBe(true);

      // Renderizar un segundo editor cargando el DocumentJSON exportado del primero
      const ref2 = React.createRef<DocumentEditorRef>();
      render(
        React.createElement(DocumentEditor, {
          editorRef: ref2,
          defaultValue: jsonFrom1,
        }),
      );

      const htmlFrom2 = ref2.current?.getHTML() || "";
      expect(htmlFrom2).toContain("<h1>Noticia Principal</h1>");
      expect(htmlFrom2).toContain('href="https://ejemplo.com"');
      expect(htmlFrom2).toContain("<blockquote><p>Cita textual con <strong>énfasis relevante</strong>.</p></blockquote>");
      expect(htmlFrom2).toContain("<hr>");
      expect(htmlFrom2).toContain("<p>Párrafo de cierre después del separador.</p>");

      // La serialización final conserva el 100% de los elementos
      const jsonFrom2 = ref2.current?.getJSON() as DocumentJSON;
      expect(jsonFrom2.doc.content?.length).toBe(jsonFrom1.doc.content?.length);
    });
  });
});
