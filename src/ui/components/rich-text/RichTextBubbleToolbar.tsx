"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import { posToDOMRect } from "@tiptap/core";
import { BubbleMenu } from "@tiptap/react/menus";
import type { VirtualElement } from "@floating-ui/dom";
import { PluginKey } from "@tiptap/pm/state";
import type { EditorState } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  List,
  ListOrdered,
  Quote,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  MoveVertical,
  Baseline,
  IndentDecrease,
  IndentIncrease,
  ChevronDown,
  Link2,
  Unlink,
  RemoveFormatting,
  Check,
  X,
  Highlighter,
} from "lucide-react";
import {
  resolveRichTextProfile,
  type RichTextAlignment,
  type RichTextProfileConfig,
  type RichTextProfileName,
} from "./config/profiles";
import {
  computeRichTextToolbarState,
  type RichTextToolbarState,
} from "./config/selector";
import { FONT_SIZE_PRESETS } from "./extensions/font-size";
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

const ALIGNMENT_META: Record<
  RichTextAlignment,
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  left: { label: "Alinear a la izquierda", icon: AlignLeft },
  center: { label: "Centrar", icon: AlignCenter },
  right: { label: "Alinear a la derecha", icon: AlignRight },
  justify: { label: "Justificar", icon: AlignJustify },
};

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
        // Crítico: previene que mousedown desplace el foco fuera de ProseMirror
        e.preventDefault();
        e.stopPropagation();
      }}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onClick();
      }}
      className={`inline-flex h-7 w-7 items-center justify-center rounded-md text-xs font-medium transition-all focus:outline-none focus-visible:ring-1 focus-visible:ring-primary ${
        active
          ? "bg-primary text-white shadow-xs font-semibold hover:bg-primary/90"
          : "text-foreground/80 hover:bg-neutral-100 hover:text-foreground dark:text-neutral-200 dark:hover:bg-neutral-800 dark:hover:text-white"
      } ${disabled ? "cursor-not-allowed opacity-35 hover:bg-transparent" : "cursor-pointer"}`}
    >
      {children}
    </button>
  );
}

function BubbleDivider() {
  return (
    <span
      aria-hidden="true"
      className="mx-1 h-4 w-px shrink-0 bg-neutral-200 dark:bg-neutral-700/80"
    />
  );
}

/**
 * Clave de plugin unificada y estable para el control de la Bubble Toolbar en ProseMirror.
 */
export const richTextBubbleMenuPluginKey = new PluginKey("richTextBubbleMenu");

/**
 * Barra de formato contextual flotante (Bubble Toolbar) estilo Gutenberg y Microsoft Word.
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

  const [isFontSizePanelOpen, setIsFontSizePanelOpen] = useState(false);
  const [customFontSize, setCustomFontSize] = useState("");

  const [isLineHeightPanelOpen, setIsLineHeightPanelOpen] = useState(false);

  const [isSpacingPanelOpen, setIsSpacingPanelOpen] = useState(false);

  const isAnyPanelOpen =
    isLinkPanelOpen ||
    isTextColorPanelOpen ||
    isHighlightPanelOpen ||
    isFontSizePanelOpen ||
    isLineHeightPanelOpen ||
    isSpacingPanelOpen;

  const isAnyPanelOpenRef = useRef(isAnyPanelOpen);
  useEffect(() => {
    isAnyPanelOpenRef.current = isAnyPanelOpen;
  }, [isAnyPanelOpen]);

  const isDisabled = readOnly || !editor;

  const closeAllPanels = () => {
    setIsLinkPanelOpen(false);
    setIsTextColorPanelOpen(false);
    setIsHighlightPanelOpen(false);
    setIsFontSizePanelOpen(false);
    setIsLineHeightPanelOpen(false);
    setIsSpacingPanelOpen(false);
  };

  // Cierra paneles secundarios si la selección colapsa o el editor queda inactivo
  useEffect(() => {
    if (!editor) return;
    const handleSelectionUpdate = () => {
      if (editor.state.selection.empty && !isAnyPanelOpenRef.current) {
        setIsLinkPanelOpen(false);
        setIsTextColorPanelOpen(false);
        setIsHighlightPanelOpen(false);
        setIsFontSizePanelOpen(false);
        setIsLineHeightPanelOpen(false);
        setIsSpacingPanelOpen(false);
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
      closeAllPanels();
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

  const handleToggleTextColorPanel = () => {
    if (isDisabled) return;
    if (!isTextColorPanelOpen) {
      closeAllPanels();
      setIsTextColorPanelOpen(true);
    } else {
      setIsTextColorPanelOpen(false);
    }
  };

  const handleToggleHighlightPanel = () => {
    if (isDisabled) return;
    if (!isHighlightPanelOpen) {
      closeAllPanels();
      setIsHighlightPanelOpen(true);
    } else {
      setIsHighlightPanelOpen(false);
    }
  };

  const handleToggleFontSizePanel = () => {
    if (isDisabled) return;
    if (!isFontSizePanelOpen) {
      closeAllPanels();
      setCustomFontSize(state.fontSize || "");
      setIsFontSizePanelOpen(true);
    } else {
      setIsFontSizePanelOpen(false);
    }
  };

  const handleApplyCustomFontSize = () => {
    if (!editor || readOnly) return;
    const trimmed = customFontSize.trim();
    if (!trimmed) {
      editor.chain().focus().unsetFontSize().run();
    } else {
      const normalized = /^\d+$/.test(trimmed) ? `${trimmed}px` : trimmed;
      editor.chain().focus().setFontSize(normalized).run();
    }
  };

  const handleToggleLineHeightPanel = () => {
    if (isDisabled) return;
    if (!isLineHeightPanelOpen) {
      closeAllPanels();
      setIsLineHeightPanelOpen(true);
    } else {
      setIsLineHeightPanelOpen(false);
    }
  };

  const handleToggleSpacingPanel = () => {
    if (isDisabled) return;
    if (!isSpacingPanelOpen) {
      closeAllPanels();
      setIsSpacingPanelOpen(true);
    } else {
      setIsSpacingPanelOpen(false);
    }
  };

  const handleAlignmentClick = (alignment: RichTextAlignment) => {
    if (!editor || readOnly) return;
    if (state.textAlign === alignment && alignment !== "left") {
      editor.chain().focus().unsetTextAlign().run();
    } else {
      editor.chain().focus().setTextAlign(alignment).run();
    }
  };

  const hasListItem = Boolean(
    !isDisabled &&
      (features.bulletList || features.orderedList) &&
      editor?.schema?.nodes?.listItem,
  );

  let canLiftList = false;
  let canSinkList = false;

  if (hasListItem && editor) {
    try {
      canLiftList = Boolean(editor.can().liftListItem("listItem"));
      canSinkList = Boolean(editor.can().sinkListItem("listItem"));
    } catch {
      canLiftList = false;
      canSinkList = false;
    }
  }

  const handleLiftList = () => {
    if (!editor || readOnly || !hasListItem) return;
    try {
      editor.chain().focus().liftListItem("listItem").run();
    } catch {
      // noop
    }
  };

  const handleSinkList = () => {
    if (!editor || readOnly || !hasListItem) return;
    try {
      editor.chain().focus().sinkListItem("listItem").run();
    } catch {
      // noop
    }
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

  // Destino externo seguro para el portal de TipTap BubbleMenu: document.body
  const appendTo = useCallback((): HTMLElement => {
    return typeof document !== "undefined" ? document.body : ({} as HTMLElement);
  }, []);

  // Elemento virtual de referencia con precisión nativa DOM y contexto ProseMirror
  const getReferencedVirtualElement = useCallback((): VirtualElement | null => {
    if (!editor || editor.isDestroyed || !editor.view) return null;
    const { view, state } = editor;
    const { selection } = state;
    if (!selection || selection.empty) return null;

    // 1. Priorizar selección DOM nativa visible en el viewport
    if (typeof window !== "undefined") {
      const win = view.dom.ownerDocument.defaultView ?? window;
      const domSelection = win.getSelection();
      if (domSelection && domSelection.rangeCount > 0 && !domSelection.isCollapsed) {
        const range = domSelection.getRangeAt(0);
        if (view.dom.contains(range.commonAncestorContainer)) {
          const rangeRect = range.getBoundingClientRect();
          if (rangeRect.width > 0 || rangeRect.height > 0) {
            return {
              getBoundingClientRect: () => rangeRect,
              getClientRects: () => Array.from(range.getClientRects()),
              contextElement: view.dom,
            };
          }
        }
      }
    }

    // 2. Si no hay rango DOM nativo activo (ej. foco en input o picker), recurrir a coordenadas ProseMirror
    const domRect = posToDOMRect(view, selection.from, selection.to);
    return {
      getBoundingClientRect: () => domRect,
      getClientRects: () => [domRect],
      contextElement: view.dom,
    };
  }, [editor]);

  // Opciones estables y memoizadas de Floating UI para evitar transacciones innecesarias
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

  // Sincronización reactiva de posicionamiento ante eventos de scroll y resize (capture en window)
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;

    let rafId: number | null = null;
    const handleScrollOrResize = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        if (editor.view && !editor.isDestroyed && !editor.state.selection.empty) {
          try {
            editor.view.dispatch(
              editor.state.tr.setMeta(richTextBubbleMenuPluginKey, "updatePosition")
            );
          } catch {
            // Ignorar si el editor se está destruyendo
          }
        }
      });
    };

    window.addEventListener("scroll", handleScrollOrResize, { capture: true, passive: true });
    window.addEventListener("resize", handleScrollOrResize, { passive: true });

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", handleScrollOrResize, { capture: true });
      window.removeEventListener("resize", handleScrollOrResize);
    };
  }, [editor]);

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
      // Mantener la barra abierta mientras el usuario interactúa con un panel (link, color, resaltado, tamaño, etc.)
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
        const activeEl = typeof document !== "undefined" ? document.activeElement : null;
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
        backgroundColor: "var(--surface, #ffffff)",
      }}
      onMouseDown={(e) => {
        // Detener propagación hacia el canvas de Puck para no activar selección o arrastre del bloque
        const target = e.target as HTMLElement | null;
        if (
          target &&
          target.tagName !== "INPUT" &&
          target.tagName !== "TEXTAREA" &&
          target.tagName !== "SELECT"
        ) {
          e.preventDefault();
        }
        e.stopPropagation();
      }}
      className={`z-50 flex max-w-[95vw] flex-col gap-1.5 rounded-xl border border-neutral-200 dark:border-neutral-700/80 p-1.5 text-foreground bg-white dark:bg-slate-900 shadow-2xl ${className}`.trim()}
    >
      <div className="flex flex-wrap items-center gap-0.5">
        {/* Grupo 1: Formato básico */}
        <div className="flex items-center gap-0.5">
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
        </div>

        {/* Separador entre básico y tipografía */}
        {(features.fontSize || features.textColor || features.textHighlight) && (
          <BubbleDivider />
        )}

        {/* Grupo 2: Tipografía (Tamaño, Color, Resaltado) */}
        {(features.fontSize || features.textColor || features.textHighlight) && (
          <div className="flex items-center gap-0.5">
            {/* Tamaño de fuente */}
            {features.fontSize && (
              <BubbleButton
                label={`Tamaño de texto (${state.fontSize || "16px"})`}
                testId="rte-btn-bubble-font-size"
                active={isFontSizePanelOpen || Boolean(state.fontSize)}
                disabled={isDisabled || !state.canFontSize}
                onClick={handleToggleFontSizePanel}
              >
                <span className="flex items-center gap-0.5 text-[11px] font-semibold">
                  <span>{state.fontSize ? state.fontSize.replace("px", "") : "16"}</span>
                  <ChevronDown className="h-2.5 w-2.5 opacity-70" />
                </span>
              </BubbleButton>
            )}

            {/* Color de texto */}
            {features.textColor && (
              <BubbleButton
                label="Color de texto"
                testId="rte-btn-bubble-color"
                active={isTextColorPanelOpen || Boolean(state.textColor)}
                disabled={isDisabled}
                onClick={handleToggleTextColorPanel}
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
            )}

            {/* Resaltado de texto */}
            {features.textHighlight && (
              <BubbleButton
                label="Color de resaltado"
                testId="rte-btn-bubble-highlight"
                active={isHighlightPanelOpen || Boolean(state.textHighlight)}
                disabled={isDisabled}
                onClick={handleToggleHighlightPanel}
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
          </div>
        )}

        {/* Separador entre tipografía y párrafo/alineación/listas */}
        {(features.lineHeight ||
          features.paragraphSpacing ||
          (features.textAlign !== false && features.textAlign.length > 0) ||
          features.bulletList ||
          features.orderedList ||
          features.blockquote) && <BubbleDivider />}

        {/* Grupo 3: Párrafo y Espaciado (Interlineado, Espaciado de párrafo) */}
        {(features.lineHeight || features.paragraphSpacing) && (
          <div className="flex items-center gap-0.5">
            {features.lineHeight && (
              <BubbleButton
                label={`Interlineado (${state.lineHeight || "1.75"})`}
                testId="rte-btn-bubble-line-height"
                active={isLineHeightPanelOpen || Boolean(state.lineHeight)}
                disabled={isDisabled || !state.canLineHeight}
                onClick={handleToggleLineHeightPanel}
              >
                <span className="flex items-center gap-0.5">
                  <MoveVertical className="h-3.5 w-3.5" />
                  <ChevronDown className="h-2 w-2 opacity-70" />
                </span>
              </BubbleButton>
            )}

            {features.paragraphSpacing && (
              <BubbleButton
                label="Espaciado de párrafo (anterior / posterior)"
                testId="rte-btn-bubble-paragraph-spacing"
                active={
                  isSpacingPanelOpen ||
                  Boolean(state.marginTop || state.marginBottom)
                }
                disabled={isDisabled || !state.canParagraphSpacing}
                onClick={handleToggleSpacingPanel}
              >
                <Baseline className="h-3.5 w-3.5" />
              </BubbleButton>
            )}
          </div>
        )}

        {/* Separador entre espaciado y alineación */}
        {features.textAlign !== false &&
          features.textAlign.length > 0 &&
          (features.lineHeight || features.paragraphSpacing) && (
            <BubbleDivider />
          )}

        {/* Grupo 4: Alineación de texto */}
        {features.textAlign !== false && features.textAlign.length > 0 && (
          <div className="flex items-center gap-0.5">
            {features.textAlign.map((alignment: RichTextAlignment) => {
              const meta = ALIGNMENT_META[alignment];
              const IconComponent = meta.icon;
              return (
                <BubbleButton
                  key={alignment}
                  label={meta.label}
                  testId={`rte-btn-bubble-align-${alignment}`}
                  active={state.textAlign === alignment}
                  disabled={isDisabled}
                  onClick={() => handleAlignmentClick(alignment)}
                >
                  <IconComponent className="h-3.5 w-3.5" />
                </BubbleButton>
              );
            })}
          </div>
        )}

        {/* Separador entre alineación y listas */}
        {(features.bulletList ||
          features.orderedList ||
          features.blockquote) && <BubbleDivider />}

        {/* Grupo 5: Listas y estructura */}
        {(features.bulletList ||
          features.orderedList ||
          features.blockquote) && (
          <div className="flex items-center gap-0.5">
            {features.bulletList && (
              <BubbleButton
                label="Lista con viñetas"
                testId="rte-btn-bubble-bullet-list"
                active={state.isBulletList}
                disabled={isDisabled || !state.canBulletList}
                onClick={() => editor?.chain().focus().toggleBulletList().run()}
              >
                <List className="h-3.5 w-3.5" />
              </BubbleButton>
            )}

            {features.orderedList && (
              <BubbleButton
                label="Lista numerada"
                testId="rte-btn-bubble-ordered-list"
                active={state.isOrderedList}
                disabled={isDisabled || !state.canOrderedList}
                onClick={() => editor?.chain().focus().toggleOrderedList().run()}
              >
                <ListOrdered className="h-3.5 w-3.5" />
              </BubbleButton>
            )}

            {features.blockquote && (
              <BubbleButton
                label="Cita editorial"
                testId="rte-btn-bubble-blockquote"
                active={state.isBlockquote}
                disabled={isDisabled || !state.canBlockquote}
                onClick={() => editor?.chain().focus().toggleBlockquote().run()}
              >
                <Quote className="h-3.5 w-3.5" />
              </BubbleButton>
            )}

            {(features.bulletList || features.orderedList) && (
              <>
                <BubbleButton
                  label="Disminuir sangría de lista (Shift+Tab)"
                  testId="rte-btn-bubble-lift-list"
                  disabled={!canLiftList}
                  onClick={handleLiftList}
                >
                  <IndentDecrease className="h-3.5 w-3.5" />
                </BubbleButton>

                <BubbleButton
                  label="Aumentar sangría de lista (Tab)"
                  testId="rte-btn-bubble-sink-list"
                  disabled={!canSinkList}
                  onClick={handleSinkList}
                >
                  <IndentIncrease className="h-3.5 w-3.5" />
                </BubbleButton>
              </>
            )}
          </div>
        )}

        {/* Separador entre estructura y enlaces */}
        {features.link && <BubbleDivider />}

        {/* Grupo 6: Enlaces */}
        {features.link && (
          <div className="flex items-center gap-0.5">
            <BubbleButton
              label={state.isLink ? "Editar enlace" : "Insertar enlace"}
              testId="rte-btn-bubble-link"
              active={state.isLink || isLinkPanelOpen}
              disabled={isDisabled}
              onClick={handleToggleLinkPanel}
            >
              <Link2 className="h-3.5 w-3.5" />
            </BubbleButton>
          </div>
        )}

        {/* Separador entre enlaces y limpieza */}
        {features.clearFormat && <BubbleDivider />}

        {/* Grupo 7: Limpieza de formato */}
        {features.clearFormat && (
          <div className="flex items-center gap-0.5">
            <BubbleButton
              label="Limpiar formato"
              testId="rte-btn-bubble-clear-format"
              active={false}
              disabled={isDisabled}
              onClick={handleClearFormat}
            >
              <RemoveFormatting className="h-3.5 w-3.5" />
            </BubbleButton>
          </div>
        )}
      </div>

      {/* Mini-panel contextual de tamaño de fuente */}
      {features.fontSize && isFontSizePanelOpen && (
        <div
          data-testid="rte-bubble-font-size-panel"
          onMouseDown={(e) => e.stopPropagation()}
          style={{
            backgroundColor: "var(--surface, #ffffff)",
          }}
          className="flex flex-wrap items-center gap-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-slate-900 p-2 text-xs shadow-md"
        >
          <span className="font-semibold text-foreground/80">Tamaño:</span>

          <select
            aria-label="Tamaño de texto"
            data-testid="rte-bubble-font-size-select"
            value={state.fontSize || ""}
            disabled={isDisabled || !state.canFontSize}
            onMouseDown={(e) => e.stopPropagation()}
            onChange={(e) => {
              const val = e.target.value;
              if (!val) {
                editor?.chain().focus().unsetFontSize().run();
              } else {
                editor?.chain().focus().setFontSize(val).run();
              }
            }}
            className="h-6 rounded border border-neutral-300 dark:border-neutral-600 bg-neutral-50 dark:bg-slate-800 px-1 text-xs text-foreground focus:border-primary focus:outline-none"
          >
            {FONT_SIZE_PRESETS.map((preset) => (
              <option key={preset.value} value={preset.value}>
                {preset.label}
              </option>
            ))}
          </select>

          <div className="flex flex-wrap items-center gap-1">
            {FONT_SIZE_PRESETS.filter((p) => p.value).map((preset) => {
              const isSelected = state.fontSize === preset.value;
              return (
                <button
                  key={preset.value}
                  type="button"
                  data-testid={`rte-bubble-font-size-preset-${preset.value}`}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    editor?.chain().focus().setFontSize(preset.value).run();
                  }}
                  className={`rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                    isSelected
                      ? "bg-primary text-white"
                      : "bg-neutral-100 dark:bg-neutral-800 text-foreground hover:bg-neutral-200 dark:hover:bg-neutral-700"
                  }`}
                >
                  {preset.value}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1 border-l border-neutral-200 dark:border-neutral-700 pl-1.5">
            <input
              type="text"
              aria-label="Tamaño personalizado"
              data-testid="rte-bubble-font-size-input"
              placeholder="15px"
              value={customFontSize}
              onChange={(e) => setCustomFontSize(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleApplyCustomFontSize();
                }
              }}
              className="h-5 w-14 rounded border border-neutral-300 dark:border-neutral-600 bg-neutral-50 dark:bg-slate-800 px-1 text-[10px] text-foreground focus:border-primary focus:outline-none"
            />
            <button
              type="button"
              data-testid="rte-bubble-btn-apply-font-size"
              title="Aplicar tamaño"
              aria-label="Aplicar tamaño"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleApplyCustomFontSize}
              className="inline-flex h-5 items-center rounded bg-primary px-1.5 text-[10px] font-medium text-white hover:bg-primary/90"
            >
              OK
            </button>
          </div>

          <button
            type="button"
            data-testid="rte-bubble-btn-reset-font-size"
            title="Restablecer tamaño predeterminado"
            aria-label="Restablecer tamaño predeterminado"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              editor?.chain().focus().unsetFontSize().run();
            }}
            className="inline-flex h-5 items-center rounded bg-neutral-100 dark:bg-neutral-800 px-1.5 text-[10px] font-medium text-foreground hover:bg-neutral-200 dark:hover:bg-neutral-700"
          >
            Reset
          </button>

          <button
            type="button"
            data-testid="rte-bubble-font-size-close"
            title="Cerrar panel de tamaño"
            aria-label="Cerrar panel de tamaño"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setIsFontSizePanelOpen(false)}
            className="ml-auto inline-flex h-5 w-5 items-center justify-center rounded text-foreground/70 hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Mini-panel contextual de interlineado */}
      {features.lineHeight && isLineHeightPanelOpen && (
        <div
          data-testid="rte-bubble-line-height-panel"
          onMouseDown={(e) => e.stopPropagation()}
          style={{
            backgroundColor: "var(--surface, #ffffff)",
          }}
          className="flex flex-wrap items-center gap-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-slate-900 p-2 text-xs shadow-md"
        >
          <span className="font-semibold text-foreground/80">Interlineado:</span>

          <select
            aria-label="Interlineado"
            data-testid="rte-bubble-line-height-select"
            title="Interlineado del párrafo"
            value={state.lineHeight || ""}
            disabled={isDisabled || !state.canLineHeight}
            onMouseDown={(e) => e.stopPropagation()}
            onChange={(e) => {
              const val = e.target.value;
              if (!val) {
                editor?.chain().focus().unsetLineHeight().run();
              } else {
                editor?.chain().focus().setLineHeight(val).run();
              }
            }}
            className="h-6 rounded border border-neutral-300 dark:border-neutral-600 bg-neutral-50 dark:bg-slate-800 px-1.5 text-xs text-foreground focus:border-primary focus:outline-none"
          >
            <option value="">Predeterminado (1.75)</option>
            <option value="1">1.0 — Sencillo</option>
            <option value="1.15">1.15 — Compacto</option>
            <option value="1.25">1.25 — Reducido</option>
            <option value="1.5">1.5 — 1.5 líneas</option>
            <option value="1.75">1.75 — Editorial</option>
            <option value="2">2.0 — Doble</option>
          </select>

          <div className="flex flex-wrap items-center gap-1">
            {[
              { label: "1.0", value: "1" },
              { label: "1.15", value: "1.15" },
              { label: "1.25", value: "1.25" },
              { label: "1.5", value: "1.5" },
              { label: "1.75", value: "1.75" },
              { label: "2.0", value: "2" },
            ].map((item) => {
              const isSelected = state.lineHeight === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  data-testid={`rte-bubble-line-height-preset-${item.value}`}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    editor?.chain().focus().setLineHeight(item.value).run();
                  }}
                  className={`rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                    isSelected
                      ? "bg-primary text-white"
                      : "bg-neutral-100 dark:bg-neutral-800 text-foreground hover:bg-neutral-200 dark:hover:bg-neutral-700"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            data-testid="rte-bubble-btn-reset-line-height"
            title="Restablecer interlineado"
            aria-label="Restablecer interlineado"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              editor?.chain().focus().unsetLineHeight().run();
            }}
            className="inline-flex h-5 items-center rounded bg-neutral-100 dark:bg-neutral-800 px-1.5 text-[10px] font-medium text-foreground hover:bg-neutral-200 dark:hover:bg-neutral-700"
          >
            Reset
          </button>

          <button
            type="button"
            data-testid="rte-bubble-line-height-close"
            title="Cerrar panel de interlineado"
            aria-label="Cerrar panel de interlineado"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setIsLineHeightPanelOpen(false)}
            className="ml-auto inline-flex h-5 w-5 items-center justify-center rounded text-foreground/70 hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Mini-panel contextual de espaciado de párrafo */}
      {features.paragraphSpacing && isSpacingPanelOpen && (
        <div
          data-testid="rte-bubble-spacing-panel"
          onMouseDown={(e) => e.stopPropagation()}
          style={{
            backgroundColor: "var(--surface, #ffffff)",
          }}
          className="flex flex-wrap items-center gap-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-slate-900 p-2 text-xs shadow-md"
        >
          <span className="font-semibold text-foreground/80">Espaciado:</span>

          <div className="flex items-center gap-1">
            <label
              htmlFor="rte-bubble-margin-top-select"
              className="text-foreground/70 text-[11px]"
            >
              Ant:
            </label>
            <select
              id="rte-bubble-margin-top-select"
              aria-label="Espacio anterior"
              data-testid="rte-bubble-margin-top-select"
              value={state.marginTop || ""}
              disabled={isDisabled || !state.canParagraphSpacing}
              onMouseDown={(e) => e.stopPropagation()}
              onChange={(e) => {
                const val = e.target.value;
                if (!val) {
                  editor?.chain().focus().unsetMarginTop().run();
                } else {
                  editor?.chain().focus().setMarginTop(val).run();
                }
              }}
              className="h-6 rounded border border-neutral-300 dark:border-neutral-600 bg-neutral-50 dark:bg-slate-800 px-1 text-xs text-foreground focus:border-primary focus:outline-none"
            >
              <option value="">Predeterminado (0px)</option>
              <option value="0px">0px — Sin espacio</option>
              <option value="4px">4px — Compacto</option>
              <option value="8px">8px — Medio</option>
              <option value="16px">16px — Amplio</option>
              <option value="24px">24px — Muy amplio</option>
            </select>
          </div>

          <div className="flex items-center gap-1">
            <label
              htmlFor="rte-bubble-margin-bottom-select"
              className="text-foreground/70 text-[11px]"
            >
              Post:
            </label>
            <select
              id="rte-bubble-margin-bottom-select"
              aria-label="Espacio posterior"
              data-testid="rte-bubble-margin-bottom-select"
              value={state.marginBottom || ""}
              disabled={isDisabled || !state.canParagraphSpacing}
              onMouseDown={(e) => e.stopPropagation()}
              onChange={(e) => {
                const val = e.target.value;
                if (!val) {
                  editor?.chain().focus().unsetMarginBottom().run();
                } else {
                  editor?.chain().focus().setMarginBottom(val).run();
                }
              }}
              className="h-6 rounded border border-neutral-300 dark:border-neutral-600 bg-neutral-50 dark:bg-slate-800 px-1 text-xs text-foreground focus:border-primary focus:outline-none"
            >
              <option value="">Predeterminado (1.25em)</option>
              <option value="0px">0px — Sin espacio</option>
              <option value="4px">4px — Compacto</option>
              <option value="8px">8px — Medio</option>
              <option value="16px">16px — Amplio</option>
              <option value="24px">24px — Muy amplio</option>
            </select>
          </div>

          <button
            type="button"
            data-testid="rte-bubble-btn-reset-spacing"
            title="Restablecer espaciados"
            aria-label="Restablecer espaciados"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              editor
                ?.chain()
                .focus()
                .unsetMarginTop()
                .unsetMarginBottom()
                .run();
            }}
            className="inline-flex h-5 items-center rounded bg-neutral-100 dark:bg-neutral-800 px-1.5 text-[10px] font-medium text-foreground hover:bg-neutral-200 dark:hover:bg-neutral-700"
          >
            Reset
          </button>

          <button
            type="button"
            data-testid="rte-bubble-spacing-close"
            title="Cerrar panel de espaciado"
            aria-label="Cerrar panel de espaciado"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setIsSpacingPanelOpen(false)}
            className="ml-auto inline-flex h-5 w-5 items-center justify-center rounded text-foreground/70 hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Mini-panel contextual de enlaces */}
      {features.link && isLinkPanelOpen && (
        <div
          data-testid="rte-bubble-link-panel"
          onMouseDown={(e) => e.stopPropagation()}
          style={{
            backgroundColor: "var(--surface, #ffffff)",
          }}
          className="flex flex-wrap items-center gap-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-slate-900 p-2 text-xs shadow-md"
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
            className="h-6.5 min-w-[140px] flex-1 rounded-md border border-neutral-300 dark:border-neutral-600 bg-neutral-50 dark:bg-slate-800 px-2 text-xs text-foreground focus:border-primary focus:outline-none"
          />

          <label className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-foreground/80 select-none">
            <input
              type="checkbox"
              data-testid="rte-bubble-link-new-tab"
              checked={linkNewTab}
              onChange={(e) => setLinkNewTab(e.target.checked)}
              className="rounded border-neutral-300 dark:border-neutral-600"
            />
            <span>Nueva pestaña</span>
          </label>

          <button
            type="button"
            data-testid="rte-bubble-link-apply"
            title="Aplicar enlace"
            aria-label="Aplicar enlace"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => handleApplyLink()}
            className="inline-flex h-6 items-center gap-1 rounded bg-primary px-2 text-[11px] font-medium text-white hover:bg-primary/90"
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
              className="inline-flex h-6 items-center gap-1 rounded bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-400 px-2 text-[11px] font-medium hover:bg-red-200"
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
            className="inline-flex h-6 w-6 items-center justify-center rounded text-foreground/70 hover:bg-neutral-100 dark:hover:bg-neutral-800"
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
            backgroundColor: "var(--surface, #ffffff)",
          }}
          className="flex flex-wrap items-center gap-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-slate-900 p-2 text-xs shadow-md"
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

          <div className="flex items-center gap-1 border-l border-neutral-200 dark:border-neutral-700 pl-1.5">
            <input
              type="color"
              aria-label="Color personalizado"
              data-testid="rte-bubble-color-picker"
              value={customTextColor.startsWith("#") ? customTextColor : "#0d4eab"}
              onChange={(e) => setCustomTextColor(e.target.value)}
              className="h-5 w-5 cursor-pointer rounded border border-neutral-300 dark:border-neutral-600 bg-transparent p-0"
            />
            <input
              type="text"
              aria-label="Valor hexadecimal de color"
              data-testid="rte-bubble-color-input"
              value={customTextColor}
              onChange={(e) => setCustomTextColor(e.target.value)}
              placeholder="#0d4eab"
              className="h-5 w-18 rounded border border-neutral-300 dark:border-neutral-600 bg-neutral-50 dark:bg-slate-800 px-1 text-[10px] font-mono text-foreground focus:border-primary focus:outline-none"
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
              className="inline-flex h-5 items-center rounded bg-primary px-1.5 text-[10px] font-medium text-white hover:bg-primary/90"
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
            className="inline-flex h-5 items-center rounded bg-neutral-100 dark:bg-neutral-800 px-1.5 text-[10px] font-medium text-foreground hover:bg-neutral-200 dark:hover:bg-neutral-700"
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
            className="ml-auto inline-flex h-5 w-5 items-center justify-center rounded text-foreground/70 hover:bg-neutral-100 dark:hover:bg-neutral-800"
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
            backgroundColor: "var(--surface, #ffffff)",
          }}
          className="flex flex-wrap items-center gap-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-slate-900 p-2 text-xs shadow-md"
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

          <div className="flex items-center gap-1 border-l border-neutral-200 dark:border-neutral-700 pl-1.5">
            <input
              type="color"
              aria-label="Color de resaltado personalizado"
              data-testid="rte-bubble-highlight-picker"
              value={customHighlightColor.startsWith("#") ? customHighlightColor : "#fef08a"}
              onChange={(e) => setCustomHighlightColor(e.target.value)}
              className="h-5 w-5 cursor-pointer rounded border border-neutral-300 dark:border-neutral-600 bg-transparent p-0"
            />
            <input
              type="text"
              aria-label="Valor hexadecimal de resaltado"
              data-testid="rte-bubble-highlight-input"
              value={customHighlightColor}
              onChange={(e) => setCustomHighlightColor(e.target.value)}
              placeholder="#fef08a"
              className="h-5 w-18 rounded border border-neutral-300 dark:border-neutral-600 bg-neutral-50 dark:bg-slate-800 px-1 text-[10px] font-mono text-foreground focus:border-primary focus:outline-none"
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
              className="inline-flex h-5 items-center rounded bg-primary px-1.5 text-[10px] font-medium text-white hover:bg-primary/90"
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
            className="inline-flex h-5 items-center rounded bg-neutral-100 dark:bg-neutral-800 px-1.5 text-[10px] font-medium text-foreground hover:bg-neutral-200 dark:hover:bg-neutral-700"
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
            className="ml-auto inline-flex h-5 w-5 items-center justify-center rounded text-foreground/70 hover:bg-neutral-100 dark:hover:bg-neutral-800"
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
      pluginKey={richTextBubbleMenuPluginKey}
      appendTo={appendTo}
      getReferencedVirtualElement={getReferencedVirtualElement}
      shouldShow={shouldShow}
      updateDelay={100}
      className="puck-bubble-menu-portal"
      style={{
        zIndex: 99999,
        pointerEvents: "auto",
      }}
      data-bubble-menu="true"
      data-puck-rte-menu="true"
      options={bubbleMenuOptions}
    >
      {toolbarContent}
    </BubbleMenu>
  );
}
