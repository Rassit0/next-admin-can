"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import { BubbleMenu } from "@tiptap/react/menus";
import type { EditorState } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  Link2,
  Unlink,
  RemoveFormatting,
  Check,
  X,
  Highlighter,
} from "lucide-react";
import {
  resolveRichTextProfile,
  type RichTextProfileConfig,
  type RichTextProfileName,
} from "./config/profiles";
import {
  computeRichTextToolbarState,
  type RichTextToolbarState,
} from "./config/selector";
import { TEXT_COLOR_PALETTE } from "./extensions/text-color";
import { TEXT_HIGHLIGHT_PALETTE } from "./extensions/text-highlight";

export interface RichTextBubbleToolbarProps {
  editor: Editor | null;
  editorState?: RichTextToolbarState | null;
  profile?: RichTextProfileName | RichTextProfileConfig;
  readOnly?: boolean;
  className?: string;
  testId?: string;
  /**
   * Forzar visibilidad en entornos de prueba unitaria sin emulación completa de Floating-UI/selection DOM.
   */
  forceVisible?: boolean;
}

interface BubbleButtonProps {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
  testId?: string;
}

function BubbleButton({
  label,
  active = false,
  disabled = false,
  onClick,
  children,
  testId,
}: BubbleButtonProps) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      data-testid={testId}
      onMouseDown={(e) => {
        // Crítico para preservar el rango de selección en ProseMirror antes de ejecutar el comando
        e.preventDefault();
      }}
      onClick={onClick}
      className={`inline-flex h-7 w-7 items-center justify-center rounded-md text-xs transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-primary ${
        active
          ? "bg-primary text-white shadow-xs"
          : "text-foreground/85 hover:bg-neutral-800/20 hover:text-foreground dark:text-neutral-200 dark:hover:bg-neutral-700/50 dark:hover:text-white"
      } ${disabled ? "cursor-not-allowed opacity-40 hover:bg-transparent" : "cursor-pointer"}`}
    >
      {children}
    </button>
  );
}

function BubbleDivider() {
  return (
    <span
      aria-hidden="true"
      className="mx-0.5 h-4 w-px shrink-0 bg-neutral-300 dark:bg-neutral-700"
    />
  );
}

/**
 * Barra de formato contextual flotante (Bubble Toolbar) estilo Gutenberg.
 * Aparece de manera automática y compacta sobre selecciones activas de texto en el canvas
 * y se oculta cuando no existe selección o cuando se selecciona texto fuera del editor.
 */
export function RichTextBubbleToolbar({
  editor,
  editorState,
  profile: profileInput = "news",
  readOnly = false,
  className = "",
  testId,
  forceVisible = false,
}: RichTextBubbleToolbarProps) {
  const profile = resolveRichTextProfile(profileInput);
  const { features } = profile;

  const state: RichTextToolbarState =
    editorState ?? computeRichTextToolbarState(editor, readOnly);

  const [isLinkPanelOpen, setIsLinkPanelOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [linkNewTab, setLinkNewTab] = useState(true);

  const [isTextColorPanelOpen, setIsTextColorPanelOpen] = useState(false);
  const [customTextColor, setCustomTextColor] = useState("#0d4eab");

  const [isHighlightPanelOpen, setIsHighlightPanelOpen] = useState(false);
  const [customHighlightColor, setCustomHighlightColor] = useState("#fef08a");

  const isAnyPanelOpen = isLinkPanelOpen || isTextColorPanelOpen || isHighlightPanelOpen;
  const isAnyPanelOpenRef = useRef(isAnyPanelOpen);
  useEffect(() => {
    isAnyPanelOpenRef.current = isAnyPanelOpen;
  }, [isAnyPanelOpen]);

  const isDisabled = readOnly || !editor;

  // Cierra paneles secundarios si la selección colapsa o el editor queda inactivo
  useEffect(() => {
    if (!editor) return;
    const handleSelectionUpdate = () => {
      if (editor.state.selection.empty && !isAnyPanelOpenRef.current) {
        setIsLinkPanelOpen(false);
        setIsTextColorPanelOpen(false);
        setIsHighlightPanelOpen(false);
      }
    };
    editor.on("selectionUpdate", handleSelectionUpdate);
    return () => {
      editor.off("selectionUpdate", handleSelectionUpdate);
    };
  }, [editor]);

  const handleToggleLinkPanel = () => {
    if (isDisabled) return;
    if (!isLinkPanelOpen) {
      const currentHref =
        state.linkHref ||
        (editor?.getAttributes("link")?.href as string | undefined) ||
        "";
      const currentTarget =
        state.linkTarget ??
        (editor?.getAttributes("link")?.target as string | null | undefined);
      setLinkUrl(currentHref);
      setLinkNewTab(currentTarget ? currentTarget === "_blank" : true);
      setIsTextColorPanelOpen(false);
      setIsHighlightPanelOpen(false);
      setIsLinkPanelOpen(true);
    } else {
      setIsLinkPanelOpen(false);
    }
  };

  const handleApplyLink = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!editor || readOnly) return;

    const trimmed = linkUrl.trim();
    if (!trimmed) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      setIsLinkPanelOpen(false);
      return;
    }

    const normalizedHref = /^(https?:\/\/|mailto:|tel:|\/|#)/i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;

    if (editor.state.selection.empty && !editor.isActive("link")) {
      editor
        .chain()
        .focus()
        .insertContent({
          type: "text",
          text: trimmed,
          marks: [
            {
              type: "link",
              attrs: {
                href: normalizedHref,
                target: linkNewTab ? "_blank" : null,
                rel: linkNewTab ? "noopener noreferrer" : null,
              },
            },
          ],
        })
        .run();
    } else {
      editor
        .chain()
        .focus()
        .extendMarkRange("link")
        .setLink({
          href: normalizedHref,
          target: linkNewTab ? "_blank" : null,
          rel: linkNewTab ? "noopener noreferrer" : null,
        })
        .run();
    }

    setIsLinkPanelOpen(false);
  };

  const handleRemoveLink = () => {
    if (!editor || readOnly) return;
    editor.chain().focus().extendMarkRange("link").unsetLink().run();
    setLinkUrl("");
    setIsLinkPanelOpen(false);
  };

  const handleClearFormat = () => {
    if (!editor || readOnly) return;
    const chain = editor.chain().focus().unsetAllMarks();

    const commands = editor.commands as Record<string, unknown>;
    if (typeof commands.unsetFontSize === "function") {
      chain.unsetFontSize();
    }
    if (typeof commands.unsetTextColor === "function") {
      chain.unsetTextColor();
    }
    if (typeof commands.unsetTextHighlight === "function") {
      chain.unsetTextHighlight();
    }

    chain.run();
  };

  // Predicado estricto para mostrar la barra flotante sólo en selecciones válidas de texto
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
      if (!activeEditor || activeEditor.isDestroyed || !activeEditor.isEditable) {
        return false;
      }
      // Mantener la barra abierta mientras el usuario interactúa con un panel (link, color, resaltado)
      if (isAnyPanelOpenRef.current) {
        return true;
      }
      const { selection } = activeState;
      if (selection.empty || from === to) {
        return false;
      }
      // No mostrar sobre nodos completos que no correspondan a edición de texto directo (ej. imagen)
      if (activeEditor.isActive("image")) {
        return false;
      }
      // Validar foco en el editor o en el contenedor de la barra
      if (!view.hasFocus()) {
        const activeEl = document.activeElement;
        const isChildOfMenu = activeEl && activeEl.closest("[data-bubble-menu='true']");
        if (!isChildOfMenu) {
          return false;
        }
      }
      return true;
    },
    [],
  );

  const toolbarContent = (
    <div
      data-testid={testId ?? "rich-text-bubble-toolbar"}
      data-bubble-menu="true"
      data-puck-rte-menu="true"
      data-inline="true"
      data-profile={profile.name}
      role="toolbar"
      aria-label="Barra de formato contextual"
      style={{
        backgroundColor: "var(--puck-color-surface, var(--surface, #1e293b))",
      }}
      className={`z-50 flex max-w-[95vw] flex-col gap-1 rounded-lg border border-[var(--border)] p-1 text-foreground shadow-xl backdrop-blur-xs ${className}`.trim()}
    >
      <div className="flex flex-wrap items-center gap-0.5">
        {/* Negrita */}
        <BubbleButton
          label="Negrita (Ctrl+B)"
          testId="rte-btn-bubble-bold"
          active={state.isBold}
          disabled={isDisabled || !state.canBold}
          onClick={() => editor?.chain().focus().toggleBold().run()}
        >
          <Bold className="h-3.5 w-3.5" />
        </BubbleButton>

        {/* Cursiva */}
        <BubbleButton
          label="Cursiva (Ctrl+I)"
          testId="rte-btn-bubble-italic"
          active={state.isItalic}
          disabled={isDisabled || !state.canItalic}
          onClick={() => editor?.chain().focus().toggleItalic().run()}
        >
          <Italic className="h-3.5 w-3.5" />
        </BubbleButton>

        {/* Subrayado */}
        <BubbleButton
          label="Subrayado (Ctrl+U)"
          testId="rte-btn-bubble-underline"
          active={state.isUnderline}
          disabled={isDisabled || !state.canUnderline}
          onClick={() => editor?.chain().focus().toggleUnderline().run()}
        >
          <UnderlineIcon className="h-3.5 w-3.5" />
        </BubbleButton>

        {/* Tachado */}
        {features.strike && (
          <BubbleButton
            label="Tachado"
            testId="rte-btn-bubble-strike"
            active={state.isStrike}
            disabled={isDisabled || !state.canStrike}
            onClick={() => editor?.chain().focus().toggleStrike().run()}
          >
            <Strikethrough className="h-3.5 w-3.5" />
          </BubbleButton>
        )}

        {/* Enlace */}
        {features.link && (
          <>
            <BubbleDivider />
            <BubbleButton
              label={state.isLink ? "Editar enlace" : "Insertar enlace"}
              testId="rte-btn-bubble-link"
              active={state.isLink || isLinkPanelOpen}
              disabled={isDisabled}
              onClick={handleToggleLinkPanel}
            >
              <Link2 className="h-3.5 w-3.5" />
            </BubbleButton>
          </>
        )}

        {/* Color de texto */}
        {features.textColor && (
          <>
            <BubbleDivider />
            <BubbleButton
              label="Color de texto"
              testId="rte-btn-bubble-color"
              active={isTextColorPanelOpen || Boolean(state.textColor)}
              disabled={isDisabled}
              onClick={() => {
                setIsHighlightPanelOpen(false);
                setIsLinkPanelOpen(false);
                setIsTextColorPanelOpen(!isTextColorPanelOpen);
              }}
            >
              <span className="flex flex-col items-center justify-center leading-none">
                <span className="font-serif font-bold text-[13px] leading-tight">A</span>
                <span
                  className="h-1 w-3.5 rounded-xs border border-black/10"
                  style={{
                    backgroundColor: state.textColor || "currentColor",
                  }}
                />
              </span>
            </BubbleButton>
          </>
        )}

        {/* Resaltado */}
        {features.textHighlight && (
          <BubbleButton
            label="Color de resaltado"
            testId="rte-btn-bubble-highlight"
            active={isHighlightPanelOpen || Boolean(state.textHighlight)}
            disabled={isDisabled}
            onClick={() => {
              setIsTextColorPanelOpen(false);
              setIsLinkPanelOpen(false);
              setIsHighlightPanelOpen(!isHighlightPanelOpen);
            }}
          >
            <span className="relative flex items-center justify-center">
              <Highlighter className="h-3.5 w-3.5" />
              {state.textHighlight && (
                <span
                  className="absolute -bottom-1 h-1 w-3.5 rounded-xs"
                  style={{ backgroundColor: state.textHighlight }}
                />
              )}
            </span>
          </BubbleButton>
        )}

        {/* Limpiar formato */}
        {features.clearFormat && (
          <>
            <BubbleDivider />
            <BubbleButton
              label="Limpiar formato"
              testId="rte-btn-bubble-clear-format"
              active={false}
              disabled={isDisabled}
              onClick={handleClearFormat}
            >
              <RemoveFormatting className="h-3.5 w-3.5" />
            </BubbleButton>
          </>
        )}
      </div>

      {/* Mini-panel contextual de enlaces */}
      {features.link && isLinkPanelOpen && (
        <div
          data-testid="rte-bubble-link-panel"
          onMouseDown={(e) => e.stopPropagation()}
          style={{
            backgroundColor: "var(--surface, var(--background))",
          }}
          className="flex flex-wrap items-center gap-1.5 rounded-md border border-[var(--border)] p-1.5 text-xs shadow-xs"
        >
          <input
            type="url"
            aria-label="URL del enlace"
            data-testid="rte-bubble-link-input"
            placeholder="https://ejemplo.org"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleApplyLink();
              } else if (e.key === "Escape") {
                e.preventDefault();
                setIsLinkPanelOpen(false);
              }
            }}
            style={{
              backgroundColor: "var(--field-background, var(--background))",
            }}
            className="h-6 min-w-[140px] flex-1 rounded border border-[var(--border)] px-2 text-xs text-foreground focus:border-primary focus:outline-none"
          />

          <label className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-foreground/80 select-none">
            <input
              type="checkbox"
              data-testid="rte-bubble-link-new-tab"
              checked={linkNewTab}
              onChange={(e) => setLinkNewTab(e.target.checked)}
              className="rounded border-[var(--border)]"
            />
            <span>Pestaña nueva</span>
          </label>

          <button
            type="button"
            data-testid="rte-bubble-link-apply"
            title="Aplicar enlace"
            aria-label="Aplicar enlace"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => handleApplyLink()}
            className="inline-flex h-6 items-center gap-1 rounded bg-primary px-2 text-[11px] font-medium text-white hover:opacity-90"
          >
            <Check className="h-3 w-3" />
            <span>Aplicar</span>
          </button>

          {state.isLink && (
            <button
              type="button"
              data-testid="rte-bubble-link-remove"
              title="Quitar enlace"
              aria-label="Quitar enlace"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleRemoveLink}
              className="inline-flex h-6 items-center gap-1 rounded bg-danger/10 px-2 text-[11px] font-medium text-danger hover:bg-danger/20"
            >
              <Unlink className="h-3 w-3" />
              <span>Quitar</span>
            </button>
          )}

          <button
            type="button"
            data-testid="rte-bubble-link-cancel"
            title="Cancelar"
            aria-label="Cancelar edición de enlace"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setIsLinkPanelOpen(false)}
            className="inline-flex h-6 w-6 items-center justify-center rounded text-foreground/70 hover:bg-neutral-800/20"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Mini-panel contextual de color de texto */}
      {features.textColor && isTextColorPanelOpen && (
        <div
          data-testid="rte-bubble-color-panel"
          onMouseDown={(e) => e.stopPropagation()}
          style={{
            backgroundColor: "var(--surface, var(--background))",
          }}
          className="flex flex-wrap items-center gap-1.5 rounded-md border border-[var(--border)] p-1.5 text-xs shadow-xs"
        >
          <span className="font-semibold text-foreground/80">Color:</span>
          <div className="flex flex-wrap items-center gap-1">
            {TEXT_COLOR_PALETTE.map((swatch) => {
              const isSelected =
                state.textColor?.toLowerCase() === swatch.value.toLowerCase();
              return (
                <button
                  key={swatch.value}
                  type="button"
                  title={swatch.name}
                  aria-label={swatch.name}
                  data-testid={`rte-bubble-color-swatch-${swatch.value}`}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    editor?.chain().focus().setTextColor(swatch.value).run();
                  }}
                  className={`relative h-4.5 w-4.5 rounded-full border border-black/15 shadow-2xs transition-transform hover:scale-110 focus:outline-none ${
                    isSelected ? "ring-2 ring-primary ring-offset-1" : ""
                  }`}
                  style={{ backgroundColor: swatch.value }}
                >
                  {isSelected && (
                    <span className="absolute inset-0 flex items-center justify-center text-[9px] text-white mix-blend-difference font-bold">
                      ✓
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1 border-l border-[var(--border)] pl-1.5">
            <input
              type="color"
              aria-label="Color personalizado"
              data-testid="rte-bubble-color-picker"
              value={customTextColor.startsWith("#") ? customTextColor : "#0d4eab"}
              onChange={(e) => setCustomTextColor(e.target.value)}
              className="h-5 w-5 cursor-pointer rounded border border-[var(--border)] bg-transparent p-0"
            />
            <input
              type="text"
              aria-label="Valor hexadecimal de color"
              data-testid="rte-bubble-color-input"
              value={customTextColor}
              onChange={(e) => setCustomTextColor(e.target.value)}
              placeholder="#0d4eab"
              className="h-5 w-18 rounded border border-[var(--border)] px-1 text-[10px] font-mono text-foreground focus:border-primary focus:outline-none"
            />
            <button
              type="button"
              data-testid="rte-bubble-btn-apply-color"
              title="Aplicar color"
              aria-label="Aplicar color"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                if (customTextColor.trim()) {
                  editor?.chain().focus().setTextColor(customTextColor.trim()).run();
                }
              }}
              className="inline-flex h-5 items-center rounded bg-primary px-1.5 text-[10px] font-medium text-white hover:opacity-90"
            >
              OK
            </button>
          </div>

          <button
            type="button"
            data-testid="rte-bubble-btn-reset-color"
            title="Restablecer color"
            aria-label="Restablecer color"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              editor?.chain().focus().unsetTextColor().run();
            }}
            className="inline-flex h-5 items-center rounded bg-[var(--default)] px-1.5 text-[10px] font-medium text-foreground hover:bg-[var(--default)]/80"
          >
            Reset
          </button>

          <button
            type="button"
            data-testid="rte-bubble-color-close"
            title="Cerrar panel de color"
            aria-label="Cerrar panel de color"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setIsTextColorPanelOpen(false)}
            className="ml-auto inline-flex h-5 w-5 items-center justify-center rounded text-foreground/70 hover:bg-neutral-800/20"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Mini-panel contextual de resaltado */}
      {features.textHighlight && isHighlightPanelOpen && (
        <div
          data-testid="rte-bubble-highlight-panel"
          onMouseDown={(e) => e.stopPropagation()}
          style={{
            backgroundColor: "var(--surface, var(--background))",
          }}
          className="flex flex-wrap items-center gap-1.5 rounded-md border border-[var(--border)] p-1.5 text-xs shadow-xs"
        >
          <span className="font-semibold text-foreground/80">Resaltado:</span>
          <div className="flex flex-wrap items-center gap-1">
            {TEXT_HIGHLIGHT_PALETTE.map((swatch) => {
              const isSelected =
                state.textHighlight?.toLowerCase() === swatch.value.toLowerCase();
              return (
                <button
                  key={swatch.value}
                  type="button"
                  title={swatch.name}
                  aria-label={swatch.name}
                  data-testid={`rte-bubble-highlight-swatch-${swatch.value}`}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    editor?.chain().focus().setTextHighlight(swatch.value).run();
                  }}
                  className={`relative h-4.5 w-4.5 rounded-full border border-black/15 shadow-2xs transition-transform hover:scale-110 focus:outline-none ${
                    isSelected ? "ring-2 ring-primary ring-offset-1" : ""
                  }`}
                  style={{ backgroundColor: swatch.value }}
                >
                  {isSelected && (
                    <span className="absolute inset-0 flex items-center justify-center text-[9px] text-foreground font-bold">
                      ✓
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1 border-l border-[var(--border)] pl-1.5">
            <input
              type="color"
              aria-label="Color de resaltado personalizado"
              data-testid="rte-bubble-highlight-picker"
              value={customHighlightColor.startsWith("#") ? customHighlightColor : "#fef08a"}
              onChange={(e) => setCustomHighlightColor(e.target.value)}
              className="h-5 w-5 cursor-pointer rounded border border-[var(--border)] bg-transparent p-0"
            />
            <input
              type="text"
              aria-label="Valor hexadecimal de resaltado"
              data-testid="rte-bubble-highlight-input"
              value={customHighlightColor}
              onChange={(e) => setCustomHighlightColor(e.target.value)}
              placeholder="#fef08a"
              className="h-5 w-18 rounded border border-[var(--border)] px-1 text-[10px] font-mono text-foreground focus:border-primary focus:outline-none"
            />
            <button
              type="button"
              data-testid="rte-bubble-btn-apply-highlight"
              title="Aplicar resaltado"
              aria-label="Aplicar resaltado"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                if (customHighlightColor.trim()) {
                  editor?.chain().focus().setTextHighlight(customHighlightColor.trim()).run();
                }
              }}
              className="inline-flex h-5 items-center rounded bg-primary px-1.5 text-[10px] font-medium text-white hover:opacity-90"
            >
              OK
            </button>
          </div>

          <button
            type="button"
            data-testid="rte-bubble-btn-reset-highlight"
            title="Quitar resaltado"
            aria-label="Quitar resaltado"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              editor?.chain().focus().unsetTextHighlight().run();
            }}
            className="inline-flex h-5 items-center rounded bg-[var(--default)] px-1.5 text-[10px] font-medium text-foreground hover:bg-[var(--default)]/80"
          >
            Quitar
          </button>

          <button
            type="button"
            data-testid="rte-bubble-highlight-close"
            title="Cerrar panel de resaltado"
            aria-label="Cerrar panel de resaltado"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setIsHighlightPanelOpen(false)}
            className="ml-auto inline-flex h-5 w-5 items-center justify-center rounded text-foreground/70 hover:bg-neutral-800/20"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}
    </div>
  );

  // Si no hay editor o está forzada la visibilidad en test, renderizar directamente
  if (!editor || forceVisible) {
    return toolbarContent;
  }

  return (
    <BubbleMenu
      editor={editor}
      shouldShow={shouldShow}
      updateDelay={100}
      options={{
        strategy: "fixed",
        placement: "top",
        offset: 8,
        flip: true,
        shift: true,
      }}
    >
      {toolbarContent}
    </BubbleMenu>
  );
}

