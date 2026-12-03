"use client";

import React, { useState, useRef, useEffect, useCallback, useMemo } from "react";
import type { Editor } from "@tiptap/react";
import { posToDOMRect } from "@tiptap/core";
import { autoUpdate, getOverflowAncestors } from "@floating-ui/dom";
import { BubbleMenu } from "@tiptap/react/menus";
import { PluginKey } from "@tiptap/pm/state";
import type { EditorState } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  Baseline,
  Highlighter,
  Quote,
  Link2,
  Unlink,
  RemoveFormatting,
} from "lucide-react";
import type { DocumentFeatures } from "./types/editor-api";
import { isValidLinkHref } from "./types/document-schema";
import {
  DOCUMENT_COLOR_PALETTE,
  DOCUMENT_HIGHLIGHT_PALETTE,
} from "./extensions/marks";

export const documentBubbleMenuPluginKey = new PluginKey("documentBubbleMenu");

interface BubbleMenuPluginView {
  pluginKey?: unknown;
  updatePosition?: () => void;
  getShouldShow?: () => boolean;
  isVisible?: boolean;
}

export interface DocumentBubbleToolbarProps {
  editor: Editor | null;
  features: Partial<DocumentFeatures>;
  readOnly?: boolean;
  className?: string;
  testId?: string;
  forceVisible?: boolean;
}

export function DocumentBubbleToolbar({
  editor,
  features,
  readOnly = false,
  className = "",
  testId = "document-bubble-toolbar",
  forceVisible = false,
}: DocumentBubbleToolbarProps) {
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [showHighlightPicker, setShowHighlightPicker] = useState(false);
  const [showLinkPopover, setShowLinkPopover] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);

  const colorPickerRef = useRef<HTMLDivElement>(null);
  const highlightPickerRef = useRef<HTMLDivElement>(null);
  const linkPopoverRef = useRef<HTMLDivElement>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  // Cerrar pickers al hacer clic o toque fuera (mouse + touch)
  useEffect(() => {
    function handleClickOutside(event: Event) {
      const target = event.target as Node | null;
      if (!target) return;
      if (colorPickerRef.current && !colorPickerRef.current.contains(target)) {
        setShowColorPicker(false);
      }
      if (highlightPickerRef.current && !highlightPickerRef.current.contains(target)) {
        setShowHighlightPicker(false);
      }
      if (linkPopoverRef.current && !linkPopoverRef.current.contains(target)) {
        setShowLinkPopover(false);
      }
    }
    document.addEventListener("pointerdown", handleClickOutside);
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("pointerdown", handleClickOutside);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  // Obtiene la instancia subyacente de BubbleMenuView de TipTap para actualización directa
  const getBubbleMenuView = useCallback((): BubbleMenuPluginView | null => {
    if (!editor || editor.isDestroyed || !editor.view) return null;
    const viewWithPlugins = editor.view as unknown as { pluginViews?: BubbleMenuPluginView[] };
    const pluginViews = viewWithPlugins.pluginViews;
    if (!pluginViews) return null;
    return (
      pluginViews.find(
        (pv) =>
          pv.pluginKey === documentBubbleMenuPluginKey ||
          (typeof pv.updatePosition === "function" && typeof pv.getShouldShow === "function")
      ) ?? null
    );
  }, [editor]);

  // Actualización inmediata de la posición de la barra contextual sin transacciones ProseMirror
  const updatePositionDirectly = useCallback(() => {
    if (!editor || editor.isDestroyed || !editor.view) return;
    const bubbleView = getBubbleMenuView();
    if (bubbleView && (bubbleView.isVisible || !editor.state.selection.empty || forceVisible)) {
      bubbleView.updatePosition?.();
    }
  }, [editor, forceVisible, getBubbleMenuView]);

  // Sincronización continua de posicionamiento durante scroll y resize
  useEffect(() => {
    if (!editor || editor.isDestroyed || !editor.view) return;

    let rafId: number | null = null;
    const scheduleUpdate = () => {
      if (rafId !== null) return;
      rafId = requestAnimationFrame(() => {
        rafId = null;
        updatePositionDirectly();
      });
    };

    // 1. Escuchar scroll, resize y visualViewport (teclado virtual en móvil/tablet)
    window.addEventListener("scroll", scheduleUpdate, { capture: true, passive: true });
    window.addEventListener("resize", scheduleUpdate, { passive: true });
    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    if (vv) {
      vv.addEventListener("resize", scheduleUpdate);
      vv.addEventListener("scroll", scheduleUpdate);
    }

    // 2. Escuchar scroll y resize directamente en todos los ancestros con overflow detectados por Floating UI
    let overflowAncestors: ReturnType<typeof getOverflowAncestors> = [];
    try {
      if (editor.view?.dom) {
        overflowAncestors = getOverflowAncestors(editor.view.dom);
        overflowAncestors.forEach((ancestor) => {
          ancestor.addEventListener("scroll", scheduleUpdate, { passive: true });
          ancestor.addEventListener("resize", scheduleUpdate, { passive: true });
        });
      }
    } catch {
      // Entornos sin soporte de overflowAncestors (ej. pruebas JSDOM mínimas)
    }

    // 3. Integración de autoUpdate de Floating UI con el elemento de menú si está montado
    let autoUpdateCleanup: (() => void) | null = null;
    if (menuContainerRef.current) {
      const virtualElement = {
        getBoundingClientRect: () => {
          if (!editor || editor.isDestroyed || editor.state.selection.empty) {
            return new DOMRect(0, 0, 0, 0);
          }
          try {
            return posToDOMRect(editor.view, editor.state.selection.from, editor.state.selection.to);
          } catch {
            return new DOMRect(0, 0, 0, 0);
          }
        },
      };

      try {
        autoUpdateCleanup = autoUpdate(virtualElement, menuContainerRef.current, scheduleUpdate, {
          ancestorScroll: true,
          ancestorResize: true,
          elementResize: true,
        });
      } catch {
        // En caso de que el entorno no soporte ResizeObserver
      }
    }

    return () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
      window.removeEventListener("scroll", scheduleUpdate, { capture: true });
      window.removeEventListener("resize", scheduleUpdate);
      if (vv) {
        vv.removeEventListener("resize", scheduleUpdate);
        vv.removeEventListener("scroll", scheduleUpdate);
      }
      overflowAncestors.forEach((ancestor) => {
        ancestor.removeEventListener("scroll", scheduleUpdate);
        ancestor.removeEventListener("resize", scheduleUpdate);
      });
      if (autoUpdateCleanup) {
        autoUpdateCleanup();
      }
    };
  }, [editor, updatePositionDirectly]);

  // Forzar actualización ante transacciones y cambios de selección
  const [, setForceUpdate] = useState(0);
  useEffect(() => {
    if (!editor) return;
    const update = () => setForceUpdate((n) => n + 1);
    editor.on("selectionUpdate", update);
    editor.on("transaction", update);
    return () => {
      editor.off("selectionUpdate", update);
      editor.off("transaction", update);
    };
  }, [editor]);

  // Cierra subpaneles cuando la selección colapsa y limpia preview
  useEffect(() => {
    if (!editor) return;
    const handleSelection = () => {
      if (editor.state.selection.empty) {
        setShowColorPicker(false);
        setShowHighlightPicker(false);
        setShowLinkPopover(false);
        editor.commands.clearFormatPreview();
      }
    };
    editor.on("selectionUpdate", handleSelection);
    return () => {
      editor.off("selectionUpdate", handleSelection);
      editor.commands.clearFormatPreview?.();
    };
  }, [editor]);

  const handleOpenLinkPopover = () => {
    if (!editor) return;
    const previousUrl = (editor.getAttributes("link")?.href as string) || "";
    setLinkUrl(previousUrl);
    setLinkError(null);
    setShowLinkPopover(!showLinkPopover);
    setShowColorPicker(false);
    setShowHighlightPicker(false);
  };

  const handleApplyLink = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!editor || readOnly) return;

    const trimmed = linkUrl.trim();
    if (!trimmed) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      setShowLinkPopover(false);
      setLinkError(null);
      return;
    }

    if (!isValidLinkHref(trimmed)) {
      setLinkError("URL no válida o protocolo no permitido. Use https://...");
      return;
    }

    editor
      .chain()
      .focus()
      .extendMarkRange("link")
      .setLink({ href: trimmed })
      .run();
    setShowLinkPopover(false);
    setLinkError(null);
  };

  const handleRemoveLink = () => {
    if (!editor || readOnly) return;
    editor.chain().focus().extendMarkRange("link").unsetLink().run();
    setLinkUrl("");
    setLinkError(null);
    setShowLinkPopover(false);
  };

  const shouldShow = useCallback(
    ({
      editor: activeEditor,
      view,
      state: activeState,
      from,
      to,
    }: {
      editor: Editor;
      view: EditorView;
      state: EditorState;
      from: number;
      to: number;
    }) => {
      if (forceVisible) return true;
      if (!activeEditor || activeEditor.isDestroyed || !activeEditor.isEditable || readOnly) {
        return false;
      }
      if (showColorPicker || showHighlightPicker || showLinkPopover) {
        return true;
      }
      const { selection } = activeState;
      if (selection.empty || from === to) {
        return false;
      }
      if (activeEditor.isActive("documentImage") || activeEditor.isActive("image")) {
        return false;
      }
      if (!view.hasFocus()) {
        const activeEl = typeof document !== "undefined" ? document.activeElement : null;
        const isChildOfMenu = activeEl && activeEl.closest("[data-bubble-menu='true']");
        if (!isChildOfMenu) {
          return false;
        }
      }
      return true;
    },
    [forceVisible, readOnly, showColorPicker, showHighlightPicker, showLinkPopover],
  );

  const bubbleMenuOptions = useMemo(
    () => ({
      strategy: "fixed" as const,
      placement: "top" as const,
      offset: 8,
      flip: { padding: 8 },
      shift: { padding: 8 },
      hide: true,
    }),
    [],
  );

  const buttonBase =
    "inline-flex items-center justify-center min-w-[34px] min-h-[34px] sm:min-w-[28px] sm:min-h-[28px] p-1.5 rounded-md text-[var(--foreground)] hover:bg-[var(--surface-secondary)] transition-colors disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer";
  const buttonActive = "bg-primary/15 text-primary font-semibold hover:bg-primary/20";

  const isEditorActive = Boolean(editor && !editor.isDestroyed);

  const toolbarContent = (
    <div
      data-testid={testId}
      data-bubble-menu="true"
      role="toolbar"
      aria-label="Barra de formato contextual flotante"
      onMouseDown={(e) => {
        const target = e.target as HTMLElement | null;
        if (target && target.tagName !== "INPUT" && target.tagName !== "TEXTAREA") {
          e.preventDefault();
        }
        e.stopPropagation();
      }}
      className={`z-50 flex flex-col gap-1 rounded-xl border border-[var(--border)] bg-[var(--overlay)] p-1 text-[var(--overlay-foreground)] shadow-2xl ring-1 ring-black/10 [.dark_&]:ring-white/10 max-w-[calc(100vw-16px)] select-none ${className}`.trim()}
    >
      <div className="flex flex-wrap items-center justify-center gap-0.5">
        {/* Negrita */}
        {features.bold && (
          <button
            type="button"
            data-testid="bubble-btn-bold"
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onMouseEnter={() => editor?.commands.setFormatPreview({ type: "bold" })}
            onMouseLeave={() => editor?.commands.clearFormatPreview()}
            onFocus={() => editor?.commands.setFormatPreview({ type: "bold" })}
            onBlur={() => editor?.commands.clearFormatPreview()}
            onClick={() => {
              editor?.commands.clearFormatPreview();
              editor?.chain().focus().toggleBold().run();
            }}
            disabled={readOnly || !isEditorActive || !editor?.can().toggleBold()}
            aria-label="Negrita"
            aria-pressed={editor?.isActive("bold")}
            className={`${buttonBase} ${editor?.isActive("bold") ? buttonActive : ""}`}
            title="Negrita (Ctrl+B)"
          >
            <Bold className="w-4 h-4" />
          </button>
        )}

        {/* Cursiva */}
        {features.italic && (
          <button
            type="button"
            data-testid="bubble-btn-italic"
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onMouseEnter={() => editor?.commands.setFormatPreview({ type: "italic" })}
            onMouseLeave={() => editor?.commands.clearFormatPreview()}
            onFocus={() => editor?.commands.setFormatPreview({ type: "italic" })}
            onBlur={() => editor?.commands.clearFormatPreview()}
            onClick={() => {
              editor?.commands.clearFormatPreview();
              editor?.chain().focus().toggleItalic().run();
            }}
            disabled={readOnly || !isEditorActive || !editor?.can().toggleItalic()}
            aria-label="Cursiva"
            aria-pressed={editor?.isActive("italic")}
            className={`${buttonBase} ${editor?.isActive("italic") ? buttonActive : ""}`}
            title="Cursiva (Ctrl+I)"
          >
            <Italic className="w-4 h-4" />
          </button>
        )}

        {/* Subrayado */}
        {features.underline && (
          <button
            type="button"
            data-testid="bubble-btn-underline"
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onMouseEnter={() => editor?.commands.setFormatPreview({ type: "underline" })}
            onMouseLeave={() => editor?.commands.clearFormatPreview()}
            onFocus={() => editor?.commands.setFormatPreview({ type: "underline" })}
            onBlur={() => editor?.commands.clearFormatPreview()}
            onClick={() => {
              editor?.commands.clearFormatPreview();
              editor?.chain().focus().toggleUnderline().run();
            }}
            disabled={readOnly || !isEditorActive || !editor?.can().toggleUnderline()}
            aria-label="Subrayado"
            aria-pressed={editor?.isActive("underline")}
            className={`${buttonBase} ${editor?.isActive("underline") ? buttonActive : ""}`}
            title="Subrayado (Ctrl+U)"
          >
            <UnderlineIcon className="w-4 h-4" />
          </button>
        )}

        {/* Tachado */}
        {features.strike && (
          <button
            type="button"
            data-testid="bubble-btn-strike"
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onMouseEnter={() => editor?.commands.setFormatPreview({ type: "strike" })}
            onMouseLeave={() => editor?.commands.clearFormatPreview()}
            onFocus={() => editor?.commands.setFormatPreview({ type: "strike" })}
            onBlur={() => editor?.commands.clearFormatPreview()}
            onClick={() => {
              editor?.commands.clearFormatPreview();
              editor?.chain().focus().toggleStrike().run();
            }}
            disabled={readOnly || !isEditorActive || !editor?.can().toggleStrike()}
            aria-label="Tachado"
            aria-pressed={editor?.isActive("strike")}
            className={`${buttonBase} ${editor?.isActive("strike") ? buttonActive : ""}`}
            title="Tachado"
          >
            <Strikethrough className="w-4 h-4" />
          </button>
        )}

        {(features.textColor || features.textHighlight) && (
          <div className="h-4 w-[1px] bg-border mx-0.5" aria-hidden="true" />
        )}

        {/* Color de texto */}
        {features.textColor && (
          <div className="relative" ref={colorPickerRef}>
            <button
              type="button"
              data-testid="bubble-btn-color"
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onClick={() => {
                const next = !showColorPicker;
                setShowColorPicker(next);
                setShowHighlightPicker(false);
                setShowLinkPopover(false);
                if (!next) editor?.commands.clearFormatPreview();
              }}
              disabled={readOnly || !isEditorActive}
              aria-label="Color de texto"
              aria-expanded={showColorPicker}
              className={`${buttonBase} ${editor?.isActive("textColor") ? buttonActive : ""}`}
              title="Color de texto"
            >
              <Baseline className="w-4 h-4" />
            </button>

            {showColorPicker && (
              <div
                className="absolute top-full left-0 mt-1 p-2 bg-[var(--overlay)] text-[var(--overlay-foreground)] rounded-xl shadow-2xl border border-[var(--border)] ring-1 ring-black/10 [.dark_&]:ring-white/10 z-50 grid grid-cols-4 gap-1.5 w-44 max-w-[calc(100vw-16px)]"
                role="dialog"
                aria-label="Paleta de colores de texto"
              >
                {DOCUMENT_COLOR_PALETTE.map((swatch) => (
                  <button
                    key={swatch.value}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                    }}
                    onMouseEnter={() =>
                      editor?.commands.setFormatPreview({ type: "textColor", color: swatch.value })
                    }
                    onMouseLeave={() => editor?.commands.clearFormatPreview()}
                    onFocus={() =>
                      editor?.commands.setFormatPreview({ type: "textColor", color: swatch.value })
                    }
                    onBlur={() => editor?.commands.clearFormatPreview()}
                    onClick={() => {
                      editor?.commands.clearFormatPreview();
                      if (swatch.value === "inherit") {
                        editor?.chain().focus().unsetTextColor().run();
                      } else {
                        editor?.chain().focus().setTextColor(swatch.value).run();
                      }
                      setShowColorPicker(false);
                    }}
                    className="w-8 h-8 rounded border border-border flex items-center justify-center hover:scale-105 transition-transform"
                    style={{ backgroundColor: swatch.value === "inherit" ? "transparent" : swatch.value }}
                    title={swatch.name}
                  >
                    {swatch.value === "inherit" && (
                      <span className="text-[10px] text-muted-foreground font-semibold">Auto</span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Color de resaltado */}
        {features.textHighlight && (
          <div className="relative" ref={highlightPickerRef}>
            <button
              type="button"
              data-testid="bubble-btn-highlight"
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onClick={() => {
                const next = !showHighlightPicker;
                setShowHighlightPicker(next);
                setShowColorPicker(false);
                setShowLinkPopover(false);
                if (!next) editor?.commands.clearFormatPreview();
              }}
              disabled={readOnly || !isEditorActive}
              aria-label="Resaltado de texto"
              aria-expanded={showHighlightPicker}
              className={`${buttonBase} ${editor?.isActive("textHighlight") ? buttonActive : ""}`}
              title="Color de resaltado"
            >
              <Highlighter className="w-4 h-4" />
            </button>

            {showHighlightPicker && (
              <div
                className="absolute top-full left-0 mt-1 p-2 bg-[var(--overlay)] text-[var(--overlay-foreground)] rounded-xl shadow-2xl border border-[var(--border)] ring-1 ring-black/10 [.dark_&]:ring-white/10 z-50 grid grid-cols-4 gap-1.5 w-44 max-w-[calc(100vw-16px)]"
                role="dialog"
                aria-label="Paleta de resaltado"
              >
                {DOCUMENT_HIGHLIGHT_PALETTE.map((swatch) => (
                  <button
                    key={swatch.value}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                    }}
                    onMouseEnter={() =>
                      editor?.commands.setFormatPreview({
                        type: "textHighlight",
                        color: swatch.value,
                      })
                    }
                    onMouseLeave={() => editor?.commands.clearFormatPreview()}
                    onFocus={() =>
                      editor?.commands.setFormatPreview({
                        type: "textHighlight",
                        color: swatch.value,
                      })
                    }
                    onBlur={() => editor?.commands.clearFormatPreview()}
                    onClick={() => {
                      editor?.commands.clearFormatPreview();
                      if (swatch.value === "transparent") {
                        editor?.chain().focus().unsetTextHighlight().run();
                      } else {
                        editor?.chain().focus().setTextHighlight(swatch.value).run();
                      }
                      setShowHighlightPicker(false);
                    }}
                    className="w-8 h-8 rounded border border-border flex items-center justify-center hover:scale-105 transition-transform"
                    style={{ backgroundColor: swatch.value === "transparent" ? "transparent" : swatch.value }}
                    title={swatch.name}
                  >
                    {swatch.value === "transparent" && (
                      <span className="text-[10px] text-muted-foreground font-semibold">Sin</span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {(features.blockquote || features.link) && (
          <div className="h-4 w-[1px] bg-border mx-0.5" aria-hidden="true" />
        )}

        {/* Cita en bloque */}
        {features.blockquote && (
          <button
            type="button"
            data-testid="bubble-btn-blockquote"
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onMouseEnter={() => editor?.commands.setFormatPreview({ type: "blockquote" })}
            onMouseLeave={() => editor?.commands.clearFormatPreview()}
            onFocus={() => editor?.commands.setFormatPreview({ type: "blockquote" })}
            onBlur={() => editor?.commands.clearFormatPreview()}
            onClick={() => {
              editor?.commands.clearFormatPreview();
              editor?.chain().focus().toggleBlockquote().run();
            }}
            disabled={readOnly || !isEditorActive}
            aria-label="Cita en bloque"
            aria-pressed={editor?.isActive("blockquote")}
            className={`${buttonBase} ${editor?.isActive("blockquote") ? buttonActive : ""}`}
            title="Cita en bloque"
          >
            <Quote className="w-4 h-4" />
          </button>
        )}

        {/* Enlace editorial */}
        {features.link && (
          <div className="relative" ref={linkPopoverRef}>
            <button
              type="button"
              data-testid="bubble-btn-link"
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onClick={handleOpenLinkPopover}
              disabled={readOnly || !isEditorActive}
              aria-label="Insertar o editar enlace"
              aria-pressed={editor?.isActive("link")}
              aria-expanded={showLinkPopover}
              className={`${buttonBase} ${editor?.isActive("link") ? buttonActive : ""}`}
              title="Insertar o editar enlace (Ctrl+K)"
            >
              <Link2 className="w-4 h-4" />
            </button>

            {showLinkPopover && (
              <div
                className="absolute top-full left-1/2 -translate-x-1/2 mt-1.5 p-3 bg-[var(--overlay)] text-[var(--overlay-foreground)] rounded-xl shadow-2xl border border-[var(--border)] ring-1 ring-black/10 [.dark_&]:ring-white/10 z-50 w-72 max-w-[calc(100vw-24px)]"
                role="dialog"
                aria-label="Configuración de enlace"
              >
                <form onSubmit={handleApplyLink} className="space-y-2">
                  <div className="text-xs font-semibold text-[var(--foreground)]">Enlace editorial</div>
                  <input
                    type="text"
                    data-testid="bubble-link-input"
                    value={linkUrl}
                    onChange={(e) => {
                      setLinkUrl(e.target.value);
                      if (linkError) setLinkError(null);
                    }}
                    placeholder="https://ejemplo.com o /ruta"
                    className={`w-full px-2.5 py-1.5 text-xs rounded border bg-[var(--surface-secondary)] focus:outline-none focus:ring-2 text-[var(--foreground)] ${
                      linkError ? "border-[var(--danger)] focus:ring-[var(--danger)]" : "border-[var(--border)] focus:ring-primary"
                    }`}
                    autoFocus
                  />
                  {linkError && (
                    <p className="text-[11px] text-[var(--danger)] font-medium">{linkError}</p>
                  )}
                  <div className="flex items-center justify-between gap-2 pt-1">
                    {editor?.isActive("link") ? (
                      <button
                        type="button"
                        data-testid="bubble-btn-remove-link"
                        onClick={handleRemoveLink}
                        className="px-2 py-1 text-xs text-[var(--danger)] hover:bg-[var(--danger)]/10 rounded flex items-center gap-1 cursor-pointer"
                        title="Eliminar enlace"
                      >
                        <Unlink className="w-3.5 h-3.5" />
                        Quitar
                      </button>
                    ) : <div />}
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setShowLinkPopover(false)}
                        className="px-2.5 py-1 text-xs text-[var(--muted)] hover:bg-[var(--surface-secondary)] rounded cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        data-testid="bubble-btn-apply-link"
                        className="px-2.5 py-1 text-xs bg-primary text-white font-medium rounded hover:bg-primary/90 cursor-pointer"
                      >
                        Aplicar
                      </button>
                    </div>
                  </div>
                </form>
              </div>
            )}
          </div>
        )}

        {/* Limpiar formato */}
        {features.clearFormat && (
          <>
            <div className="h-4 w-[1px] bg-border mx-0.5" aria-hidden="true" />
            <button
              type="button"
              data-testid="bubble-btn-clear-format"
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onClick={() => editor?.chain().focus().unsetAllMarks().clearNodes().run()}
              disabled={readOnly || !isEditorActive}
              aria-label="Limpiar formato"
              className={buttonBase}
              title="Limpiar formato"
            >
              <RemoveFormatting className="w-4 h-4" />
            </button>
          </>
        )}
      </div>
    </div>
  );

  if (!editor || forceVisible) {
    return toolbarContent;
  }

  return (
    <BubbleMenu
      ref={menuContainerRef}
      editor={editor}
      pluginKey={documentBubbleMenuPluginKey}
      shouldShow={shouldShow}
      updateDelay={0}
      resizeDelay={0}
      className="document-bubble-menu-portal"
      style={{
        zIndex: 9999,
        pointerEvents: "auto",
      }}
      data-bubble-menu="true"
      options={bubbleMenuOptions}
    >
      {toolbarContent}
    </BubbleMenu>
  );
}
