"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import type { Editor } from "@tiptap/react";
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  List,
  ListOrdered,
  Undo,
  Redo,
  Baseline,
  Highlighter,
  ArrowDownUp,
  BetweenVerticalStart,
  IndentIncrease,
  IndentDecrease,
  Indent,
  RotateCcw,
  Quote,
  Link2,
  Unlink,
  Minus,
  Image as ImageIcon,
  Images,
  Video,
  Columns2,
  Columns3,
  RemoveFormatting,
  FileText,
  Sparkles,
  MoreHorizontal,
} from "lucide-react";
import type { DocumentFeatures } from "./types/editor-api";
import { isValidLinkHref } from "./types/document-schema";
import {
  detectVideoProviderFromUrl,
  getEditorialVideoPresentationConfig,
  parseEditorialVideoUrl,
} from "./utils/editorial-video";
import {
  DOCUMENT_COLOR_PALETTE,
  DOCUMENT_HIGHLIGHT_PALETTE,
} from "./extensions/marks";

export type DocumentRibbonTab = "inicio" | "insertar" | "disposicion" | "revisar";

export interface DocumentTopRibbonProps {
  editor: Editor | null;
  features: DocumentFeatures;
  readOnly?: boolean;
  className?: string;
  onImageUpload?: (file: File) => void;
  defaultTab?: DocumentRibbonTab;
}

export function DocumentTopRibbon({
  editor,
  features,
  readOnly = false,
  className = "",
  onImageUpload,
  defaultTab = "inicio",
}: DocumentTopRibbonProps) {
  const [activeTab, setActiveTab] = useState<DocumentRibbonTab>(defaultTab);

  const [showColorPicker, setShowColorPicker] = useState(false);
  const [showHighlightPicker, setShowHighlightPicker] = useState(false);
  const [showLineHeightPicker, setShowLineHeightPicker] = useState(false);
  const [showSpacingPicker, setShowSpacingPicker] = useState(false);
  const [showLinkPopover, setShowLinkPopover] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [linkText, setLinkText] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  const [showColumnsPopover, setShowColumnsPopover] = useState(false);
  const [showVideoPopover, setShowVideoPopover] = useState(false);
  const [videoUrl, setVideoUrl] = useState("");
  const [videoCaption, setVideoCaption] = useState("");
  const [videoError, setVideoError] = useState<string | null>(null);
  const [showMobileExtraTools, setShowMobileExtraTools] = useState(false);

  const colorPickerRef = useRef<HTMLDivElement>(null);
  const highlightPickerRef = useRef<HTMLDivElement>(null);
  const lineHeightPickerRef = useRef<HTMLDivElement>(null);
  const spacingPickerRef = useRef<HTMLDivElement>(null);
  const linkPopoverRef = useRef<HTMLDivElement>(null);
  const columnsPopoverRef = useRef<HTMLDivElement>(null);
  const videoPopoverRef = useRef<HTMLDivElement>(null);
  const imageFileInputRef = useRef<HTMLInputElement>(null);

  const closeAllPopovers = useCallback(() => {
    setShowColorPicker(false);
    setShowHighlightPicker(false);
    setShowLineHeightPicker(false);
    setShowSpacingPicker(false);
    setShowLinkPopover(false);
    setShowColumnsPopover(false);
    setShowVideoPopover(false);
    editor?.commands.clearFormatPreview();
  }, [editor]);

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
      if (lineHeightPickerRef.current && !lineHeightPickerRef.current.contains(target)) {
        setShowLineHeightPicker(false);
      }
      if (spacingPickerRef.current && !spacingPickerRef.current.contains(target)) {
        setShowSpacingPicker(false);
      }
      if (linkPopoverRef.current && !linkPopoverRef.current.contains(target)) {
        setShowLinkPopover(false);
      }
      if (columnsPopoverRef.current && !columnsPopoverRef.current.contains(target)) {
        setShowColumnsPopover(false);
      }
      if (videoPopoverRef.current && !videoPopoverRef.current.contains(target)) {
        setShowVideoPopover(false);
      }
    }
    document.addEventListener("pointerdown", handleClickOutside);
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("pointerdown", handleClickOutside);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  // Cerrar pickers al presionar la tecla Escape
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        closeAllPopovers();
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [closeAllPopovers]);

  // Forzar actualización del ribbon ante cambios de selección para reflejar formato activo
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

  if (!editor) {
    return (
      <div
        className={`flex items-center gap-1 p-2 border-b border-border bg-muted/40 animate-pulse h-14 ${className}`}
      />
    );
  }

  // Determinar nivel de encabezado o párrafo actual
  let currentBlock = "paragraph";
  if (editor.isActive("heading", { level: 1 })) currentBlock = "h1";
  else if (editor.isActive("heading", { level: 2 })) currentBlock = "h2";
  else if (editor.isActive("heading", { level: 3 })) currentBlock = "h3";
  else if (editor.isActive("heading", { level: 4 })) currentBlock = "h4";
  else if (editor.isActive("heading", { level: 5 })) currentBlock = "h5";
  else if (editor.isActive("heading", { level: 6 })) currentBlock = "h6";
  else if (editor.isActive("blockquote")) currentBlock = "blockquote";

  const handleBlockChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    editor.commands.clearFormatPreview();
    const val = e.target.value;
    if (val === "paragraph") {
      editor.chain().focus().setParagraph().run();
    } else if (val === "blockquote") {
      editor.chain().focus().toggleBlockquote().run();
    } else if (val.startsWith("h")) {
      const level = parseInt(val.replace("h", ""), 10) as 1 | 2 | 3 | 4 | 5 | 6;
      editor.chain().focus().toggleHeading({ level }).run();
    }
  };

  const handleOpenLinkPopover = () => {
    const next = !showLinkPopover;
    closeAllPopovers();
    if (next) {
      const previousUrl = (editor.getAttributes("link")?.href as string) || "";
      setLinkUrl(previousUrl);
      setLinkText("");
      setLinkError(null);
      setShowLinkPopover(true);
    }
  };

  const handleApplyLink = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!linkUrl.trim()) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      setShowLinkPopover(false);
      setLinkError(null);
      return;
    }
    const cleanUrl = linkUrl.trim();
    if (!isValidLinkHref(cleanUrl)) {
      setLinkError("URL no válida o protocolo no permitido. Use https://...");
      return;
    }

    if (editor.state.selection.empty && !editor.isActive("link")) {
      const textToInsert = linkText.trim() || cleanUrl;
      editor
        .chain()
        .focus()
        .insertContent({
          type: "text",
          text: textToInsert,
          marks: [
            {
              type: "link",
              attrs: { href: cleanUrl, target: "_blank", rel: "noopener noreferrer" },
            },
          ],
        })
        .run();
    } else {
      editor
        .chain()
        .focus()
        .extendMarkRange("link")
        .setLink({ href: cleanUrl })
        .run();
    }
    setShowLinkPopover(false);
    setLinkError(null);
  };

  const handleRemoveLink = () => {
    editor.chain().focus().extendMarkRange("link").unsetLink().run();
    setLinkUrl("");
    setLinkText("");
    setLinkError(null);
    setShowLinkPopover(false);
  };

  const handleOpenVideoPopover = () => {
    const next = !showVideoPopover;
    closeAllPopovers();
    if (next) {
      setVideoUrl("");
      setVideoCaption("");
      setVideoError(null);
      setShowVideoPopover(true);
    }
  };

  const handleInsertVideo = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const parsed = parseEditorialVideoUrl(videoUrl);
    if (!parsed.ok) {
      setVideoError(parsed.error);
      return;
    }

    if (editor?.commands.insertEditorialVideo) {
      const inserted = editor.commands.insertEditorialVideo({
        url: parsed.video.canonicalUrl,
        caption: videoCaption.trim() || null,
      });
      if (!inserted) {
        setVideoError("No se pudo insertar el video en la posición actual.");
        return;
      }
    }

    setVideoUrl("");
    setVideoCaption("");
    setVideoError(null);
    setShowVideoPopover(false);
  };

  const renderVideoPopover = () => {
    const trimmedInput = videoUrl.trim();
    const liveDetection = trimmedInput ? detectVideoProviderFromUrl(trimmedInput) : null;
    const liveParse = trimmedInput ? parseEditorialVideoUrl(trimmedInput) : null;
    const validVideo = liveParse?.ok ? liveParse.video : null;
    const badgeConfig = validVideo
      ? getEditorialVideoPresentationConfig(validVideo.provider, validVideo.aspectRatio)
      : null;

    return (
      <div
        data-testid="video-insert-popover"
        className="absolute top-full right-0 sm:left-0 sm:right-auto mt-1.5 p-3 bg-[var(--overlay)] text-[var(--overlay-foreground)] rounded-xl shadow-2xl border border-[var(--border)] ring-1 ring-black/10 [.dark_&]:ring-white/10 z-50 w-80 sm:w-96 max-w-[calc(100vw-24px)]"
        role="dialog"
        aria-label="Insertar video editorial multiplataforma"
      >
        <form onSubmit={handleInsertVideo} className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--foreground)]">
              <Video className="w-3.5 h-3.5 text-primary" />
              <span>Insertar video multimedia</span>
            </div>
            {(validVideo || liveDetection) && (
              <span
                data-testid="video-detected-provider"
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                  badgeConfig
                    ? badgeConfig.badgeClassName
                    : "bg-primary/10 text-primary border-primary/20"
                }`}
              >
                {validVideo ? validVideo.providerLabel : liveDetection?.label}
              </span>
            )}
          </div>

          <div className="space-y-1">
            <input
              type="text"
              data-testid="video-url-input"
              aria-label="URL del video (YouTube, TikTok, Instagram o Facebook)"
              value={videoUrl}
              onChange={(e) => {
                setVideoUrl(e.target.value);
                if (videoError) setVideoError(null);
              }}
              placeholder="Pega enlace de YouTube, TikTok, Instagram o Facebook..."
              className={`w-full px-2.5 py-1.5 text-xs rounded border bg-[var(--surface-secondary)] text-[var(--foreground)] focus:outline-none focus:ring-2 ${
                videoError
                  ? "border-[var(--danger)] focus:ring-[var(--danger)]"
                  : validVideo
                    ? "border-emerald-500/60 focus:ring-emerald-500"
                    : "border-[var(--border)] focus:ring-primary"
              }`}
              autoFocus
            />
            <p className="text-[10px] text-[var(--muted)] leading-snug">
              Soporta YouTube, TikTok (`@usuario/video/ID`), Instagram (`/reel/...` o `/p/...`) y Facebook (`/watch/?v=...`, `/reel/...` o `/videos/...`).
            </p>
          </div>

          {validVideo && (
            <div
              data-testid="video-popover-preview"
              className="rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)]/60 overflow-hidden"
            >
              <div className="px-2.5 py-1.5 flex items-center justify-between text-[10px] border-b border-[var(--border)]">
                <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                  ✓ Video válido · Vista previa ({validVideo.aspectRatio})
                </span>
                <span className="font-mono text-[var(--muted)] truncate max-w-[130px]">
                  {validVideo.videoId}
                </span>
              </div>
              <div
                className={
                  validVideo.isVertical
                    ? "w-full max-w-[140px] mx-auto my-2 aspect-[9/16] bg-black/90 relative overflow-hidden rounded"
                    : "w-full max-h-44 aspect-video bg-black/90 relative overflow-hidden"
                }
              >
                <iframe
                  key={validVideo.embedUrl}
                  src={validVideo.embedUrl}
                  title={`Vista previa de ${validVideo.providerLabel}`}
                  className="absolute inset-0 w-full h-full border-0"
                  {...validVideo.iframeSecurityProps}
                />
              </div>
              {validVideo.privacyHint && (
                <p className="px-2.5 py-1 text-[10px] text-[var(--muted)] leading-snug border-t border-[var(--border)]">
                  {validVideo.privacyHint}
                </p>
              )}
            </div>
          )}

          <input
            type="text"
            data-testid="video-caption-input"
            aria-label="Pie de video opcional"
            value={videoCaption}
            onChange={(e) => setVideoCaption(e.target.value)}
            placeholder="Pie editorial del video (opcional)"
            maxLength={300}
            className="w-full px-2.5 py-1.5 text-xs rounded border border-[var(--border)] bg-[var(--surface-secondary)] text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-primary"
          />

          {videoError && (
            <p
              role="alert"
              data-testid="video-url-error"
              className="text-[11px] text-[var(--danger)] font-medium leading-snug"
            >
              {videoError}
            </p>
          )}

          <div className="flex items-center justify-end gap-1.5 pt-1">
            <button
              type="button"
              data-testid="video-insert-cancel"
              onClick={() => {
                setShowVideoPopover(false);
                setVideoError(null);
              }}
              className="px-2.5 py-1 text-xs text-[var(--muted)] hover:bg-[var(--surface-secondary)] rounded cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              data-testid="video-insert-submit"
              className="px-2.5 py-1 text-xs bg-primary text-white font-medium rounded hover:bg-primary/90 cursor-pointer"
            >
              Insertar video
            </button>
          </div>
        </form>
      </div>
    );
  };

  const renderLinkPopover = () => (
    <div
      className="absolute top-full right-0 sm:left-0 sm:right-auto mt-1 p-3 bg-[var(--overlay)] text-[var(--overlay-foreground)] rounded-xl shadow-2xl border border-[var(--border)] ring-1 ring-black/10 [.dark_&]:ring-white/10 z-50 w-72 max-w-[calc(100vw-24px)]"
      role="dialog"
      aria-label="Configuración de enlace"
    >
      <form onSubmit={handleApplyLink} className="space-y-2">
        <div className="text-xs font-semibold text-[var(--foreground)]">Enlace editorial</div>
        {editor.state.selection.empty && !editor.isActive("link") && (
          <input
            type="text"
            value={linkText}
            onChange={(e) => setLinkText(e.target.value)}
            placeholder="Texto para mostrar (opcional)"
            className="w-full px-2.5 py-1.5 text-xs rounded border border-[var(--border)] bg-[var(--surface-secondary)] text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-primary"
          />
        )}
        <input
          type="text"
          value={linkUrl}
          onChange={(e) => {
            setLinkUrl(e.target.value);
            if (linkError) setLinkError(null);
          }}
          placeholder="https://ejemplo.com o /ruta"
          className={`w-full px-2.5 py-1.5 text-xs rounded border bg-[var(--surface-secondary)] text-[var(--foreground)] focus:outline-none focus:ring-2 ${
            linkError ? "border-[var(--danger)] focus:ring-[var(--danger)]" : "border-[var(--border)] focus:ring-primary"
          }`}
          autoFocus
        />
        {linkError && (
          <p className="text-[11px] text-[var(--danger)] font-medium">{linkError}</p>
        )}
        <div className="flex items-center justify-between gap-2 pt-1">
          {editor.isActive("link") ? (
            <button
              type="button"
              onClick={handleRemoveLink}
              className="px-2 py-1 text-xs text-[var(--danger)] hover:bg-[var(--danger)]/10 rounded flex items-center gap-1 cursor-pointer"
              title="Eliminar enlace"
            >
              <Unlink className="w-3.5 h-3.5" />
              Quitar
            </button>
          ) : (
            <div />
          )}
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
              className="px-2.5 py-1 text-xs bg-primary text-white font-medium rounded hover:bg-primary/90 cursor-pointer"
            >
              Aplicar
            </button>
          </div>
        </div>
      </form>
    </div>
  );

  const renderColumnsPopover = () => (
    <div
      className="absolute top-full right-0 sm:left-0 sm:right-auto mt-1.5 z-50 w-72 max-w-[calc(100vw-24px)] rounded-xl bg-[var(--overlay)] text-[var(--overlay-foreground)] border border-[var(--border)] ring-1 ring-black/10 [.dark_&]:ring-white/10 shadow-2xl p-2.5"
      role="menu"
      aria-label="Opciones de columnas editoriales"
    >
      <div className="px-2 py-1 mb-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground border-b border-border/60">
        Composición de columnas
      </div>

      <div className="flex flex-col gap-1">
        <button
          type="button"
          onClick={() => {
            if (editor?.commands.setEditorialColumns) {
              editor.commands.setEditorialColumns({ columns: 2, ratio: "50-50", gap: "medium" });
            }
            setShowColumnsPopover(false);
          }}
          className="flex items-start gap-2.5 w-full p-2 rounded-lg text-left hover:bg-muted transition-colors group cursor-pointer"
        >
          <div className="mt-0.5 p-1 rounded bg-neon/15 text-neon group-hover:bg-neon group-hover:text-black transition-colors">
            <Columns2 className="w-3.5 h-3.5" />
          </div>
          <div>
            <div className="text-xs font-semibold text-foreground">2 Columnas (50 / 50)</div>
            <div className="text-[10px] text-muted-foreground">Distribución simétrica equilibrada</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            if (editor?.commands.setEditorialColumns) {
              editor.commands.setEditorialColumns({ columns: 2, ratio: "60-40", gap: "medium" });
            }
            setShowColumnsPopover(false);
          }}
          className="flex items-start gap-2.5 w-full p-2 rounded-lg text-left hover:bg-muted transition-colors group cursor-pointer"
        >
          <div className="mt-0.5 p-1 rounded bg-neon/15 text-neon group-hover:bg-neon group-hover:text-black transition-colors">
            <Columns2 className="w-3.5 h-3.5" />
          </div>
          <div>
            <div className="text-xs font-semibold text-foreground">2 Columnas (60 / 40)</div>
            <div className="text-[10px] text-muted-foreground">Principal y lateral complementaria</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            if (editor?.commands.setEditorialColumns) {
              editor.commands.setEditorialColumns({ columns: 2, ratio: "40-60", gap: "medium" });
            }
            setShowColumnsPopover(false);
          }}
          className="flex items-start gap-2.5 w-full p-2 rounded-lg text-left hover:bg-muted transition-colors group cursor-pointer"
        >
          <div className="mt-0.5 p-1 rounded bg-neon/15 text-neon group-hover:bg-neon group-hover:text-black transition-colors">
            <Columns2 className="w-3.5 h-3.5" />
          </div>
          <div>
            <div className="text-xs font-semibold text-foreground">2 Columnas (40 / 60)</div>
            <div className="text-[10px] text-muted-foreground">Solo texto · Lateral izquierda y principal derecha</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            if (editor?.commands.setEditorialColumns) {
              editor.commands.setEditorialColumns({ columns: 3, ratio: "33-33-33", gap: "medium" });
            }
            setShowColumnsPopover(false);
          }}
          className="flex items-start gap-2.5 w-full p-2 rounded-lg text-left hover:bg-muted transition-colors group cursor-pointer"
        >
          <div className="mt-0.5 p-1 rounded bg-neon/15 text-neon group-hover:bg-neon group-hover:text-black transition-colors">
            <Columns3 className="w-3.5 h-3.5" />
          </div>
          <div>
            <div className="text-xs font-semibold text-foreground">3 Columnas (33 / 33 / 33)</div>
            <div className="text-[10px] text-muted-foreground">Tres columnas equilibradas</div>
          </div>
        </button>
      </div>
    </div>
  );

  const handleImageFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    if (onImageUpload) {
      onImageUpload(file);
      return;
    }
    const storageUpload = (editor.storage as Record<string, unknown>)?.documentImage as
      | { uploadImage?: (f: File) => Promise<unknown> }
      | undefined;
    if (storageUpload?.uploadImage) {
      storageUpload.uploadImage(file);
    }
  };

  const allowedHeadingLevels =
    features.headings === false
      ? []
      : Array.isArray(features.headings)
        ? features.headings
        : [1, 2, 3, 4, 5, 6];

  const inListItem = editor.isActive("listItem");
  const isHeading = editor.isActive("heading");
  const activeBlockAttrs = isHeading
    ? editor.getAttributes("heading")
    : editor.getAttributes("paragraph");

  const currentLineHeight = (activeBlockAttrs?.lineHeight as string) || "";
  const currentSpaceBefore =
    (activeBlockAttrs?.marginTop as string) ||
    (activeBlockAttrs?.spaceBefore as string) ||
    "";
  const currentSpaceAfter =
    (activeBlockAttrs?.marginBottom as string) ||
    (activeBlockAttrs?.spaceAfter as string) ||
    "";
  const currentIndentLeft = (activeBlockAttrs?.indentLeft as number) || 0;
  const currentFirstLineIndent = (activeBlockAttrs?.firstLineIndent as string) || "";

  const buttonBase =
    "inline-flex items-center justify-center min-w-[34px] min-h-[34px] sm:min-w-[30px] sm:min-h-[30px] p-1.5 rounded-md text-[var(--foreground)] hover:bg-[var(--surface-secondary)] transition-colors disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-primary shrink-0 cursor-pointer";
  const buttonActive = "bg-primary/15 text-primary font-semibold hover:bg-primary/20 ring-1 ring-primary/25";

  // Estadísticas reactivas para pestaña Revisar
  const editorHTML = editor.getHTML();
  const plainText = editorHTML.replace(/<[^>]+>/g, " ").trim();
  const wordCount = plainText.length === 0 ? 0 : plainText.split(/\s+/).filter(Boolean).length;
  const charCount = plainText.length;
  const readingTime = Math.max(1, Math.ceil(wordCount / 200));

  return (
    <div
      className={`document-top-ribbon border-b border-[var(--border)] bg-[var(--overlay)] sticky top-0 z-40 select-none shadow-xs ${className}`}
    >
      {/* 1. Barra Superior de Pestañas (Estilo Microsoft Word / Google Docs) */}
      <div className="flex items-center justify-between border-b border-[var(--border)] px-2 sm:px-3 pt-1.5 bg-[var(--surface-secondary)]/70">
        <div className="flex items-center gap-1 min-w-0 overflow-x-auto">
          {/* Identificador / Insignia editorial */}
          <div className="flex items-center gap-1.5 px-2 py-1 text-xs font-semibold text-[var(--foreground)]/80 tracking-wide select-none border-r border-[var(--border)] pr-2.5 mr-1 shrink-0">
            <FileText className="w-3.5 h-3.5 text-primary" />
            <span className="hidden sm:inline">DocumentEditor</span>
          </div>

          {/* Selector de Pestañas */}
          <div className="flex items-center gap-0.5 -mb-[1px] shrink-0" role="tablist" aria-label="Pestañas de herramientas">
            {(
              [
                { id: "inicio", label: "Inicio" },
                { id: "insertar", label: "Insertar" },
                { id: "disposicion", label: "Disposición" },
                { id: "revisar", label: "Revisar" },
              ] as const
            ).map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-label={`Pestaña ${tab.label}`}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    closeAllPopovers();
                    setActiveTab(tab.id);
                  }}
                  className={`min-h-[34px] sm:min-h-[30px] px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-t-md transition-all border-t border-x cursor-pointer whitespace-nowrap ${
                    isActive
                      ? "bg-[var(--overlay)] text-[var(--foreground)] border-[var(--border)] font-semibold shadow-xs"
                      : "border-transparent text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--overlay)]/50"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Indicador de Modo Editorial en el extremo derecho */}
        <div className="hidden lg:flex items-center gap-2 text-xs text-[var(--muted)] pr-2 shrink-0">
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-primary/10 text-primary text-[11px] font-medium border border-primary/20">
            <Sparkles className="w-3 h-3" />
            Lienzo Editorial Continuo
          </span>
        </div>
      </div>

      {/* 2. Franja de Comandos y Herramientas (Command Strip adaptable sin desbordamiento) */}
      <div
        className="flex flex-wrap items-center gap-1 px-2 sm:px-3 py-1.5 bg-[var(--overlay)] overflow-visible text-sm min-h-[44px]"
        role="toolbar"
        aria-label="Herramientas del documento"
      >
        {/* PESTAÑA: INICIO (Conjunto Completo y Equilibrado de Redacción) */}
        {activeTab === "inicio" && (
          <>
            {/* 1. Grupo Historial (Deshacer / Rehacer) */}
            {features.history && (
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => editor.chain().focus().undo().run()}
                  disabled={readOnly || !editor.can().undo()}
                  aria-label="Deshacer (Ctrl+Z)"
                  className={buttonBase}
                  title="Deshacer (Ctrl+Z)"
                >
                  <Undo className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => editor.chain().focus().redo().run()}
                  disabled={readOnly || !editor.can().redo()}
                  aria-label="Rehacer (Ctrl+Y)"
                  className={buttonBase}
                  title="Rehacer (Ctrl+Y)"
                >
                  <Redo className="w-4 h-4" />
                </button>
              </div>
            )}

            {features.history && (
              <div className="h-5 w-[1px] bg-border mx-1 shrink-0" aria-hidden="true" />
            )}

            {/* 2. Selector de Formato de Bloque (Párrafo / Encabezados / Cita) */}
            <div className="flex items-center mr-0.5">
              <select
                value={currentBlock}
                onChange={handleBlockChange}
                onBlur={() => editor.commands.clearFormatPreview()}
                disabled={readOnly}
                aria-label="Tipo de bloque de texto"
                className="h-8 px-2 py-1 text-xs font-medium rounded-md border border-input bg-background hover:bg-muted/50 focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-50"
              >
                <option
                  value="paragraph"
                  onMouseEnter={() => editor.commands.setFormatPreview({ type: "paragraph" })}
                >
                  Párrafo Normal
                </option>
                {allowedHeadingLevels.includes(1) && (
                  <option
                    value="h1"
                    onMouseEnter={() => editor.commands.setFormatPreview({ type: "heading", level: 1 })}
                  >
                    Título 1 (H1)
                  </option>
                )}
                {allowedHeadingLevels.includes(2) && (
                  <option
                    value="h2"
                    onMouseEnter={() => editor.commands.setFormatPreview({ type: "heading", level: 2 })}
                  >
                    Título 2 (H2)
                  </option>
                )}
                {allowedHeadingLevels.includes(3) && (
                  <option
                    value="h3"
                    onMouseEnter={() => editor.commands.setFormatPreview({ type: "heading", level: 3 })}
                  >
                    Título 3 (H3)
                  </option>
                )}
                {allowedHeadingLevels.includes(4) && (
                  <option
                    value="h4"
                    onMouseEnter={() => editor.commands.setFormatPreview({ type: "heading", level: 4 })}
                  >
                    Título 4 (H4)
                  </option>
                )}
                {allowedHeadingLevels.includes(5) && (
                  <option
                    value="h5"
                    onMouseEnter={() => editor.commands.setFormatPreview({ type: "heading", level: 5 })}
                  >
                    Título 5 (H5)
                  </option>
                )}
                {allowedHeadingLevels.includes(6) && (
                  <option
                    value="h6"
                    onMouseEnter={() => editor.commands.setFormatPreview({ type: "heading", level: 6 })}
                  >
                    Título 6 (H6)
                  </option>
                )}
                {features.blockquote && (
                  <option
                    value="blockquote"
                    onMouseEnter={() => editor.commands.setFormatPreview({ type: "blockquote" })}
                  >
                    Cita en bloque
                  </option>
                )}
              </select>
            </div>

            <div className="h-5 w-[1px] bg-border mx-1 shrink-0" aria-hidden="true" />

            {/* 3. Grupo Estilos Básicos (Negrita, Cursiva, Subrayado, Tachado) */}
            <div className="flex items-center gap-0.5">
              {features.bold && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => editor.commands.setFormatPreview({ type: "bold" })}
                  onMouseLeave={() => editor.commands.clearFormatPreview()}
                  onFocus={() => editor.commands.setFormatPreview({ type: "bold" })}
                  onBlur={() => editor.commands.clearFormatPreview()}
                  onClick={() => {
                    editor.commands.clearFormatPreview();
                    editor.chain().focus().toggleBold().run();
                  }}
                  disabled={readOnly || !editor.can().toggleBold()}
                  aria-label="Negrita (Ctrl+B)"
                  aria-pressed={editor.isActive("bold")}
                  className={`${buttonBase} ${editor.isActive("bold") ? buttonActive : ""}`}
                  title="Negrita (Ctrl+B)"
                >
                  <Bold className="w-4 h-4" />
                </button>
              )}

              {features.italic && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => editor.commands.setFormatPreview({ type: "italic" })}
                  onMouseLeave={() => editor.commands.clearFormatPreview()}
                  onFocus={() => editor.commands.setFormatPreview({ type: "italic" })}
                  onBlur={() => editor.commands.clearFormatPreview()}
                  onClick={() => {
                    editor.commands.clearFormatPreview();
                    editor.chain().focus().toggleItalic().run();
                  }}
                  disabled={readOnly || !editor.can().toggleItalic()}
                  aria-label="Cursiva (Ctrl+I)"
                  aria-pressed={editor.isActive("italic")}
                  className={`${buttonBase} ${editor.isActive("italic") ? buttonActive : ""}`}
                  title="Cursiva (Ctrl+I)"
                >
                  <Italic className="w-4 h-4" />
                </button>
              )}

              {features.underline && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => editor.commands.setFormatPreview({ type: "underline" })}
                  onMouseLeave={() => editor.commands.clearFormatPreview()}
                  onFocus={() => editor.commands.setFormatPreview({ type: "underline" })}
                  onBlur={() => editor.commands.clearFormatPreview()}
                  onClick={() => {
                    editor.commands.clearFormatPreview();
                    editor.chain().focus().toggleUnderline().run();
                  }}
                  disabled={readOnly || !editor.can().toggleUnderline()}
                  aria-label="Subrayado (Ctrl+U)"
                  aria-pressed={editor.isActive("underline")}
                  className={`${buttonBase} ${editor.isActive("underline") ? buttonActive : ""}`}
                  title="Subrayado (Ctrl+U)"
                >
                  <UnderlineIcon className="w-4 h-4" />
                </button>
              )}

              {features.strike && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => editor.commands.setFormatPreview({ type: "strike" })}
                  onMouseLeave={() => editor.commands.clearFormatPreview()}
                  onFocus={() => editor.commands.setFormatPreview({ type: "strike" })}
                  onBlur={() => editor.commands.clearFormatPreview()}
                  onClick={() => {
                    editor.commands.clearFormatPreview();
                    editor.chain().focus().toggleStrike().run();
                  }}
                  disabled={readOnly || !editor.can().toggleStrike()}
                  aria-label="Tachado"
                  aria-pressed={editor.isActive("strike")}
                  className={`${buttonBase} ${editor.isActive("strike") ? buttonActive : ""}`}
                  title="Tachado"
                >
                  <Strikethrough className="w-4 h-4" />
                </button>
              )}
            </div>

            {(features.textColor || features.textHighlight) && (
              <div className="h-5 w-[1px] bg-[var(--border)] mx-1 shrink-0 hidden sm:block" aria-hidden="true" />
            )}

            {/* Botón compacto "Más formato" exclusivo en móvil para mantener el ribbon breve */}
            <button
              type="button"
              data-testid="ribbon-mobile-more-toggle"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setShowMobileExtraTools((prev) => !prev)}
              aria-expanded={showMobileExtraTools}
              aria-label={showMobileExtraTools ? "Ocultar más formato" : "Más opciones de formato"}
              className={`sm:hidden ${buttonBase} ${showMobileExtraTools ? buttonActive : ""}`}
              title="Más opciones de formato"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {/* 4. Grupo Colores (Color de Texto y Resaltado) — colapsable en móvil */}
            <div className={`${showMobileExtraTools ? "flex" : "hidden sm:flex"} items-center gap-0.5`}>
              {features.textColor && (
                <div className="relative" ref={colorPickerRef}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      const next = !showColorPicker;
                      closeAllPopovers();
                      if (next) setShowColorPicker(true);
                    }}
                    disabled={readOnly}
                    aria-label="Color de texto"
                    aria-expanded={showColorPicker}
                    className={`${buttonBase} ${editor.isActive("textColor") ? buttonActive : ""}`}
                    title="Color de texto"
                  >
                    <Baseline className="w-4 h-4" />
                  </button>

                  {showColorPicker && (
                    <div
                      className="absolute top-full left-0 mt-1 p-2 bg-[var(--overlay)] text-[var(--overlay-foreground)] rounded-xl shadow-2xl border border-[var(--border)] ring-1 ring-black/10 [.dark_&]:ring-white/10 z-50 grid grid-cols-4 gap-1.5 w-44 max-w-[calc(100vw-24px)]"
                      role="dialog"
                      aria-label="Paleta de colores de texto"
                    >
                      {DOCUMENT_COLOR_PALETTE.map((swatch) => (
                        <button
                          key={swatch.value}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onMouseEnter={() =>
                            editor.commands.setFormatPreview({ type: "textColor", color: swatch.value })
                          }
                          onMouseLeave={() => editor.commands.clearFormatPreview()}
                          onFocus={() =>
                            editor.commands.setFormatPreview({ type: "textColor", color: swatch.value })
                          }
                          onBlur={() => editor.commands.clearFormatPreview()}
                          onClick={() => {
                            editor.commands.clearFormatPreview();
                            if (swatch.value === "inherit") {
                              editor.chain().focus().unsetTextColor().run();
                            } else {
                              editor.chain().focus().setTextColor(swatch.value).run();
                            }
                            setShowColorPicker(false);
                          }}
                          title={swatch.name}
                          aria-label={swatch.name}
                          className="w-8 h-8 rounded-md border border-border/60 hover:scale-110 transition-transform focus:outline-none focus:ring-2 focus:ring-ring"
                          style={{
                            backgroundColor:
                              swatch.value === "inherit" ? "#ffffff" : swatch.value,
                          }}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}

              {features.textHighlight && (
                <div className="relative" ref={highlightPickerRef}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      const next = !showHighlightPicker;
                      closeAllPopovers();
                      if (next) setShowHighlightPicker(true);
                    }}
                    disabled={readOnly}
                    aria-label="Color de resaltado"
                    aria-expanded={showHighlightPicker}
                    className={`${buttonBase} ${editor.isActive("textHighlight") ? buttonActive : ""}`}
                    title="Color de resaltado"
                  >
                    <Highlighter className="w-4 h-4" />
                  </button>

                  {showHighlightPicker && (
                    <div
                      className="absolute top-full left-0 mt-1 p-2 bg-[var(--overlay)] text-[var(--overlay-foreground)] rounded-xl shadow-2xl border border-[var(--border)] ring-1 ring-black/10 [.dark_&]:ring-white/10 z-50 grid grid-cols-3 gap-1.5 w-36 max-w-[calc(100vw-24px)]"
                      role="dialog"
                      aria-label="Paleta de resaltado"
                    >
                      {DOCUMENT_HIGHLIGHT_PALETTE.map((swatch) => (
                        <button
                          key={swatch.value}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onMouseEnter={() =>
                            editor.commands.setFormatPreview({
                              type: "textHighlight",
                              color: swatch.value,
                            })
                          }
                          onMouseLeave={() => editor.commands.clearFormatPreview()}
                          onFocus={() =>
                            editor.commands.setFormatPreview({
                              type: "textHighlight",
                              color: swatch.value,
                            })
                          }
                          onBlur={() => editor.commands.clearFormatPreview()}
                          onClick={() => {
                            editor.commands.clearFormatPreview();
                            if (swatch.value === "transparent") {
                              editor.chain().focus().unsetTextHighlight().run();
                            } else {
                              editor.chain().focus().setTextHighlight(swatch.value).run();
                            }
                            setShowHighlightPicker(false);
                          }}
                          title={swatch.name}
                          aria-label={swatch.name}
                          className="w-8 h-8 rounded-md border border-border/60 hover:scale-110 transition-transform focus:outline-none focus:ring-2 focus:ring-ring"
                          style={{
                            backgroundColor:
                              swatch.value === "transparent" ? "#ffffff" : swatch.value,
                          }}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {features.textAlign !== false && (
              <div className="h-5 w-[1px] bg-[var(--border)] mx-1 shrink-0 hidden sm:block" aria-hidden="true" />
            )}

            {/* 5. Grupo Alineación — colapsable en móvil */}
            {features.textAlign !== false && (
              <div className={`${showMobileExtraTools ? "flex" : "hidden sm:flex"} items-center gap-0.5`}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() =>
                    editor.commands.setFormatPreview({ type: "textAlign", align: "left" })
                  }
                  onMouseLeave={() => editor.commands.clearFormatPreview()}
                  onFocus={() =>
                    editor.commands.setFormatPreview({ type: "textAlign", align: "left" })
                  }
                  onBlur={() => editor.commands.clearFormatPreview()}
                  onClick={() => {
                    editor.commands.clearFormatPreview();
                    editor.chain().focus().setTextAlign("left").run();
                  }}
                  disabled={readOnly}
                  aria-label="Alinear a la izquierda"
                  aria-pressed={editor.isActive({ textAlign: "left" })}
                  className={`${buttonBase} ${editor.isActive({ textAlign: "left" }) ? buttonActive : ""}`}
                  title="Alinear a la izquierda"
                >
                  <AlignLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() =>
                    editor.commands.setFormatPreview({ type: "textAlign", align: "center" })
                  }
                  onMouseLeave={() => editor.commands.clearFormatPreview()}
                  onFocus={() =>
                    editor.commands.setFormatPreview({ type: "textAlign", align: "center" })
                  }
                  onBlur={() => editor.commands.clearFormatPreview()}
                  onClick={() => {
                    editor.commands.clearFormatPreview();
                    editor.chain().focus().setTextAlign("center").run();
                  }}
                  disabled={readOnly}
                  aria-label="Centrar texto"
                  aria-pressed={editor.isActive({ textAlign: "center" })}
                  className={`${buttonBase} ${editor.isActive({ textAlign: "center" }) ? buttonActive : ""}`}
                  title="Centrar texto"
                >
                  <AlignCenter className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() =>
                    editor.commands.setFormatPreview({ type: "textAlign", align: "right" })
                  }
                  onMouseLeave={() => editor.commands.clearFormatPreview()}
                  onFocus={() =>
                    editor.commands.setFormatPreview({ type: "textAlign", align: "right" })
                  }
                  onBlur={() => editor.commands.clearFormatPreview()}
                  onClick={() => {
                    editor.commands.clearFormatPreview();
                    editor.chain().focus().setTextAlign("right").run();
                  }}
                  disabled={readOnly}
                  aria-label="Alinear a la derecha"
                  aria-pressed={editor.isActive({ textAlign: "right" })}
                  className={`${buttonBase} ${editor.isActive({ textAlign: "right" }) ? buttonActive : ""}`}
                  title="Alinear a la derecha"
                >
                  <AlignRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() =>
                    editor.commands.setFormatPreview({ type: "textAlign", align: "justify" })
                  }
                  onMouseLeave={() => editor.commands.clearFormatPreview()}
                  onFocus={() =>
                    editor.commands.setFormatPreview({ type: "textAlign", align: "justify" })
                  }
                  onBlur={() => editor.commands.clearFormatPreview()}
                  onClick={() => {
                    editor.commands.clearFormatPreview();
                    editor.chain().focus().setTextAlign("justify").run();
                  }}
                  disabled={readOnly}
                  aria-label="Justificar texto"
                  aria-pressed={editor.isActive({ textAlign: "justify" })}
                  className={`${buttonBase} ${editor.isActive({ textAlign: "justify" }) ? buttonActive : ""}`}
                  title="Justificar texto"
                >
                  <AlignJustify className="w-4 h-4" />
                </button>
              </div>
            )}

            {(features.lineHeight ||
              features.paragraphSpacing ||
              features.indent ||
              features.firstLineIndent) && (
              <div className="h-5 w-[1px] bg-[var(--border)] mx-1 shrink-0 hidden sm:block" aria-hidden="true" />
            )}

            {/* 6. Grupo Tipografía y Formato de Párrafo — colapsable en móvil */}
            {(features.lineHeight ||
              features.paragraphSpacing ||
              features.indent ||
              features.firstLineIndent) && (
              <div className={`${showMobileExtraTools ? "flex" : "hidden sm:flex"} items-center gap-0.5`}>
                {features.lineHeight && (
                  <div className="relative" ref={lineHeightPickerRef}>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        const next = !showLineHeightPicker;
                        closeAllPopovers();
                        if (next) setShowLineHeightPicker(true);
                      }}
                      disabled={readOnly}
                      aria-label="Interlineado"
                      aria-expanded={showLineHeightPicker}
                      className={`${buttonBase} ${currentLineHeight ? buttonActive : ""}`}
                      title={`Interlineado${currentLineHeight ? `: ${currentLineHeight}` : ""}`}
                    >
                      <ArrowDownUp className="w-4 h-4" />
                    </button>

                    {showLineHeightPicker && (
                      <div
                        className="absolute top-full left-0 mt-1 p-1 bg-[var(--overlay)] text-[var(--overlay-foreground)] rounded-xl shadow-2xl border border-[var(--border)] ring-1 ring-black/10 [.dark_&]:ring-white/10 z-50 flex flex-col gap-0.5 min-w-[140px]"
                        role="dialog"
                        aria-label="Opciones de interlineado"
                      >
                        {[
                          { label: "1.0 (Sencillo)", value: "1" },
                          { label: "1.15", value: "1.15" },
                          { label: "1.5", value: "1.5" },
                          { label: "2.0 (Doble)", value: "2" },
                        ].map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onMouseEnter={() =>
                              editor.commands.setFormatPreview({
                                type: "lineHeight",
                                lineHeight: opt.value,
                              })
                            }
                            onMouseLeave={() => editor.commands.clearFormatPreview()}
                            onFocus={() =>
                              editor.commands.setFormatPreview({
                                type: "lineHeight",
                                lineHeight: opt.value,
                              })
                            }
                            onBlur={() => editor.commands.clearFormatPreview()}
                            onClick={() => {
                              editor.commands.clearFormatPreview();
                              editor.chain().focus().setLineHeight(opt.value).run();
                              setShowLineHeightPicker(false);
                            }}
                            className={`px-2 py-1 text-xs text-left rounded hover:bg-muted font-medium flex items-center justify-between ${
                              currentLineHeight === opt.value
                                ? "bg-primary/10 text-primary font-semibold"
                                : ""
                            }`}
                          >
                            <span>{opt.label}</span>
                            {currentLineHeight === opt.value && <span className="text-xs">✓</span>}
                          </button>
                        ))}
                        <div className="h-[1px] bg-border my-0.5" />
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onMouseEnter={() =>
                            editor.commands.setFormatPreview({
                              type: "lineHeight",
                              lineHeight: "normal",
                            })
                          }
                          onMouseLeave={() => editor.commands.clearFormatPreview()}
                          onFocus={() =>
                            editor.commands.setFormatPreview({
                              type: "lineHeight",
                              lineHeight: "normal",
                            })
                          }
                          onBlur={() => editor.commands.clearFormatPreview()}
                          onClick={() => {
                            editor.commands.clearFormatPreview();
                            editor.chain().focus().unsetLineHeight().run();
                            setShowLineHeightPicker(false);
                          }}
                          className="px-2 py-1 text-xs text-left text-muted-foreground hover:bg-muted rounded"
                        >
                          Por defecto
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {features.paragraphSpacing && (
                  <div className="relative" ref={spacingPickerRef}>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        const next = !showSpacingPicker;
                        closeAllPopovers();
                        if (next) setShowSpacingPicker(true);
                      }}
                      disabled={readOnly}
                      aria-label="Espaciado de párrafo"
                      aria-expanded={showSpacingPicker}
                      className={`${buttonBase} ${currentSpaceBefore || currentSpaceAfter ? buttonActive : ""}`}
                      title="Espaciado de párrafo"
                    >
                      <BetweenVerticalStart className="w-4 h-4" />
                    </button>

                    {showSpacingPicker && (
                      <div
                        className="absolute top-full left-0 sm:left-auto sm:right-0 md:left-0 mt-1 p-2.5 bg-[var(--overlay)] text-[var(--overlay-foreground)] rounded-xl shadow-2xl border border-[var(--border)] ring-1 ring-black/10 [.dark_&]:ring-white/10 z-50 flex flex-col gap-2.5 w-56 max-w-[calc(100vw-24px)]"
                        role="dialog"
                        aria-label="Opciones de espaciado"
                      >
                        <div>
                          <div className="text-[11px] font-semibold text-muted-foreground mb-1">
                            Espacio anterior {currentSpaceBefore ? `(${currentSpaceBefore})` : ""}
                          </div>
                          <div className="grid grid-cols-4 gap-1">
                            {["0px", "4px", "8px", "16px"].map((val) => (
                              <button
                                key={val}
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onMouseEnter={() =>
                                  editor.commands.setFormatPreview({ type: "marginTop", margin: val })
                                }
                                onMouseLeave={() => editor.commands.clearFormatPreview()}
                                onFocus={() =>
                                  editor.commands.setFormatPreview({ type: "marginTop", margin: val })
                                }
                                onBlur={() => editor.commands.clearFormatPreview()}
                                onClick={() => {
                                  editor.commands.clearFormatPreview();
                                  if (val === "0px") {
                                    editor.chain().focus().unsetMarginTop().run();
                                  } else {
                                    editor.chain().focus().setMarginTop(val).run();
                                  }
                                }}
                                className={`px-1.5 py-0.5 text-xs rounded border text-center font-medium ${
                                  currentSpaceBefore === val || (!currentSpaceBefore && val === "0px")
                                    ? "bg-primary text-white border-primary"
                                    : "border-input hover:bg-muted"
                                }`}
                              >
                                {val}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <div className="text-[11px] font-semibold text-muted-foreground mb-1">
                            Espacio posterior {currentSpaceAfter ? `(${currentSpaceAfter})` : ""}
                          </div>
                          <div className="grid grid-cols-4 gap-1">
                            {["0px", "4px", "8px", "16px"].map((val) => (
                              <button
                                key={val}
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onMouseEnter={() =>
                                  editor.commands.setFormatPreview({
                                    type: "marginBottom",
                                    margin: val,
                                  })
                                }
                                onMouseLeave={() => editor.commands.clearFormatPreview()}
                                onFocus={() =>
                                  editor.commands.setFormatPreview({
                                    type: "marginBottom",
                                    margin: val,
                                  })
                                }
                                onBlur={() => editor.commands.clearFormatPreview()}
                                onClick={() => {
                                  editor.commands.clearFormatPreview();
                                  if (val === "0px") {
                                    editor.chain().focus().unsetMarginBottom().run();
                                  } else {
                                    editor.chain().focus().setMarginBottom(val).run();
                                  }
                                }}
                                className={`px-1.5 py-0.5 text-xs rounded border text-center font-medium ${
                                  currentSpaceAfter === val || (!currentSpaceAfter && val === "0px")
                                    ? "bg-primary text-white border-primary"
                                    : "border-input hover:bg-muted"
                                }`}
                              >
                                {val}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="h-[1px] bg-border my-0.5" />
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onMouseEnter={() =>
                            editor.commands.setFormatPreview({
                              type: "marginTop",
                              margin: "0px",
                            })
                          }
                          onMouseLeave={() => editor.commands.clearFormatPreview()}
                          onFocus={() =>
                            editor.commands.setFormatPreview({
                              type: "marginTop",
                              margin: "0px",
                            })
                          }
                          onBlur={() => editor.commands.clearFormatPreview()}
                          onClick={() => {
                            editor.commands.clearFormatPreview();
                            editor.chain().focus().unsetParagraphSpacing().run();
                            setShowSpacingPicker(false);
                          }}
                          className="w-full text-center py-1 text-xs text-muted-foreground hover:bg-muted rounded"
                        >
                          Restablecer espaciados
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {features.indent && (
                  <>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() =>
                        editor.commands.setFormatPreview({
                          type: "indent",
                          direction: "decrease",
                        })
                      }
                      onMouseLeave={() => editor.commands.clearFormatPreview()}
                      onFocus={() =>
                        editor.commands.setFormatPreview({
                          type: "indent",
                          direction: "decrease",
                        })
                      }
                      onBlur={() => editor.commands.clearFormatPreview()}
                      onClick={() => {
                        editor.commands.clearFormatPreview();
                        editor.chain().focus().decreaseIndent().run();
                      }}
                      disabled={readOnly || inListItem || currentIndentLeft <= 0}
                      aria-label="Disminuir sangría"
                      className={buttonBase}
                      title="Disminuir sangría"
                    >
                      <IndentDecrease className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() =>
                        editor.commands.setFormatPreview({
                          type: "indent",
                          direction: "increase",
                        })
                      }
                      onMouseLeave={() => editor.commands.clearFormatPreview()}
                      onFocus={() =>
                        editor.commands.setFormatPreview({
                          type: "indent",
                          direction: "increase",
                        })
                      }
                      onBlur={() => editor.commands.clearFormatPreview()}
                      onClick={() => {
                        editor.commands.clearFormatPreview();
                        editor.chain().focus().increaseIndent().run();
                      }}
                      disabled={readOnly || inListItem || currentIndentLeft >= 8}
                      aria-label="Aumentar sangría"
                      className={`${buttonBase} ${currentIndentLeft > 0 ? buttonActive : ""}`}
                      title={`Aumentar sangría${currentIndentLeft > 0 ? ` (nivel ${currentIndentLeft})` : ""}`}
                    >
                      <IndentIncrease className="w-4 h-4" />
                    </button>
                  </>
                )}

                {features.firstLineIndent && (
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() =>
                      editor.commands.setFormatPreview({ type: "firstLineIndent" })
                    }
                    onMouseLeave={() => editor.commands.clearFormatPreview()}
                    onFocus={() =>
                      editor.commands.setFormatPreview({ type: "firstLineIndent" })
                    }
                    onBlur={() => editor.commands.clearFormatPreview()}
                    onClick={() => {
                      editor.commands.clearFormatPreview();
                      editor.chain().focus().toggleFirstLineIndent().run();
                    }}
                    disabled={readOnly || inListItem || isHeading}
                    aria-label="Sangría de primera línea"
                    aria-pressed={Boolean(currentFirstLineIndent)}
                    className={`${buttonBase} ${currentFirstLineIndent ? buttonActive : ""}`}
                    title="Sangría de primera línea"
                  >
                    <Indent className="w-4 h-4" />
                  </button>
                )}

                {features.clearFormat && (
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      editor
                        .chain()
                        .focus()
                        .unsetLineHeight()
                        .unsetParagraphSpacing()
                        .resetIndentation()
                        .run();
                    }}
                    disabled={readOnly}
                    aria-label="Restablecer formato de párrafo"
                    className={buttonBase}
                    title="Restablecer formato de párrafo"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}

            {(features.bulletList || features.orderedList) && (
              <div className="h-5 w-[1px] bg-border mx-1 shrink-0" aria-hidden="true" />
            )}

            {/* 7. Grupo Listas */}
            <div className="flex items-center gap-0.5">
              {features.bulletList && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => editor.chain().focus().toggleBulletList().run()}
                  disabled={readOnly}
                  aria-label="Lista con viñetas"
                  aria-pressed={editor.isActive("bulletList")}
                  className={`${buttonBase} ${editor.isActive("bulletList") ? buttonActive : ""}`}
                  title="Lista con viñetas"
                >
                  <List className="w-4 h-4" />
                </button>
              )}

              {features.orderedList && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => editor.chain().focus().toggleOrderedList().run()}
                  disabled={readOnly}
                  aria-label="Lista numerada"
                  aria-pressed={editor.isActive("orderedList")}
                  className={`${buttonBase} ${editor.isActive("orderedList") ? buttonActive : ""}`}
                  title="Lista numerada"
                >
                  <ListOrdered className="w-4 h-4" />
                </button>
              )}
            </div>

            {(features.link || features.blockquote || features.horizontalRule || features.images || features.columns || features.video) && (
              <div className="h-5 w-[1px] bg-border mx-1 shrink-0" aria-hidden="true" />
            )}

            {/* 8. Grupo Elementos Editoriales Básicos (Cita, Separador, Enlace, Imagen, Columnas) */}
            <div className="flex items-center gap-0.5">
              {features.blockquote && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => editor.commands.setFormatPreview({ type: "blockquote" })}
                  onMouseLeave={() => editor.commands.clearFormatPreview()}
                  onFocus={() => editor.commands.setFormatPreview({ type: "blockquote" })}
                  onBlur={() => editor.commands.clearFormatPreview()}
                  onClick={() => {
                    editor.commands.clearFormatPreview();
                    editor.chain().focus().toggleBlockquote().run();
                  }}
                  disabled={readOnly}
                  aria-label="Cita en bloque"
                  aria-pressed={editor.isActive("blockquote")}
                  className={`${buttonBase} ${editor.isActive("blockquote") ? buttonActive : ""}`}
                  title="Cita en bloque"
                >
                  <Quote className="w-4 h-4" />
                </button>
              )}

              {features.horizontalRule && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => editor.chain().focus().setHorizontalRule().run()}
                  disabled={readOnly}
                  aria-label="Línea horizontal divisoria"
                  className={buttonBase}
                  title="Línea horizontal divisoria"
                >
                  <Minus className="w-4 h-4" />
                </button>
              )}

              {features.link && (
                <div className="relative" ref={activeTab === "inicio" ? linkPopoverRef : undefined}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={handleOpenLinkPopover}
                    disabled={readOnly}
                    aria-label="Insertar o editar enlace"
                    aria-pressed={editor.isActive("link")}
                    aria-expanded={showLinkPopover}
                    className={`${buttonBase} ${editor.isActive("link") ? buttonActive : ""}`}
                    title="Insertar o editar enlace (Ctrl+K)"
                  >
                    <Link2 className="w-4 h-4" />
                  </button>

                  {showLinkPopover && renderLinkPopover()}
                </div>
              )}

              {features.images && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => imageFileInputRef.current?.click()}
                  disabled={readOnly}
                  aria-label="Insertar imagen"
                  className={buttonBase}
                  title="Insertar imagen"
                >
                  <ImageIcon className="w-4 h-4" />
                </button>
              )}

              {features.columns && (
                <div className="relative" ref={activeTab === "inicio" ? columnsPopoverRef : undefined}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setShowColumnsPopover(!showColumnsPopover)}
                    disabled={readOnly}
                    aria-label="Columnas editoriales"
                    aria-expanded={showColumnsPopover}
                    className={`${buttonBase} ${editor.isActive("editorialColumns") ? buttonActive : ""}`}
                    title="Insertar composición de 2 o 3 columnas editoriales"
                  >
                    <Columns2 className="w-4 h-4" />
                  </button>
                  {showColumnsPopover && activeTab === "inicio" && renderColumnsPopover()}
                </div>
              )}

              {(features.gallery || features.images) && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    if (editor?.commands.insertEditorialGallery) {
                      editor.commands.insertEditorialGallery({ layout: "grid", columns: 2, gap: "medium", images: [] });
                    }
                  }}
                  disabled={readOnly}
                  aria-label="Insertar galería"
                  className={`${buttonBase} ${editor.isActive("editorialGallery") ? buttonActive : ""}`}
                  title="Insertar galería editorial de imágenes múltiples"
                >
                  <Images className="w-4 h-4" />
                </button>
              )}

              {features.video && (
                <div className="relative" ref={activeTab === "inicio" ? videoPopoverRef : undefined}>
                  <button
                    type="button"
                    data-testid="ribbon-video-btn"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={handleOpenVideoPopover}
                    disabled={readOnly}
                    aria-label="Insertar video"
                    aria-pressed={editor.isActive("editorialVideo")}
                    aria-expanded={showVideoPopover}
                    className={`${buttonBase} ${editor.isActive("editorialVideo") ? buttonActive : ""}`}
                    title="Insertar video (YouTube, TikTok, Instagram, Facebook)"
                  >
                    <Video className="w-4 h-4" />
                  </button>
                  {showVideoPopover && activeTab === "inicio" && renderVideoPopover()}
                </div>
              )}
            </div>
          </>
        )}

        {/* PESTAÑA: INSERTAR (Enfoque en Elementos Multimedia y Estructura) */}
        {activeTab === "insertar" && (
          <div className="flex flex-wrap items-center gap-2">
            {features.images && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => imageFileInputRef.current?.click()}
                disabled={readOnly}
                aria-label="Insertar imagen"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-primary/10 text-primary hover:bg-primary/20 border border-primary/20 transition-colors"
                title="Cargar fotografía o ilustración (JPEG, PNG, WebP)"
              >
                <ImageIcon className="w-4 h-4" />
                <span>Imagen</span>
              </button>
            )}

            {(features.gallery || features.images) && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  if (editor?.commands.insertEditorialGallery) {
                    editor.commands.insertEditorialGallery({ layout: "grid", columns: 2, gap: "medium", images: [] });
                  }
                }}
                disabled={readOnly}
                aria-label="Insertar galería"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-neon/10 text-foreground hover:bg-neon/20 border border-neon/30 transition-colors cursor-pointer"
                title="Insertar galería editorial de imágenes múltiples"
              >
                <Images className="w-4 h-4 text-neon" />
                <span>Galería</span>
              </button>
            )}

            {features.video && (
              <div className="relative" ref={activeTab === "insertar" ? videoPopoverRef : undefined}>
                <button
                  type="button"
                  data-testid="ribbon-insert-video-btn"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={handleOpenVideoPopover}
                  disabled={readOnly}
                  aria-label="Insertar video"
                  aria-pressed={editor.isActive("editorialVideo")}
                  aria-expanded={showVideoPopover}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-red-500/10 text-foreground hover:bg-red-500/15 border border-red-500/25 transition-colors cursor-pointer"
                  title="Insertar video (YouTube, TikTok, Instagram, Facebook)"
                >
                  <Video className="w-4 h-4 text-red-500" />
                  <span>Video</span>
                </button>
                {showVideoPopover && activeTab === "insertar" && renderVideoPopover()}
              </div>
            )}

            {features.link && (
              <div className="relative" ref={activeTab === "insertar" ? linkPopoverRef : undefined}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={handleOpenLinkPopover}
                  disabled={readOnly}
                  aria-label="Insertar o editar enlace"
                  aria-pressed={editor.isActive("link")}
                  aria-expanded={showLinkPopover}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-muted/60 text-foreground hover:bg-muted border border-border transition-colors"
                  title="Insertar hipervínculo"
                >
                  <Link2 className="w-4 h-4 text-primary" />
                  <span>Hipervínculo</span>
                </button>
                {showLinkPopover && renderLinkPopover()}
              </div>
            )}

            <div className="h-5 w-[1px] bg-border mx-1 shrink-0" aria-hidden="true" />

            {features.blockquote && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => editor.commands.setFormatPreview({ type: "blockquote" })}
                onMouseLeave={() => editor.commands.clearFormatPreview()}
                onFocus={() => editor.commands.setFormatPreview({ type: "blockquote" })}
                onBlur={() => editor.commands.clearFormatPreview()}
                onClick={() => {
                  editor.commands.clearFormatPreview();
                  editor.chain().focus().toggleBlockquote().run();
                }}
                disabled={readOnly}
                aria-label="Cita en bloque"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md text-foreground hover:bg-muted border border-border/80 transition-colors"
                title="Insertar cita textual destacada"
              >
                <Quote className="w-4 h-4" />
                <span>Cita en bloque</span>
              </button>
            )}

            {features.horizontalRule && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => editor.chain().focus().setHorizontalRule().run()}
                disabled={readOnly}
                aria-label="Línea horizontal divisoria"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md text-foreground hover:bg-muted border border-border/80 transition-colors"
                title="Separador temático horizontal"
              >
                <Minus className="w-4 h-4" />
                <span>Separador</span>
              </button>
            )}

            {features.columns && (
              <div className="relative" ref={activeTab === "insertar" ? columnsPopoverRef : undefined}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setShowColumnsPopover(!showColumnsPopover)}
                  disabled={readOnly}
                  aria-label="Columnas editoriales"
                  aria-expanded={showColumnsPopover}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md text-foreground hover:bg-muted border border-border/80 transition-colors cursor-pointer"
                  title="Insertar composición de 2 o 3 columnas editoriales"
                >
                  <Columns2 className="w-4 h-4 text-neon" />
                  <span>Columnas</span>
                </button>
                {showColumnsPopover && activeTab === "insertar" && renderColumnsPopover()}
              </div>
            )}

            <div className="h-5 w-[1px] bg-border mx-1 shrink-0" aria-hidden="true" />

            {/* Inserción rápida de encabezados de sección */}
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <span className="text-[11px] font-medium mr-1">Títulos:</span>
              {[1, 2, 3].map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() =>
                    editor.commands.setFormatPreview({
                      type: "heading",
                      level: lvl as 1 | 2 | 3,
                    })
                  }
                  onMouseLeave={() => editor.commands.clearFormatPreview()}
                  onFocus={() =>
                    editor.commands.setFormatPreview({
                      type: "heading",
                      level: lvl as 1 | 2 | 3,
                    })
                  }
                  onBlur={() => editor.commands.clearFormatPreview()}
                  onClick={() => {
                    editor.commands.clearFormatPreview();
                    editor.chain().focus().toggleHeading({ level: lvl as 1 | 2 | 3 }).run();
                  }}
                  className={`px-2 py-1 text-xs font-semibold rounded border ${
                    editor.isActive("heading", { level: lvl })
                      ? "bg-primary text-white border-primary"
                      : "border-border text-foreground hover:bg-muted"
                  }`}
                  title={`Título ${lvl}`}
                >
                  H{lvl}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* PESTAÑA: DISPOSICIÓN (Ritmo Tipográfico, Márgenes y Sangría) */}
        {activeTab === "disposicion" && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mr-1">
              Ritmo:
            </span>

            {/* Interlineado */}
            {features.lineHeight && (
              <div className="flex items-center gap-1 bg-muted/30 p-1 rounded-md border border-border/60">
                <span className="text-xs text-muted-foreground mr-1 flex items-center gap-1">
                  <ArrowDownUp className="w-3.5 h-3.5" />
                  Línea:
                </span>
                {["1", "1.15", "1.5", "2"].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() =>
                      editor.commands.setFormatPreview({ type: "lineHeight", lineHeight: val })
                    }
                    onMouseLeave={() => editor.commands.clearFormatPreview()}
                    onFocus={() =>
                      editor.commands.setFormatPreview({ type: "lineHeight", lineHeight: val })
                    }
                    onBlur={() => editor.commands.clearFormatPreview()}
                    onClick={() => {
                      editor.commands.clearFormatPreview();
                      editor.chain().focus().setLineHeight(val).run();
                    }}
                    className={`px-2 py-0.5 text-xs rounded font-medium ${
                      currentLineHeight === val
                        ? "bg-primary text-white font-semibold"
                        : "hover:bg-muted text-foreground"
                    }`}
                  >
                    {val}
                  </button>
                ))}
              </div>
            )}

            {/* Espaciado de Párrafo Posterior */}
            {features.paragraphSpacing && (
              <div className="flex items-center gap-1 bg-muted/30 p-1 rounded-md border border-border/60">
                <span className="text-xs text-muted-foreground mr-1 flex items-center gap-1">
                  <BetweenVerticalStart className="w-3.5 h-3.5" />
                  Margen:
                </span>
                {["0px", "8px", "16px"].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() =>
                      editor.commands.setFormatPreview({ type: "marginBottom", margin: val })
                    }
                    onMouseLeave={() => editor.commands.clearFormatPreview()}
                    onFocus={() =>
                      editor.commands.setFormatPreview({ type: "marginBottom", margin: val })
                    }
                    onBlur={() => editor.commands.clearFormatPreview()}
                    onClick={() => {
                      editor.commands.clearFormatPreview();
                      editor.chain().focus().setMarginBottom(val).run();
                    }}
                    className={`px-2 py-0.5 text-xs rounded font-medium ${
                      currentSpaceAfter === val
                        ? "bg-primary text-white font-semibold"
                        : "hover:bg-muted text-foreground"
                    }`}
                  >
                    {val}
                  </button>
                ))}
              </div>
            )}

            {/* Sangrías */}
            {features.indent && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() =>
                    editor.commands.setFormatPreview({
                      type: "indent",
                      direction: "decrease",
                    })
                  }
                  onMouseLeave={() => editor.commands.clearFormatPreview()}
                  onFocus={() =>
                    editor.commands.setFormatPreview({
                      type: "indent",
                      direction: "decrease",
                    })
                  }
                  onBlur={() => editor.commands.clearFormatPreview()}
                  onClick={() => {
                    editor.commands.clearFormatPreview();
                    editor.chain().focus().decreaseIndent().run();
                  }}
                  disabled={readOnly || inListItem || currentIndentLeft <= 0}
                  aria-label="Disminuir sangría"
                  className={buttonBase}
                  title="Disminuir sangría"
                >
                  <IndentDecrease className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() =>
                    editor.commands.setFormatPreview({
                      type: "indent",
                      direction: "increase",
                    })
                  }
                  onMouseLeave={() => editor.commands.clearFormatPreview()}
                  onFocus={() =>
                    editor.commands.setFormatPreview({
                      type: "indent",
                      direction: "increase",
                    })
                  }
                  onBlur={() => editor.commands.clearFormatPreview()}
                  onClick={() => {
                    editor.commands.clearFormatPreview();
                    editor.chain().focus().increaseIndent().run();
                  }}
                  disabled={readOnly || inListItem || currentIndentLeft >= 8}
                  aria-label="Aumentar sangría"
                  className={`${buttonBase} ${currentIndentLeft > 0 ? buttonActive : ""}`}
                  title="Aumentar sangría"
                >
                  <IndentIncrease className="w-4 h-4" />
                </button>
              </div>
            )}

            {features.clearFormat && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  editor
                    .chain()
                    .focus()
                    .unsetLineHeight()
                    .unsetParagraphSpacing()
                    .resetIndentation()
                    .run();
                }}
                disabled={readOnly}
                aria-label="Restablecer formato de párrafo"
                className="px-2 py-1 text-xs text-muted-foreground hover:text-foreground hover:bg-muted rounded border border-border/60 flex items-center gap-1"
                title="Restablecer márgenes e interlineado"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restablecer</span>
              </button>
            )}
          </div>
        )}

        {/* PESTAÑA: REVISAR (Métricas, Estadísticas y Limpieza) */}
        {activeTab === "revisar" && (
          <div className="flex flex-wrap items-center justify-between gap-2 w-full">
            <div className="flex items-center gap-4 text-xs">
              <span className="font-semibold text-foreground">
                {wordCount} <span className="font-normal text-muted-foreground">palabras</span>
              </span>
              <span className="text-border">•</span>
              <span className="font-semibold text-foreground">
                {charCount} <span className="font-normal text-muted-foreground">caracteres</span>
              </span>
              <span className="text-border">•</span>
              <span className="font-semibold text-foreground">
                ~{readingTime} <span className="font-normal text-muted-foreground">min de lectura</span>
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {features.clearFormat && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}
                  disabled={readOnly}
                  className="px-2.5 py-1 text-xs rounded bg-muted/60 hover:bg-muted text-foreground flex items-center gap-1 border border-border"
                  title="Limpiar todos los formatos de la selección"
                >
                  <RemoveFormatting className="w-3.5 h-3.5" />
                  <span>Limpiar formato</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Input de archivo persistente disponible en todas las pestañas */}
        <input
          type="file"
          ref={imageFileInputRef}
          accept="image/jpeg,image/png,image/webp"
          onChange={handleImageFileSelected}
          className="hidden"
          aria-hidden="true"
        />
      </div>
    </div>
  );
}
