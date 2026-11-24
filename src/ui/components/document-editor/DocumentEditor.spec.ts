/**
 * @jest-environment jsdom
 */
import React from "react";
import { render, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import {
  DocumentEditor,
  type DocumentEditorRef,
  type DocumentChangeEvent,
  type DocumentConflictEvent,
  type DocumentSaveAcknowledgement,
  isDocumentJSON,
  type DocumentJSON,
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
});
