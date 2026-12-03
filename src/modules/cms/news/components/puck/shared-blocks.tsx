/* eslint-disable @next/next/no-img-element */
import React from "react";
import { RichTextContent } from "@/ui/components/rich-text";
import {
  sanitizeDocumentHtml,
  sanitizeDocumentInlineHtml,
} from "@/ui/components/document-editor/utils/document-sanitizer";
import {
  getGalleryContainerClasses,
  getGalleryItemClasses,
  isMosaicColumnsValue,
  resolveMosaicVariant,
} from "@/ui/components/document-editor/utils/gallery-layout";
import {
  getDocumentImageFrameAspectClass,
  getGalleryImageVisualStyles,
  parseImagePresentationFromVerticalAlignment,
} from "@/ui/components/document-editor/utils/gallery-image-presentation";

export type HeadingBlockProps = {
  text: string | React.ReactNode;
  level?: "h1" | "h2" | "h3" | "h4" | "h5" | "h6";
};

export const HeadingBlock = ({ text, level }: HeadingBlockProps) => {
  const Tag = level || "h2";

  let sizeClass = "";
  switch (Tag) {
    case "h1":
      sizeClass = "text-4xl sm:text-5xl";
      break;
    case "h2":
      sizeClass = "text-3xl sm:text-4xl";
      break;
    case "h3":
      sizeClass = "text-2xl sm:text-3xl";
      break;
    case "h4":
      sizeClass = "text-xl sm:text-2xl";
      break;
    case "h5":
      sizeClass = "text-lg sm:text-xl";
      break;
    case "h6":
      sizeClass = "text-base sm:text-lg";
      break;
    default:
      sizeClass = "text-3xl sm:text-4xl";
  }

  const headingClassName = `font-heading font-bold text-oxford mb-4 mt-8 uppercase leading-tight tracking-tight ${sizeClass}`;

  if (typeof text === "string") {
    return (
      <Tag
        className={headingClassName}
        dangerouslySetInnerHTML={{ __html: sanitizeDocumentInlineHtml(text) }}
      />
    );
  }

  return (
    <Tag className={headingClassName}>
      {text}
    </Tag>
  );
};

export type RichTextBlockProps = {
  text: string | React.ReactNode;
};

export const RichTextBlock = ({ text }: RichTextBlockProps) => {
  const safeContent =
    typeof text === "string" ? sanitizeDocumentHtml(text) : text;
  return <RichTextContent content={safeContent} className="my-4" />;
};

export type QuoteBlockProps = {
  quote: string | React.ReactNode;
  author?: string;
};

export const QuoteBlock = ({ quote, author }: QuoteBlockProps) => {
  return (
    <blockquote className="my-8 border-l-4 border-neon pl-6 italic text-oxford">
      <div className="text-xl leading-relaxed">
        <span
          className="select-none pointer-events-none text-neon font-serif text-2xl mr-0.5"
          aria-hidden="true"
        >
          &ldquo;
        </span>
        {typeof quote === "string" ? (
          <span
            className="whitespace-pre-line"
            dangerouslySetInnerHTML={{ __html: sanitizeDocumentInlineHtml(quote) }}
          />
        ) : (
          <span className="inline-block whitespace-pre-line">{quote}</span>
        )}
        <span
          className="select-none pointer-events-none text-neon font-serif text-2xl ml-0.5"
          aria-hidden="true"
        >
          &rdquo;
        </span>
      </div>
      {author && (
        <footer className="mt-2 text-sm font-semibold text-muted-foreground uppercase tracking-wider">
          — {author}
        </footer>
      )}
    </blockquote>
  );
};

export const DividerBlock = () => {
  return <hr className="my-12 border-border" />;
};

export type ImageBlockProps = {
  assetId?: string;
  url?: string;
  alt?: string;
  caption?: string;
  size?: string;
  alignment?: string;
  verticalAlignment?: string;
  radius?: string;
  layout?: "block-center" | "full-width" | "float-left" | "float-right" | string;
  textWrap?: "wrap" | "below" | string;
};

export const ImageBlock = ({
  url,
  alt,
  caption,
  size,
  alignment,
  verticalAlignment,
  radius,
  layout,
  textWrap: propTextWrap,
}: ImageBlockProps) => {
  const parsedPresentation =
    parseImagePresentationFromVerticalAlignment(verticalAlignment);
  const textWrap =
    propTextWrap === "below" || parsedPresentation.textWrap === "below"
      ? "below"
      : "wrap";
  const frameAspectClass = getDocumentImageFrameAspectClass(
    parsedPresentation.frameRatio,
  );
  const visualStyles = getGalleryImageVisualStyles({
    fit: parsedPresentation.fit,
    positionX: parsedPresentation.positionX,
    positionY: parsedPresentation.positionY,
  });

  // Inferir layout desde prop explícito o mapeado de alineación Puck
  const isFloatLeft =
    layout === "float-left" || (!layout && alignment === "flex-start");
  const isFloatRight =
    layout === "float-right" || (!layout && alignment === "flex-end");
  const isFullWidth =
    layout === "full-width" ||
    (!layout &&
      !isFloatLeft &&
      !isFloatRight &&
      (parsedPresentation.isFullWidth || size === "100%"));
  const isSideAligned = isFloatLeft || isFloatRight;
  const resolvedRadius =
    radius || (isSideAligned ? "12px" : "16px");
  const resolvedWidth = isFullWidth ? "100%" : size || "100%";

  const renderFramedImg = (isFloating: boolean) => {
    if (!url) {
      return isFloating ? (
        <div
          className="flex items-center justify-center bg-muted/60 text-muted-foreground text-xs uppercase tracking-wider min-h-[140px] border border-dashed border-border"
          style={{
            width: "100%",
            borderRadius: resolvedRadius,
          }}
        >
          Imagen pendiente
        </div>
      ) : (
        <div
          style={{
            background: "#ccc",
            width: resolvedWidth,
            height: "100%",
            minHeight: "150px",
            borderRadius: resolvedRadius,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            textTransform: "uppercase",
            fontSize: "0.875rem",
          }}
        >
          Imagen pendiente
        </div>
      );
    }

    if (frameAspectClass) {
      return (
        <div
          className={`relative block overflow-hidden shadow-sm w-full max-w-full ${frameAspectClass} ${visualStyles.frameClassName}`}
          style={{
            width: "100%",
            maxWidth: "100%",
            aspectRatio: parsedPresentation.frameRatio,
            borderRadius: resolvedRadius,
          }}
        >
          <img
            src={url}
            alt={alt || ""}
            className={`absolute inset-0 w-full h-full ${visualStyles.imgClassName}`}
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
        src={url}
        alt={alt || ""}
        className={`${isFloating ? "w-full" : "w-full mx-auto"} h-auto shadow-sm transition-shadow ${visualStyles.imgClassName}`}
        style={{
          ...visualStyles.imgStyle,
          maxWidth: "100%",
          borderRadius: resolvedRadius,
        }}
      />
    );
  };

  if (isFloatLeft || isFloatRight) {
    const isBelow = textWrap === "below";
    const floatClasses = isBelow
      ? isFloatLeft
        ? "doc-image doc-image--align-left doc-image--wrap-below float-none clear-both block ml-0 mr-auto my-6 max-w-full"
        : "doc-image doc-image--align-right doc-image--wrap-below float-none clear-both block ml-auto mr-0 my-6 max-w-full"
      : isFloatLeft
      ? "doc-image doc-image--float-left float-left mr-6 mb-4 my-2 max-w-full sm:max-w-[50%]"
      : "doc-image doc-image--float-right float-right ml-6 mb-4 my-2 max-w-full sm:max-w-[50%]";

    return (
      <figure
        className={`${floatClasses} relative group select-none`}
        data-node="documentImage"
        data-layout={isFloatLeft ? "float-left" : "float-right"}
        data-text-wrap={textWrap}
        style={{
          width: isBelow
            ? size || "340px"
            : size && size !== "100%"
            ? size
            : "340px",
          maxWidth: "100%",
          ...(isBelow
            ? {
                float: "none" as const,
                clear: "both" as const,
                display: "block",
                marginLeft: isFloatLeft ? "0px" : "auto",
                marginRight: isFloatLeft ? "auto" : "0px",
              }
            : {}),
        }}
      >
        {renderFramedImg(true)}
        {caption && (
          <figcaption className="doc-image-caption mt-2 text-center text-xs text-muted-foreground italic leading-normal">
            {caption}
          </figcaption>
        )}
      </figure>
    );
  }

  return (
    <figure
      className={`doc-image ${textWrap === "below" ? "doc-image--wrap-below " : ""}${
        isFullWidth
          ? "doc-image--full-width w-full my-8"
          : "doc-image--block-center mx-auto my-6"
      } flex flex-col items-center justify-center clear-both`}
      data-node="documentImage"
      data-layout={isFullWidth ? "full-width" : "block-center"}
      data-text-wrap={textWrap}
      style={{
        margin: "24px auto",
        width: resolvedWidth,
        maxWidth: "100%",
        justifyContent: parsedPresentation.baseVerticalAlignment || "center",
      }}
    >
      {renderFramedImg(false)}
      {caption && (
        <figcaption className="doc-image-caption mt-2 w-full text-center text-sm text-muted-foreground italic leading-normal">
          {caption}
        </figcaption>
      )}
    </figure>
  );
};

export type TextImageBlockProps = {
  text: string | React.ReactNode;
  url?: string;
  alt?: string;
  caption?: string;
  layout: "50-50" | "60-40";
  imageSize?: string;
  imageAlignment?: string;
  imageVerticalAlignment?: string;
  imageRadius?: string;
};

function renderSplitImageContent({
  url,
  alt,
  imageSize,
  imageVerticalAlignment,
  imageRadius,
}: Pick<
  TextImageBlockProps,
  "url" | "alt" | "imageSize" | "imageVerticalAlignment" | "imageRadius"
>) {
  const parsedPresentation = parseImagePresentationFromVerticalAlignment(
    imageVerticalAlignment,
  );
  const frameAspectClass = getDocumentImageFrameAspectClass(
    parsedPresentation.frameRatio,
  );
  const visualStyles = getGalleryImageVisualStyles({
    fit: parsedPresentation.fit,
    positionX: parsedPresentation.positionX,
    positionY: parsedPresentation.positionY,
  });
  const resolvedRadius = imageRadius || "16px";
  const resolvedWidth = imageSize || "100%";

  if (!url) {
    return (
      <div
        style={{
          background: "#ccc",
          width: resolvedWidth,
          height: "100%",
          minHeight: "150px",
          borderRadius: resolvedRadius,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          textTransform: "uppercase",
          fontSize: "0.875rem",
        }}
      >
        Imagen pendiente
      </div>
    );
  }

  if (frameAspectClass) {
    return (
      <div
        className={`relative block overflow-hidden max-w-full ${frameAspectClass} ${visualStyles.frameClassName}`}
        style={{
          width: resolvedWidth,
          maxWidth: "100%",
          aspectRatio: parsedPresentation.frameRatio,
          borderRadius: resolvedRadius,
        }}
      >
        <img
          src={url}
          alt={alt || ""}
          className={`absolute inset-0 w-full h-full ${visualStyles.imgClassName}`}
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
      src={url}
      alt={alt || ""}
      className={visualStyles.imgClassName}
      style={{
        ...visualStyles.imgStyle,
        width: resolvedWidth,
        maxWidth: "100%",
        borderRadius: resolvedRadius,
      }}
    />
  );
}

export const TextImageBlock = ({
  text,
  url,
  layout,
  alt,
  imageSize,
  imageAlignment,
  imageVerticalAlignment,
  imageRadius,
}: TextImageBlockProps) => {
  const parsedPresentation = parseImagePresentationFromVerticalAlignment(
    imageVerticalAlignment,
  );
  return (
    <div
      style={{
        display: "flex",
        gap: "24px",
        margin: "24px 0",
        flexWrap: "wrap",
        flexDirection: "row-reverse",
      }}
    >
      <div
        style={{
          flex: layout === "60-40" ? "4 1 300px" : "1 1 300px",
          display: "flex",
          flexDirection: "column",
          alignItems: imageAlignment || "center",
          justifyContent: parsedPresentation.baseVerticalAlignment || "center",
        }}
      >
        {renderSplitImageContent({
          url,
          alt,
          imageSize,
          imageVerticalAlignment,
          imageRadius,
        })}
      </div>
      <RichTextContent
        content={typeof text === "string" ? sanitizeDocumentHtml(text) : text}
        style={{ flex: layout === "60-40" ? "6 1 300px" : "1 1 300px" }}
      />
    </div>
  );
};

export const ImageTextBlock = ({
  text,
  url,
  layout,
  alt,
  imageSize,
  imageAlignment,
  imageVerticalAlignment,
  imageRadius,
}: TextImageBlockProps) => {
  const parsedPresentation = parseImagePresentationFromVerticalAlignment(
    imageVerticalAlignment,
  );
  return (
    <div
      style={{
        display: "flex",
        gap: "24px",
        margin: "24px 0",
        flexWrap: "wrap",
      }}
    >
      <div
        style={{
          flex: layout === "60-40" ? "4 1 300px" : "1 1 300px",
          display: "flex",
          flexDirection: "column",
          alignItems: imageAlignment || "center",
          justifyContent: parsedPresentation.baseVerticalAlignment || "center",
        }}
      >
        {renderSplitImageContent({
          url,
          alt,
          imageSize,
          imageVerticalAlignment,
          imageRadius,
        })}
      </div>
      <RichTextContent
        content={typeof text === "string" ? sanitizeDocumentHtml(text) : text}
        style={{ flex: layout === "60-40" ? "6 1 300px" : "1 1 300px" }}
      />
    </div>
  );
};

export type GalleryImageProps = {
  url?: string;
  alt?: string;
  caption?: string;
  size?: string;
  alignment?: string;
  verticalAlignment?: string;
  radius?: string;
};

export type GalleryBlockProps = {
  images: GalleryImageProps[];
  columns?: string | number;
  layout?: "grid" | "mosaic" | "strip" | string;
  mosaicVariant?: string;
  gap?: "compact" | "medium" | "wide" | string;
};

export const GalleryBlock = ({
  images,
  columns,
  layout: propLayout,
  mosaicVariant: propMosaicVariant,
  gap = "medium",
}: GalleryBlockProps) => {
  if (!images || images.length === 0) return null;

  // Determinar layout efectivo (sea por prop layout o por string columns e.g. "mosaic", "mosaic-top", "strip")
  let effectiveLayout = propLayout || "grid";
  if (isMosaicColumnsValue(columns)) effectiveLayout = "mosaic";
  else if (columns === "strip") effectiveLayout = "strip";

  const mosaicVariant = resolveMosaicVariant(propMosaicVariant, columns);
  const colCount = Number(columns) === 4 ? 4 : Number(columns) === 3 ? 3 : 2;
  const containerClasses = getGalleryContainerClasses(effectiveLayout, colCount, gap);

  return (
    <div
      className={`editorial-gallery editorial-gallery--${effectiveLayout} editorial-gallery--cols-${colCount} editorial-gallery--gap-${gap} my-6 w-full clear-both`}
      data-node="editorialGallery"
      data-layout={effectiveLayout}
      data-columns={colCount}
      data-mosaic-variant={effectiveLayout === "mosaic" ? mosaicVariant : undefined}
      data-gap={gap}
    >
      <div className={`editorial-gallery__items ${containerClasses}`}>
        {images.map((img, i) => {
          const itemVisual = getGalleryItemClasses(
            effectiveLayout,
            i,
            images.length,
            colCount,
            mosaicVariant,
          );
          const visualStyles = getGalleryImageVisualStyles(img);

          return (
            <figure
              key={i}
              data-fit={visualStyles.presentation.fit}
              data-position-x={visualStyles.presentation.positionX}
              data-position-y={visualStyles.presentation.positionY}
              className={`editorial-gallery__item m-0 flex flex-col overflow-hidden rounded-xl border border-border/60 bg-muted/20 ${itemVisual.wrapperClasses}`}
            >
              <div
                className={`relative w-full grow overflow-hidden ${visualStyles.frameClassName} ${itemVisual.aspectClasses}`}
              >
                {img.url ? (
                  <img
                    src={img.url}
                    alt={img.alt || ""}
                    style={visualStyles.imgStyle}
                    className={`absolute inset-0 w-full h-full ${visualStyles.imgClassName} transition-transform duration-300 ${
                      visualStyles.presentation.fit === "cover"
                        ? "hover:scale-102"
                        : ""
                    }`}
                    loading="lazy"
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
};
