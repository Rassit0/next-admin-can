import type {
  EditorialVideoAspectRatio,
  EditorialVideoIframeSecurityProps,
  EditorialVideoParseResult,
  ParsedEditorialVideo,
  VideoProviderAdapter,
} from "./types";

/**
 * Shortcodes públicos de Instagram (base64url modificado, típicamente 11+ caracteres).
 */
const INSTAGRAM_SHORTCODE_REGEX = /^[A-Za-z0-9_-]{5,35}$/;

const RESERVED_INSTAGRAM_SEGMENTS = new Set<string>([
  "p",
  "reel",
  "reels",
  "tv",
  "stories",
  "explore",
  "accounts",
  "direct",
  "about",
  "legal",
  "developer",
  "share",
  "s",
  "audio",
  "embed",
  "embeds",
  "login",
  "signup",
  "privacy",
  "terms",
]);

const ALLOWED_INSTAGRAM_HOSTS = new Set<string>([
  "instagram.com",
  "www.instagram.com",
  "m.instagram.com",
]);

const INSTAGRAM_IFRAME_SECURITY: EditorialVideoIframeSecurityProps = {
  sandbox:
    "allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox",
  allow:
    "accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share",
  allowFullScreen: true,
  referrerPolicy: "strict-origin-when-cross-origin",
  loading: "lazy",
};

export type InstagramMediaKind = "p" | "reel" | "tv";

export function isValidInstagramShortcode(code: unknown): code is string {
  if (typeof code !== "string") return false;
  const trimmed = code.trim();
  if (!INSTAGRAM_SHORTCODE_REGEX.test(trimmed)) return false;
  return !RESERVED_INSTAGRAM_SEGMENTS.has(trimmed.toLowerCase());
}

function extractInstagramKindAndCode(
  parsed: URL,
): {
  kind: InstagramMediaKind | null;
  shortcode: string | null;
  rejectedReason?: { code: "UNSUPPORTED_CONTENT_TYPE" | "SHORT_URL_REQUIRES_CANONICAL"; error: string };
} {
  const segments = parsed.pathname
    .split("/")
    .map((s) => s.trim())
    .filter(Boolean);

  if (segments.length === 0) {
    return { kind: null, shortcode: null };
  }

  const firstLower = segments[0].toLowerCase();

  // Casos explícitamente no insertables o temporales
  if (firstLower === "stories") {
    return {
      kind: null,
      shortcode: null,
      rejectedReason: {
        code: "UNSUPPORTED_CONTENT_TYPE",
        error:
          "Las historias (Stories) de Instagram expiran y no permiten inserción externa. Usa un enlace de Reel (/reel/...) o publicación pública (/p/...).",
      },
    };
  }

  if (firstLower === "share" || firstLower === "s") {
    return {
      kind: null,
      shortcode: null,
      rejectedReason: {
        code: "SHORT_URL_REQUIRES_CANONICAL",
        error:
          "Los enlaces compartidos temporales (/share/) de Instagram no contienen el código público de la publicación. Abre el Reel o post en Instagram y pega su enlace directo (/reel/... o /p/...).",
      },
    };
  }

  if (firstLower === "explore" || firstLower === "accounts" || firstLower === "direct") {
    return {
      kind: null,
      shortcode: null,
      rejectedReason: {
        code: "UNSUPPORTED_CONTENT_TYPE",
        error: "Este enlace no corresponde a una publicación o Reel insertable de Instagram.",
      },
    };
  }

  // Formato sin usuario: /reel/{code}/, /reels/{code}/, /p/{code}/, /tv/{code}/
  let kindIdx = 0;
  if (
    segments.length >= 3 &&
    !["p", "reel", "reels", "tv"].includes(firstLower) &&
    ["p", "reel", "reels", "tv"].includes(segments[1].toLowerCase())
  ) {
    // Formato con usuario delante: /{username}/reel/{code}/ o /{username}/p/{code}/
    kindIdx = 1;
  }

  const rawKind = segments[kindIdx]?.toLowerCase();
  const rawCode = segments[kindIdx + 1]?.trim();

  if (rawKind === "p" || rawKind === "reel" || rawKind === "reels" || rawKind === "tv") {
    const normalizedKind: InstagramMediaKind = rawKind === "reels" ? "reel" : rawKind;
    if (isValidInstagramShortcode(rawCode)) {
      return { kind: normalizedKind, shortcode: rawCode };
    }
    return { kind: normalizedKind, shortcode: null };
  }

  // Perfil de Instagram (ej. instagram.com/fiba)
  if (segments.length === 1 && !RESERVED_INSTAGRAM_SEGMENTS.has(firstLower)) {
    return {
      kind: null,
      shortcode: null,
      rejectedReason: {
        code: "UNSUPPORTED_CONTENT_TYPE",
        error:
          "El enlace apunta a un perfil de Instagram. Copia el enlace específico de un Reel (/reel/...) o publicación (/p/...).",
      },
    };
  }

  return { kind: null, shortcode: null };
}

export function buildInstagramCanonicalUrl(
  shortcode: string,
  kind: InstagramMediaKind = "reel",
): string | null {
  const trimmed = typeof shortcode === "string" ? shortcode.trim() : "";
  if (!isValidInstagramShortcode(trimmed)) return null;
  const safeKind: InstagramMediaKind = kind === "p" || kind === "tv" ? kind : "reel";
  return `https://www.instagram.com/${safeKind}/${trimmed}/`;
}

export function buildInstagramEmbedUrl(
  shortcode: string,
  kind: InstagramMediaKind = "reel",
): string | null {
  const trimmed = typeof shortcode === "string" ? shortcode.trim() : "";
  if (!isValidInstagramShortcode(trimmed)) return null;
  const safeKind: InstagramMediaKind = kind === "p" || kind === "tv" ? kind : "reel";
  return `https://www.instagram.com/${safeKind}/${trimmed}/embed/`;
}

function buildParsedInstagramVideo(
  shortcode: string,
  kind: InstagramMediaKind,
  aspectRatio?: EditorialVideoAspectRatio,
): ParsedEditorialVideo | null {
  const canonicalUrl = buildInstagramCanonicalUrl(shortcode, kind);
  const embedUrl = buildInstagramEmbedUrl(shortcode, kind);
  if (!canonicalUrl || !embedUrl) return null;

  const resolvedAspect: EditorialVideoAspectRatio =
    aspectRatio ?? (kind === "reel" ? "9/16" : "4/5");

  return {
    provider: "instagram",
    providerLabel: "Instagram",
    videoId: shortcode,
    canonicalUrl,
    embedUrl,
    thumbnailUrl: null,
    aspectRatio: resolvedAspect,
    isVertical: resolvedAspect === "9/16" || resolvedAspect === "4/5",
    iframeSecurityProps: INSTAGRAM_IFRAME_SECURITY,
    privacyHint:
      "Solo las publicaciones y Reels públicos de Instagram permiten inserción externa sin token. Si la cuenta es privada o restringida, ábrelo en Instagram.",
  };
}

export const instagramVideoAdapter: VideoProviderAdapter = {
  id: "instagram",
  label: "Instagram",
  supportedFormatsHint: "instagram.com/reel/CODIGO o instagram.com/p/CODIGO",
  defaultAspectRatio: "4/5",
  privacyHint:
    "Instagram solo permite embeber externamente Reels o publicaciones públicas; las cuentas privadas o con restricción de edad mostrarán el enlace externo.",

  matchesHost(hostname: string): boolean {
    return ALLOWED_INSTAGRAM_HOSTS.has(hostname.toLowerCase());
  },

  parseUrl(
    parsedUrl: URL,
    requestedAspectRatio?: EditorialVideoAspectRatio,
  ): EditorialVideoParseResult {
    const { kind, shortcode, rejectedReason } = extractInstagramKindAndCode(parsedUrl);

    if (rejectedReason) {
      return {
        ok: false,
        code: rejectedReason.code,
        detectedProvider: "instagram",
        error: rejectedReason.error,
      };
    }

    if (!kind || !shortcode) {
      return {
        ok: false,
        code: "INVALID_VIDEO_ID",
        detectedProvider: "instagram",
        error:
          "No se pudo identificar un Reel o publicación válida de Instagram (ej. https://www.instagram.com/reel/CODIGO/ o /p/CODIGO/).",
      };
    }

    const video = buildParsedInstagramVideo(shortcode, kind, requestedAspectRatio);
    if (!video) {
      return {
        ok: false,
        code: "INVALID_VIDEO_ID",
        detectedProvider: "instagram",
        error: "No se pudo construir una URL segura para este contenido de Instagram.",
      };
    }

    return { ok: true, video };
  },

  isValidVideoId(videoId: unknown): boolean {
    return isValidInstagramShortcode(videoId);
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

    if (isValidInstagramShortcode(attrs.videoId)) {
      const code = attrs.videoId.trim();
      const aspect =
        attrs.aspectRatio === "9/16" || attrs.aspectRatio === "4/5" || attrs.aspectRatio === "16/9"
          ? attrs.aspectRatio
          : "4/5";
      return buildParsedInstagramVideo(code, aspect === "9/16" ? "reel" : "p", aspect);
    }

    return null;
  },

  buildCanonicalUrl(videoId: string, originalUrl?: string): string | null {
    if (typeof originalUrl === "string" && originalUrl.trim()) {
      try {
        const u = new URL(originalUrl.trim());
        const { kind } = extractInstagramKindAndCode(u);
        if (kind) return buildInstagramCanonicalUrl(videoId, kind);
      } catch {
        // fallback
      }
    }
    return buildInstagramCanonicalUrl(videoId, "reel");
  },

  buildEmbedUrl(videoId: string, canonicalUrl?: string): string | null {
    if (typeof canonicalUrl === "string" && canonicalUrl.trim()) {
      try {
        const u = new URL(canonicalUrl.trim());
        const { kind } = extractInstagramKindAndCode(u);
        if (kind) return buildInstagramEmbedUrl(videoId, kind);
      } catch {
        // fallback
      }
    }
    return buildInstagramEmbedUrl(videoId, "reel");
  },

  getIframeSecurityProps(): EditorialVideoIframeSecurityProps {
    return INSTAGRAM_IFRAME_SECURITY;
  },
};
