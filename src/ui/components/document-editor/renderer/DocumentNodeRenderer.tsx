/* eslint-disable @next/next/no-img-element */
import React from "react";
import type {
  NormalizedBlockNode,
  NormalizedParagraphNode,
  NormalizedHeadingNode,
  NormalizedImageNode,
  NormalizedColumnsNode,
  NormalizedGalleryNode,
  NormalizedVideoNode,
  NormalizedQuoteNode,
  NormalizedListNode,
  NormalizedDividerNode,
  NormalizedTableNode,
  NormalizedUnsupportedNode,
} from "../types/document-renderer.types";
import { DocumentInlineRenderer } from "./DocumentInlineRenderer";
import {
  getGalleryContainerClasses,
  getGalleryItemClasses,
  resolveMosaicVariant,
} from "../utils/gallery-layout";
import {
  getDocumentImageFrameAspectClass,
  getGalleryImageVisualStyles,
  normalizeDocumentImageFrameRatio,
  normalizeDocumentImageTextWrap,
} from "../utils/gallery-image-presentation";
import { sanitizeSafeImageSrc } from "../utils/document-sanitizer";
import {
  getEditorialVideoPresentationConfig,
  resolveEditorialVideoFromAttrs,
} from "../utils/editorial-video";
import { cn } from "@/lib/utils";

/** Paso canónico de sangría compartido con IndentationExtension y document-news-adapter (24px por nivel). */
const CANONICAL_INDENT_STEP_PX = 24;

const SAFE_CSS_LENGTH_REGEX = /^\d+(\.\d+)?(px|rem|em|%)$/i;

function getSafeCssLength(val: unknown): string | undefined {
  if (typeof val === "number" && Number.isFinite(val) && val > 0) {
    return `${val}px`;
  }
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (SAFE_CSS_LENGTH_REGEX.test(trimmed)) {
      return trimmed;
    }
  }
  return undefined;
}

export interface DocumentGalleryClickPayload {
  images: Array<{
    id?: string;
    src: string;
    alt?: string;
    caption?: string;
  }>;
  index: number;
}

export interface DocumentNodeRendererProps {
  node: NormalizedBlockNode;
  className?: string;
  onImageClick?: (src: string, alt?: string, caption?: string) => void;
  onGalleryImageClick?: (payload: DocumentGalleryClickPayload) => void;
}

/**
 * Renderiza semánticamente un nodo canónico de bloque sin dependencia del runtime Puck.
 */
export function DocumentNodeRenderer({
  node,
  className = "",
  onImageClick,
  onGalleryImageClick,
}: DocumentNodeRendererProps) {
  switch (node.type) {
    case "paragraph":
      return renderParagraph(node, className);
    case "heading":
      return renderHeading(node, className);
    case "image":
      return renderImage(node, className, onImageClick);
    case "columns":
      return renderColumns(node, className, onImageClick, onGalleryImageClick);
    case "gallery":
      return renderGallery(node, className, onImageClick, onGalleryImageClick);
    case "video":
      return renderVideo(node, className);
    case "quote":
      return renderQuote(node, className);
    case "list":
      return renderList(node, className);
    case "divider":
      return renderDivider(node, className);
    case "table":
      return renderTable(node, className);
    case "unsupported":
      return renderUnsupported(node, className);
    default:
      return null;
  }
}

// ============================================================================
// RENDERIZADORES FOCALIZADOS POR TIPO DE NODO
// ============================================================================

function renderParagraph(node: NormalizedParagraphNode, customClassName: string) {
  const style: React.CSSProperties = {};
  if (node.attrs?.textAlign) {
    style.textAlign = node.attrs.textAlign;
  }
  if (node.attrs?.lineHeight) {
    style.lineHeight = node.attrs.lineHeight;
  }
  if (node.attrs?.marginTop) {
    style.marginTop = node.attrs.marginTop;
  }
  if (node.attrs?.marginBottom) {
    style.marginBottom = node.attrs.marginBottom;
  }
  if (node.attrs?.indentLeft) {
    style.marginLeft = `${node.attrs.indentLeft * CANONICAL_INDENT_STEP_PX}px`;
  }
  if (node.attrs?.indentRight) {
    style.marginRight = `${node.attrs.indentRight * CANONICAL_INDENT_STEP_PX}px`;
  }
  if (node.attrs?.firstLineIndent) {
    style.textIndent = node.attrs.firstLineIndent;
  }

  return (
    <p
      key={node.id}
      id={node.id}
      style={Object.keys(style).length > 0 ? style : undefined}
      className={cn(
        "editorial-paragraph my-4 leading-relaxed text-foreground",
        customClassName,
      )}
    >
      <DocumentInlineRenderer nodes={node.content} />
    </p>
  );
}

function renderHeading(node: NormalizedHeadingNode, customClassName: string) {
  const level = node.attrs?.level || 2;
  const Tag = (`h${level}` as const) || "h2";

  let sizeClass = "text-3xl sm:text-4xl";
  switch (level) {
    case 1:
      sizeClass = "text-4xl sm:text-5xl";
      break;
    case 2:
      sizeClass = "text-3xl sm:text-4xl";
      break;
    case 3:
      sizeClass = "text-2xl sm:text-3xl";
      break;
    case 4:
      sizeClass = "text-xl sm:text-2xl";
      break;
    case 5:
      sizeClass = "text-lg sm:text-xl";
      break;
    case 6:
      sizeClass = "text-base sm:text-lg";
      break;
  }

  const style: React.CSSProperties = {};
  if (node.attrs?.textAlign) {
    style.textAlign = node.attrs.textAlign;
  }
  if (node.attrs?.lineHeight) {
    style.lineHeight = node.attrs.lineHeight;
  }
  if (node.attrs?.marginTop) {
    style.marginTop = node.attrs.marginTop;
  }
  if (node.attrs?.marginBottom) {
    style.marginBottom = node.attrs.marginBottom;
  }

  return (
    <Tag
      key={node.id}
      id={node.id}
      style={Object.keys(style).length > 0 ? style : undefined}
      className={cn(
        "font-heading font-bold text-oxford mb-4 mt-8 uppercase leading-tight tracking-tight clear-both",
        sizeClass,
        customClassName,
      )}
    >
      <DocumentInlineRenderer nodes={node.content} />
    </Tag>
  );
}

function renderImage(
  node: NormalizedImageNode,
  customClassName: string,
  onImageClick?: (src: string, alt?: string, caption?: string) => void,
) {
  const layout = node.attrs?.layout || "block-center";
  const textWrap = normalizeDocumentImageTextWrap(node.attrs?.textWrap);
  const safeSrc = sanitizeSafeImageSrc(node.attrs?.src);
  const safeWidth = getSafeCssLength(node.attrs?.width);
  const safeRadius = getSafeCssLength(node.attrs?.radius);
  const frameRatio = normalizeDocumentImageFrameRatio(node.attrs?.frameRatio);
  const frameAspectClass = getDocumentImageFrameAspectClass(frameRatio);
  const hasCustomFrameRatio = Boolean(frameAspectClass);
  const visualStyles = getGalleryImageVisualStyles({
    fit: node.attrs?.fit,
    positionX: node.attrs?.positionX,
    positionY: node.attrs?.positionY,
  });
  const isContainMode = visualStyles.presentation.fit === "contain";

  const isFloatLeft = layout === "float-left";
  const isFloatRight = layout === "float-right";
  const isFullWidth = layout === "full-width";
  const isSideAligned = isFloatLeft || isFloatRight;
  const isFloatingWrap = isSideAligned && textWrap === "wrap";
  const isSideBelow = isSideAligned && textWrap === "below";
  const resolvedRadius =
    safeRadius || (isSideAligned ? "12px" : "16px");
  const resolvedBlockWidth = isFullWidth ? "100%" : safeWidth || "100%";

  const renderInteractiveImage = (isFloating: boolean) => {
    if (!safeSrc) {
      return (
        <div
          className="flex items-center justify-center bg-muted/60 text-muted-foreground text-xs uppercase tracking-wider min-h-[140px] border border-dashed border-border"
          style={{
            width: isFloating ? "100%" : resolvedBlockWidth,
            borderRadius: resolvedRadius,
          }}
        >
          Imagen no disponible
        </div>
      );
    }

    const imgAlt = node.attrs?.alt || "";
    const imgProps = {
      src: safeSrc,
      loading: "lazy" as const,
      role: onImageClick ? ("button" as const) : undefined,
      tabIndex: onImageClick ? 0 : undefined,
      "aria-label": onImageClick
        ? `Ampliar ${imgAlt || "imagen"}`
        : undefined,
      onClick: () =>
        onImageClick?.(
          safeSrc,
          node.attrs?.alt || undefined,
          node.attrs?.caption || undefined,
        ),
      onKeyDown: onImageClick
        ? (e: React.KeyboardEvent<HTMLImageElement>) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onImageClick(
                safeSrc,
                node.attrs?.alt || undefined,
                node.attrs?.caption || undefined,
              );
            }
          }
        : undefined,
    };

    if (hasCustomFrameRatio) {
      return (
        <div
          className={cn(
            "relative block overflow-hidden shadow-sm w-full max-w-full",
            frameAspectClass,
            visualStyles.frameClassName,
          )}
          style={{
            width: "100%",
            maxWidth: "100%",
            aspectRatio: frameRatio,
            borderRadius: resolvedRadius,
          }}
        >
          <img
            {...imgProps}
            alt={imgAlt}
            className={cn(
              "absolute inset-0 w-full h-full transition-transform duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-neon",
              visualStyles.imgClassName,
              onImageClick && "cursor-pointer hover:scale-[1.01]",
            )}
            style={{
              ...visualStyles.imgStyle,
              borderRadius: resolvedRadius,
            }}
          />
        </div>
      );
    }

    return (
      <img
        {...imgProps}
        alt={imgAlt}
        className={cn(
          isFloating
            ? "w-full h-auto shadow-sm transition-transform duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-neon"
            : "w-full mx-auto h-auto shadow-sm max-w-full transition-transform duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-neon",
          visualStyles.imgClassName,
          isContainMode && "bg-muted/30",
          onImageClick && "cursor-pointer hover:scale-[1.01]",
        )}
        style={{
          ...visualStyles.imgStyle,
          maxWidth: "100%",
          borderRadius: resolvedRadius,
        }}
      />
    );
  };

  if (isFloatingWrap) {
    const floatClasses = isFloatLeft
      ? "doc-image doc-image--float-left float-none sm:float-left sm:mr-6 mb-4 my-2 max-w-full sm:max-w-[50%]"
      : "doc-image doc-image--float-right float-none sm:float-right sm:ml-6 mb-4 my-2 max-w-full sm:max-w-[50%]";

    return (
      <figure
        key={node.id}
        id={node.id}
        data-node="documentImage"
        data-layout={layout}
        data-text-wrap="wrap"
        data-asset-id={node.attrs?.assetId || undefined}
        data-radius={safeRadius || undefined}
        data-fit={visualStyles.presentation.fit}
        data-position-x={visualStyles.presentation.positionX}
        data-position-y={visualStyles.presentation.positionY}
        data-frame-ratio={frameRatio}
        className={cn("editorial-figure relative group", floatClasses, customClassName)}
        style={{
          width: safeWidth && safeWidth !== "100%" ? safeWidth : "340px",
          maxWidth: "100%",
        }}
      >
        {renderInteractiveImage(true)}
        {node.attrs?.caption && (
          <figcaption className="doc-image-caption mt-2 text-center text-xs text-muted-foreground italic leading-normal">
            {node.attrs.caption}
          </figcaption>
        )}
      </figure>
    );
  }

  if (isSideBelow) {
    const sideBelowClasses = isFloatLeft
      ? "doc-image doc-image--align-left doc-image--wrap-below float-none clear-both block ml-0 mr-auto my-6 max-w-full"
      : "doc-image doc-image--align-right doc-image--wrap-below float-none clear-both block ml-auto mr-0 my-6 max-w-full";

    return (
      <figure
        key={node.id}
        id={node.id}
        data-node="documentImage"
        data-layout={layout}
        data-text-wrap="below"
        data-asset-id={node.attrs?.assetId || undefined}
        data-radius={safeRadius || undefined}
        data-fit={visualStyles.presentation.fit}
        data-position-x={visualStyles.presentation.positionX}
        data-position-y={visualStyles.presentation.positionY}
        data-frame-ratio={frameRatio}
        className={cn("editorial-figure relative group", sideBelowClasses, customClassName)}
        style={{
          width: safeWidth || "340px",
          maxWidth: "100%",
          float: "none",
          clear: "both",
          display: "block",
          marginLeft: isFloatLeft ? "0px" : "auto",
          marginRight: isFloatLeft ? "auto" : "0px",
        }}
      >
        {renderInteractiveImage(true)}
        {node.attrs?.caption && (
          <figcaption className="doc-image-caption mt-2 text-center text-xs text-muted-foreground italic leading-normal">
            {node.attrs.caption}
          </figcaption>
        )}
      </figure>
    );
  }

  return (
    <figure
      key={node.id}
      id={node.id}
      data-node="documentImage"
      data-layout={isFullWidth ? "full-width" : "block-center"}
      data-text-wrap={textWrap}
      data-asset-id={node.attrs?.assetId || undefined}
      data-radius={safeRadius || undefined}
      data-fit={visualStyles.presentation.fit}
      data-position-x={visualStyles.presentation.positionX}
      data-position-y={visualStyles.presentation.positionY}
      data-frame-ratio={frameRatio}
      className={cn(
        "editorial-figure doc-image flex flex-col items-center justify-center clear-both relative group",
        textWrap === "below" && "doc-image--wrap-below",
        isFullWidth
          ? "doc-image--full-width w-full my-8"
          : "doc-image--block-center mx-auto my-6 max-w-3xl",
        customClassName,
      )}
      style={{
        width: resolvedBlockWidth,
        maxWidth: "100%",
      }}
    >
      {renderInteractiveImage(false)}
      {node.attrs?.caption && (
        <figcaption className="doc-image-caption mt-2 w-full text-center text-xs sm:text-sm italic text-muted-foreground leading-normal">
          {node.attrs.caption}
        </figcaption>
      )}
    </figure>
  );
}

function renderColumns(
  node: NormalizedColumnsNode,
  customClassName: string,
  onImageClick?: (src: string, alt?: string, caption?: string) => void,
  onGalleryImageClick?: (payload: DocumentGalleryClickPayload) => void,
) {
  const columnsCount = node.attrs?.columnsCount || 2;
  const ratio = node.attrs?.ratio || (columnsCount === 3 ? "33-33-33" : "50-50");
  const gap = node.attrs?.gap || "medium";

  return (
    <div
      key={node.id}
      id={node.id}
      className={cn(
        "editorial-columns-wrapper my-6 clear-both",
        customClassName,
      )}
    >
      <div
        className={`editorial-grid editorial-grid--${columnsCount}cols editorial-grid--${ratio} editorial-grid--gap-${gap}`}
        data-node="editorialColumns"
        data-columns={columnsCount}
        data-ratio={ratio}
        data-gap={gap}
      >
        {node.columns.map((col, idx) => (
          <div
            key={col.id || `col-${idx}`}
            className="editorial-column min-w-0"
            data-node="editorialColumn"
          >
            {col.content.map((childNode) => (
              <DocumentNodeRenderer
                key={childNode.id}
                node={childNode}
                onImageClick={onImageClick}
                onGalleryImageClick={onGalleryImageClick}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function renderGallery(
  node: NormalizedGalleryNode,
  customClassName: string,
  onImageClick?: (src: string, alt?: string, caption?: string) => void,
  onGalleryImageClick?: (payload: DocumentGalleryClickPayload) => void,
) {
  const layout = node.attrs?.layout || "grid";
  const columns =
    node.attrs?.columnsCount === 4
      ? 4
      : node.attrs?.columnsCount === 3
      ? 3
      : 2;
  const mosaicVariant = resolveMosaicVariant(node.attrs?.mosaicVariant);
  const gap = node.attrs?.gap || "medium";
  const images = node.attrs?.images || [];

  if (images.length === 0) return null;

  const containerClasses = getGalleryContainerClasses(layout, columns, gap);
  const isInteractive = Boolean(onGalleryImageClick || onImageClick);

  // Colección aislada exclusivamente a esta galería, preservando el orden editorial
  const galleryCollection: Array<{
    id?: string;
    src: string;
    alt?: string;
    caption?: string;
    originalIndex: number;
  }> = [];

  images.forEach((img, idx) => {
    const safeSrc = sanitizeSafeImageSrc(img.src);
    if (safeSrc) {
      galleryCollection.push({
        id: img.id || `${node.id}-img-${idx}`,
        src: safeSrc,
        alt: img.alt || `Imagen ${idx + 1}`,
        caption: img.caption || undefined,
        originalIndex: idx,
      });
    }
  });

  const handleOpenGalleryIndex = (originalIdx: number, safeSrc: string, alt?: string, caption?: string) => {
    if (onGalleryImageClick) {
      const collectionIdx = galleryCollection.findIndex(
        (entry) => entry.originalIndex === originalIdx,
      );
      if (collectionIdx >= 0) {
        onGalleryImageClick({
          images: galleryCollection.map(({ id, src, alt: itemAlt, caption: itemCaption }) => ({
            id,
            src,
            alt: itemAlt,
            caption: itemCaption,
          })),
          index: collectionIdx,
        });
        return;
      }
    }
    onImageClick?.(safeSrc, alt, caption);
  };

  return (
    <div
      key={node.id}
      id={node.id}
      className={cn(
        `editorial-gallery editorial-gallery--${layout} editorial-gallery--cols-${columns} editorial-gallery--gap-${gap} editorial-gallery-wrapper my-6 w-full clear-both`,
        customClassName,
      )}
      data-node="editorialGallery"
      data-layout={layout}
      data-columns={columns}
      data-mosaic-variant={layout === "mosaic" ? mosaicVariant : undefined}
      data-gap={gap}
    >
      <div className={cn("editorial-gallery__items", containerClasses)}>
        {images.map((img, idx) => {
          const visualProps = getGalleryItemClasses(
            layout,
            idx,
            images.length,
            columns,
            mosaicVariant,
          );
          const visualStyles = getGalleryImageVisualStyles(img);
          const safeSrc = sanitizeSafeImageSrc(img.src);

          return (
            <figure
              key={img.id || `gallery-img-${idx}`}
              data-asset-id={img.assetId || undefined}
              data-fit={visualStyles.presentation.fit}
              data-position-x={visualStyles.presentation.positionX}
              data-position-y={visualStyles.presentation.positionY}
              className={cn(
                "editorial-gallery__item group relative m-0 flex flex-col overflow-hidden rounded-xl border border-border/60 bg-muted/20 shadow-xs transition-all duration-300",
                visualProps.wrapperClasses,
              )}
            >
              <div
                className={cn(
                  "relative w-full grow overflow-hidden",
                  visualStyles.frameClassName,
                  visualProps.aspectClasses,
                )}
              >
                {safeSrc ? (
                  <img
                    src={safeSrc}
                    alt={img.alt || `Imagen ${idx + 1}`}
                    loading="lazy"
                    role={isInteractive ? "button" : undefined}
                    tabIndex={isInteractive ? 0 : undefined}
                    aria-label={
                      isInteractive
                        ? `Ampliar ${img.alt || `imagen ${idx + 1}`}`
                        : undefined
                    }
                    onClick={() =>
                      handleOpenGalleryIndex(
                        idx,
                        safeSrc,
                        img.alt || undefined,
                        img.caption || undefined,
                      )
                    }
                    onKeyDown={
                      isInteractive
                        ? (e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              handleOpenGalleryIndex(
                                idx,
                                safeSrc,
                                img.alt || undefined,
                                img.caption || undefined,
                              );
                            }
                          }
                        : undefined
                    }
                    style={visualStyles.imgStyle}
                    className={cn(
                      "absolute inset-0 h-full w-full rounded-none border-0 transition-transform duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-neon",
                      visualStyles.imgClassName,
                      visualStyles.presentation.fit === "cover" &&
                        "group-hover:scale-105",
                      isInteractive && "cursor-pointer",
                    )}
                  />
                ) : (
                  <div className="absolute inset-0 w-full h-full flex items-center justify-center bg-muted text-muted-foreground text-xs">
                    Imagen no disponible
                  </div>
                )}
              </div>
              {img.caption && (
                <figcaption className="p-2 sm:p-2.5 text-center text-xs text-muted-foreground border-t border-border/40 bg-card/60">
                  {img.caption}
                </figcaption>
              )}
            </figure>
          );
        })}
      </div>
    </div>
  );
}

function renderVideo(node: NormalizedVideoNode, customClassName: string) {
  const resolved = resolveEditorialVideoFromAttrs({
    provider: node.attrs?.provider,
    videoId: node.attrs?.videoId,
    url: node.attrs?.url,
    aspectRatio: node.attrs?.aspectRatio,
  });

  if (!resolved) {
    return null;
  }

  const presentation = getEditorialVideoPresentationConfig(
    resolved.provider,
    resolved.aspectRatio,
  );
  const caption =
    typeof node.attrs?.caption === "string" && node.attrs.caption.trim()
      ? node.attrs.caption.trim()
      : null;

  return (
    <figure
      key={node.id}
      id={node.id}
      data-node="editorialVideo"
      data-provider={resolved.provider}
      data-video-id={resolved.videoId}
      className={cn(
        "my-6 sm:my-8 w-full max-w-full clear-both overflow-hidden",
        customClassName,
      )}
    >
      <div
        className={cn(
          presentation.frameWrapperClassName,
          "rounded-2xl border border-border/70 shadow-sm",
        )}
      >
        <iframe
          src={resolved.embedUrl}
          title={
            caption
              ? `Video de ${resolved.providerLabel}: ${caption}`
              : `Video de ${resolved.providerLabel}`
          }
          className="absolute inset-0 w-full h-full border-0"
          {...resolved.iframeSecurityProps}
        />
      </div>
      {caption && (
        <figcaption className="mt-2.5 px-2 text-center text-xs sm:text-sm italic text-muted-foreground">
          {caption}
        </figcaption>
      )}
      <div className="mt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 px-2 text-[11px] sm:text-xs text-muted-foreground">
        <span>¿Problemas para reproducir?</span>
        <a
          href={resolved.canonicalUrl}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="renderer-video-external-link"
          className="inline-flex items-center gap-1 font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-sm"
        >
          <span>Ver video en {resolved.providerLabel}</span>
          <span aria-hidden="true">↗</span>
        </a>
      </div>
    </figure>
  );
}

function renderQuote(node: NormalizedQuoteNode, customClassName: string) {
  const hasNestedNodes = Array.isArray(node.content) && node.content.length > 0;

  return (
    <blockquote
      key={node.id}
      id={node.id}
      className={cn(
        "my-8 border-l-4 border-neon pl-6 italic text-oxford clear-both",
        customClassName,
      )}
    >
      <div className="text-xl leading-relaxed">
        {hasNestedNodes ? (
          node.content.map((childNode) => (
            <DocumentNodeRenderer key={childNode.id} node={childNode} />
          ))
        ) : node.quoteText ? (
          <>
            <span
              className="select-none pointer-events-none text-neon font-serif text-2xl mr-0.5"
              aria-hidden="true"
            >
              &ldquo;
            </span>
            <span className="whitespace-pre-line">{node.quoteText}</span>
            <span
              className="select-none pointer-events-none text-neon font-serif text-2xl ml-0.5"
              aria-hidden="true"
            >
              &rdquo;
            </span>
          </>
        ) : null}
      </div>
      {node.attrs?.author && (
        <footer className="mt-2 text-sm font-semibold text-muted-foreground uppercase tracking-wider not-italic">
          — {node.attrs.author}
        </footer>
      )}
    </blockquote>
  );
}

function renderList(node: NormalizedListNode, customClassName: string) {
  const isOrdered = node.attrs?.listType === "ordered";
  const Tag = isOrdered ? "ol" : "ul";

  return (
    <Tag
      key={node.id}
      id={node.id}
      start={isOrdered && node.attrs?.start ? node.attrs.start : undefined}
      className={cn(
        "my-4 ml-6 space-y-1.5 text-foreground leading-relaxed",
        isOrdered ? "list-decimal" : "list-disc",
        customClassName,
      )}
    >
      {node.items.map((item, idx) => (
        <li key={item.id || `item-${idx}`} className="leading-relaxed pl-1">
          {item.content.map((childNode) => (
            <DocumentNodeRenderer key={childNode.id} node={childNode} />
          ))}
        </li>
      ))}
    </Tag>
  );
}

function renderDivider(node: NormalizedDividerNode, customClassName: string) {
  return (
    <hr
      key={node.id}
      id={node.id}
      className={cn("my-12 border-border clear-both", customClassName)}
    />
  );
}

function renderTable(node: NormalizedTableNode, customClassName: string) {
  if (!node.rows || node.rows.length === 0) return null;

  const firstRowIsHeader =
    node.rows[0].cells.length > 0 &&
    node.rows[0].cells.every((cell) => Boolean(cell.attrs?.isHeader));
  const headerRow = firstRowIsHeader ? node.rows[0] : null;
  const bodyRows = firstRowIsHeader ? node.rows.slice(1) : node.rows;

  const renderRow = (row: NormalizedTableNode["rows"][number], rIdx: number) => (
    <tr
      key={row.id || `row-${rIdx}`}
      className="border-b border-border transition-colors hover:bg-muted/30"
    >
      {row.cells.map((cell, cIdx) => {
        const CellTag = cell.attrs?.isHeader ? "th" : "td";
        return (
          <CellTag
            key={cell.id || `cell-${rIdx}-${cIdx}`}
            colSpan={cell.attrs?.colspan || undefined}
            rowSpan={cell.attrs?.rowspan || undefined}
            style={
              cell.attrs?.align ? { textAlign: cell.attrs.align } : undefined
            }
            className={cn(
              "border border-border p-3",
              cell.attrs?.isHeader
                ? "font-semibold bg-muted/50 text-oxford"
                : "text-foreground",
            )}
          >
            {cell.content.map((childNode) => (
              <DocumentNodeRenderer key={childNode.id} node={childNode} />
            ))}
          </CellTag>
        );
      })}
    </tr>
  );

  return (
    <div
      key={node.id}
      id={node.id}
      className={cn("my-6 overflow-x-auto clear-both", customClassName)}
    >
      <table className="w-full border-collapse border border-border text-sm">
        {headerRow && <thead>{renderRow(headerRow, 0)}</thead>}
        {bodyRows.length > 0 && (
          <tbody>
            {bodyRows.map((row, rIdx) =>
              renderRow(row, firstRowIsHeader ? rIdx + 1 : rIdx),
            )}
          </tbody>
        )}
      </table>
    </div>
  );
}

function renderUnsupported(
  node: NormalizedUnsupportedNode,
  customClassName: string,
) {
  if (!node.attrs?.recoverableText) {
    return null;
  }

  return (
    <div
      key={node.id}
      id={node.id}
      data-unsupported-type={node.attrs.originalType}
      className={cn(
        "unsupported-block my-4 p-4 rounded-xl border border-dashed border-border/80 bg-muted/30 text-muted-foreground text-sm",
        customClassName,
      )}
    >
      <p className="leading-relaxed">{node.attrs.recoverableText}</p>
    </div>
  );
}
