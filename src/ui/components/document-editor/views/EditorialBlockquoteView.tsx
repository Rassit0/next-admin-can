"use client";

import React, { useState, useEffect, useRef } from "react";
import { NodeViewWrapper, NodeViewContent } from "@tiptap/react";
import type { ReactNodeViewProps } from "@tiptap/react";
import { Check, User, X } from "lucide-react";

export function EditorialBlockquoteView({
  editor,
  node,
  updateAttributes,
  selected,
  getPos,
}: ReactNodeViewProps) {
  const author = typeof node.attrs?.author === "string" ? node.attrs.author : "";
  const [isEditingAuthor, setIsEditingAuthor] = useState(false);
  const [authorDraft, setAuthorDraft] = useState(author);
  const [isHovered, setIsHovered] = useState(false);
  const [isSelectionInside, setIsSelectionInside] = useState(false);
  const prevAuthorRef = useRef(author);

  useEffect(() => {
    if (prevAuthorRef.current !== author) {
      prevAuthorRef.current = author;
      setAuthorDraft(author);
    }
  }, [author]);

  // Detectar si el cursor está dentro de esta cita (permite mostrar acciones en touch sin hover)
  useEffect(() => {
    if (!editor || editor.isDestroyed || typeof editor.on !== "function") return;
    const sync = () => {
      try {
        const pos = typeof getPos === "function" ? getPos() : undefined;
        if (typeof pos !== "number") return;
        const { from, to } = editor.state.selection;
        const inside = from >= pos && to <= pos + node.nodeSize;
        setIsSelectionInside((prev) => (prev === inside ? prev : inside));
      } catch {
        // ignore
      }
    };
    editor.on("selectionUpdate", sync);
    return () => {
      editor.off("selectionUpdate", sync);
    };
  }, [editor, getPos, node]);

  const isEditable = Boolean(editor?.isEditable);

  const commitAuthor = () => {
    const trimmed = authorDraft.trim();
    updateAttributes({ author: trimmed || null });
    setIsEditingAuthor(false);
  };

  const cancelAuthorEdit = () => {
    setAuthorDraft(author);
    setIsEditingAuthor(false);
  };

  const clearAuthor = () => {
    setAuthorDraft("");
    updateAttributes({ author: null });
    setIsEditingAuthor(false);
  };

  const isActive = Boolean(selected || isSelectionInside || isHovered || isEditingAuthor);
  const showAuthorAction = isEditable && (isActive || Boolean(author));

  return (
    <NodeViewWrapper
      as="blockquote"
      data-node="blockquote"
      data-author={author || undefined}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="editorial-blockquote group relative my-4 border-l-4 border-neon pl-4 py-1"
    >
      <NodeViewContent as="div" className="editorial-blockquote__content" />

      {/* Pie contextual de autoría editorial (totalmente independiente del texto de la cita) */}
      {isEditable ? (
        showAuthorAction && (
          <footer
            contentEditable={false}
            data-testid="blockquote-author-footer"
            className="mt-2 flex items-center gap-1.5 not-italic select-none"
            onMouseDown={(e) => {
              const target = e.target as HTMLElement;
              if (target.tagName !== "INPUT") {
                e.preventDefault();
              }
              e.stopPropagation();
            }}
          >
            {isEditingAuthor ? (
              <div className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--overlay)] px-2 py-0.5 shadow-xs">
                <span className="text-xs font-semibold text-[var(--muted)]">—</span>
                <input
                  type="text"
                  data-testid="blockquote-author-input"
                  aria-label="Autor de la cita"
                  value={authorDraft}
                  onChange={(e) => setAuthorDraft(e.target.value)}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === "Enter") {
                      e.preventDefault();
                      commitAuthor();
                    } else if (e.key === "Escape") {
                      e.preventDefault();
                      cancelAuthorEdit();
                    }
                  }}
                  onBlur={commitAuthor}
                  placeholder="Nombre del autor (opcional)"
                  className="w-52 bg-transparent text-xs font-medium text-[var(--foreground)] placeholder:text-[var(--muted)]/70 focus:outline-none"
                  autoFocus
                />
                <button
                  type="button"
                  data-testid="blockquote-author-save-btn"
                  aria-label="Guardar autor"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    commitAuthor();
                  }}
                  className="rounded p-0.5 text-primary hover:bg-[var(--surface-secondary)] cursor-pointer"
                  title="Confirmar autor"
                >
                  <Check className="h-3.5 w-3.5" />
                </button>
                {author && (
                  <button
                    type="button"
                    data-testid="blockquote-author-clear-btn"
                    aria-label="Quitar autor"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      clearAuthor();
                    }}
                    className="rounded p-0.5 text-[var(--muted)] hover:bg-[var(--surface-secondary)] hover:text-[var(--danger)] cursor-pointer"
                    title="Quitar autor"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ) : author ? (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  data-testid="blockquote-author-display"
                  onClick={() => {
                    setAuthorDraft(author);
                    setIsEditingAuthor(true);
                  }}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-semibold uppercase tracking-wider text-[var(--muted)] hover:bg-[var(--surface-secondary)] hover:text-[var(--foreground)] transition-colors cursor-pointer"
                  title="Haz clic para editar el autor de la cita"
                >
                  <span>— {author}</span>
                </button>
                <button
                  type="button"
                  data-testid="blockquote-author-remove-btn"
                  aria-label="Quitar autor de la cita"
                  onClick={clearAuthor}
                  className={`rounded p-1 text-[var(--muted)] hover:bg-[var(--surface-secondary)] hover:text-[var(--danger)] transition-all cursor-pointer ${
                    isActive ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                  }`}
                  title="Quitar autor"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                data-testid="blockquote-author-add-btn"
                onClick={() => {
                  setAuthorDraft("");
                  setIsEditingAuthor(true);
                }}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-[var(--muted)] hover:bg-[var(--surface-secondary)] hover:text-[var(--foreground)] transition-colors cursor-pointer"
                title="Añadir autor a la cita (opcional)"
              >
                <User className="h-3 w-3" />
                <span>Añadir autor (opcional)</span>
              </button>
            )}
          </footer>
        )
      ) : author ? (
        <footer
          contentEditable={false}
          data-testid="blockquote-author-readonly"
          className="mt-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground not-italic"
        >
          — {author}
        </footer>
      ) : null}
    </NodeViewWrapper>
  );
}
