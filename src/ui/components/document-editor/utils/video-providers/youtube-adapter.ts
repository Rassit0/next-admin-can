import {
  EDITORIAL_VIDEO_ASPECT_RATIOS,
  type EditorialVideoAspectRatio,
  type EditorialVideoIframeSecurityProps,
  type EditorialVideoParseResult,
  type ParsedEditorialVideo,
  type VideoProviderAdapter,
} from "./types";

const YOUTUBE_VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

const ALLOWED_YOUTUBE_HOSTS = new Set<string>([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
  "youtu.be",
  "www.youtu.be",
]);

const YOUTUBE_IFRAME_SECURITY: EditorialVideoIframeSecurityProps = {
  sandbox: "allow-scripts allow-same-origin allow-presentation allow-popups",
  allow:
    "accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share",
  allowFullScreen: true,
  referrerPolicy: "strict-origin-when-cross-origin",
  loading: "lazy",
};

function normalizeYouTubeAspectRatio(
  aspectRatio: unknown,
  fallback: EditorialVideoAspectRatio = "16/9",
): EditorialVideoAspectRatio {
  if (
    typeof aspectRatio === "string" &&
    (EDITORIAL_VIDEO_ASPECT_RATIOS as readonly string[]).includes(aspectRatio)
  ) {
    return aspectRatio as EditorialVideoAspectRatio;
  }
  return fallback;
}

export function isValidYouTubeVideoId(videoId: unknown): videoId is string {
  return typeof videoId === "string" && YOUTUBE_VIDEO_ID_REGEX.test(videoId.trim());
}

export function buildYouTubeCanonicalUrl(videoId: string): string | null {
  const trimmed = typeof videoId === "string" ? videoId.trim() : "";
  if (!isValidYouTubeVideoId(trimmed)) return null;
  return `https://www.youtube.com/watch?v=${trimmed}`;
}

export function buildYouTubeEmbedUrl(videoId: string): string | null {
  const trimmed = typeof videoId === "string" ? videoId.trim() : "";
  if (!isValidYouTubeVideoId(trimmed)) return null;
  return `https://www.youtube-nocookie.com/embed/${trimmed}?rel=0`;
}

export function buildYouTubeThumbnailUrl(videoId: string): string | null {
  const trimmed = typeof videoId === "string" ? videoId.trim() : "";
  if (!isValidYouTubeVideoId(trimmed)) return null;
  return `https://i.ytimg.com/vi/${trimmed}/hqdefault.jpg`;
}

function extractYouTubeIdAndIsShort(
  parsed: URL,
): { videoId: string | null; isShort: boolean } {
  const host = parsed.hostname.toLowerCase();
  const segments = parsed.pathname
    .split("/")
    .map((s) => s.trim())
    .filter(Boolean);

  if (host === "youtu.be" || host === "www.youtu.be") {
    const candidate = segments[0];
    return {
      videoId: isValidYouTubeVideoId(candidate) ? candidate : null,
      isShort: false,
    };
  }

  const normalizedFirstSeg = segments[0]?.toLowerCase();
  if (normalizedFirstSeg === "watch" || parsed.searchParams.has("v")) {
    const distinctVValues = Array.from(
      new Set(
        parsed.searchParams
          .getAll("v")
          .map((value) => value.trim())
          .filter(Boolean),
      ),
    );
    if (distinctVValues.length > 1) {
      return { videoId: null, isShort: false };
    }
    const vParam = distinctVValues[0];
    if (vParam && isValidYouTubeVideoId(vParam)) {
      return { videoId: vParam, isShort: false };
    }
    if (normalizedFirstSeg === "watch") {
      return { videoId: null, isShort: false };
    }
  }

  const routePrefix = segments[0]?.toLowerCase();
  if (
    routePrefix === "embed" ||
    routePrefix === "shorts" ||
    routePrefix === "live" ||
    routePrefix === "v"
  ) {
    const candidate = segments[1];
    return {
      videoId: isValidYouTubeVideoId(candidate) ? candidate : null,
      isShort: routePrefix === "shorts",
    };
  }

  return { videoId: null, isShort: false };
}

function buildParsedYouTubeVideo(
  videoId: string,
  aspectRatio: EditorialVideoAspectRatio,
): ParsedEditorialVideo | null {
  const canonicalUrl = buildYouTubeCanonicalUrl(videoId);
  const embedUrl = buildYouTubeEmbedUrl(videoId);
  const thumbnailUrl = buildYouTubeThumbnailUrl(videoId);
  if (!canonicalUrl || !embedUrl || !thumbnailUrl) return null;

  return {
    provider: "youtube",
    providerLabel: "YouTube",
    videoId,
    canonicalUrl,
    embedUrl,
    thumbnailUrl,
    aspectRatio,
    isVertical: aspectRatio === "9/16" || aspectRatio === "4/5",
    iframeSecurityProps: YOUTUBE_IFRAME_SECURITY,
  };
}

export const youtubeVideoAdapter: VideoProviderAdapter = {
  id: "youtube",
  label: "YouTube",
  supportedFormatsHint: "youtube.com/watch, youtu.be, shorts o live",
  defaultAspectRatio: "16/9",

  matchesHost(hostname: string): boolean {
    return ALLOWED_YOUTUBE_HOSTS.has(hostname.toLowerCase());
  },

  parseUrl(
    parsedUrl: URL,
    requestedAspectRatio?: EditorialVideoAspectRatio,
  ): EditorialVideoParseResult {
    const { videoId } = extractYouTubeIdAndIsShort(parsedUrl);
    if (!videoId) {
      return {
        ok: false,
        code: "INVALID_VIDEO_ID",
        detectedProvider: "youtube",
        error: "No se pudo identificar un ID de video válido en este enlace de YouTube.",
      };
    }

    const aspect = normalizeYouTubeAspectRatio(requestedAspectRatio, "16/9");
    const video = buildParsedYouTubeVideo(videoId, aspect);
    if (!video) {
      return {
        ok: false,
        code: "INVALID_VIDEO_ID",
        detectedProvider: "youtube",
        error: "No se pudo construir un enlace seguro para este video de YouTube.",
      };
    }

    return { ok: true, video };
  },

  isValidVideoId(videoId: unknown): boolean {
    return isValidYouTubeVideoId(videoId);
  },

  resolveFromAttrs(attrs): ParsedEditorialVideo | null {
    if (isValidYouTubeVideoId(attrs.videoId)) {
      const aspect = normalizeYouTubeAspectRatio(attrs.aspectRatio, "16/9");
      return buildParsedYouTubeVideo(attrs.videoId.trim(), aspect);
    }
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
        return null;
      }
    }
    return null;
  },

  buildCanonicalUrl(videoId: string): string | null {
    return buildYouTubeCanonicalUrl(videoId);
  },

  buildEmbedUrl(videoId: string): string | null {
    return buildYouTubeEmbedUrl(videoId);
  },

  getIframeSecurityProps(): EditorialVideoIframeSecurityProps {
    return YOUTUBE_IFRAME_SECURITY;
  },
};
