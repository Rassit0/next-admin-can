import type {
  EditorialVideoAspectRatio,
  EditorialVideoIframeSecurityProps,
  EditorialVideoParseResult,
  ParsedEditorialVideo,
  VideoProviderAdapter,
} from "./types";

const FACEBOOK_VIDEO_ID_REGEX = /^\d{6,25}$/;
const FACEBOOK_SLUG_REGEX = /^[A-Za-z0-9._-]{1,100}$/;

const ALLOWED_FACEBOOK_HOSTS = new Set<string>([
  "facebook.com",
  "www.facebook.com",
  "m.facebook.com",
  "web.facebook.com",
]);

const FACEBOOK_SHORT_HOSTS = new Set<string>(["fb.watch", "www.fb.watch"]);

const FACEBOOK_IFRAME_SECURITY: EditorialVideoIframeSecurityProps = {
  sandbox:
    "allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox",
  allow:
    "clipboard-write; encrypted-media; picture-in-picture; web-share",
  allowFullScreen: true,
  referrerPolicy: "strict-origin-when-cross-origin",
  loading: "lazy",
};

export function isValidFacebookVideoId(videoId: unknown): videoId is string {
  return typeof videoId === "string" && FACEBOOK_VIDEO_ID_REGEX.test(videoId.trim());
}

export function buildFacebookEmbedUrl(canonicalUrl: string): string | null {
  if (typeof canonicalUrl !== "string" || !canonicalUrl.trim()) return null;
  try {
    const parsed = new URL(canonicalUrl.trim());
    if (!ALLOWED_FACEBOOK_HOSTS.has(parsed.hostname.toLowerCase())) return null;
  } catch {
    return null;
  }
  return `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(canonicalUrl.trim())}&show_text=false`;
}

function extractFacebookCanonicalAndId(parsedUrl: URL): {
  videoId: string | null;
  canonicalUrl: string | null;
  defaultAspect: EditorialVideoAspectRatio;
  rejectedReason?: {
    code: "SHORT_URL_REQUIRES_CANONICAL" | "UNSUPPORTED_CONTENT_TYPE";
    error: string;
  };
} {
  const host = parsedUrl.hostname.toLowerCase();
  const segments = parsedUrl.pathname
    .split("/")
    .map((s) => s.trim())
    .filter(Boolean);

  if (FACEBOOK_SHORT_HOSTS.has(host) || segments[0]?.toLowerCase() === "share") {
    return {
      videoId: null,
      canonicalUrl: null,
      defaultAspect: "16/9",
      rejectedReason: {
        code: "SHORT_URL_REQUIRES_CANONICAL",
        error:
          "Los enlaces cortos o compartidos de Facebook (fb.watch o /share/) requieren resolución externa. Ábrelo en Facebook y copia la URL directa (/watch/?v=..., /reel/... o /videos/...).",
      },
    };
  }

  // 1. Facebook Watch: /watch/?v=ID o /watch/live/?v=ID
  if (segments[0]?.toLowerCase() === "watch" && parsedUrl.searchParams.has("v")) {
    const vParam = parsedUrl.searchParams.get("v")?.trim();
    if (isValidFacebookVideoId(vParam)) {
      return {
        videoId: vParam,
        canonicalUrl: `https://www.facebook.com/watch/?v=${vParam}`,
        defaultAspect: "16/9",
      };
    }
  }

  // 2. Legacy /video.php?v=ID
  if (segments[0]?.toLowerCase() === "video.php" && parsedUrl.searchParams.has("v")) {
    const vParam = parsedUrl.searchParams.get("v")?.trim();
    if (isValidFacebookVideoId(vParam)) {
      return {
        videoId: vParam,
        canonicalUrl: `https://www.facebook.com/watch/?v=${vParam}`,
        defaultAspect: "16/9",
      };
    }
  }

  // 3. Plugin iframe pegado directamente: /plugins/video.php?href=... (profundidad máxima 1)
  if (
    segments[0]?.toLowerCase() === "plugins" &&
    segments[1]?.toLowerCase() === "video.php" &&
    parsedUrl.searchParams.has("href")
  ) {
    const innerHref = parsedUrl.searchParams.get("href")?.trim();
    if (innerHref) {
      try {
        const innerUrl = new URL(innerHref);
        const innerSegments = innerUrl.pathname.split("/").filter(Boolean);
        const isNestedPlugin =
          innerSegments[0]?.toLowerCase() === "plugins" &&
          innerSegments[1]?.toLowerCase() === "video.php";
        if (
          !isNestedPlugin &&
          (innerUrl.protocol === "https:" || innerUrl.protocol === "http:") &&
          !innerUrl.port &&
          !innerUrl.username &&
          !innerUrl.password &&
          ALLOWED_FACEBOOK_HOSTS.has(innerUrl.hostname.toLowerCase())
        ) {
          return extractFacebookCanonicalAndId(innerUrl);
        }
      } catch {
        return { videoId: null, canonicalUrl: null, defaultAspect: "16/9" };
      }
    }
  }

  // 4. Facebook Reels: /reel/{ID}/ o /{page}/reels/{ID}/
  if (segments[0]?.toLowerCase() === "reel" && isValidFacebookVideoId(segments[1])) {
    const id = segments[1].trim();
    return {
      videoId: id,
      canonicalUrl: `https://www.facebook.com/reel/${id}/`,
      defaultAspect: "9/16",
    };
  }

  // 5. Video de página o perfil: /{pageOrUser}/videos/{ID}/ o /{pageOrUser}/videos/{titleSlug}/{ID}/
  const videosIdx = segments.findIndex((s) => s.toLowerCase() === "videos");
  if (videosIdx >= 1) {
    const owner = segments[videosIdx - 1];
    const idCandidate =
      isValidFacebookVideoId(segments[videosIdx + 1])
        ? segments[videosIdx + 1].trim()
        : isValidFacebookVideoId(segments[videosIdx + 2])
          ? segments[videosIdx + 2].trim()
          : null;

    if (idCandidate && FACEBOOK_SLUG_REGEX.test(owner)) {
      return {
        videoId: idCandidate,
        canonicalUrl: `https://www.facebook.com/${owner}/videos/${idCandidate}/`,
        defaultAspect: "16/9",
      };
    }
  }

  // 6. Tipos no compatibles explícitos
  if (
    segments.length <= 1 ||
    segments.some((s) => ["photo", "photos", "events", "marketplace", "groups"].includes(s.toLowerCase()))
  ) {
    return {
      videoId: null,
      canonicalUrl: null,
      defaultAspect: "16/9",
      rejectedReason: {
        code: "UNSUPPORTED_CONTENT_TYPE",
        error:
          "El enlace no apunta a un video o Reel directo de Facebook. Copia una URL como facebook.com/watch/?v=ID, /reel/ID o /pagina/videos/ID.",
      },
    };
  }

  return { videoId: null, canonicalUrl: null, defaultAspect: "16/9" };
}

function buildParsedFacebookVideo(
  videoId: string,
  canonicalUrl: string,
  aspectRatio: EditorialVideoAspectRatio,
): ParsedEditorialVideo | null {
  const embedUrl = buildFacebookEmbedUrl(canonicalUrl);
  if (!embedUrl) return null;

  return {
    provider: "facebook",
    providerLabel: "Facebook",
    videoId,
    canonicalUrl,
    embedUrl,
    thumbnailUrl: null,
    aspectRatio,
    isVertical: aspectRatio === "9/16" || aspectRatio === "4/5",
    iframeSecurityProps: FACEBOOK_IFRAME_SECURITY,
    privacyHint:
      "Solo los videos y Reels públicos de Facebook pueden reproducirse externamente; si la publicación es privada o solo para amigos, mostrará aviso de acceso.",
  };
}

export const facebookVideoAdapter: VideoProviderAdapter = {
  id: "facebook",
  label: "Facebook",
  supportedFormatsHint:
    "facebook.com/watch/?v=ID, facebook.com/pagina/videos/ID o facebook.com/reel/ID",
  defaultAspectRatio: "16/9",
  privacyHint:
    "Facebook restringe el plugin oficial de video únicamente a publicaciones con visibilidad pública.",

  matchesHost(hostname: string): boolean {
    const h = hostname.toLowerCase();
    return ALLOWED_FACEBOOK_HOSTS.has(h) || FACEBOOK_SHORT_HOSTS.has(h);
  },

  parseUrl(
    parsedUrl: URL,
    requestedAspectRatio?: EditorialVideoAspectRatio,
  ): EditorialVideoParseResult {
    const extracted = extractFacebookCanonicalAndId(parsedUrl);

    if (extracted.rejectedReason) {
      return {
        ok: false,
        code: extracted.rejectedReason.code,
        detectedProvider: "facebook",
        error: extracted.rejectedReason.error,
      };
    }

    if (!extracted.videoId || !extracted.canonicalUrl) {
      return {
        ok: false,
        code: "INVALID_VIDEO_ID",
        detectedProvider: "facebook",
        error:
          "No se pudo identificar un video público de Facebook en este enlace (usa /watch/?v=ID, /reel/ID o /pagina/videos/ID).",
      };
    }

    const aspect = requestedAspectRatio ?? extracted.defaultAspect;
    const video = buildParsedFacebookVideo(
      extracted.videoId,
      extracted.canonicalUrl,
      aspect,
    );

    if (!video) {
      return {
        ok: false,
        code: "INVALID_VIDEO_ID",
        detectedProvider: "facebook",
        error: "No se pudo construir un embed seguro para este video de Facebook.",
      };
    }

    return { ok: true, video };
  },

  isValidVideoId(videoId: unknown): boolean {
    return isValidFacebookVideoId(videoId);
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
        // continuar con fallback
      }
    }

    if (isValidFacebookVideoId(attrs.videoId)) {
      const id = attrs.videoId.trim();
      const canonical =
        attrs.aspectRatio === "9/16"
          ? `https://www.facebook.com/reel/${id}/`
          : `https://www.facebook.com/watch/?v=${id}`;
      return buildParsedFacebookVideo(
        id,
        canonical,
        attrs.aspectRatio === "9/16" ? "9/16" : "16/9",
      );
    }

    return null;
  },

  buildCanonicalUrl(videoId: string, originalUrl?: string): string | null {
    if (typeof originalUrl === "string" && originalUrl.trim()) {
      try {
        const parsed = new URL(originalUrl.trim());
        const extracted = extractFacebookCanonicalAndId(parsed);
        if (extracted.canonicalUrl && extracted.videoId === videoId.trim()) {
          return extracted.canonicalUrl;
        }
      } catch {
        // fallback
      }
    }
    const trimmed = typeof videoId === "string" ? videoId.trim() : "";
    if (!isValidFacebookVideoId(trimmed)) return null;
    return `https://www.facebook.com/watch/?v=${trimmed}`;
  },

  buildEmbedUrl(videoId: string, canonicalUrl?: string): string | null {
    const resolvedCanonical =
      canonicalUrl && canonicalUrl.trim()
        ? canonicalUrl.trim()
        : this.buildCanonicalUrl(videoId);
    if (!resolvedCanonical) return null;
    return buildFacebookEmbedUrl(resolvedCanonical);
  },

  getIframeSecurityProps(): EditorialVideoIframeSecurityProps {
    return FACEBOOK_IFRAME_SECURITY;
  },
};
