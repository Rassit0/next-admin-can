import React from "react";
import type {
  NormalizedDocumentTree,
  DocumentSourceInput,
} from "../types/document-renderer.types";
import { normalizeDocumentSource } from "../normalizers/document-normalizer";
import {
  DocumentNodeRenderer,
  type DocumentGalleryClickPayload,
} from "./DocumentNodeRenderer";
import { cn } from "@/lib/utils";

export type { DocumentGalleryClickPayload };

export interface DocumentRendererProps {
  /**
   * Árbol documental normalizado ya resuelto.
   */
  tree?: NormalizedDocumentTree | null;
  /**
   * Fuente documental polimórfica (DocumentJSON, Puck v1, noticia o HTML legado).
   * Se normaliza automáticamente si no se proporciona `tree`.
   */
  source?: DocumentSourceInput;
  /**
   * Clases CSS opcionales para el contenedor raíz.
   */
  className?: string;
  /**
   * Callback opcional invocado al hacer clic en una imagen individual (o en un ítem de galería si no se provee `onGalleryImageClick`).
   */
  onImageClick?: (src: string, alt?: string, caption?: string) => void;
  /**
   * Callback opcional invocado al hacer clic en una imagen perteneciente a una galería editorial.
   * Recibe exclusivamente la colección ordenada de esa galería y el índice seleccionado.
   */
  onGalleryImageClick?: (payload: DocumentGalleryClickPayload) => void;
}

/**
 * Renderizador Documental Unificado (Fase 4.4.2.2).
 *
 * Componente React semántico, puro, isomórfico (compatible con SSR Server Components y CSR)
 * y desacoplado del runtime de Puck y TipTap. Consume un árbol documental canónico
 * `NormalizedDocumentTree` o resuelve dinámicamente cualquier fuente compatible mediante
 * `normalizeDocumentSource`.
 */
export function DocumentRenderer({
  tree,
  source,
  className = "",
  onImageClick,
  onGalleryImageClick,
}: DocumentRendererProps) {
  const resolvedTree =
    tree ?? (source !== undefined ? normalizeDocumentSource(source) : null);

  if (!resolvedTree || resolvedTree.nodes.length === 0) {
    return null;
  }

  return (
    <div
      className={cn(
        "document-renderer editorial-content prose-container text-foreground max-w-none leading-relaxed",
        className,
      )}
      data-source-type={resolvedTree.sourceType}
      data-reading-words={resolvedTree.metadata.wordCount}
    >
      {resolvedTree.nodes.map((node) => (
        <DocumentNodeRenderer
          key={node.id}
          node={node}
          onImageClick={onImageClick}
          onGalleryImageClick={onGalleryImageClick}
        />
      ))}
    </div>
  );
}
