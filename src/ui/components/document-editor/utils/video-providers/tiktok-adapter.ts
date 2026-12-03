import type {
  EditorialVideoAspectRatio,
  EditorialVideoIframeSecurityProps,
  EditorialVideoParseResult,
  ParsedEditorialVideo,
  VideoProviderAdapter,
} from "./types";

/**
 * Identificador numérico oficial de video de TikTok (15 a 25 dígitos).
 */
const TIKTOK_VIDEO_ID_REGEX = /^\d{15,25}$/;

/**
 * Handle público válido de TikTok (@usuario).
 */
const TIKTOK_HANDLE_REGEX = /^[A-Za-z0-9_.]{1,64}$/;

const ALLOWED_TIKTOK_CANONICAL_HOSTS = new Set<string>([
  "tiktok.com",
  "www.tiktok.com",
  "m.tiktok.com",
]);

const TIKTOK_SHORT_HOSTS = new Set<string>([
  "vm.tiktok.com",
  "vt.tiktok.com",
]);

/**
 * TikTok Embed Player v1 requiere allow-popups-to-escape-sandbox además de
 * allow-scripts/allow-same-origin/allow-presentation/allow-popups para hidratarse
 * correctamente en navegadores modernos (verificado en Google Chrome).
 */
const TIKTOK_IFRAME_SECURITY: EditorialVideoIframeSecurityProps = {
  sandbox:
    "allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox",
  allow:
    "accelerometer; clipboard-write; encrypted-media; fullscreen; gyroscope; picture-in-picture; web-share",
  allowFullScreen: true,
  referrerPolicy: "strict-origin-when-cross-origin",
  loading: "lazy",
};

export function isValidTikTokVideoId(videoId: unknown): videoId is string {
  return typeof videoId === "string" && TIKTOK_VIDEO_ID_REGEX.test(videoId.trim());
}

function sanitizeTikTokHandle(handle: unknown): string | null {
  if (typeof handle !== "string") return null;
  const cleaned = handle.replace(/^@/, "").trim();
  if (!cleaned || !TIKTOK_HANDLE_REGEX.test(cleaned)) return null;
  return cleaned;
}

export function buildTikTokCanonicalUrl(
  videoId: string,
  originalUrl?: string,
): string | null {
  const trimmedId = typeof videoId === "string" ? videoId.trim() : "";
  if (!isValidTikTokVideoId(trimmedId)) return null;

  if (typeof originalUrl === "string" && originalUrl.trim()) {
    try {
      const u = new URL(originalUrl.trim());
      if (ALLOWED_TIKTOK_CANONICAL_HOSTS.has(u.hostname.toLowerCase())) {
        const segs = u.pathname.split("/").filter(Boolean);
        if (
          segs[0]?.startsWith("@") &&
          segs[1] === "video" &&
          segs[2] === trimmedId
        ) {
          const handle = sanitizeTikTokHandle(segs[0]);
          if (handle) {
            return `https://www.tiktok.com/@${handle}/video/${trimmedId}`;
          }
        }
      }
    } catch {
      // continuar con formato sin handle
    }
  }

  return `https://www.tiktok.com/@i/video/${trimmedId}`;
}

export function buildTikTokEmbedUrl(videoId: string): string | null {
  const trimmedId = typeof videoId === "string" ? videoId.trim() : "";
  if (!isValidTikTokVideoId(trimmedId)) return null;
  return `https://www.tiktok.com/player/v1/${trimmedId}?music_info=1&description=1&controls=1`;
}

function buildParsedTikTokVideo(
  videoId: string,
  canonicalUrl: string,
  aspectRatio: EditorialVideoAspectRatio = "9/16",
): ParsedEditorialVideo | null {
  const embedUrl = buildTikTokEmbedUrl(videoId);
  if (!embedUrl) return null;

  return {
    provider: "tiktok",
    providerLabel: "TikTok",
    videoId,
    canonicalUrl,
    embedUrl,
    thumbnailUrl: null,
    aspectRatio: aspectRatio === "16/9" ? "16/9" : "9/16",
    isVertical: aspectRatio !== "16/9",
    iframeSecurityProps: TIKTOK_IFRAME_SECURITY,
    privacyHint:
      "Si el video fue eliminado o configurado como privado por su autor en TikTok, no podrá reproducirse externamente.",
  };
}

export const tiktokVideoAdapter: VideoProviderAdapter = {
  id: "tiktok",
  label: "TikTok",
  supportedFormatsHint: "tiktok.com/@usuario/video/ID",
  defaultAspectRatio: "9/16",
  privacyHint:
    "Solo los videos públicos de TikTok permiten reproducción en el reproductor oficial embebido.",

  matchesHost(hostname: string): boolean {
    const h = hostname.toLowerCase();
    return ALLOWED_TIKTOK_CANONICAL_HOSTS.has(h) || TIKTOK_SHORT_HOSTS.has(h);
  },

  parseUrl(
    parsedUrl: URL,
    requestedAspectRatio?: EditorialVideoAspectRatio,
  ): EditorialVideoParseResult {
    const host = parsedUrl.hostname.toLowerCase();
    const segments = parsedUrl.pathname
      .split("/")
      .map((s) => s.trim())
      .filter(Boolean);

    // Enlaces cortos (vm.tiktok.com, vt.tiktok.com o tiktok.com/t/...)
    if (
      TIKTOK_SHORT_HOSTS.has(host) ||
      (segments[0]?.toLowerCase() === "t" && segments.length >= 2)
    ) {
      return {
        ok: false,
        code: "SHORT_URL_REQUIRES_CANONICAL",
        detectedProvider: "tiktok",
        error:
          "Los enlaces cortos de TikTok (vm.tiktok.com / vt.tiktok.com / /t/) no contienen el ID del video y no se siguen redirecciones externas por seguridad. Ábrelo en TikTok y pega el enlace completo (ej. https://www.tiktok.com/@usuario/video/ID).",
      };
    }

    // 1. Formato canónico: /@usuario/video/{ID}
    if (
      segments[0]?.startsWith("@") &&
      segments[1]?.toLowerCase() === "video" &&
      isValidTikTokVideoId(segments[2])
    ) {
      const handle = sanitizeTikTokHandle(segments[0]);
      if (!handle) {
        return {
          ok: false,
          code: "INVALID_URL",
          detectedProvider: "tiktok",
          error: "El nombre de usuario en el enlace de TikTok no tiene un formato válido.",
        };
      }
      const videoId = segments[2].trim();
      const canonical = `https://www.tiktok.com/@${handle}/video/${videoId}`;
      const video = buildParsedTikTokVideo(
        videoId,
        canonical,
        requestedAspectRatio ?? "9/16",
      );
      if (video) return { ok: true, video };
    }

    // 2. Publicación de fotos (/photo/{ID}): explícitamente no reproducible como video
    if (segments[1]?.toLowerCase() === "photo") {
      return {
        ok: false,
        code: "UNSUPPORTED_CONTENT_TYPE",
        detectedProvider: "tiktok",
        error:
          "Este enlace corresponde a un carrusel de fotos de TikTok, no a un video reproducible.",
      };
    }

    // 3. Formatos oficiales alternativos con ID directo:
    //    /player/v1/{ID}, /embed/v2/{ID}, /embed/{ID}, /v/{ID}(.html)
    const first = segments[0]?.toLowerCase();
    const second = segments[1]?.toLowerCase();
    let extractedId: string | null = null;

    if ((first === "player" && second === "v1") || (first === "embed" && second === "v2")) {
      extractedId = segments[2]?.trim() ?? null;
    } else if (first === "embed") {
      extractedId = segments[1]?.trim() ?? null;
    } else if (first === "v" && segments[1]) {
      extractedId = segments[1].replace(/\.html$/i, "").trim();
    } else if (first?.startsWith("@") && segments.length === 1) {
      return {
        ok: false,
        code: "UNSUPPORTED_CONTENT_TYPE",
        detectedProvider: "tiktok",
        error:
          "El enlace apunta a un perfil de TikTok. Copia el enlace directo de un video (@usuario/video/ID).",
      };
    }

    if (extractedId && isValidTikTokVideoId(extractedId)) {
      const canonical = buildTikTokCanonicalUrl(extractedId);
      if (canonical) {
        const video = buildParsedTikTokVideo(
          extractedId,
          canonical,
          requestedAspectRatio ?? "9/16",
        );
        if (video) return { ok: true, video };
      }
    }

    return {
      ok: false,
      code: "INVALID_VIDEO_ID",
      detectedProvider: "tiktok",
      error:
        "No se pudo identificar un ID de video válido en este enlace de TikTok. Usa un enlace como https://www.tiktok.com/@usuario/video/1234567890123456789.",
    };
  },

  isValidVideoId(videoId: unknown): boolean {
    return isValidTikTokVideoId(videoId);
  },

  resolveFromAttrs(attrs): ParsedEditorialVideo | null {
    if (typeof attrs.url === "string" && attrs.url.trim()) {
      try {
        const parsed = new URL(attrs.url.trim());
        if (this.matchesHost(parsed.hostname)) {
          const res = this.parseUrl(
            parsed,
            typeof attrs.aspectRatio === "string"
              ? (attrs.aspectRatio as EditorialVideoAspectRatio)
              : undefined,
          );
          if (res.ok) return res.video;
        }
      } catch {
        // continuar con fallback por videoId
      }
    }

    if (isValidTikTokVideoId(attrs.videoId)) {
      const id = attrs.videoId.trim();
      const canonical = buildTikTokCanonicalUrl(id);
      if (canonical) {
        return buildParsedTikTokVideo(
          id,
          canonical,
          attrs.aspectRatio === "16/9" ? "16/9" : "9/16",
        );
      }
    }

    return null;
  },

  buildCanonicalUrl(videoId: string, originalUrl?: string): string | null {
    return buildTikTokCanonicalUrl(videoId, originalUrl);
  },

  buildEmbedUrl(videoId: string): string | null {
    return buildTikTokEmbedUrl(videoId);
  },

  getIframeSecurityProps(): EditorialVideoIframeSecurityProps {
    return TIKTOK_IFRAME_SECURITY;
  },
};
