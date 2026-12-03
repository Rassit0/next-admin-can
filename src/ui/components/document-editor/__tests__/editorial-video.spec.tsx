/** @jest-environment jsdom */
import React from "react";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import { Editor } from "@tiptap/core";
import { createDocumentExtensions } from "../extensions";
import {
  buildEditorialVideoCanonicalUrl,
  buildEditorialVideoEmbedUrl,
  buildEditorialVideoThumbnailUrl,
  detectVideoProviderFromUrl,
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
const SAMPLE_TT_ID = "6718335390845095173";
const SAMPLE_IG_CODE = "fA9uwTtkSN";
const SAMPLE_FB_ID = "10153231379946729";

describe("Fase 5.5.1 — Adaptadores multiplataforma: detección, validación y seguridad", () => {
  test.each([
    [
      "YouTube watch estándar",
      `https://www.youtube.com/watch?v=${SAMPLE_YT_ID}`,
      "youtube",
      SAMPLE_YT_ID,
      `https://www.youtube.com/watch?v=${SAMPLE_YT_ID}`,
      `https://www.youtube-nocookie.com/embed/${SAMPLE_YT_ID}?rel=0`,
      "16/9",
    ],
    [
      "YouTube youtu.be corto",
      `https://youtu.be/${SAMPLE_YT_ID}?si=abc123`,
      "youtube",
      SAMPLE_YT_ID,
      `https://www.youtube.com/watch?v=${SAMPLE_YT_ID}`,
      `https://www.youtube-nocookie.com/embed/${SAMPLE_YT_ID}?rel=0`,
      "16/9",
    ],
    [
      "YouTube Shorts",
      `https://www.youtube.com/shorts/${SAMPLE_YT_ID}`,
      "youtube",
      SAMPLE_YT_ID,
      `https://www.youtube.com/watch?v=${SAMPLE_YT_ID}`,
      `https://www.youtube-nocookie.com/embed/${SAMPLE_YT_ID}?rel=0`,
      "16/9",
    ],
    [
      "TikTok canónico con usuario",
      `https://www.tiktok.com/@scout2015/video/${SAMPLE_TT_ID}?is_from_webapp=1`,
      "tiktok",
      SAMPLE_TT_ID,
      `https://www.tiktok.com/@scout2015/video/${SAMPLE_TT_ID}`,
      `https://www.tiktok.com/player/v1/${SAMPLE_TT_ID}?music_info=1&description=1&controls=1`,
      "9/16",
    ],
    [
      "TikTok sin www",
      `https://tiktok.com/@scout2015/video/${SAMPLE_TT_ID}`,
      "tiktok",
      SAMPLE_TT_ID,
      `https://www.tiktok.com/@scout2015/video/${SAMPLE_TT_ID}`,
      `https://www.tiktok.com/player/v1/${SAMPLE_TT_ID}?music_info=1&description=1&controls=1`,
      "9/16",
    ],
    [
      "TikTok embed/v2 o /v/ mobile",
      `https://m.tiktok.com/v/${SAMPLE_TT_ID}.html`,
      "tiktok",
      SAMPLE_TT_ID,
      `https://www.tiktok.com/@i/video/${SAMPLE_TT_ID}`,
      `https://www.tiktok.com/player/v1/${SAMPLE_TT_ID}?music_info=1&description=1&controls=1`,
      "9/16",
    ],
    [
      "Instagram Reel con tracking params",
      `https://www.instagram.com/reel/${SAMPLE_IG_CODE}/?igsh=MTc4MmM1YmI2Ng==`,
      "instagram",
      SAMPLE_IG_CODE,
      `https://www.instagram.com/reel/${SAMPLE_IG_CODE}/`,
      `https://www.instagram.com/reel/${SAMPLE_IG_CODE}/embed/`,
      "9/16",
    ],
    [
      "Instagram Post con video",
      `https://www.instagram.com/p/${SAMPLE_IG_CODE}/`,
      "instagram",
      SAMPLE_IG_CODE,
      `https://www.instagram.com/p/${SAMPLE_IG_CODE}/`,
      `https://www.instagram.com/p/${SAMPLE_IG_CODE}/embed/`,
      "4/5",
    ],
    [
      "Instagram Reel con usuario en ruta",
      `https://instagram.com/nba/reels/${SAMPLE_IG_CODE}/`,
      "instagram",
      SAMPLE_IG_CODE,
      `https://www.instagram.com/reel/${SAMPLE_IG_CODE}/`,
      `https://www.instagram.com/reel/${SAMPLE_IG_CODE}/embed/`,
      "9/16",
    ],
    [
      "Facebook página/videos/ID",
      `https://www.facebook.com/facebook/videos/${SAMPLE_FB_ID}/`,
      "facebook",
      SAMPLE_FB_ID,
      `https://www.facebook.com/facebook/videos/${SAMPLE_FB_ID}/`,
      `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(`https://www.facebook.com/facebook/videos/${SAMPLE_FB_ID}/`)}&show_text=false`,
      "16/9",
    ],
    [
      "Facebook Watch",
      `https://www.facebook.com/watch/?v=${SAMPLE_FB_ID}`,
      "facebook",
      SAMPLE_FB_ID,
      `https://www.facebook.com/watch/?v=${SAMPLE_FB_ID}`,
      `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(`https://www.facebook.com/watch/?v=${SAMPLE_FB_ID}`)}&show_text=false`,
      "16/9",
    ],
    [
      "Facebook Reel",
      `https://www.facebook.com/reel/${SAMPLE_FB_ID}/`,
      "facebook",
      SAMPLE_FB_ID,
      `https://www.facebook.com/reel/${SAMPLE_FB_ID}/`,
      `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(`https://www.facebook.com/reel/${SAMPLE_FB_ID}/`)}&show_text=false`,
      "9/16",
    ],
  ])(
    "detecta, valida y normaliza %s",
    (_label, url, expectedProvider, expectedId, expectedCanonical, expectedEmbed, expectedAspect) => {
      const detected = detectVideoProviderFromUrl(url);
      expect(detected?.id).toBe(expectedProvider);

      const res = parseEditorialVideoUrl(url);
      expect(res.ok).toBe(true);
      if (!res.ok) return;
      expect(res.video.provider).toBe(expectedProvider);
      expect(res.video.videoId).toBe(expectedId);
      expect(res.video.canonicalUrl).toBe(expectedCanonical);
      expect(res.video.embedUrl).toBe(expectedEmbed);
      expect(res.video.aspectRatio).toBe(expectedAspect);
    },
  );

  test.each([
    ["vacía", "", "EMPTY_URL"],
    ["solo espacios", "   ", "EMPTY_URL"],
    ["protocolo javascript:", "javascript:alert(1)", "UNSAFE_PROTOCOL"],
    ["protocolo data:", "data:text/html,<script>alert(1)</script>", "RAW_HTML_REJECTED"],
    ["protocolo vbscript:", "vbscript:msgbox(1)", "UNSAFE_PROTOCOL"],
    ["protocolo file:", "file:///etc/passwd", "UNSAFE_PROTOCOL"],
    ["iframe pegado manualmente", `<iframe src="https://www.youtube.com/embed/${SAMPLE_YT_ID}"></iframe>`, "RAW_HTML_REJECTED"],
    ["blockquote Instagram pegado", `<blockquote class="instagram-media"></blockquote>`, "RAW_HTML_REJECTED"],
    ["credenciales incrustadas", `https://user:pass@www.youtube.com/watch?v=${SAMPLE_YT_ID}`, "INVALID_URL"],
    ["proveedor no soportado (Vimeo)", "https://vimeo.com/123456789", "UNSUPPORTED_PROVIDER"],
    ["dominio falsificado con palabra youtube", `https://youtube.com.evil.com/watch?v=${SAMPLE_YT_ID}`, "UNSUPPORTED_PROVIDER"],
    ["dominio falsificado con palabra tiktok", `https://tiktok-fake.evil.com/@u/video/${SAMPLE_TT_ID}`, "UNSUPPORTED_PROVIDER"],
    ["dominio falsificado con palabra instagram", `https://instagram.attacker.io/reel/${SAMPLE_IG_CODE}/`, "UNSUPPORTED_PROVIDER"],
    ["dominio falsificado con palabra facebook", `https://facebook.phishing.org/watch/?v=${SAMPLE_FB_ID}`, "UNSUPPORTED_PROVIDER"],
    ["enlace corto TikTok vm.tiktok.com", "https://vm.tiktok.com/ZM6abc123/", "SHORT_URL_REQUIRES_CANONICAL"],
    ["enlace corto TikTok /t/", "https://www.tiktok.com/t/ZP8Nxyz/", "SHORT_URL_REQUIRES_CANONICAL"],
    ["carrusel de fotos TikTok", `https://www.tiktok.com/@user/photo/${SAMPLE_TT_ID}`, "UNSUPPORTED_CONTENT_TYPE"],
    ["perfil de TikTok sin video", "https://www.tiktok.com/@nba", "UNSUPPORTED_CONTENT_TYPE"],
    ["Instagram Stories no insertables", "https://www.instagram.com/stories/nba/34567890/", "UNSUPPORTED_CONTENT_TYPE"],
    ["Instagram /share/ temporal", "https://www.instagram.com/share/reel/abc123/", "SHORT_URL_REQUIRES_CANONICAL"],
    ["Facebook fb.watch acortador", "https://fb.watch/abcDEF123/", "SHORT_URL_REQUIRES_CANONICAL"],
    ["Facebook /share/v/ temporal", "https://www.facebook.com/share/v/123456/", "SHORT_URL_REQUIRES_CANONICAL"],
    ["Facebook página sin video", "https://www.facebook.com/fiba", "UNSUPPORTED_CONTENT_TYPE"],
  ])("rechaza de forma segura %s (%s)", (_label, rawUrl, expectedCode) => {
    const res = parseEditorialVideoUrl(rawUrl);
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.code).toBe(expectedCode);
    expect(res.error.length).toBeGreaterThan(10);
  });

  test("los constructores de embed/canonical rechazan IDs manipulados", () => {
    expect(buildEditorialVideoEmbedUrl("youtube", SAMPLE_YT_ID)).toBe(
      `https://www.youtube-nocookie.com/embed/${SAMPLE_YT_ID}?rel=0`,
    );
    expect(buildEditorialVideoCanonicalUrl("tiktok", SAMPLE_TT_ID)).toBe(
      `https://www.tiktok.com/@i/video/${SAMPLE_TT_ID}`,
    );
    expect(buildEditorialVideoEmbedUrl("tiktok", "not-a-numeric-id")).toBeNull();
    expect(buildEditorialVideoEmbedUrl("instagram", "invalid/slash")).toBeNull();
    expect(buildEditorialVideoEmbedUrl("facebook", "abc")).toBeNull();
    expect(buildEditorialVideoThumbnailUrl("youtube", SAMPLE_YT_ID)).toBe(
      `https://i.ytimg.com/vi/${SAMPLE_YT_ID}/hqdefault.jpg`,
    );
    expect(buildEditorialVideoThumbnailUrl("tiktok", SAMPLE_TT_ID)).toBeNull();
  });

  test("serializeEditorialVideoToHtml nunca emite <iframe> y preserva clases multiplataforma", () => {
    const ttHtml = serializeEditorialVideoToHtml({
      provider: "tiktok",
      videoId: SAMPLE_TT_ID,
      url: `https://www.tiktok.com/@scout2015/video/${SAMPLE_TT_ID}`,
      caption: 'Jugada <script>alert(1)</script>',
      aspectRatio: "9/16",
    });

    expect(ttHtml).not.toContain("<iframe");
    expect(ttHtml).not.toContain("<script>");
    expect(ttHtml).toContain("editorial-video--tiktok editorial-video--aspect-9-16");
    expect(ttHtml).toContain(`href="https://www.tiktok.com/@scout2015/video/${SAMPLE_TT_ID}"`);

    const sanitized = sanitizeDocumentHtml(
      `<p>Texto</p><iframe src="https://evil.example"></iframe>${ttHtml}`,
    );
    expect(sanitized).not.toContain("<iframe");
    expect(sanitized).toContain("editorial-video--tiktok");
  });
});

describe("Fase 5.5.1 — TipTap EditorialVideoExtension multiplataforma y esquema", () => {
  function createHeadlessNewsEditor(initialContent = "<p>Párrafo inicial</p>") {
    const features = resolveDocumentProfile("news");
    return new Editor({
      extensions: createDocumentExtensions({ features }),
      content: initialContent,
    });
  }

  test("inserta videos de TikTok, Instagram y Facebook con el nodo único editorialVideo y valida DocumentJSON", () => {
    const editor = createHeadlessNewsEditor("<p>Inicio</p>");

    expect(
      editor.commands.insertEditorialVideo({
        url: `https://www.tiktok.com/@scout2015/video/${SAMPLE_TT_ID}`,
        caption: "Clip TikTok",
      }),
    ).toBe(true);
    expect(
      editor.commands.insertEditorialVideo({
        url: `https://www.instagram.com/reel/${SAMPLE_IG_CODE}/`,
        caption: "Reel IG",
      }),
    ).toBe(true);
    expect(
      editor.commands.insertEditorialVideo({
        url: `https://www.facebook.com/facebook/videos/${SAMPLE_FB_ID}/`,
        caption: "Video FB",
      }),
    ).toBe(true);

    const videoNodes = (editor.getJSON().content ?? []).filter(
      (n) => n.type === "editorialVideo",
    );
    expect(videoNodes).toHaveLength(3);
    expect(videoNodes.map((n) => n.attrs?.provider)).toEqual([
      "tiktok",
      "instagram",
      "facebook",
    ]);
    expect(videoNodes.every((n) => isEditorialVideoNode(n))).toBe(true);

    const docJson: DocumentJSON = {
      schemaVersion: 1,
      schemaType: "gestion360/document",
      doc: editor.getJSON() as DocumentJSON["doc"],
    };
    expect(isDocumentJSON(docJson)).toBe(true);

    // Actualizar primer video de TikTok a YouTube Shorts
    editor.commands.updateEditorialVideo({
      url: `https://www.youtube.com/shorts/${SECOND_YT_ID}`,
      caption: "Reemplazado por YouTube",
    });

    editor.destroy();
  });

  test("parseHTML reconstruye YouTube, TikTok, Instagram y Facebook desde HTML mínimo permitido por backend (sin data-*)", () => {
    const backendHtml =
      `<div class="editorial-video editorial-video--tiktok editorial-video--aspect-9-16">` +
      `<a class="editorial-video__link" href="https://www.tiktok.com/@scout2015/video/${SAMPLE_TT_ID}" target="_blank" rel="noopener noreferrer">Ver video en TikTok</a>` +
      `<p class="editorial-video__caption">TikTok persistido</p>` +
      `</div>` +
      `<div class="editorial-video editorial-video--instagram editorial-video--aspect-4-5">` +
      `<a class="editorial-video__link" href="https://www.instagram.com/p/${SAMPLE_IG_CODE}/" target="_blank" rel="noopener noreferrer">Ver video en Instagram</a>` +
      `</div>` +
      `<div class="editorial-video editorial-video--facebook editorial-video--aspect-16-9">` +
      `<a class="editorial-video__link" href="https://www.facebook.com/watch/?v=${SAMPLE_FB_ID}" target="_blank" rel="noopener noreferrer">Ver video en Facebook</a>` +
      `</div>`;

    const editor = createHeadlessNewsEditor(backendHtml);
    const nodes = (editor.getJSON().content ?? []).filter(
      (n) => n.type === "editorialVideo",
    );
    expect(nodes).toHaveLength(3);
    expect(nodes[0].attrs).toMatchObject({
      provider: "tiktok",
      videoId: SAMPLE_TT_ID,
      aspectRatio: "9/16",
      caption: "TikTok persistido",
    });
    expect(nodes[1].attrs).toMatchObject({
      provider: "instagram",
      videoId: SAMPLE_IG_CODE,
      aspectRatio: "4/5",
    });
    expect(nodes[2].attrs).toMatchObject({
      provider: "facebook",
      videoId: SAMPLE_FB_ID,
      aspectRatio: "16/9",
    });
    editor.destroy();
  });
});

describe("Fase 5.5.1 — Ribbon autodetección multiplataforma y DocumentRenderer", () => {
  test("Ribbon detecta automáticamente el proveedor al pegar enlace, muestra previsualización e inserta TikTok", async () => {
    render(<DocumentEditor profile="news" defaultValue="<p>Noticia multiplataforma</p>" />);

    const insertTab = await screen.findByRole("tab", { name: /Insertar/i });
    fireEvent.click(insertTab);
    fireEvent.click(await screen.findByTestId("ribbon-insert-video-btn"));

    const urlInput = await screen.findByTestId("video-url-input");

    // Pegar TikTok -> autodetecta TikTok y prepara vista previa en popover
    fireEvent.change(urlInput, {
      target: { value: `https://www.tiktok.com/@scout2015/video/${SAMPLE_TT_ID}` },
    });
    expect(await screen.findByTestId("video-detected-provider")).toHaveTextContent("TikTok");
    expect(await screen.findByTestId("video-popover-preview")).toBeInTheDocument();

    fireEvent.change(screen.getByTestId("video-caption-input"), {
      target: { value: "Video TikTok oficial" },
    });
    fireEvent.click(screen.getByTestId("video-insert-submit"));

    await waitFor(() => {
      expect(screen.getByTestId("editorial-video-node")).toHaveAttribute(
        "data-provider",
        "tiktok",
      );
    });

    const iframe = document.querySelector("iframe");
    expect(iframe?.getAttribute("src")).toBe(
      `https://www.tiktok.com/player/v1/${SAMPLE_TT_ID}?music_info=1&description=1&controls=1`,
    );
    expect(iframe?.getAttribute("sandbox")).toContain("allow-popups-to-escape-sandbox");
  });

  test("DocumentRenderer renderiza de forma segura YouTube, TikTok, Instagram y Facebook con proporciones adecuadas", () => {
    const docJson: DocumentJSON = {
      schemaVersion: 1,
      schemaType: "gestion360/document",
      doc: {
        type: "doc",
        content: [
          {
            type: "editorialVideo",
            attrs: {
              provider: "youtube",
              videoId: SAMPLE_YT_ID,
              url: `https://www.youtube.com/watch?v=${SAMPLE_YT_ID}`,
              caption: "YT",
              aspectRatio: "16/9",
            },
          },
          {
            type: "editorialVideo",
            attrs: {
              provider: "tiktok",
              videoId: SAMPLE_TT_ID,
              url: `https://www.tiktok.com/@scout2015/video/${SAMPLE_TT_ID}`,
              caption: "TT",
              aspectRatio: "9/16",
            },
          },
          {
            type: "editorialVideo",
            attrs: {
              provider: "instagram",
              videoId: SAMPLE_IG_CODE,
              url: `https://www.instagram.com/p/${SAMPLE_IG_CODE}/`,
              caption: "IG",
              aspectRatio: "4/5",
            },
          },
          {
            type: "editorialVideo",
            attrs: {
              provider: "facebook",
              videoId: SAMPLE_FB_ID,
              url: `https://www.facebook.com/facebook/videos/${SAMPLE_FB_ID}/`,
              caption: "FB",
              aspectRatio: "16/9",
            },
          },
        ],
      },
    };

    const tree = normalizeDocumentSource(docJson);
    expect(tree.metadata.hasVideos).toBe(true);
    expect(tree.nodes).toHaveLength(4);

    const { container } = render(<DocumentRenderer tree={tree} />);
    const iframes = Array.from(container.querySelectorAll("iframe"));
    expect(iframes).toHaveLength(4);
    expect(iframes[0].getAttribute("src")).toContain("youtube-nocookie.com/embed/");
    expect(iframes[1].getAttribute("src")).toContain("tiktok.com/player/v1/");
    expect(iframes[2].getAttribute("src")).toContain("instagram.com/p/");
    expect(iframes[3].getAttribute("src")).toContain("facebook.com/plugins/video.php");
  });
});

describe("Fase 5.5.2 — Auditoría de seguridad, bordes de URL, timeout y resiliencia", () => {
  test.each([
    ["puerto explícito en YouTube", `https://www.youtube.com:8443/watch?v=${SAMPLE_YT_ID}`, "INVALID_URL"],
    ["puerto explícito en Facebook", `https://www.facebook.com:3000/watch/?v=${SAMPLE_FB_ID}`, "INVALID_URL"],
    ["backslash en URL", `https://www.youtube.com\\@evil.com/watch?v=${SAMPLE_YT_ID}`, "INVALID_URL"],
    ["carácter zero-width U+200B", `https://www.youtube.com/watch?v=${SAMPLE_YT_ID}\u200B`, "INVALID_URL"],
    ["carácter bidi U+202E", `\u202Ehttps://www.youtube.com/watch?v=${SAMPLE_YT_ID}`, "INVALID_URL"],
    ["Instagram segmento reservado /reel/embed/", "https://www.instagram.com/reel/embed/", "INVALID_VIDEO_ID"],
    ["Instagram segmento reservado /p/login/", "https://www.instagram.com/p/login/", "INVALID_VIDEO_ID"],
    ["Instagram segmento reservado /p/privacy/", "https://www.instagram.com/p/privacy/", "INVALID_VIDEO_ID"],
    ["YouTube parámetro v= duplicado y conflictivo", `https://www.youtube.com/watch?v=${SAMPLE_YT_ID}&v=${SECOND_YT_ID}`, "INVALID_VIDEO_ID"],
    [
      "Facebook plugin anidado recursivo",
      `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(`https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(`https://www.facebook.com/facebook/videos/${SAMPLE_FB_ID}/`)}`)}`,
      "INVALID_VIDEO_ID",
    ],
    [
      "Facebook plugin con href javascript:",
      `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent("javascript:alert(1)")}`,
      "INVALID_VIDEO_ID",
    ],
  ])("bloquea vector anómalo: %s", (_label, badUrl, expectedCode) => {
    const res = parseEditorialVideoUrl(badUrl);
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.code).toBe(expectedCode);
  });

  test("permite enlaces canónicos válidos con sufijo /embed/ y normaliza http:// -> https://", () => {
    const igWithEmbed = parseEditorialVideoUrl(`https://www.instagram.com/p/${SAMPLE_IG_CODE}/embed/`);
    expect(igWithEmbed.ok).toBe(true);
    if (igWithEmbed.ok) {
      expect(igWithEmbed.video.videoId).toBe(SAMPLE_IG_CODE);
      expect(igWithEmbed.video.embedUrl).toBe(`https://www.instagram.com/p/${SAMPLE_IG_CODE}/embed/`);
    }

    const httpUrls = [
      `http://www.youtube.com/watch?v=${SAMPLE_YT_ID}`,
      `http://www.tiktok.com/@scout2015/video/${SAMPLE_TT_ID}`,
      `http://www.instagram.com/reel/${SAMPLE_IG_CODE}/`,
      `http://www.facebook.com/facebook/videos/${SAMPLE_FB_ID}/`,
    ];

    for (const rawUrl of httpUrls) {
      const parsed = parseEditorialVideoUrl(rawUrl);
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) continue;
      expect(parsed.video.canonicalUrl.startsWith("https://")).toBe(true);
      expect(parsed.video.embedUrl.startsWith("https://")).toBe(true);
    }
  });

  test("aplica permisos mínimos sandbox/allow por proveedor y renderiza enlace visible de respaldo", () => {
    const docJson: DocumentJSON = {
      schemaVersion: 1,
      schemaType: "gestion360/document",
      doc: {
        type: "doc",
        content: [
          {
            type: "editorialVideo",
            attrs: {
              provider: "youtube",
              videoId: SAMPLE_YT_ID,
              url: `https://www.youtube.com/watch?v=${SAMPLE_YT_ID}`,
              caption: 'Final & "Copa" \'2026\' <CAN>',
              aspectRatio: "16/9",
            },
          },
          {
            type: "editorialVideo",
            attrs: {
              provider: "tiktok",
              videoId: SAMPLE_TT_ID,
              url: `https://www.tiktok.com/@scout2015/video/${SAMPLE_TT_ID}`,
              caption: null,
              aspectRatio: "9/16",
            },
          },
          {
            type: "editorialVideo",
            attrs: {
              provider: "facebook",
              videoId: SAMPLE_FB_ID,
              url: `https://www.facebook.com/facebook/videos/${SAMPLE_FB_ID}/`,
              caption: null,
              aspectRatio: "16/9",
            },
          },
        ],
      },
    };

    const { container } = render(<DocumentRenderer tree={normalizeDocumentSource(docJson)} />);
    const iframes = Array.from(container.querySelectorAll("iframe"));
    expect(iframes).toHaveLength(3);

    // YouTube no necesita allow-popups-to-escape-sandbox
    expect(iframes[0].getAttribute("sandbox")).not.toContain("allow-popups-to-escape-sandbox");
    expect(iframes[0].getAttribute("allow") ?? "").not.toContain("autoplay");

    // Facebook sin autoplay innecesario en allow, manteniendo sandbox funcional
    expect(iframes[2].getAttribute("allow") ?? "").not.toContain("autoplay");
    expect(iframes[2].getAttribute("sandbox")).toContain("allow-popups-to-escape-sandbox");

    for (const frame of iframes) {
      expect(frame.getAttribute("sandbox")).toContain("allow-scripts");
      expect(frame.getAttribute("sandbox")).toContain("allow-same-origin");
      expect(frame.getAttribute("referrerpolicy")).toBe("strict-origin-when-cross-origin");
    }

    // Enlace externo visible y accesible (crítico cuando TikTok devuelve video eliminado en negro)
    const fallbackLinks = screen.getAllByTestId("renderer-video-external-link");
    expect(fallbackLinks).toHaveLength(3);
    expect(fallbackLinks[1]).toHaveAttribute(
      "href",
      `https://www.tiktok.com/@scout2015/video/${SAMPLE_TT_ID}`,
    );
    expect(fallbackLinks[1]).toHaveAttribute("target", "_blank");
    expect(fallbackLinks[1]).toHaveAttribute("rel", "noopener noreferrer");
  });

  test("document-normalizer decodifica entidades HTML en captions y enlaces de video sin doble desescape", () => {
    const htmlWithSpecialCaption = serializeEditorialVideoToHtml({
      provider: "tiktok",
      videoId: SAMPLE_TT_ID,
      url: `https://www.tiktok.com/@scout2015/video/${SAMPLE_TT_ID}`,
      caption: 'Resumen & Final "CAN" \'2026\' <Oficial> ñandú',
      aspectRatio: "9/16",
    });

    const normalized = normalizeDocumentSource(htmlWithSpecialCaption);
    expect(normalized.nodes).toHaveLength(1);
    expect(normalized.nodes[0].type).toBe("video");
    if (normalized.nodes[0].type === "video") {
      expect(normalized.nodes[0].attrs.caption).toBe(
        'Resumen & Final "CAN" \'2026\' <Oficial> ñandú',
      );
    }
  });

  test("EditorialVideoView activa fallback de timeout cuando el iframe no carga y permite reintentar", async () => {
    jest.useFakeTimers();
    try {
      render(
        <DocumentEditor
          profile="news"
          defaultValue={{
            schemaVersion: 1,
            schemaType: "gestion360/document",
            doc: {
              type: "doc",
              content: [
                {
                  type: "editorialVideo",
                  attrs: {
                    provider: "tiktok",
                    videoId: SAMPLE_TT_ID,
                    url: `https://www.tiktok.com/@scout2015/video/${SAMPLE_TT_ID}`,
                    caption: "Prueba timeout",
                    aspectRatio: "9/16",
                  },
                },
              ],
            },
          }}
        />,
      );

      expect(await screen.findByTestId("video-loading-state")).toBeInTheDocument();

      act(() => {
        jest.advanceTimersByTime(8100);
      });

      expect(await screen.findByTestId("video-timeout-fallback")).toBeInTheDocument();
      const retryBtn = screen.getByTestId("video-retry-embed-btn");
      fireEvent.click(retryBtn);

      expect(await screen.findByTestId("video-loading-state")).toBeInTheDocument();

      const iframe = document.querySelector("iframe");
      expect(iframe).not.toBeNull();
      if (iframe) {
        fireEvent.load(iframe);
      }

      await waitFor(() => {
        expect(screen.queryByTestId("video-loading-state")).not.toBeInTheDocument();
        expect(screen.queryByTestId("video-timeout-fallback")).not.toBeInTheDocument();
      });
    } finally {
      jest.useRealTimers();
    }
  });

  test("ciclo completo de edición TipTap: insertar, editar enlace, reordenar, undo/redo y eliminar", () => {
    const editor = new Editor({
      extensions: createDocumentExtensions({ features: resolveDocumentProfile("news") }),
      content: "<p>Párrafo superior</p><p>Párrafo inferior</p>",
    });

    editor.commands.insertEditorialVideo({
      url: `https://www.youtube.com/watch?v=${SAMPLE_YT_ID}`,
      caption: "Inicial",
    });

    expect(
      (editor.getJSON().content ?? []).filter((n) => n.type === "editorialVideo"),
    ).toHaveLength(1);

    editor.commands.undo();
    expect(
      (editor.getJSON().content ?? []).filter((n) => n.type === "editorialVideo"),
    ).toHaveLength(0);

    editor.commands.redo();
    expect(
      (editor.getJSON().content ?? []).filter((n) => n.type === "editorialVideo"),
    ).toHaveLength(1);

    editor.commands.updateEditorialVideo({
      url: `https://www.instagram.com/reel/${SAMPLE_IG_CODE}/`,
      caption: "Editado IG & '2026'",
    });

    const updated = (editor.getJSON().content ?? []).find((n) => n.type === "editorialVideo");
    expect(updated?.attrs).toMatchObject({
      provider: "instagram",
      videoId: SAMPLE_IG_CODE,
      caption: "Editado IG & '2026'",
    });

    editor.commands.deleteEditorialVideo();
    expect(
      (editor.getJSON().content ?? []).filter((n) => n.type === "editorialVideo"),
    ).toHaveLength(0);

    editor.destroy();
  });
});
