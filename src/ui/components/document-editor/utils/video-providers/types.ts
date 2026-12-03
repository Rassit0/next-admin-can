/**
 * Contratos de arquitectura multiplataforma para proveedores de video editorial (Fase 5.5.1).
 *
 * Cada plataforma (YouTube, TikTok, Instagram, Facebook) implementa `VideoProviderAdapter`
 * con responsabilidades aisladas de detección, validación estricta, normalización de enlace,
 * construcción segura de embebido y políticas de iframe específicas sin modificar el nodo TipTap.
 */

export const EDITORIAL_VIDEO_PROVIDERS = [
  "youtube",
  "tiktok",
  "instagram",
  "facebook",
] as const;

export type EditorialVideoProvider = (typeof EDITORIAL_VIDEO_PROVIDERS)[number];

export const EDITORIAL_VIDEO_ASPECT_RATIOS = [
  "16/9",
  "9/16",
  "4/5",
] as const;

export type EditorialVideoAspectRatio = (typeof EDITORIAL_VIDEO_ASPECT_RATIOS)[number];

export const DEFAULT_EDITORIAL_VIDEO_ASPECT_RATIO: EditorialVideoAspectRatio = "16/9";

export type EditorialVideoUrlErrorCode =
  | "EMPTY_URL"
  | "RAW_HTML_REJECTED"
  | "UNSAFE_PROTOCOL"
  | "INVALID_URL"
  | "SHORT_URL_REQUIRES_CANONICAL"
  | "UNSUPPORTED_CONTENT_TYPE"
  | "UNSUPPORTED_PROVIDER"
  | "INVALID_VIDEO_ID";

export interface EditorialVideoIframeSecurityProps {
  sandbox?: string;
  allow: string;
  allowFullScreen: boolean;
  referrerPolicy: "strict-origin-when-cross-origin";
  loading: "lazy";
}

export interface ParsedEditorialVideo {
  provider: EditorialVideoProvider;
  providerLabel: string;
  videoId: string;
  canonicalUrl: string;
  embedUrl: string;
  thumbnailUrl: string | null;
  aspectRatio: EditorialVideoAspectRatio;
  isVertical: boolean;
  iframeSecurityProps: EditorialVideoIframeSecurityProps;
  privacyHint?: string;
}

export type EditorialVideoParseResult =
  | {
      ok: true;
      video: ParsedEditorialVideo;
    }
  | {
      ok: false;
      error: string;
      code: EditorialVideoUrlErrorCode;
      detectedProvider?: EditorialVideoProvider;
    };

export interface VideoProviderAdapter {
  readonly id: EditorialVideoProvider;
  readonly label: string;
  readonly supportedFormatsHint: string;
  readonly defaultAspectRatio: EditorialVideoAspectRatio;
  readonly privacyHint?: string;

  /**
   * Indica si el hostname normalizado pertenece a este proveedor (incluyendo subdominios o
   * dominios acortadores conocidos que deban producir un mensaje guiado).
   */
  matchesHost(hostname: string): boolean;

  /**
   * Valida estrictamente una URL ya parseada con protocolo http/https y sin credenciales.
   */
  parseUrl(
    parsedUrl: URL,
    requestedAspectRatio?: EditorialVideoAspectRatio,
  ): EditorialVideoParseResult;

  /**
   * Valida que un identificador cumpla el patrón estricto del proveedor.
   */
  isValidVideoId(videoId: unknown): boolean;

  /**
   * Reconstruye un video válido a partir de atributos persistidos (`provider`, `videoId`, `url`, `aspectRatio`).
   */
  resolveFromAttrs(attrs: {
    videoId?: unknown;
    url?: unknown;
    aspectRatio?: unknown;
  }): ParsedEditorialVideo | null;

  /**
   * Construye la URL de embebido segura exclusivamente a partir de parámetros validados.
   */
  buildEmbedUrl(videoId: string, canonicalUrl?: string): string | null;

  /**
   * Construye la URL canónica pública exclusivamente a partir de parámetros validados.
   */
  buildCanonicalUrl(videoId: string, originalUrl?: string): string | null;

  /**
   * Propiedades de seguridad compatibles con este reproductor oficial.
   */
  getIframeSecurityProps(): EditorialVideoIframeSecurityProps;
}
