/** @jest-environment jsdom */
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { Editor } from "@tiptap/core";
import { createDocumentExtensions } from "../extensions";
import {
  buildEditorialVideoCanonicalUrl,
  buildEditorialVideoEmbedUrl,
  buildEditorialVideoThumbnailUrl,
  parseEditorialVideoUrl,
  serializeEditorialVideoToHtml,
  resolveDocumentProfile,
  isDocumentJSON,
  isEditorialVideoNode,
  normalizeDocumentSource,
  sanitizeDocumentHtml,
  DocumentRenderer,
  DocumentEditor,
  type DocumentJSON,
} from "../index";

const SAMPLE_YT_ID = "dQw4w9WgXcQ";
const SECOND_YT_ID = "M7lc1UVf-VE";

describe("Fase 5.5 — Editorial Video: validación de URLs, seguridad y extracción de ID", () => {
  test.each([
    ["watch estándar", `https://www.youtube.com/watch?v=${SAMPLE_YT_ID}`, SAMPLE_YT_ID],
    ["watch con parámetros extra", `https://www.youtube.com/watch?v=${SAMPLE_YT_ID}&t=42s&list=PL123`, SAMPLE_YT_ID],
    ["watch sin www", `https://youtube.com/watch?v=${SAMPLE_YT_ID}`, SAMPLE_YT_ID],
    ["m.youtube.com", `https://m.youtube.com/watch?v=${SAMPLE_YT_ID}`, SAMPLE_YT_ID],
    ["music.youtube.com", `https://music.youtube.com/watch?v=${SAMPLE_YT_ID}`, SAMPLE_YT_ID],
    ["youtu.be corto", `https://youtu.be/${SAMPLE_YT_ID}?si=abc123`, SAMPLE_YT_ID],
    ["embed estándar", `https://www.youtube.com/embed/${SAMPLE_YT_ID}`, SAMPLE_YT_ID],
    ["youtube-nocookie embed", `https://www.youtube-nocookie.com/embed/${SAMPLE_YT_ID}`, SAMPLE_YT_ID],
    ["YouTube Shorts", `https://www.youtube.com/shorts/${SAMPLE_YT_ID}`, SAMPLE_YT_ID],
    ["YouTube Live", `https://www.youtube.com/live/${SAMPLE_YT_ID}?feature=share`, SAMPLE_YT_ID],
    ["URL sin protocolo explícito", `youtu.be/${SAMPLE_YT_ID}`, SAMPLE_YT_ID],
  ])("acepta y normaliza formato válido: %s", (_label, url, expectedId) => {
    const res = parseEditorialVideoUrl(url);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.video.provider).toBe("youtube");
    expect(res.video.videoId).toBe(expectedId);
    expect(res.video.canonicalUrl).toBe(`https://www.youtube.com/watch?v=${expectedId}`);
    expect(res.video.embedUrl).toBe(`https://www.youtube-nocookie.com/embed/${expectedId}?rel=0`);
    expect(res.video.thumbnailUrl).toBe(`https://i.ytimg.com/vi/${expectedId}/hqdefault.jpg`);
    expect(res.video.aspectRatio).toBe("16/9");
  });

  test.each([
    ["vacía", "", "EMPTY_URL"],
    ["solo espacios", "   ", "EMPTY_URL"],
    ["protocolo javascript:", "javascript:alert(1)", "UNSAFE_PROTOCOL"],
    ["protocolo data:", "data:text/html,<script>alert(1)</script>", "RAW_HTML_REJECTED"],
    ["protocolo data: sin html", "data:text/plain;base64,SGVsbG8=", "UNSAFE_PROTOCOL"],
    ["protocolo vbscript:", "vbscript:msgbox(1)", "UNSAFE_PROTOCOL"],
    ["protocolo file:", "file:///etc/passwd", "UNSAFE_PROTOCOL"],
    ["iframe pegado manualmente", `<iframe src="https://www.youtube.com/embed/${SAMPLE_YT_ID}"></iframe>`, "RAW_HTML_REJECTED"],
    ["script pegado", "<script>alert(1)</script>", "RAW_HTML_REJECTED"],
    ["proveedor no soportado (Vimeo)", "https://vimeo.com/123456789", "UNSUPPORTED_PROVIDER"],
    ["proveedor no soportado (TikTok)", "https://www.tiktok.com/@user/video/1234567890", "UNSUPPORTED_PROVIDER"],
    ["dominio malicioso que imita YouTube", `https://youtube.com.evil.com/watch?v=${SAMPLE_YT_ID}`, "UNSUPPORTED_PROVIDER"],
    ["URL de YouTube sin ID válido", "https://www.youtube.com/watch?v=short", "INVALID_VIDEO_ID"],
    ["canal de YouTube sin video", "https://www.youtube.com/@clubcan", "INVALID_VIDEO_ID"],
    ["texto libre inválido", "esto no es una url", "INVALID_URL"],
  ])("rechaza entrada inválida o insegura: %s", (_label, rawUrl, expectedCode) => {
    const res = parseEditorialVideoUrl(rawUrl);
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.code).toBe(expectedCode);
    expect(res.error.length).toBeGreaterThan(5);
  });

  test("los constructores de embed/canonical/thumbnail exigen provider y videoId válidos", () => {
    expect(buildEditorialVideoEmbedUrl("youtube", SAMPLE_YT_ID)).toBe(
      `https://www.youtube-nocookie.com/embed/${SAMPLE_YT_ID}?rel=0`,
    );
    expect(buildEditorialVideoCanonicalUrl("youtube", SAMPLE_YT_ID)).toBe(
      `https://www.youtube.com/watch?v=${SAMPLE_YT_ID}`,
    );
    expect(buildEditorialVideoThumbnailUrl("youtube", SAMPLE_YT_ID)).toBe(
      `https://i.ytimg.com/vi/${SAMPLE_YT_ID}/hqdefault.jpg`,
    );

    expect(buildEditorialVideoEmbedUrl("youtube", "bad-id")).toBeNull();
    expect(buildEditorialVideoEmbedUrl("youtube", `${SAMPLE_YT_ID}?autoplay=1`)).toBeNull();
    expect(buildEditorialVideoEmbedUrl("vimeo" as "youtube", SAMPLE_YT_ID)).toBeNull();
  });

  test("serializeEditorialVideoToHtml nunca emite <iframe> y produce HTML limpio compatible con backend", () => {
    const html = serializeEditorialVideoToHtml({
      provider: "youtube",
      videoId: SAMPLE_YT_ID,
      caption: 'Resumen del partido <script>alert("xss")</script>',
    });

    expect(html).not.toContain("<iframe");
    expect(html).not.toContain("<script>");
    expect(html).toContain('class="editorial-video editorial-video--youtube editorial-video--aspect-16-9"');
    expect(html).toContain(`href="https://www.youtube.com/watch?v=${SAMPLE_YT_ID}"`);
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain("Resumen del partido &lt;script&gt;");
  });

  test("el sanitizador de documentos sigue bloqueando <iframe> crudo", () => {
    const dirty = `<p>Hola</p><iframe src="https://evil.com/x"></iframe><p>Mundo</p>`;
    const clean = sanitizeDocumentHtml(dirty);
    expect(clean).not.toContain("<iframe");
    expect(clean).not.toContain("evil.com");
    expect(clean).toContain("<p>Hola</p>");
    expect(clean).toContain("<p>Mundo</p>");
  });
});

describe("Fase 5.5 — TipTap EditorialVideoExtension: inserción, edición, eliminación y esquema", () => {
  function createHeadlessNewsEditor(initialContent = "<p>Párrafo inicial</p>") {
    const features = resolveDocumentProfile("news");
    return new Editor({
      extensions: createDocumentExtensions({ features }),
      content: initialContent,
    });
  }

  test("inserta, actualiza URL/caption y elimina un video sin afectar texto adyacente", () => {
    const editor = createHeadlessNewsEditor("<p>Texto previo</p><p>Texto posterior</p>");

    // Mover cursor al final del primer párrafo
    editor.commands.setTextSelection(5);
    const inserted = editor.commands.insertEditorialVideo({
      url: `https://youtu.be/${SAMPLE_YT_ID}`,
      caption: "Entrevista post-partido",
    });

    expect(inserted).toBe(true);
    let json = editor.getJSON();
    const videoNodes = (json.content ?? []).filter((n) => n.type === "editorialVideo");
    expect(videoNodes).toHaveLength(1);
    expect(videoNodes[0].attrs).toMatchObject({
      provider: "youtube",
      videoId: SAMPLE_YT_ID,
      url: `https://www.youtube.com/watch?v=${SAMPLE_YT_ID}`,
      caption: "Entrevista post-partido",
      aspectRatio: "16/9",
    });

    // Verificar contrato DocumentJSON
    const docJson: DocumentJSON = {
      schemaVersion: 1,
      schemaType: "gestion360/document",
      doc: json as DocumentJSON["doc"],
    };
    expect(isDocumentJSON(docJson)).toBe(true);
    expect(isEditorialVideoNode(videoNodes[0])).toBe(true);

    // Actualizar URL y caption
    const updated = editor.commands.updateEditorialVideo({
      url: `https://www.youtube.com/shorts/${SECOND_YT_ID}`,
      caption: "Video actualizado",
    });
    expect(updated).toBe(true);
    json = editor.getJSON();
    const updatedVideo = (json.content ?? []).find((n) => n.type === "editorialVideo");
    expect(updatedVideo?.attrs).toMatchObject({
      provider: "youtube",
      videoId: SECOND_YT_ID,
      url: `https://www.youtube.com/watch?v=${SECOND_YT_ID}`,
      caption: "Video actualizado",
    });

    // Rechazar actualización con URL inválida manteniendo el video anterior intacto
    const invalidUpdate = editor.commands.updateEditorialVideo({
      url: "https://vimeo.com/999999",
    });
    expect(invalidUpdate).toBe(false);
    expect(
      (editor.getJSON().content ?? []).find((n) => n.type === "editorialVideo")?.attrs?.videoId,
    ).toBe(SECOND_YT_ID);

    // Eliminar el video preservando ambos párrafos
    const deleted = editor.commands.deleteEditorialVideo();
    expect(deleted).toBe(true);
    const afterDelete = editor.getJSON().content ?? [];
    expect(afterDelete.filter((n) => n.type === "editorialVideo")).toHaveLength(0);
    expect(editor.getText()).toContain("Texto previo");
    expect(editor.getText()).toContain("Texto posterior");

    editor.destroy();
  });

  test("rechaza inserción de URL insegura sin modificar el documento", () => {
    const editor = createHeadlessNewsEditor("<p>Contenido protegido</p>");
    expect(editor.commands.insertEditorialVideo({ url: "javascript:alert(1)" })).toBe(false);
    expect(editor.commands.insertEditorialVideo({ url: "https://vimeo.com/123" })).toBe(false);
    expect((editor.getJSON().content ?? []).filter((n) => n.type === "editorialVideo")).toHaveLength(0);
    expect(editor.getText()).toContain("Contenido protegido");
    editor.destroy();
  });

  test("AllSelection al insertar video NO destruye el contenido existente", () => {
    const editor = createHeadlessNewsEditor("<p>Párrafo 1</p><p>Párrafo 2</p>");
    editor.commands.selectAll();
    expect(editor.commands.insertEditorialVideo({ url: `https://youtu.be/${SAMPLE_YT_ID}` })).toBe(true);
    expect(editor.getText()).toContain("Párrafo 1");
    expect(editor.getText()).toContain("Párrafo 2");
    expect((editor.getJSON().content ?? []).filter((n) => n.type === "editorialVideo")).toHaveLength(1);
    editor.destroy();
  });

  test("parseHTML reconstruye un nodo editorialVideo desde HTML sanitizado por backend", () => {
    const backendSanitizedHtml =
      `<p>Introducción</p>` +
      `<div class="editorial-video editorial-video--youtube editorial-video--aspect-16-9">` +
      `<a class="editorial-video__link" href="https://www.youtube.com/watch?v=${SAMPLE_YT_ID}" target="_blank" rel="noopener noreferrer">Ver video en YouTube</a>` +
      `<p class="editorial-video__caption">Jugada destacada</p>` +
      `</div>` +
      `<p>Cierre</p>`;

    const editor = createHeadlessNewsEditor(backendSanitizedHtml);
    const nodes = editor.getJSON().content ?? [];
    expect(nodes.map((n) => n.type)).toEqual(["paragraph", "editorialVideo", "paragraph"]);
    expect(nodes[1].attrs).toMatchObject({
      provider: "youtube",
      videoId: SAMPLE_YT_ID,
      url: `https://www.youtube.com/watch?v=${SAMPLE_YT_ID}`,
      caption: "Jugada destacada",
      aspectRatio: "16/9",
    });
    editor.destroy();
  });

  test("parseHTML ignora divs editorial-video falsificados con dominio no permitido", () => {
    const maliciousHtml =
      `<div class="editorial-video editorial-video--youtube">` +
      `<a class="editorial-video__link" href="https://evil.example.com/watch?v=${SAMPLE_YT_ID}">Fake</a>` +
      `</div>`;

    const editor = createHeadlessNewsEditor(maliciousHtml);
    const videoNodes = (editor.getJSON().content ?? []).filter((n) => n.type === "editorialVideo");
    expect(videoNodes).toHaveLength(0);
    editor.destroy();
  });
});

describe("Fase 5.5 — UI de DocumentEditor (Ribbon popover) y DocumentRenderer", () => {
  test("permite validar errores e insertar un video desde la pestaña Insertar del Ribbon", async () => {
    render(<DocumentEditor profile="news" defaultValue="<p>Noticia con video</p>" />);

    // Abrir pestaña Insertar
    const insertTab = await screen.findByRole("tab", { name: /Insertar/i });
    fireEvent.click(insertTab);

    const videoBtn = await screen.findByTestId("ribbon-insert-video-btn");
    fireEvent.click(videoBtn);

    const urlInput = await screen.findByTestId("video-url-input");
    const submitBtn = screen.getByTestId("video-insert-submit");

    // 1. Probar URL inválida
    fireEvent.change(urlInput, { target: { value: "https://vimeo.com/123456" } });
    fireEvent.click(submitBtn);
    expect(await screen.findByTestId("video-url-error")).toHaveTextContent(/YouTube/i);

    // 2. Probar URL válida de YouTube + caption
    fireEvent.change(urlInput, { target: { value: `https://youtu.be/${SAMPLE_YT_ID}` } });
    fireEvent.change(screen.getByTestId("video-caption-input"), {
      target: { value: "Video oficial de la jornada" },
    });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByTestId("editorial-video-node")).toBeInTheDocument();
    });

    const iframe = document.querySelector("iframe");
    expect(iframe).not.toBeNull();
    expect(iframe?.getAttribute("src")).toBe(
      `https://www.youtube-nocookie.com/embed/${SAMPLE_YT_ID}?rel=0`,
    );
    expect(iframe?.getAttribute("sandbox")).toContain("allow-scripts");
    expect(iframe?.getAttribute("referrerpolicy")).toBe("strict-origin-when-cross-origin");
    expect(screen.getByText("Video oficial de la jornada")).toBeInTheDocument();
  });

  test("DocumentRenderer renderiza NormalizedVideoNode de forma segura y consistente (AST y HTML persistido)", () => {
    const docJson: DocumentJSON = {
      schemaVersion: 1,
      schemaType: "gestion360/document",
      doc: {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "Antes del video" }],
          },
          {
            type: "editorialVideo",
            attrs: {
              provider: "youtube",
              videoId: SAMPLE_YT_ID,
              url: `https://www.youtube.com/watch?v=${SAMPLE_YT_ID}`,
              caption: "Compacto del torneo",
              aspectRatio: "16/9",
            },
          },
        ],
      },
    };

    const treeFromAst = normalizeDocumentSource(docJson);
    expect(treeFromAst.metadata.hasVideos).toBe(true);
    expect(treeFromAst.nodes.map((n) => n.type)).toEqual(["paragraph", "video"]);

    const { container } = render(<DocumentRenderer tree={treeFromAst} />);
    const iframe = container.querySelector("iframe");
    expect(iframe).not.toBeNull();
    expect(iframe?.getAttribute("src")).toBe(
      `https://www.youtube-nocookie.com/embed/${SAMPLE_YT_ID}?rel=0`,
    );
    expect(iframe?.getAttribute("sandbox")).toBe(
      "allow-scripts allow-same-origin allow-presentation allow-popups",
    );
    expect(iframe?.getAttribute("loading")).toBe("lazy");
    expect(container.querySelector("figcaption")?.textContent).toBe("Compacto del torneo");

    // Verificar paridad exacta al normalizar desde HTML persistido (portal público)
    const persistedHtml =
      `<p>Antes del video</p>` +
      serializeEditorialVideoToHtml({
        provider: "youtube",
        videoId: SAMPLE_YT_ID,
        caption: "Compacto del torneo",
      });
    const treeFromHtml = normalizeDocumentSource(persistedHtml);
    expect(treeFromHtml.metadata.hasVideos).toBe(true);
    expect(treeFromHtml.nodes.map((n) => n.type)).toEqual(["paragraph", "video"]);
    expect(treeFromHtml.nodes[1]).toMatchObject({
      type: "video",
      attrs: {
        provider: "youtube",
        videoId: SAMPLE_YT_ID,
        embedUrl: `https://www.youtube-nocookie.com/embed/${SAMPLE_YT_ID}?rel=0`,
        caption: "Compacto del torneo",
        aspectRatio: "16/9",
      },
    });
  });
});
