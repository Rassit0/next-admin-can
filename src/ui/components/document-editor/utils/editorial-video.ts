/**
 * Utilidades editoriales y de seguridad para videos embebidos en DocumentEditor (Fase 5.5).
 *
 * Principios de seguridad:
 * - Solo se aceptan proveedores en lista blanca estricta (actualmente YouTube).
 * - Se rechaza cualquier protocolo peligroso (javascript:, data:, vbscript:, file:, etc.)
 *   así como etiquetas HTML o <iframe> pegadas manualmente.
 * - La URL del iframe (embedUrl) se construye EXCLUSIVAMENTE a partir del par
 *   (provider, videoId) previamente validado. Nunca se interpola una URL cruda de usuario.
 * - El HTML serializado para persistencia usa únicamente etiquetas y atributos compatibles
 *   con el validador del backend (<div>, <a>, <p>, class, href, target, rel), evitando
 *   <iframe> en HTML persistido y degradando de forma segura a un enlace accesible.
 */

export const EDITORIAL_VIDEO_PROVIDERS = ["youtube"] as const;
export type EditorialVideoProvider = (typeof EDITORIAL_VIDEO_PROVIDERS)[number];

export const EDITORIAL_VIDEO_ASPECT_RATIOS = ["16/9"] as const;
export type EditorialVideoAspectRatio = (typeof EDITORIAL_VIDEO_ASPECT_RATIOS)[number];

export const DEFAULT_EDITORIAL_VIDEO_ASPECT_RATIO: EditorialVideoAspectRatio = "16/9";

/**
 * Expresión regular oficial de identificadores de video de YouTube (11 caracteres base64url).
 */
const YOUTUBE_VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

/**
 * Lista blanca estricta de hosts de YouTube permitidos.
 */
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

/**
 * Protocolos explícitamente peligrosos que siempre deben rechazarse.
 */
const DANGEROUS_PROTOCOL_PREFIX_REGEX =
  /^\s*(?:javascript|data|vbscript|file|blob|about)\s*:/i;

/**
 * Detecta intentos de pegar HTML/iframe/script en lugar de una URL.
 */
const RAW_HTML_FRAGMENT_REGEX = /<\s*(?:iframe|script|object|embed|svg|img|video|audio|div|a)\b|[<>]/i;

export interface ParsedEditorialVideo {
  provider: EditorialVideoProvider;
  videoId: string;
  canonicalUrl: string;
  embedUrl: string;
  thumbnailUrl: string;
  aspectRatio: EditorialVideoAspectRatio;
}

export type EditorialVideoParseResult =
  | {
      ok: true;
      video: ParsedEditorialVideo;
    }
  | {
      ok: false;
      error: string;
      code:
        | "EMPTY_URL"
        | "RAW_HTML_REJECTED"
        | "UNSAFE_PROTOCOL"
        | "INVALID_URL"
        | "UNSUPPORTED_PROVIDER"
        | "INVALID_VIDEO_ID";
    };

/**
 * Verifica si un proveedor pertenece a la lista blanca de proveedores soportados.
 */
export function isSupportedVideoProvider(
  provider: unknown,
): provider is EditorialVideoProvider {
  return (
    typeof provider === "string" &&
    (EDITORIAL_VIDEO_PROVIDERS as readonly string[]).includes(provider)
  );
}

/**
 * Verifica si una cadena es un identificador válido de video de YouTube.
 */
export function isValidYouTubeVideoId(videoId: unknown): videoId is string {
  return typeof videoId === "string" && YOUTUBE_VIDEO_ID_REGEX.test(videoId.trim());
}

/**
 * Normaliza la relación de aspecto soportada por el bloque editorial de video.
 */
export function normalizeEditorialVideoAspectRatio(
  aspectRatio: unknown,
): EditorialVideoAspectRatio {
  if (
    typeof aspectRatio === "string" &&
    (EDITORIAL_VIDEO_ASPECT_RATIOS as readonly string[]).includes(aspectRatio)
  ) {
    return aspectRatio as EditorialVideoAspectRatio;
  }
  return DEFAULT_EDITORIAL_VIDEO_ASPECT_RATIO;
}

/**
 * Construye la URL canónica pública del video EXCLUSIVAMENTE desde (provider, videoId) validados.
 */
export function buildEditorialVideoCanonicalUrl(
  provider: EditorialVideoProvider,
  videoId: string,
): string | null {
  if (!isSupportedVideoProvider(provider)) return null;
  const trimmedId = typeof videoId === "string" ? videoId.trim() : "";
  if (provider === "youtube") {
    if (!isValidYouTubeVideoId(trimmedId)) return null;
    return `https://www.youtube.com/watch?v=${trimmedId}`;
  }
  return null;
}

/**
 * Construye la URL segura de embebido (youtube-nocookie) EXCLUSIVAMENTE desde (provider, videoId) validados.
 */
export function buildEditorialVideoEmbedUrl(
  provider: EditorialVideoProvider,
  videoId: string,
): string | null {
  if (!isSupportedVideoProvider(provider)) return null;
  const trimmedId = typeof videoId === "string" ? videoId.trim() : "";
  if (provider === "youtube") {
    if (!isValidYouTubeVideoId(trimmedId)) return null;
    return `https://www.youtube-nocookie.com/embed/${trimmedId}?rel=0`;
  }
  return null;
}

/**
 * Construye la URL de miniatura del video desde (provider, videoId) validados.
 */
export function buildEditorialVideoThumbnailUrl(
  provider: EditorialVideoProvider,
  videoId: string,
): string | null {
  if (!isSupportedVideoProvider(provider)) return null;
  const trimmedId = typeof videoId === "string" ? videoId.trim() : "";
  if (provider === "youtube") {
    if (!isValidYouTubeVideoId(trimmedId)) return null;
    return `https://i.ytimg.com/vi/${trimmedId}/hqdefault.jpg`;
  }
  return null;
}

/**
 * Extrae el ID de video de YouTube desde una instancia URL ya validada en protocolo y host.
 */
function extractYouTubeVideoIdFromUrl(parsed: URL): string | null {
  const host = parsed.hostname.toLowerCase();
  const segments = parsed.pathname
    .split("/")
    .map((s) => s.trim())
    .filter(Boolean);

  // 1. Formato corto: https://youtu.be/{id}
  if (host === "youtu.be" || host === "www.youtu.be") {
    const candidate = segments[0];
    return isValidYouTubeVideoId(candidate) ? candidate : null;
  }

  // 2. Formato watch: https://www.youtube.com/watch?v={id}
  if (segments[0] === "watch" || parsed.searchParams.has("v")) {
    const vParam = parsed.searchParams.get("v")?.trim();
    if (vParam && isValidYouTubeVideoId(vParam)) {
      return vParam;
    }
    if (segments[0] === "watch") {
      return null;
    }
  }

  // 3. Formatos de ruta: /embed/{id}, /shorts/{id}, /live/{id}, /v/{id}
  const routePrefix = segments[0]?.toLowerCase();
  if (
    routePrefix === "embed" ||
    routePrefix === "shorts" ||
    routePrefix === "live" ||
    routePrefix === "v"
  ) {
    const candidate = segments[1];
    return isValidYouTubeVideoId(candidate) ? candidate : null;
  }

  return null;
}

/**
 * Valida y parsea una URL editorial de video con controles estrictos de seguridad.
 */
export function parseEditorialVideoUrl(
  rawInput: unknown,
  aspectRatio?: unknown,
): EditorialVideoParseResult {
  if (typeof rawInput !== "string" || rawInput.trim().length === 0) {
    return {
      ok: false,
      code: "EMPTY_URL",
      error: "Ingresa una URL de video de YouTube.",
    };
  }

  const trimmed = rawInput.trim();

  // Rechazar caracteres de control
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) {
    return {
      ok: false,
      code: "INVALID_URL",
      error: "La URL contiene caracteres no permitidos.",
    };
  }

  // Rechazar pegado de HTML / <iframe> / <script>
  if (RAW_HTML_FRAGMENT_REGEX.test(trimmed)) {
    return {
      ok: false,
      code: "RAW_HTML_REJECTED",
      error: "Pega únicamente el enlace del video, no código HTML ni etiquetas iframe.",
    };
  }

  // Rechazar protocolos peligrosos antes de intentar parsear
  if (DANGEROUS_PROTOCOL_PREFIX_REGEX.test(trimmed)) {
    return {
      ok: false,
      code: "UNSAFE_PROTOCOL",
      error: "Protocolo de URL no permitido. Usa un enlace https:// válido de YouTube.",
    };
  }

  // Normalizar si el usuario omitió el esquema en un dominio de YouTube claro (ej: youtu.be/ID o www.youtube.com/watch?v=ID)
  let urlCandidate = trimmed;
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(urlCandidate)) {
    if (/^(?:www\.|m\.|music\.)?(?:youtube\.com|youtube-nocookie\.com|youtu\.be)\//i.test(urlCandidate)) {
      urlCandidate = `https://${urlCandidate}`;
    } else {
      return {
        ok: false,
        code: "INVALID_URL",
        error: "La URL ingresada no tiene un formato válido. Ejemplo: https://www.youtube.com/watch?v=...",
      };
    }
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(urlCandidate);
  } catch {
    return {
      ok: false,
      code: "INVALID_URL",
      error: "La URL ingresada no tiene un formato válido.",
    };
  }

  // Validar protocolo estrictamente http o https
  if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
    return {
      ok: false,
      code: "UNSAFE_PROTOCOL",
      error: "Protocolo de URL no permitido. Usa un enlace https:// válido de YouTube.",
    };
  }

  // Rechazar credenciales embebidas en URL (user:pass@host)
  if (parsedUrl.username || parsedUrl.password) {
    return {
      ok: false,
      code: "INVALID_URL",
      error: "La URL no puede incluir credenciales incrustadas.",
    };
  }

  // Validar lista blanca estricta de dominios
  const host = parsedUrl.hostname.toLowerCase();
  if (!ALLOWED_YOUTUBE_HOSTS.has(host)) {
    return {
      ok: false,
      code: "UNSUPPORTED_PROVIDER",
      error: "Proveedor no compatible. Actualmente solo se admiten videos de YouTube.",
    };
  }

  const videoId = extractYouTubeVideoIdFromUrl(parsedUrl);
  if (!videoId) {
    return {
      ok: false,
      code: "INVALID_VIDEO_ID",
      error: "No se pudo identificar un ID de video válido en este enlace de YouTube.",
    };
  }

  const canonicalUrl = buildEditorialVideoCanonicalUrl("youtube", videoId);
  const embedUrl = buildEditorialVideoEmbedUrl("youtube", videoId);
  const thumbnailUrl = buildEditorialVideoThumbnailUrl("youtube", videoId);

  if (!canonicalUrl || !embedUrl || !thumbnailUrl) {
    return {
      ok: false,
      code: "INVALID_VIDEO_ID",
      error: "No se pudo construir un enlace seguro para este video.",
    };
  }

  return {
    ok: true,
    video: {
      provider: "youtube",
      videoId,
      canonicalUrl,
      embedUrl,
      thumbnailUrl,
      aspectRatio: normalizeEditorialVideoAspectRatio(aspectRatio),
    },
  };
}

/**
 * Resuelve y valida un video a partir de atributos parciales (provider + videoId o url).
 */
export function resolveEditorialVideoFromAttrs(attrs: {
  provider?: unknown;
  videoId?: unknown;
  url?: unknown;
  aspectRatio?: unknown;
}): ParsedEditorialVideo | null {
  const aspectRatio = normalizeEditorialVideoAspectRatio(attrs.aspectRatio);

  if (
    isSupportedVideoProvider(attrs.provider) &&
    isValidYouTubeVideoId(attrs.videoId)
  ) {
    const videoId = attrs.videoId.trim();
    const canonicalUrl = buildEditorialVideoCanonicalUrl(attrs.provider, videoId);
    const embedUrl = buildEditorialVideoEmbedUrl(attrs.provider, videoId);
    const thumbnailUrl = buildEditorialVideoThumbnailUrl(attrs.provider, videoId);
    if (canonicalUrl && embedUrl && thumbnailUrl) {
      return {
        provider: attrs.provider,
        videoId,
        canonicalUrl,
        embedUrl,
        thumbnailUrl,
        aspectRatio,
      };
    }
  }

  if (typeof attrs.url === "string" && attrs.url.trim().length > 0) {
    const parsed = parseEditorialVideoUrl(attrs.url, aspectRatio);
    if (parsed.ok) {
      return parsed.video;
    }
  }

  return null;
}

/**
 * Escapa texto para serialización segura en HTML.
 */
function escapeVideoHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Normaliza y limpia un pie de video opcional.
 */
export function sanitizeEditorialVideoCaption(caption: unknown): string | null {
  if (typeof caption !== "string") return null;
  const cleaned = caption.replace(/\s+/g, " ").trim();
  if (!cleaned) return null;
  return cleaned.slice(0, 300);
}

/**
 * Serializa un nodo editorial de video a HTML 100% compatible con el sanitizador
 * del backend (`nest-gestion360/src/news/utils/structured-content.validator.ts`).
 *
 * Etiquetas usadas: <div>, <a>, <p>.
 * Atributos usados: class, href, target, rel.
 * Nunca emite <iframe> en el HTML persistido.
 */
export function serializeEditorialVideoToHtml(attrs: {
  provider?: unknown;
  videoId?: unknown;
  url?: unknown;
  caption?: unknown;
  aspectRatio?: unknown;
}): string {
  const resolved = resolveEditorialVideoFromAttrs(attrs);
  if (!resolved) return "";

  const aspectClass =
    resolved.aspectRatio === "16/9"
      ? "editorial-video--aspect-16-9"
      : "editorial-video--aspect-16-9";
  const caption = sanitizeEditorialVideoCaption(attrs.caption);
  const captionHtml = caption
    ? `<p class="editorial-video__caption">${escapeVideoHtml(caption)}</p>`
    : "";

  return (
    `<div class="editorial-video editorial-video--${resolved.provider} ${aspectClass}">` +
    `<a class="editorial-video__link" href="${escapeVideoHtml(resolved.canonicalUrl)}" target="_blank" rel="noopener noreferrer">Ver video en YouTube</a>` +
    `${captionHtml}` +
    `</div>`
  );
}

/**
 * Atributos de seguridad obligatorios para cualquier <iframe> de video embebido en React.
 */
export const EDITORIAL_VIDEO_IFRAME_SECURITY_PROPS = {
  sandbox: "allow-scripts allow-same-origin allow-presentation allow-popups",
  allow:
    "accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share",
  allowFullScreen: true,
  referrerPolicy: "strict-origin-when-cross-origin" as const,
  loading: "lazy" as const,
};

/**
 * Etiqueta legible del proveedor de video para UI y accesibilidad.
 */
export function getEditorialVideoProviderLabel(
  provider: EditorialVideoProvider,
): string {
  switch (provider) {
    case "youtube":
    default:
      return "YouTube";
  }
}
