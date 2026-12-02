"use client";

import React, { useState, useSyncExternalStore, useMemo } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  Calendar,
  Clock,
  User,
  Tag,
  Share2,
  MessageCircle,
  Copy,
  Check,
  Maximize2,
  ArrowRight,
} from "lucide-react";
import { PublicNews, PublicNewsDetail } from "@/modules/portal/news/actions/news.action";
import { Render, type Config } from "@puckeditor/core";
import { serverConfig } from "@/modules/cms/news/components/puck/config.server";
import { sanitizeDocumentHtml } from "@/ui/components/document-editor/utils/document-sanitizer";
import { normalizeDocumentSource } from "@/ui/components/document-editor/normalizers/document-normalizer";
import { DocumentRenderer } from "@/ui/components/document-editor/renderer";
import { ImageLightbox, useImageLightbox } from "@/ui/components/image-lightbox";

// ==========================================
// HELPERS
// ==========================================

interface PuckBlockData {
  type?: string;
  props?: {
    text?: string;
    quote?: string;
    caption?: string;
  };
}

/**
 * Calculates estimated reading time in minutes based on real content words.
 * Speed standard: 200 words per minute.
 * Minimum: 1 minute.
 */
export function calculateReadingTime(article: {
  content?: string | null;
  excerpt?: string | null;
  structuredContent?: { content?: PuckBlockData[] } | null;
}): { minutes: number; text: string; words: number } {
  let combinedText = "";

  if (article.excerpt) {
    combinedText += " " + article.excerpt;
  }

  const structuredBlocks = article.structuredContent?.content;
  if (Array.isArray(structuredBlocks) && structuredBlocks.length > 0) {
    for (const block of structuredBlocks) {
      if (block?.props) {
        if (typeof block.props.text === "string") {
          // Strip HTML tags if rich text contains markup
          combinedText += " " + block.props.text.replace(/<[^>]+>/g, " ");
        }
        if (typeof block.props.quote === "string") {
          combinedText += " " + block.props.quote;
        }
        if (typeof block.props.caption === "string") {
          combinedText += " " + block.props.caption;
        }
      }
    }
  } else if (article.content) {
    // Fallback to legacy HTML content stripped of tags
    combinedText += " " + article.content.replace(/<[^>]+>/g, " ");
  }

  const words = combinedText.trim().split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const minutes = Math.max(1, Math.ceil(wordCount / 200));

  return {
    minutes,
    text: `${minutes} min de lectura`,
    words: wordCount,
  };
}

/**
 * Formats publication date safely.
 * Handles missing dates and invalid values without NaN or technical errors.
 */
export function formatPublicationDate(
  publishedAt?: string | null,
  isPreview?: boolean
): string {
  if (!publishedAt) {
    return isPreview ? "Borrador — Pendiente de publicación" : "Fecha no disponible";
  }
  const date = new Date(publishedAt);
  if (isNaN(date.getTime())) {
    return isPreview ? "Borrador — Pendiente de publicación" : "Fecha no disponible";
  }

  try {
    return date.toLocaleDateString("es-ES", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  } catch {
    return isPreview ? "Borrador — Pendiente de publicación" : "Fecha no disponible";
  }
}

/**
 * Formats publication time safely.
 */
export function formatPublicationTime(publishedAt?: string | null): string | null {
  if (!publishedAt) return null;
  const date = new Date(publishedAt);
  if (isNaN(date.getTime())) return null;

  try {
    return date.toLocaleTimeString("es-ES", {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return null;
  }
}

// ==========================================
// BRAND ICONS (SVGs)
// ==========================================

function FacebookIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z" />
    </svg>
  );
}

function XIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

// ==========================================
// SHARE BAR COMPONENT
// ==========================================

interface ShareBarProps {
  title: string;
  slug: string;
  isPreview?: boolean;
}

const noopSubscribe = () => () => { };

export function ShareBar({ title, slug, isPreview }: ShareBarProps) {
  const [copied, setCopied] = useState(false);

  // Synchronously read browser capability without cascading render warning
  const canNativeShare = useSyncExternalStore(
    noopSubscribe,
    () => typeof navigator !== "undefined" && typeof navigator.share === "function",
    () => false
  );

  const fallbackUrl = `https://gestion360.can.bo/present/${slug}`;

  // Hydrate-safe share URL: matches SSR during hydration, then reads window.location.href on the client
  const shareUrl = useSyncExternalStore(
    noopSubscribe,
    () => (typeof window !== "undefined" ? window.location.href : fallbackUrl),
    () => fallbackUrl
  );

  const getShareUrl = () => {
    if (typeof window !== "undefined") {
      return window.location.href;
    }
    return fallbackUrl;
  };

  const handleNativeShare = async () => {
    if (!canNativeShare || isPreview) return;
    try {
      await navigator.share({
        title,
        url: getShareUrl(),
      });
    } catch {
      // Intentional catch for user cancel / abort
    }
  };

  const handleCopyLink = async () => {
    if (isPreview) return;
    const url = getShareUrl();
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = url;
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand("copy");
        document.body.removeChild(textarea);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback silent
    }
  };

  const encodedUrl = encodeURIComponent(shareUrl);
  const encodedTitle = encodeURIComponent(title);

  return (
    <div className="my-6 flex flex-wrap items-center justify-between gap-3 border-y border-border/80 py-3.5">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        <Share2 className="h-4 w-4 text-neon" />
        <span>Compartir noticia:</span>
        {isPreview && (
          <span className="text-[10px] font-normal lowercase tracking-normal text-muted-foreground/70 bg-muted/60 px-2 py-0.5 rounded-full border border-border/50">
            desactivado en vista previa
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {canNativeShare && (
          <button
            type="button"
            onClick={isPreview ? undefined : handleNativeShare}
            disabled={isPreview}
            aria-disabled={isPreview}
            className={`inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium transition-colors ${isPreview
                ? "opacity-60 cursor-not-allowed text-muted-foreground"
                : "text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neon"
              }`}
            title={
              isPreview
                ? "Herramientas de compartir desactivadas en modo vista previa"
                : "Compartir mediante el navegador"
            }
          >
            <Share2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Compartir</span>
          </button>
        )}

        <a
          href={
            isPreview
              ? undefined
              : `https://api.whatsapp.com/send?text=${encodedTitle}%20${encodedUrl}`
          }
          target={isPreview ? undefined : "_blank"}
          rel={isPreview ? undefined : "noopener noreferrer"}
          onClick={isPreview ? (e) => e.preventDefault() : undefined}
          aria-disabled={isPreview}
          className={`inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium transition-colors ${isPreview
              ? "opacity-60 cursor-not-allowed text-muted-foreground pointer-events-none"
              : "text-foreground hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            }`}
          title={
            isPreview
              ? "Herramientas de compartir desactivadas en modo vista previa"
              : "Compartir en WhatsApp"
          }
        >
          <MessageCircle className="h-3.5 w-3.5 text-emerald-500" />
          <span className="hidden sm:inline">WhatsApp</span>
        </a>

        <a
          href={
            isPreview
              ? undefined
              : `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`
          }
          target={isPreview ? undefined : "_blank"}
          rel={isPreview ? undefined : "noopener noreferrer"}
          onClick={isPreview ? (e) => e.preventDefault() : undefined}
          aria-disabled={isPreview}
          className={`inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium transition-colors ${isPreview
              ? "opacity-60 cursor-not-allowed text-muted-foreground pointer-events-none"
              : "text-foreground hover:bg-blue-50 hover:text-blue-700 hover:border-blue-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            } `}
          title={
            isPreview
              ? "Herramientas de compartir desactivadas en modo vista previa"
              : "Compartir en Facebook"
          }
        >
          <FacebookIcon className="h-3.5 w-3.5 text-blue-600" />
          <span className="hidden sm:inline">Facebook</span>
        </a>

        <a
          href={
            isPreview
              ? undefined
              : `https://twitter.com/intent/tweet?text=${encodedTitle}&url=${encodedUrl}`
          }
          target={isPreview ? undefined : "_blank"}
          rel={isPreview ? undefined : "noopener noreferrer"}
          onClick={isPreview ? (e) => e.preventDefault() : undefined}
          aria-disabled={isPreview}
          className={`inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium transition-colors ${
            isPreview
              ? "opacity-60 cursor-not-allowed text-muted-foreground pointer-events-none"
              : "text-foreground hover:bg-zinc-100 hover:text-zinc-900 hover:border-zinc-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-800"
          }`}
          title={
            isPreview
              ? "Herramientas de compartir desactivadas en modo vista previa"
              : "Compartir en X"
          }
        >
          <XIcon className="h-3.5 w-3.5 text-foreground" />
          <span className="hidden sm:inline">X</span>
        </a>

        <button
          type="button"
          onClick={isPreview ? undefined : handleCopyLink}
          disabled={isPreview}
          aria-disabled={isPreview}
  className = {`inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium transition-colors ${isPreview
    ? "opacity-60 cursor-not-allowed text-muted-foreground"
    : "text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neon"
            }`}
          title={
            isPreview
              ? "Herramientas de compartir desactivadas en modo vista previa"
              : "Copiar enlace"
          }
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-500" />
              <span className="text-emerald-600 font-semibold">¡Enlace copiado!</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Copiar enlace</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}

// ==========================================
// MAIN COMPONENT
// ==========================================

export interface NewsDetailProps {
  article: PublicNewsDetail;
  puckConfig?: Config | unknown;
  isPreview?: boolean;
  relatedNews?: PublicNews[];
}

export function NewsDetail({
  article,
  puckConfig,
  isPreview = false,
  relatedNews = [],
}: NewsDetailProps) {
  const lightbox = useImageLightbox();

  const isStructured =
    Boolean(article.structuredContent) && article.contentSchemaVersion === 1;

  const readingTime = calculateReadingTime(article);
  const formattedDate = formatPublicationDate(article.publishedAt, isPreview);
  const formattedTime = formatPublicationTime(article.publishedAt);

  // DocumentRenderer Unificado (Fase 4.4.2)
  const documentTree = useMemo(() => {
    return normalizeDocumentSource(article);
  }, [article]);

  const hasDocumentNodes = Boolean(documentTree && documentTree.nodes.length > 0);

  // Render legacy content (sanitizado obligatoriamente por la frontera central)
  const legacyContent = !isStructured && (
    <div
      className="editorial-content max-w-none text-foreground leading-relaxed"
      dangerouslySetInnerHTML={{ __html: sanitizeDocumentHtml(article.content || "") }}
    />
  );

  // Render structured Puck content (compatibilidad temporal)
  const structuredRenderer = isStructured && (
    <div className="puck-render-container">
      <Render
        config={((puckConfig || serverConfig) as Config) || serverConfig}
        data={article.structuredContent}
      />
    </div>
  );

  const hasBodyContent =
    hasDocumentNodes ||
    (isStructured
      ? Boolean(
          article.structuredContent?.content &&
            article.structuredContent.content.some((rawBlock: unknown) => {
              if (!rawBlock || typeof rawBlock !== "object") return false;
              const block = rawBlock as {
                type?: string;
                props?: Record<string, unknown>;
              };
              const props = (block.props || {}) as Record<string, unknown>;
              if (block.type === "RichText") {
                const text = typeof props.text === "string" ? props.text : "";
                return text.replace(/<[^>]*>/g, "").trim().length > 0;
              }
              if (block.type === "Heading") {
                const text = typeof props.text === "string" ? props.text : "";
                return text.trim().length > 0;
              }
              if (block.type === "Quote") {
                const quote = typeof props.quote === "string" ? props.quote : "";
                return quote.trim().length > 0;
              }
              if (
                block.type === "Image" ||
                block.type === "TextImage" ||
                block.type === "ImageText"
              ) {
                return Boolean(props.url || props.assetId);
              }
              if (block.type === "Gallery") {
                return Array.isArray(props.images) && props.images.length > 0;
              }
              return true;
            }),
        )
      : Boolean(
          article.content &&
            article.content.replace(/<[^>]*>/g, "").trim().length > 0,
        ));

  // Solo mostrar la barra de compartir inferior en portal público (!isPreview)
  // y si hay contenido real y sustancial (mínimo 60 palabras) para evitar duplicidad visual.
  const showBottomShareBar =
    !isPreview &&
    hasBodyContent &&
    (readingTime.words >= 60 ||
      (!isStructured && (article.content?.replace(/<[^>]*>/g, "").trim().length || 0) > 350));

  const isLocalImage =
    article.imageUrl?.startsWith("blob:") ||
    article.imageUrl?.startsWith("data:");

  return (
    <article className="mx-auto max-w-4xl px-4 py-8 sm:py-12 lg:py-16 sm:px-6 lg:px-8">
      {/* Navigation or Preview Badge */}
      {!isPreview ? (
        <Link
          href="/present"
          className="group mb-8 inline-flex items-center gap-2 text-xs sm:text-sm font-semibold uppercase tracking-wider text-neon transition-colors hover:text-neon-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neon rounded-md"
        >
          <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-1" />
          Volver a Actualidad
        </Link>
      ) : (
        <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-warning/40 bg-warning/10 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-warning">
          <span className="h-2 w-2 rounded-full bg-warning animate-pulse" />
          Vista Previa Editorial
        </div>
      )}

      {/* Editorial Header */}
      <header className="mb-8 sm:mb-10">
        {/* Kicker, Date, Reading Time, Author */}
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <span className="rounded-full bg-neon/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-neon border border-neon/30">
            {article.category || "Noticia"}
          </span>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-muted-foreground">
            <span className="flex items-center gap-1.5" title="Fecha de publicación">
              <Calendar className="h-3.5 w-3.5 text-neon" />
              <span>{formattedDate}</span>
              {formattedTime && (
                <span className="text-muted-foreground/70">• {formattedTime}</span>
              )}
            </span>

            <span className="flex items-center gap-1.5" title="Tiempo estimado de lectura">
              <Clock className="h-3.5 w-3.5 text-neon" />
              <span>{readingTime.text}</span>
            </span>

            {article.authorName && (
              <span className="flex items-center gap-1.5" title="Autor de la noticia">
                <User className="h-3.5 w-3.5 text-neon" />
                <span>{article.authorName}</span>
              </span>
            )}
          </div>
        </div>

        {/* Headline H1 */}
        <h1 className="font-heading text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-bold leading-[1.12] tracking-tight text-oxford mb-6 break-words">
          {article.title}
        </h1>

        {/* Excerpt / Lead Paragraph */}
        {article.excerpt && (
          <p className="text-lg sm:text-xl font-normal leading-relaxed text-muted-foreground/90 border-l-4 border-neon pl-4 sm:pl-5 py-1 mb-6 italic">
            {article.excerpt}
          </p>
        )}
      </header>

      {/* Hero Image */}
      {article.imageUrl && (
        <figure className="relative mb-8 sm:mb-12 w-full">
          <div className="relative w-full overflow-hidden rounded-2xl sm:rounded-3xl border border-border shadow-sm bg-muted/10 group">
            {/* Ambient blurred backdrop for non-16:9 images */}
            <div
              className="absolute inset-0 w-full h-full bg-cover bg-center blur-2xl opacity-20 scale-105 pointer-events-none"
              style={{ backgroundImage: `url(${ article.imageUrl })` }}
              aria-hidden="true"
            />

            {/* Responsive Hero Image Container */}
            <div className="relative w-full h-[260px] sm:h-[380px] md:h-[460px] lg:h-[500px] flex items-center justify-center p-2 sm:p-4">
              <Image
                src={article.imageUrl}
                alt={article.title}
                fill
                priority
                unoptimized={isLocalImage}
                sizes="(max-width: 640px) 100vw, (max-width: 1024px) 90vw, 896px"
                onClick={() =>
                  lightbox.openImage({
                    id: `cover-${article.id || article.slug || "hero"}`,
                    src: article.imageUrl!,
                    alt: article.title,
                    caption: article.title,
                  })
                }
                className="object-contain cursor-pointer transition-transform duration-300 group-hover:scale-[1.01]"
              />

              {/* Expand Lightbox Button */}
              <button
                type="button"
                onClick={() =>
                  lightbox.openImage({
                    id: `cover-${article.id || article.slug || "hero"}`,
                    src: article.imageUrl!,
                    alt: article.title,
                    caption: article.title,
                  })
                }
                className="absolute bottom-3 right-3 sm:bottom-4 sm:right-4 z-10 rounded-full bg-black/60 hover:bg-black/80 text-white p-2 backdrop-blur-sm transition-opacity opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 focus:outline-none focus:ring-2 focus:ring-neon cursor-pointer"
                title="Ver imagen completa"
                aria-label="Ver imagen completa"
              >
                <Maximize2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        </figure>
      )}

      {/* Social Share Bar Top */}
      <ShareBar title={article.title} slug={article.slug} isPreview={isPreview} />

      {/* Body Editorial Content */}
      <div className="prose-container min-h-[150px]">
        {hasDocumentNodes ? (
          <DocumentRenderer
            tree={documentTree}
            onImageClick={(src, alt, caption) =>
              lightbox.openImage({
                src,
                alt,
                caption,
              })
            }
            onGalleryImageClick={({ images, index }) =>
              lightbox.openGallery(images, index)
            }
          />
        ) : isStructured ? (
          structuredRenderer
        ) : (
          legacyContent
        )}
      </div>

      {/* Tags Section */}
      {article.tags && article.tags.length > 0 && (
        <div className="mt-12 flex flex-wrap items-center gap-2 border-t border-border/80 pt-6">
          <Tag className="h-4 w-4 text-muted-foreground" />
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mr-1">
            Etiquetas:
          </span>
          {article.tags.map((tag) => (
            <span
              key={tag}
              className="rounded-full bg-muted/60 px-3 py-1 text-xs font-medium uppercase tracking-wide text-foreground border border-border/60"
            >
              {tag}
            </span>
          ))}
        </div>
      )}

      {/* Social Share Bar Bottom (solo cuando existe cuerpo editorial sustancial para evitar duplicidad si el artículo está vacío o es mínimo) */}
      {showBottomShareBar && (
        <ShareBar title={article.title} slug={article.slug} isPreview={isPreview} />
      )}

      {/* Related News Section (Public mode only) */}
      {relatedNews && relatedNews.length > 0 && !isPreview && (
        <section className="mt-14 sm:mt-20 border-t border-border pt-10 sm:pt-14">
          <div className="mb-8 flex items-center justify-between">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-neon">
                Actualidad CAN
              </span>
              <h2 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-oxford">
                Noticias Relacionadas
              </h2>
            </div>
            <Link
              href="/present"
              className="hidden sm:inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-neon hover:text-neon-strong transition-colors"
            >
              Ver todas
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {relatedNews.slice(0, 3).map((item) => {
              const normalizedSlug = item.slug.trim().replace(/^\/+/, "");
              return (
                <Link
                  key={item.id}
                  href={`/present/${normalizedSlug}`}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-card transition-all duration-300 hover:-translate-y-1 hover:shadow-lg hover:border-neon/50"
                >
                {item.imageUrl ? (
                  <div className="relative aspect-video w-full overflow-hidden bg-muted/20">
                    <Image
                      src={item.imageUrl}
                      alt={item.title}
                      fill
                      sizes="(max-width: 768px) 100vw, 33vw"
                      className="object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                ) : (
                  <div className="relative aspect-video w-full flex items-center justify-center bg-muted/20 text-muted-foreground">
                    <span className="text-xs font-semibold uppercase tracking-wider text-neon">
                      CAN Actualidad
                    </span>
                  </div>
                )}

                <div className="flex flex-1 flex-col p-4 sm:p-5">
                  <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <span className="text-neon">{item.category || "Noticia"}</span>
                    <span>•</span>
                    <span>{formatPublicationDate(item.publishedAt, false)}</span>
                  </div>

                  <h3 className="font-heading text-base sm:text-lg font-bold leading-snug text-oxford line-clamp-2 group-hover:text-primary transition-colors mb-2">
                    {item.title}
                  </h3>

                  {item.excerpt && (
                    <p className="text-xs sm:text-sm text-muted-foreground line-clamp-2 mb-4 flex-1">
                      {item.excerpt}
                    </p>
                  )}

                  <div className="mt-auto flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-neon group-hover:translate-x-0.5 transition-transform">
                    Leer noticia
                    <ArrowRight className="h-3 w-3" />
                  </div>
                </div>
              </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* Visualizador ampliado reutilizable (portada, imágenes individuales y galerías independientes) */}
      <ImageLightbox
        {...lightbox.lightboxProps}
        ariaLabel="Imagen ampliada"
        closeAriaLabel="Cerrar vista previa"
      />
    </article>
  );
}
