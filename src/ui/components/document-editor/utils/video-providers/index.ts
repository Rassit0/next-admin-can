export * from "./types";
export {
  youtubeVideoAdapter,
  isValidYouTubeVideoId,
  buildYouTubeCanonicalUrl,
  buildYouTubeEmbedUrl,
  buildYouTubeThumbnailUrl,
} from "./youtube-adapter";
export {
  tiktokVideoAdapter,
  isValidTikTokVideoId,
  buildTikTokCanonicalUrl,
  buildTikTokEmbedUrl,
} from "./tiktok-adapter";
export {
  instagramVideoAdapter,
  isValidInstagramShortcode,
  buildInstagramCanonicalUrl,
  buildInstagramEmbedUrl,
  type InstagramMediaKind,
} from "./instagram-adapter";
export {
  facebookVideoAdapter,
  isValidFacebookVideoId,
  buildFacebookEmbedUrl,
} from "./facebook-adapter";
export {
  VIDEO_PROVIDER_ADAPTERS,
  isSupportedVideoProvider,
  getVideoProviderAdapter,
  normalizeEditorialVideoAspectRatio,
  detectVideoProviderFromUrl,
  parseEditorialVideoUrl,
  resolveEditorialVideoFromAttrs,
} from "./registry";
