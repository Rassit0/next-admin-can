"use client";

import React, { useState } from "react";
import type { Editor } from "@tiptap/core";
import { undo, redo } from "@tiptap/pm/history";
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
  Link2,
  Unlink,
  RemoveFormatting,
  Undo2,
  Redo2,
  Check,
  X,
  Highlighter,
} from "lucide-react";
import {
  resolveRichTextProfile,
  type HeadingLevel,
  type RichTextAlignment,
  type RichTextProfileConfig,
  type RichTextProfileName,
} from "./config/profiles";
import {
  computeRichTextToolbarState,
  type RichTextBlockType,
  type RichTextToolbarState,
} from "./config/selector";
import { FONT_SIZE_PRESETS } from "./extensions/font-size";
import { TEXT_COLOR_PALETTE } from "./extensions/text-color";
import { TEXT_HIGHLIGHT_PALETTE } from "./extensions/text-highlight";

export interface RichTextHistoryOverride {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
}

export interface RichTextToolbarProps {
  editor: Editor | null;
  editorState?: RichTextToolbarState | null;
  profile?: RichTextProfileName | RichTextProfileConfig;
  readOnly?: boolean;
  /**
   * Indica si la barra se renderiza en el ActionBar flotante inline de Puck.
   */
  inline?: boolean;
  /**
   * Permite delegar Undo/Redo al historial global de Puck cuando se usa dentro del adaptador.
   */
  historyOverride?: RichTextHistoryOverride;
  className?: string;
}

const HEADING_LABELS: Record<HeadingLevel, string> = {
  1: "Encabezado 1 (H1)",
  2: "Encabezado 2 (H2)",
  3: "Encabezado 3 (H3)",
  4: "Encabezado 4 (H4)",
  5: "Encabezado 5 (H5)",
  6: "Encabezado 6 (H6)",
};

const ALIGNMENT_META: Record<
  RichTextAlignment,
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  left: { label: "Alinear a la izquierda", icon: AlignLeft },
  center: { label: "Centrar", icon: AlignCenter },
  right: { label: "Alinear a la derecha", icon: AlignRight },
  justify: { label: "Justificar", icon: AlignJustify },
};

interface ToolbarButtonProps {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
  testId?: string;
}

function ToolbarButton({
  label,
  active = false,
  disabled = false,
  onClick,
  children,
  testId,
}: ToolbarButtonProps) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      data-testid={testId}
      onMouseDown={(e) => {
        // Evita perder la selección del editor al pulsar un botón de la barra
        e.preventDefault();
      }}
      onClick={onClick}
      className={`inline-flex h-7 w-7 items-center justify-center rounded text-xs transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${active
          ? "bg-primary text-white shadow-xs"
          : "text-foreground/85 hover:bg-[var(--default)] hover:text-foreground"
        } ${disabled ? "cursor-not-allowed opacity-40 hover:bg-transparent" : "cursor-pointer"}`}
    >
      {children}
    </button>
  );
}

function ToolbarDivider() {
  return (
    <span
      aria-hidden="true"
      className="mx-0.5 h-4 w-px shrink-0 bg-[var(--border)]"
    />
  );
}

/**
 * Barra de herramientas unificada para el motor de texto enriquecido.
 * Se comparte entre `<RichTextEditor />` (standalone) y el adaptador de Puck
 * (tanto en edición inline en canvas como en el panel lateral).
 */
export function RichTextToolbar({
  editor,
  editorState,
  profile: profileInput = "news",
  readOnly = false,
  inline = false,
  historyOverride,
  className = "",
}: RichTextToolbarProps) {
  const profile = resolveRichTextProfile(profileInput);
  const { features } = profile;

  const state: RichTextToolbarState =
    editorState ?? computeRichTextToolbarState(editor, readOnly);

  const [isLinkPanelOpen, setIsLinkPanelOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [linkNewTab, setLinkNewTab] = useState(true);

  const [isSpacingPanelOpen, setIsSpacingPanelOpen] = useState(false);

  const [isTextColorPanelOpen, setIsTextColorPanelOpen] = useState(false);
  const [customTextColor, setCustomTextColor] = useState("#0d4eab");

  const [isHighlightPanelOpen, setIsHighlightPanelOpen] = useState(false);
  const [customHighlightColor, setCustomHighlightColor] = useState("#fef08a");

  const isDisabled = readOnly || !editor;

  const handleBlockTypeChange = (value: RichTextBlockType) => {
    if (!editor || readOnly) return;

    if (value === "paragraph") {
      editor.chain().focus().setParagraph().run();
      return;
    }

    const levelNum = Number(value.replace("h", "")) as HeadingLevel;
    if (levelNum >= 1 && levelNum <= 6) {
      editor.chain().focus().setHeading({ level: levelNum }).run();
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

    const normalizedHref =
      /^(https?:\/\/|mailto:|tel:|\/|#)/i.test(trimmed)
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
    const chain = editor
      .chain()
      .focus()
      .unsetAllMarks()
      .clearNodes()
      .unsetTextAlign();

    const commands = editor.commands as Record<string, unknown>;
    if (typeof commands.unsetLineHeight === "function") {
      chain.unsetLineHeight();
    }
    if (typeof commands.unsetParagraphSpacing === "function") {
      chain.unsetParagraphSpacing();
    }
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

  const canUndo = historyOverride ? historyOverride.canUndo : state.canUndo;
  const canRedo = historyOverride ? historyOverride.canRedo : state.canRedo;

  const handleUndo = () => {
    if (readOnly) return;
    if (historyOverride) {
      historyOverride.onUndo();
      return;
    }
    if (editor) {
      undo(editor.state, editor.view.dispatch);
      editor.view.focus();
    }
  };

  const handleRedo = () => {
    if (readOnly) return;
    if (historyOverride) {
      historyOverride.onRedo();
      return;
    }
    if (editor) {
      redo(editor.state, editor.view.dispatch);
      editor.view.focus();
    }
  };

  return (
    <div
      data-puck-rte-menu="true"
      data-testid="rich-text-toolbar"
      data-profile={profile.name}
      data-inline={inline ? "true" : "false"}
      role="toolbar"
      aria-label="Barra de formato de texto enriquecido"
      style={{
        backgroundColor: inline
          ? "var(--puck-color-surface, var(--surface, var(--background, #0f172a)))"
          : "var(--puck-color-surface-muted, var(--surface-secondary, var(--surface, #1e293b)))",
      }}
      className={`${inline
          ? "relative z-20 rounded-md p-1 shadow-sm"
          : "sticky top-0 z-40 rounded-t-lg border-b border-[var(--border)] px-2 py-1.5 shadow-2xs"
        } flex flex-col gap-1.5 text-foreground ${className}`.trim()}
    >
      <div className="flex flex-wrap items-center gap-0.5">
        {/* Selector de tipo de bloque (Párrafo / H1-H6) */}
        {features.headings !== false && features.headings.length > 0 && (
          <>
            <select
              aria-label="Tipo de bloque"
              data-testid="rte-block-select"
              value={state.blockType}
              disabled={isDisabled}
              onChange={(e) =>
                handleBlockTypeChange(e.target.value as RichTextBlockType)
              }
              style={{
                backgroundColor: "var(--surface, var(--background))",
              }}
              className="mr-1 h-7 rounded border border-[var(--border)] px-1.5 text-xs font-medium text-foreground focus:border-primary focus:outline-none disabled:cursor-not-allowed disabled:opacity-40"
            >
              <option value="paragraph">Párrafo</option>
              {features.headings.map((level: HeadingLevel) => (
                <option key={level} value={`h${level}`}>
                  {HEADING_LABELS[level]}
                </option>
              ))}
            </select>
            <ToolbarDivider />
          </>
        )}

        {/* Selector de tamaño de fuente */}
        {features.fontSize && (
          <select
            aria-label="Tamaño de texto"
            data-testid="rte-font-size-select"
            value={state.fontSize || ""}
            disabled={isDisabled}
            onChange={(e) => {
              const val = e.target.value;
              if (!val) {
                editor?.chain().focus().unsetFontSize().run();
              } else {
                editor?.chain().focus().setFontSize(val).run();
              }
            }}
            style={{
              backgroundColor: "var(--surface, var(--background))",
            }}
            className="mr-1 h-7 rounded border border-[var(--border)] px-1 text-xs font-medium text-foreground focus:border-primary focus:outline-none disabled:cursor-not-allowed disabled:opacity-40"
          >
            {FONT_SIZE_PRESETS.map((preset) => (
              <option key={preset.value} value={preset.value}>
                {preset.label}
              </option>
            ))}
          </select>
        )}

        {(features.headings !== false || features.fontSize) && (
          <ToolbarDivider />
        )}

        {/* Formato básico de caracteres */}
        <ToolbarButton
          label="Negrita (Ctrl+B)"
          testId="rte-btn-bold"
          active={state.isBold}
          disabled={isDisabled || !state.canBold}
          onClick={() => editor?.chain().focus().toggleBold().run()}
        >
          <Bold className="h-3.5 w-3.5" />
        </ToolbarButton>

        <ToolbarButton
          label="Cursiva (Ctrl+I)"
          testId="rte-btn-italic"
          active={state.isItalic}
          disabled={isDisabled || !state.canItalic}
          onClick={() => editor?.chain().focus().toggleItalic().run()}
        >
          <Italic className="h-3.5 w-3.5" />
        </ToolbarButton>

        <ToolbarButton
          label="Subrayado (Ctrl+U)"
          testId="rte-btn-underline"
          active={state.isUnderline}
          disabled={isDisabled || !state.canUnderline}
          onClick={() => editor?.chain().focus().toggleUnderline().run()}
        >
          <UnderlineIcon className="h-3.5 w-3.5" />
        </ToolbarButton>

        {features.strike && (
          <ToolbarButton
            label="Tachado (Ctrl+Shift+S)"
            testId="rte-btn-strike"
            active={state.isStrike}
            disabled={isDisabled || !state.canStrike}
            onClick={() => editor?.chain().focus().toggleStrike().run()}
          >
            <Strikethrough className="h-3.5 w-3.5" />
          </ToolbarButton>
        )}

        {/* Color de texto */}
        {features.textColor && (
          <ToolbarButton
            label="Color del texto"
            testId="rte-btn-text-color"
            active={isTextColorPanelOpen || Boolean(state.textColor)}
            disabled={isDisabled}
            onClick={() => {
              setIsHighlightPanelOpen(false);
              setIsSpacingPanelOpen(false);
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
          </ToolbarButton>
        )}

        {/* Resaltado de texto */}
        {features.textHighlight && (
          <ToolbarButton
            label="Color de resaltado de texto"
            testId="rte-btn-highlight"
            active={isHighlightPanelOpen || Boolean(state.textHighlight)}
            disabled={isDisabled}
            onClick={() => {
              setIsTextColorPanelOpen(false);
              setIsSpacingPanelOpen(false);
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
          </ToolbarButton>
        )}

        {/* Listas y citas */}
        {(features.bulletList ||
          features.orderedList ||
          features.blockquote) && <ToolbarDivider />}

        {features.bulletList && (
          <ToolbarButton
            label="Lista con viñetas"
            testId="rte-btn-bullet-list"
            active={state.isBulletList}
            disabled={isDisabled || !state.canBulletList}
            onClick={() => editor?.chain().focus().toggleBulletList().run()}
          >
            <List className="h-3.5 w-3.5" />
          </ToolbarButton>
        )}

        {features.orderedList && (
          <ToolbarButton
            label="Lista numerada"
            testId="rte-btn-ordered-list"
            active={state.isOrderedList}
            disabled={isDisabled || !state.canOrderedList}
            onClick={() => editor?.chain().focus().toggleOrderedList().run()}
          >
            <ListOrdered className="h-3.5 w-3.5" />
          </ToolbarButton>
        )}

        {features.blockquote && (
          <ToolbarButton
            label="Cita editorial"
            testId="rte-btn-blockquote"
            active={state.isBlockquote}
            disabled={isDisabled || !state.canBlockquote}
            onClick={() => editor?.chain().focus().toggleBlockquote().run()}
          >
            <Quote className="h-3.5 w-3.5" />
          </ToolbarButton>
        )}

        {/* Alineación de texto */}
        {features.textAlign !== false &&
          features.textAlign.length > 0 && (
            <>
              <ToolbarDivider />
              {features.textAlign.map((alignment: RichTextAlignment) => {
                const meta = ALIGNMENT_META[alignment];
                const IconComponent = meta.icon;
                return (
                  <ToolbarButton
                    key={alignment}
                    label={meta.label}
                    testId={`rte-btn-align-${alignment}`}
                    active={state.textAlign === alignment}
                    disabled={isDisabled}
                    onClick={() => handleAlignmentClick(alignment)}
                  >
                    <IconComponent className="h-3.5 w-3.5" />
                  </ToolbarButton>
                );
              })}
            </>
          )}

        {/* Interlineado y Espaciado de párrafo (Fase 3C.1) */}
        {(features.lineHeight || features.paragraphSpacing) && (
          <ToolbarDivider />
        )}

        {features.lineHeight && (
          <select
            aria-label="Interlineado"
            data-testid="rte-line-height-select"
            title="Interlineado del párrafo"
            value={state.lineHeight || ""}
            disabled={isDisabled || !state.canLineHeight}
            onChange={(e) => {
              const val = e.target.value;
              if (!val) {
                editor?.chain().focus().unsetLineHeight().run();
              } else {
                editor?.chain().focus().setLineHeight(val).run();
              }
            }}
            style={{
              backgroundColor: "var(--surface, var(--background))",
            }}
            className="h-7 rounded border border-[var(--border)] px-1.5 text-xs font-medium text-foreground focus:border-primary focus:outline-none disabled:cursor-not-allowed disabled:opacity-40"
          >
            <option value="">Interlineado (1.75 pred.)</option>
            <option value="1">1.0 — Sencillo</option>
            <option value="1.15">1.15 — Compacto</option>
            <option value="1.25">1.25 — Reducido</option>
            <option value="1.5">1.5 — 1.5 líneas</option>
            <option value="1.75">1.75 — Editorial</option>
            <option value="2">2.0 — Doble</option>
          </select>
        )}

        {features.paragraphSpacing && (
          <ToolbarButton
            label="Espaciado de párrafo (anterior / posterior)"
            testId="rte-btn-paragraph-spacing"
            active={
              isSpacingPanelOpen ||
              Boolean(state.marginTop || state.marginBottom)
            }
            disabled={isDisabled || !state.canParagraphSpacing}
            onClick={() => setIsSpacingPanelOpen((prev) => !prev)}
          >
            <MoveVertical className="h-3.5 w-3.5" />
          </ToolbarButton>
        )}

        {/* Enlaces */}
        {features.link && (
          <>
            <ToolbarDivider />
            <ToolbarButton
              label={
                state.isLink ? "Editar enlace" : "Insertar enlace"
              }
              testId="rte-btn-link"
              active={state.isLink || isLinkPanelOpen}
              disabled={isDisabled}
              onClick={handleToggleLinkPanel}
            >
              <Link2 className="h-3.5 w-3.5" />
            </ToolbarButton>

            {state.isLink && (
              <ToolbarButton
                label="Quitar enlace"
                testId="rte-btn-unlink"
                active={false}
                disabled={isDisabled}
                onClick={handleRemoveLink}
              >
                <Unlink className="h-3.5 w-3.5" />
              </ToolbarButton>
            )}
          </>
        )}

        {/* Limpiar formato */}
        {features.clearFormat && (
          <>
            <ToolbarDivider />
            <ToolbarButton
              label="Limpiar formato"
              testId="rte-btn-clear-format"
              active={false}
              disabled={isDisabled}
              onClick={handleClearFormat}
            >
              <RemoveFormatting className="h-3.5 w-3.5" />
            </ToolbarButton>
          </>
        )}

        {/* Historial: Deshacer / Rehacer */}
        {features.history && (
          <>
            <ToolbarDivider />
            <ToolbarButton
              label="Deshacer (Ctrl+Z)"
              testId="rte-btn-undo"
              active={false}
              disabled={isDisabled || !canUndo}
              onClick={handleUndo}
            >
              <Undo2 className="h-3.5 w-3.5" />
            </ToolbarButton>

            <ToolbarButton
              label="Rehacer (Ctrl+Y)"
              testId="rte-btn-redo"
              active={false}
              disabled={isDisabled || !canRedo}
              onClick={handleRedo}
            >
              <Redo2 className="h-3.5 w-3.5" />
            </ToolbarButton>
          </>
        )}
      </div>

      {/* Panel inline para insertar / editar / eliminar enlaces */}
      {features.link && isLinkPanelOpen && (
        <div
          data-puck-rte-menu="true"
          data-testid="rte-link-panel"
          style={{
            backgroundColor: "var(--surface, var(--background))",
          }}
          className="flex flex-wrap items-center gap-1.5 rounded border border-[var(--border)] px-2 py-1.5 text-xs shadow-xs"
        >
          <input
            type="url"
            aria-label="URL del enlace"
            data-testid="rte-link-input"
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
            className="h-6 min-w-[160px] flex-1 rounded border border-[var(--border)] px-2 text-xs text-foreground focus:border-primary focus:outline-none"
          />

          <label className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-foreground/80 select-none">
            <input
              type="checkbox"
              data-testid="rte-link-new-tab"
              checked={linkNewTab}
              onChange={(e) => setLinkNewTab(e.target.checked)}
              className="rounded border-[var(--border)]"
            />
            <span>Nueva pestaña</span>
          </label>

          <button
            type="button"
            data-testid="rte-link-apply"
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
              data-testid="rte-link-remove"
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
            data-testid="rte-link-cancel"
            title="Cancelar"
            aria-label="Cancelar edición de enlace"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setIsLinkPanelOpen(false)}
            className="inline-flex h-6 w-6 items-center justify-center rounded text-foreground/70 hover:bg-[var(--default)]"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Panel inline para configurar espaciado anterior y posterior */}
      {features.paragraphSpacing && isSpacingPanelOpen && (
        <div
          data-puck-rte-menu="true"
          data-testid="rte-spacing-panel"
          style={{
            backgroundColor: "var(--surface, var(--background))",
          }}
          className="flex flex-wrap items-center gap-2.5 rounded border border-[var(--border)] px-2.5 py-1.5 text-xs shadow-xs"
        >
          <span className="font-semibold text-foreground/80">Espaciado:</span>

          <div className="flex items-center gap-1.5">
            <label
              htmlFor="rte-margin-top-select"
              className="text-foreground/70"
            >
              Anterior:
            </label>
            <select
              id="rte-margin-top-select"
              aria-label="Espacio anterior"
              data-testid="rte-margin-top-select"
              value={state.marginTop || ""}
              disabled={isDisabled}
              onChange={(e) => {
                const val = e.target.value;
                if (!val) {
                  editor?.chain().focus().unsetMarginTop().run();
                } else {
                  editor?.chain().focus().setMarginTop(val).run();
                }
              }}
              style={{
                backgroundColor: "var(--field-background, var(--background))",
              }}
              className="h-6 rounded border border-[var(--border)] px-1.5 text-xs text-foreground focus:border-primary focus:outline-none"
            >
              <option value="">Predeterminado (0px)</option>
              <option value="0px">0px — Sin espacio</option>
              <option value="4px">4px — Muy compacto</option>
              <option value="8px">8px — Compacto</option>
              <option value="16px">16px — Amplio</option>
              <option value="24px">24px — Muy amplio</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <label
              htmlFor="rte-margin-bottom-select"
              className="text-foreground/70"
            >
              Posterior:
            </label>
            <select
              id="rte-margin-bottom-select"
              aria-label="Espacio posterior"
              data-testid="rte-margin-bottom-select"
              value={state.marginBottom || ""}
              disabled={isDisabled}
              onChange={(e) => {
                const val = e.target.value;
                if (!val) {
                  editor?.chain().focus().unsetMarginBottom().run();
                } else {
                  editor?.chain().focus().setMarginBottom(val).run();
                }
              }}
              style={{
                backgroundColor: "var(--field-background, var(--background))",
              }}
              className="h-6 rounded border border-[var(--border)] px-1.5 text-xs text-foreground focus:border-primary focus:outline-none"
            >
              <option value="">Predeterminado (1.25em)</option>
              <option value="0px">0px — Sin espacio</option>
              <option value="4px">4px — Muy compacto</option>
              <option value="8px">8px — Compacto</option>
              <option value="16px">16px — Amplio</option>
              <option value="24px">24px — Muy amplio</option>
            </select>
          </div>

          {(state.marginTop || state.marginBottom) && (
            <button
              type="button"
              data-testid="rte-btn-reset-spacing"
              title="Restablecer espaciados al diseño editorial"
              aria-label="Restablecer espaciados"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                editor?.chain().focus().unsetParagraphSpacing().run();
              }}
              className="inline-flex h-6 items-center gap-1 rounded bg-[var(--default)] px-2 text-[11px] font-medium text-foreground hover:bg-[var(--default)]/80"
            >
              Restablecer
            </button>
          )}

          <button
            type="button"
            data-testid="rte-spacing-close"
            title="Cerrar panel de espaciado"
            aria-label="Cerrar panel de espaciado"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setIsSpacingPanelOpen(false)}
            className="ml-auto inline-flex h-6 w-6 items-center justify-center rounded text-foreground/70 hover:bg-[var(--default)]"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Panel inline para configurar color de texto */}
      {features.textColor && isTextColorPanelOpen && (
        <div
          data-puck-rte-menu="true"
          data-testid="rte-text-color-panel"
          style={{
            backgroundColor: "var(--surface, var(--background))",
          }}
          className="flex flex-wrap items-center gap-2 rounded border border-[var(--border)] px-2.5 py-1.5 text-xs shadow-xs"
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
                  data-testid={`rte-color-swatch-${swatch.value}`}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    editor?.chain().focus().setTextColor(swatch.value).run();
                  }}
                  className={`relative h-5 w-5 rounded-full border border-black/15 shadow-2xs transition-transform hover:scale-110 focus:outline-none focus:ring-2 focus:ring-primary ${isSelected ? "ring-2 ring-primary ring-offset-1" : ""
                    }`}
                  style={{ backgroundColor: swatch.value }}
                >
                  {isSelected && (
                    <span className="absolute inset-0 flex items-center justify-center text-[10px] text-white mix-blend-difference font-bold">
                      ✓
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 border-l border-[var(--border)] pl-2">
            <input
              type="color"
              aria-label="Color de texto personalizado"
              data-testid="rte-text-color-picker"
              value={customTextColor.startsWith("#") ? customTextColor : "#0d4eab"}
              onChange={(e) => setCustomTextColor(e.target.value)}
              className="h-6 w-6 cursor-pointer rounded border border-[var(--border)] bg-transparent p-0"
            />
            <input
              type="text"
              aria-label="Valor hexadecimal de color"
              data-testid="rte-text-color-input"
              value={customTextColor}
              onChange={(e) => setCustomTextColor(e.target.value)}
              placeholder="#0d4eab"
              className="h-6 w-20 rounded border border-[var(--border)] px-1.5 text-[11px] font-mono text-foreground focus:border-primary focus:outline-none"
            />
            <button
              type="button"
              data-testid="rte-btn-apply-color"
              title="Aplicar color personalizado"
              aria-label="Aplicar color"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                if (customTextColor.trim()) {
                  editor?.chain().focus().setTextColor(customTextColor.trim()).run();
                }
              }}
              className="inline-flex h-6 items-center rounded bg-primary px-2 text-[11px] font-medium text-white hover:opacity-90"
            >
              Aplicar
            </button>
          </div>

          <button
            type="button"
            data-testid="rte-btn-reset-color"
            title="Restablecer color predeterminado"
            aria-label="Restablecer color"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              editor?.chain().focus().unsetTextColor().run();
            }}
            className="inline-flex h-6 items-center gap-1 rounded bg-[var(--default)] px-2 text-[11px] font-medium text-foreground hover:bg-[var(--default)]/80"
          >
            Restablecer
          </button>

          <button
            type="button"
            data-testid="rte-text-color-close"
            title="Cerrar panel de color"
            aria-label="Cerrar panel de color"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setIsTextColorPanelOpen(false)}
            className="ml-auto inline-flex h-6 w-6 items-center justify-center rounded text-foreground/70 hover:bg-[var(--default)]"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Panel inline para configurar color de resaltado */}
      {features.textHighlight && isHighlightPanelOpen && (
        <div
          data-puck-rte-menu="true"
          data-testid="rte-highlight-panel"
          style={{
            backgroundColor: "var(--surface, var(--background))",
          }}
          className="flex flex-wrap items-center gap-2 rounded border border-[var(--border)] px-2.5 py-1.5 text-xs shadow-xs"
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
                  data-testid={`rte-highlight-swatch-${swatch.value}`}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    editor?.chain().focus().setTextHighlight(swatch.value).run();
                  }}
                  className={`relative h-5 w-5 rounded-full border border-black/15 shadow-2xs transition-transform hover:scale-110 focus:outline-none focus:ring-2 focus:ring-primary ${isSelected ? "ring-2 ring-primary ring-offset-1" : ""
                    }`}
                  style={{ backgroundColor: swatch.value }}
                >
                  {isSelected && (
                    <span className="absolute inset-0 flex items-center justify-center text-[10px] text-foreground font-bold">
                      ✓
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 border-l border-[var(--border)] pl-2">
            <input
              type="color"
              aria-label="Color de resaltado personalizado"
              data-testid="rte-highlight-picker"
              value={customHighlightColor.startsWith("#") ? customHighlightColor : "#fef08a"}
              onChange={(e) => setCustomHighlightColor(e.target.value)}
              className="h-6 w-6 cursor-pointer rounded border border-[var(--border)] bg-transparent p-0"
            />
            <input
              type="text"
              aria-label="Valor hexadecimal de resaltado"
              data-testid="rte-highlight-input"
              value={customHighlightColor}
              onChange={(e) => setCustomHighlightColor(e.target.value)}
              placeholder="#fef08a"
              className="h-6 w-20 rounded border border-[var(--border)] px-1.5 text-[11px] font-mono text-foreground focus:border-primary focus:outline-none"
            />
            <button
              type="button"
              data-testid="rte-btn-apply-highlight"
              title="Aplicar resaltado personalizado"
              aria-label="Aplicar resaltado"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                if (customHighlightColor.trim()) {
                  editor?.chain().focus().setTextHighlight(customHighlightColor.trim()).run();
                }
              }}
              className="inline-flex h-6 items-center rounded bg-primary px-2 text-[11px] font-medium text-white hover:opacity-90"
            >
              Aplicar
            </button>
          </div>

          <button
            type="button"
            data-testid="rte-btn-reset-highlight"
            title="Quitar resaltado"
            aria-label="Quitar resaltado"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              editor?.chain().focus().unsetTextHighlight().run();
            }}
            className="inline-flex h-6 items-center gap-1 rounded bg-[var(--default)] px-2 text-[11px] font-medium text-foreground hover:bg-[var(--default)]/80"
          >
            Quitar
          </button>

          <button
            type="button"
            data-testid="rte-highlight-close"
            title="Cerrar panel de resaltado"
            aria-label="Cerrar panel de resaltado"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setIsHighlightPanelOpen(false)}
            className="ml-auto inline-flex h-6 w-6 items-center justify-center rounded text-foreground/70 hover:bg-[var(--default)]"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}
    </div>
  );
}
