/**
 * Utilidades editoriales, adaptadores multiplataforma y serialización segura para
 * bloques de video en DocumentEditor (Fases 5.5 y 5.5.1).
 *
 * Principios de seguridad:
 * - Solo se aceptan proveedores registrados en lista blanca estricta (YouTube, TikTok, Instagram, Facebook).
 * - Se rechaza cualquier protocolo peligroso (javascript:, data:, vbscript:, file:, blob:)
 *   así como etiquetas HTML o <iframe> pegadas manualmente.
 * - La URL del iframe (embedUrl) se construye EXCLUSIVAMENTE a partir del adaptador validado.
 * - El HTML serializado para persistencia usa únicamente etiquetas y atributos compatibles
 *   con el validador del backend (<div>, <a>, <p>, class, href, target, rel), evitando
 *   <iframe> en HTML persistido y degradando de forma segura a un enlace accesible.
 */

import {
  DEFAULT_EDITORIAL_VIDEO_ASPECT_RATIO,
  EDITORIAL_VIDEO_ASPECT_RATIOS,
  EDITORIAL_VIDEO_PROVIDERS,
  VIDEO_PROVIDER_ADAPTERS,
  buildFacebookEmbedUrl,
  buildInstagramCanonicalUrl,
  buildInstagramEmbedUrl,
  buildTikTokCanonicalUrl,
  buildTikTokEmbedUrl,
  buildYouTubeCanonicalUrl,
  buildYouTubeEmbedUrl,
  buildYouTubeThumbnailUrl,
  detectVideoProviderFromUrl,
  facebookVideoAdapter,
  getVideoProviderAdapter,
  instagramVideoAdapter,
  isSupportedVideoProvider,
  isValidFacebookVideoId,
  isValidInstagramShortcode,
  isValidTikTokVideoId,
  isValidYouTubeVideoId,
  normalizeEditorialVideoAspectRatio,
  parseEditorialVideoUrl,
  resolveEditorialVideoFromAttrs,
  tiktokVideoAdapter,
  youtubeVideoAdapter,
  type EditorialVideoAspectRatio,
  type EditorialVideoIframeSecurityProps,
  type EditorialVideoParseResult,
  type EditorialVideoProvider,
  type EditorialVideoUrlErrorCode,
  type InstagramMediaKind,
  type ParsedEditorialVideo,
  type VideoProviderAdapter,
} from "./video-providers";

export {
  DEFAULT_EDITORIAL_VIDEO_ASPECT_RATIO,
  EDITORIAL_VIDEO_ASPECT_RATIOS,
  EDITORIAL_VIDEO_PROVIDERS,
  VIDEO_PROVIDER_ADAPTERS,
  buildFacebookEmbedUrl,
  buildInstagramCanonicalUrl,
  buildInstagramEmbedUrl,
  buildTikTokCanonicalUrl,
  buildTikTokEmbedUrl,
  buildYouTubeCanonicalUrl,
  buildYouTubeEmbedUrl,
  buildYouTubeThumbnailUrl,
  detectVideoProviderFromUrl,
  facebookVideoAdapter,
  getVideoProviderAdapter,
  instagramVideoAdapter,
  isSupportedVideoProvider,
  isValidFacebookVideoId,
  isValidInstagramShortcode,
  isValidTikTokVideoId,
  isValidYouTubeVideoId,
  normalizeEditorialVideoAspectRatio,
  parseEditorialVideoUrl,
  resolveEditorialVideoFromAttrs,
  tiktokVideoAdapter,
  youtubeVideoAdapter,
  type EditorialVideoAspectRatio,
  type EditorialVideoIframeSecurityProps,
  type EditorialVideoParseResult,
  type EditorialVideoProvider,
  type EditorialVideoUrlErrorCode,
  type InstagramMediaKind,
  type ParsedEditorialVideo,
  type VideoProviderAdapter,
};

/**
 * Propiedades de seguridad por defecto heredadas de YouTube (retrocompatibilidad Fase 5.5).
 */
export const EDITORIAL_VIDEO_IFRAME_SECURITY_PROPS: EditorialVideoIframeSecurityProps =
  youtubeVideoAdapter.getIframeSecurityProps();

export function getEditorialVideoIframeSecurityProps(
  provider: EditorialVideoProvider,
): EditorialVideoIframeSecurityProps {
  const adapter = getVideoProviderAdapter(provider);
  return adapter ? adapter.getIframeSecurityProps() : EDITORIAL_VIDEO_IFRAME_SECURITY_PROPS;
}

/**
 * Construye la URL canónica pública EXCLUSIVAMENTE a partir del adaptador y parámetros validados.
 */
export function buildEditorialVideoCanonicalUrl(
  provider: EditorialVideoProvider,
  videoId: string,
  originalUrl?: string,
): string | null {
  const adapter = getVideoProviderAdapter(provider);
  if (!adapter) return null;
  return adapter.buildCanonicalUrl(videoId, originalUrl);
}

/**
 * Construye la URL segura de embebido EXCLUSIVAMENTE a partir del adaptador y parámetros validados.
 */
export function buildEditorialVideoEmbedUrl(
  provider: EditorialVideoProvider,
  videoId: string,
  canonicalUrl?: string,
): string | null {
  const adapter = getVideoProviderAdapter(provider);
  if (!adapter) return null;
  return adapter.buildEmbedUrl(videoId, canonicalUrl);
}

/**
 * Construye la URL de miniatura cuando el proveedor dispone de miniatura pública estática sin token.
 */
export function buildEditorialVideoThumbnailUrl(
  provider: EditorialVideoProvider,
  videoId: string,
): string | null {
  if (provider === "youtube") {
    return buildYouTubeThumbnailUrl(videoId);
  }
  return null;
}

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
 * Mapea una proporción editorial a clase CSS persistible en `RichText` del backend.
 */
export function aspectRatioToVideoCssClass(aspectRatio: EditorialVideoAspectRatio): string {
  switch (aspectRatio) {
    case "9/16":
      return "editorial-video--aspect-9-16";
    case "4/5":
      return "editorial-video--aspect-4-5";
    case "16/9":
    default:
      return "editorial-video--aspect-16-9";
  }
}

/**
 * Recupera la proporción editorial desde la lista de clases persistidas cuando `data-*` fue depurado.
 */
export function extractAspectRatioFromVideoClasses(
  className?: string | null,
): EditorialVideoAspectRatio | undefined {
  if (!className) return undefined;
  if (className.includes("editorial-video--aspect-9-16")) return "9/16";
  if (className.includes("editorial-video--aspect-4-5")) return "4/5";
  if (className.includes("editorial-video--aspect-16-9")) return "16/9";
  return undefined;
}

/**
 * Etiqueta legible del proveedor de video para UI y accesibilidad.
 */
export function getEditorialVideoProviderLabel(
  provider: EditorialVideoProvider,
): string {
  const adapter = getVideoProviderAdapter(provider);
  return adapter?.label ?? "Video";
}

export interface EditorialVideoPresentationConfig {
  badgeClassName: string;
  frameWrapperClassName: string;
  aspectLabel: string;
}

/**
 * Configuración compartida de presentación visual entre Editor, Preview y Portal Público.
 */
export function getEditorialVideoPresentationConfig(
  provider: EditorialVideoProvider,
  aspectRatio: EditorialVideoAspectRatio,
): EditorialVideoPresentationConfig {
  const badgeClassName = (() => {
    switch (provider) {
      case "tiktok":
        return "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 border-zinc-700/40";
      case "instagram":
        return "bg-pink-500/10 text-pink-600 dark:text-pink-400 border-pink-500/25";
      case "facebook":
        return "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/25";
      case "youtube":
      default:
        return "bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20";
    }
  })();

  if (provider === "instagram") {
    return {
      badgeClassName,
      frameWrapperClassName:
        "relative w-full max-w-[460px] mx-auto aspect-[3/4] min-h-[540px] sm:min-h-[630px] bg-white overflow-hidden",
      aspectLabel: aspectRatio === "9/16" ? "Reel 9:16" : "4:5",
    };
  }

  if (aspectRatio === "9/16") {
    return {
      badgeClassName,
      frameWrapperClassName:
        "relative w-full max-w-[360px] mx-auto aspect-[9/16] bg-zinc-950 overflow-hidden",
      aspectLabel: "9:16",
    };
  }

  if (aspectRatio === "4/5") {
    return {
      badgeClassName,
      frameWrapperClassName:
        "relative w-full max-w-[460px] mx-auto aspect-[4/5] bg-black/95 overflow-hidden",
      aspectLabel: "4:5",
    };
  }

  return {
    badgeClassName,
    frameWrapperClassName: "relative w-full aspect-video bg-black/95 overflow-hidden",
    aspectLabel: "16:9",
  };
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

  const aspectClass = aspectRatioToVideoCssClass(resolved.aspectRatio);
  const caption = sanitizeEditorialVideoCaption(attrs.caption);
  const captionHtml = caption
    ? `<p class="editorial-video__caption">${escapeVideoHtml(caption)}</p>`
    : "";

  return (
    `<div class="editorial-video editorial-video--${resolved.provider} ${aspectClass}">` +
    `<a class="editorial-video__link" href="${escapeVideoHtml(resolved.canonicalUrl)}" target="_blank" rel="noopener noreferrer">Ver video en ${escapeVideoHtml(resolved.providerLabel)}</a>` +
    `${captionHtml}` +
    `</div>`
  );
}
