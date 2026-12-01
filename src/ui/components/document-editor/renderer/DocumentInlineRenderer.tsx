import React from "react";
import type {
  NormalizedInlineNode,
  NormalizedMark,
} from "../types/document-renderer.types";
import {
  sanitizeSafeLinkHref,
  sanitizeSafeColor,
} from "../utils/document-sanitizer";

export interface DocumentInlineRendererProps {
  nodes?: NormalizedInlineNode[];
}

/**
 * Renderiza de manera pura, determinista y sin dangerouslySetInnerHTML una colección
 * de nodos en línea canónicos con sus respectivas marcas tipográficas.
 */
export function DocumentInlineRenderer({ nodes }: DocumentInlineRendererProps) {
  if (!nodes || nodes.length === 0) {
    return null;
  }

  return (
    <>
      {nodes.map((inlineNode, idx) => {
        if (inlineNode.type === "hardBreak") {
          return <br key={`br-${idx}`} />;
        }

        const rawText = inlineNode.text ?? "";
        if (!rawText) return null;

        const marks = inlineNode.marks || [];
        if (marks.length === 0) {
          return <React.Fragment key={`text-${idx}`}>{rawText}</React.Fragment>;
        }

        return (
          <React.Fragment key={`marked-${idx}`}>
            {wrapWithMarks(rawText, marks, idx)}
          </React.Fragment>
        );
      })}
    </>
  );
}

function wrapWithMarks(
  initialContent: React.ReactNode,
  marks: NormalizedMark[],
  nodeIndex: number,
): React.ReactNode {
  return marks.reduce<React.ReactNode>((acc, mark, markIdx) => {
    const key = `mark-${nodeIndex}-${markIdx}-${mark.type}`;

    switch (mark.type) {
      case "bold":
        return <strong key={key}>{acc}</strong>;
      case "italic":
        return <em key={key}>{acc}</em>;
      case "underline":
        return (
          <u key={key} className="underline decoration-1 underline-offset-2">
            {acc}
          </u>
        );
      case "strike":
        return (
          <s key={key} className="line-through">
            {acc}
          </s>
        );
      case "textColor": {
        const safeColor = sanitizeSafeColor(mark.attrs?.color);
        return (
          <span key={key} style={safeColor ? { color: safeColor } : undefined}>
            {acc}
          </span>
        );
      }
      case "textHighlight": {
        const safeBg = sanitizeSafeColor(mark.attrs?.color);
        return (
          <mark
            key={key}
            style={safeBg ? { backgroundColor: safeBg } : undefined}
            className="rounded-xs px-0.5 py-0.5"
          >
            {acc}
          </mark>
        );
      }
      case "link": {
        const safeHref = sanitizeSafeLinkHref(mark.attrs?.href);
        if (!safeHref) {
          // Neutralizar protocolos prohibidos (javascript:, vbscript:, data:, etc.)
          return <span key={key}>{acc}</span>;
        }

        const target =
          mark.attrs?.target === "_blank" || mark.attrs?.target === "_self"
            ? mark.attrs.target
            : undefined;
        let rel = mark.attrs?.rel || undefined;
        if (target === "_blank") {
          const relParts = new Set((rel || "").split(/\s+/).filter(Boolean));
          relParts.add("noopener");
          relParts.add("noreferrer");
          rel = Array.from(relParts).join(" ");
        }

        return (
          <a
            key={key}
            href={safeHref}
            target={target}
            rel={rel}
            className="text-neon underline decoration-neon/40 underline-offset-2 transition-colors hover:text-neon-strong hover:decoration-neon font-medium"
          >
            {acc}
          </a>
        );
      }
      default:
        return acc;
    }
  }, initialContent);
}
