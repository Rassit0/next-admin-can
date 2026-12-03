import {
  DEFAULT_EDITORIAL_VIDEO_ASPECT_RATIO,
  EDITORIAL_VIDEO_ASPECT_RATIOS,
  EDITORIAL_VIDEO_PROVIDERS,
  type EditorialVideoAspectRatio,
  type EditorialVideoParseResult,
  type EditorialVideoProvider,
  type ParsedEditorialVideo,
  type VideoProviderAdapter,
} from "./types";
import { youtubeVideoAdapter } from "./youtube-adapter";
import { tiktokVideoAdapter } from "./tiktok-adapter";
import { instagramVideoAdapter } from "./instagram-adapter";
import { facebookVideoAdapter } from "./facebook-adapter";

/**
 * Protocolos explícitamente peligrosos que siempre deben rechazarse.
 */
const DANGEROUS_PROTOCOL_PREFIX_REGEX =
  /^\s*(?:javascript|data|vbscript|file|blob|about)\s*:/i;

/**
 * Detecta intentos de pegar HTML/iframe/script en lugar de una URL.
 */
const RAW_HTML_FRAGMENT_REGEX =
  /<\s*(?:iframe|script|object|embed|svg|img|video|audio|div|a|blockquote)\b|[<>]/i;

/**
 * Prefijos conocidos sin esquema que el usuario puede pegar directamente desde barra de direcciones.
 */
const SCHEME_LESS_ALLOWED_PREFIX_REGEX =
  /^(?:www\.|m\.|music\.|web\.)?(?:youtube\.com|youtube-nocookie\.com|youtu\.be|tiktok\.com|vm\.tiktok\.com|vt\.tiktok\.com|instagram\.com|facebook\.com|fb\.watch)\//i;

/**
 * Registro extensible de adaptadores de proveedores de video editorial.
 * Para añadir una nueva plataforma en el futuro basta registrar un nuevo `VideoProviderAdapter` aquí.
 */
export const VIDEO_PROVIDER_ADAPTERS: Readonly<
  Record<EditorialVideoProvider, VideoProviderAdapter>
> = {
  youtube: youtubeVideoAdapter,
  tiktok: tiktokVideoAdapter,
  instagram: instagramVideoAdapter,
  facebook: facebookVideoAdapter,
};

export function isSupportedVideoProvider(
  provider: unknown,
): provider is EditorialVideoProvider {
  return (
    typeof provider === "string" &&
    (EDITORIAL_VIDEO_PROVIDERS as readonly string[]).includes(provider)
  );
}

export function getVideoProviderAdapter(
  provider: unknown,
): VideoProviderAdapter | null {
  if (!isSupportedVideoProvider(provider)) return null;
  return VIDEO_PROVIDER_ADAPTERS[provider];
}

export function normalizeEditorialVideoAspectRatio(
  aspectRatio: unknown,
  fallback: EditorialVideoAspectRatio = DEFAULT_EDITORIAL_VIDEO_ASPECT_RATIO,
): EditorialVideoAspectRatio {
  if (
    typeof aspectRatio === "string" &&
    (EDITORIAL_VIDEO_ASPECT_RATIOS as readonly string[]).includes(aspectRatio)
  ) {
    return aspectRatio as EditorialVideoAspectRatio;
  }
  return fallback;
}

/**
 * Pre-normaliza y valida la estructura sintáctica/seguridad común de cualquier URL de entrada
 * antes de delegar en el adaptador de proveedor correspondiente.
 */
function parseAndValidateRawUrl(rawInput: unknown):
  | { ok: true; parsedUrl: URL }
  | {
      ok: false;
      code:
        | "EMPTY_URL"
        | "RAW_HTML_REJECTED"
        | "UNSAFE_PROTOCOL"
        | "INVALID_URL";
      error: string;
    } {
  if (typeof rawInput !== "string" || rawInput.trim().length === 0) {
    return {
      ok: false,
      code: "EMPTY_URL",
      error: "Ingresa el enlace de un video de YouTube, TikTok, Instagram o Facebook.",
    };
  }

  const trimmed = rawInput.trim();

  if (trimmed.includes("\\")) {
    return {
      ok: false,
      code: "INVALID_URL",
      error: "La URL ingresada contiene caracteres inválidos.",
    };
  }

  if (/[\u0000-\u001F\u007F-\u009F\u00AD\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/.test(trimmed)) {
    return {
      ok: false,
      code: "INVALID_URL",
      error: "La URL contiene caracteres de control no permitidos.",
    };
  }

  if (RAW_HTML_FRAGMENT_REGEX.test(trimmed)) {
    return {
      ok: false,
      code: "RAW_HTML_REJECTED",
      error:
        "Pega únicamente el enlace del video, no código HTML ni etiquetas <iframe> o <script>.",
    };
  }

  if (DANGEROUS_PROTOCOL_PREFIX_REGEX.test(trimmed)) {
    return {
      ok: false,
      code: "UNSAFE_PROTOCOL",
      error:
        "Protocolo de URL no permitido. Usa un enlace https:// válido de YouTube, TikTok, Instagram o Facebook.",
    };
  }

  let urlCandidate = trimmed;
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(urlCandidate)) {
    if (SCHEME_LESS_ALLOWED_PREFIX_REGEX.test(urlCandidate)) {
      urlCandidate = `https://${urlCandidate}`;
    } else {
      return {
        ok: false,
        code: "INVALID_URL",
        error:
          "La URL ingresada no tiene un formato válido. Ejemplo: https://www.youtube.com/watch?v=... o https://www.tiktok.com/@usuario/video/...",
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

  if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
    return {
      ok: false,
      code: "UNSAFE_PROTOCOL",
      error:
        "Protocolo de URL no permitido. Usa un enlace https:// válido de una plataforma admitida.",
    };
  }

  if (parsedUrl.username || parsedUrl.password) {
    return {
      ok: false,
      code: "INVALID_URL",
      error: "La URL no puede incluir credenciales incrustadas.",
    };
  }

  if (parsedUrl.port !== "") {
    return {
      ok: false,
      code: "INVALID_URL",
      error: "No se permiten puertos explícitos en el enlace del video.",
    };
  }

  return { ok: true, parsedUrl };
}

/**
 * Detecta automáticamente el adaptador correspondiente a una URL sin obligar al usuario a elegirlo.
 */
export function detectVideoProviderFromUrl(
  rawInput: unknown,
): VideoProviderAdapter | null {
  const precheck = parseAndValidateRawUrl(rawInput);
  if (!precheck.ok) return null;

  const host = precheck.parsedUrl.hostname.toLowerCase();
  for (const provider of EDITORIAL_VIDEO_PROVIDERS) {
    const adapter = VIDEO_PROVIDER_ADAPTERS[provider];
    if (adapter.matchesHost(host)) {
      return adapter;
    }
  }
  return null;
}

/**
 * Valida, detecta el proveedor y normaliza cualquier URL de video multiplataforma.
 */
export function parseEditorialVideoUrl(
  rawInput: unknown,
  aspectRatio?: EditorialVideoAspectRatio,
): EditorialVideoParseResult {
  const precheck = parseAndValidateRawUrl(rawInput);
  if (!precheck.ok) {
    return precheck;
  }

  const host = precheck.parsedUrl.hostname.toLowerCase();
  for (const provider of EDITORIAL_VIDEO_PROVIDERS) {
    const adapter = VIDEO_PROVIDER_ADAPTERS[provider];
    if (adapter.matchesHost(host)) {
      return adapter.parseUrl(precheck.parsedUrl, aspectRatio);
    }
  }

  return {
    ok: false,
    code: "UNSUPPORTED_PROVIDER",
    error:
      "Plataforma no compatible. Actualmente se admiten enlaces de YouTube, TikTok, Instagram y Facebook.",
  };
}

/**
 * Resuelve y revalida un video completo desde atributos persistidos o de estado TipTap.
 */
export function resolveEditorialVideoFromAttrs(attrs: {
  provider?: unknown;
  videoId?: unknown;
  url?: unknown;
  aspectRatio?: unknown;
}): ParsedEditorialVideo | null {
  const aspectHint =
    typeof attrs.aspectRatio === "string" &&
    (EDITORIAL_VIDEO_ASPECT_RATIOS as readonly string[]).includes(attrs.aspectRatio)
      ? (attrs.aspectRatio as EditorialVideoAspectRatio)
      : undefined;

  // 1. Si hay un provider reconocido, validar con su adaptador específico
  const adapter = getVideoProviderAdapter(attrs.provider);
  if (adapter) {
    const resolved = adapter.resolveFromAttrs({
      videoId: attrs.videoId,
      url: attrs.url,
      aspectRatio: aspectHint,
    });
    if (resolved) return resolved;
  }

  // 2. Autodetección desde URL persistida (ej. HTML guardado o nodo sin provider explícito)
  if (typeof attrs.url === "string" && attrs.url.trim().length > 0) {
    const parsed = parseEditorialVideoUrl(attrs.url, aspectHint);
    if (parsed.ok) {
      return parsed.video;
    }
  }

  return null;
}
