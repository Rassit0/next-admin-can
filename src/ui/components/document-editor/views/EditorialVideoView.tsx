"use client";

import React, { useState, useCallback, useMemo, useEffect } from "react";
import { NodeViewWrapper } from "@tiptap/react";
import type { ReactNodeViewProps } from "@tiptap/react";
import {
  Video,
  Pencil,
  Trash2,
  ExternalLink,
  Check,
  X,
  AlertCircle,
  Loader2,
  ArrowUp,
  ArrowDown,
  MessageSquare,
  Info,
  RefreshCw,
} from "lucide-react";
import {
  detectVideoProviderFromUrl,
  getEditorialVideoPresentationConfig,
  parseEditorialVideoUrl,
  resolveEditorialVideoFromAttrs,
  sanitizeEditorialVideoCaption,
  type EditorialVideoAspectRatio,
  type EditorialVideoProvider,
} from "../utils/editorial-video";
import { getBlockMoveBounds, moveBlockNodeStep } from "../utils/move-block-node";

export function EditorialVideoView({
  editor,
  node,
  updateAttributes,
  deleteNode,
  selected,
  getPos,
}: ReactNodeViewProps) {
  const rawProvider = node.attrs?.provider as EditorialVideoProvider | undefined;
  const rawVideoId = typeof node.attrs?.videoId === "string" ? node.attrs.videoId : "";
  const rawUrl = typeof node.attrs?.url === "string" ? node.attrs.url : "";
  const rawCaption = typeof node.attrs?.caption === "string" ? node.attrs.caption : "";
  const rawAspectRatio = node.attrs?.aspectRatio as EditorialVideoAspectRatio | undefined;

  const resolvedVideo = useMemo(
    () =>
      resolveEditorialVideoFromAttrs({
        provider: rawProvider,
        videoId: rawVideoId,
        url: rawUrl,
        aspectRatio: rawAspectRatio,
      }),
    [rawProvider, rawVideoId, rawUrl, rawAspectRatio],
  );

  const isEditable = Boolean(editor?.isEditable);

  const [isEditingUrl, setIsEditingUrl] = useState(false);
  const [urlDraft, setUrlDraft] = useState(resolvedVideo?.canonicalUrl ?? rawUrl);
  const [urlError, setUrlError] = useState<string | null>(null);

  const [isEditingCaption, setIsEditingCaption] = useState(false);
  const [captionDraft, setCaptionDraft] = useState(rawCaption);

  const [iframeLoadedKey, setIframeLoadedKey] = useState<string | null>(null);
  const [iframeErrorKey, setIframeErrorKey] = useState<string | null>(null);
  const [iframeTimedOutKey, setIframeTimedOutKey] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  const currentPos = typeof getPos === "function" ? getPos() : undefined;
  const moveBounds = getBlockMoveBounds(editor, currentPos);

  const embedUrl = resolvedVideo?.embedUrl ?? null;
  const canonicalUrl = resolvedVideo?.canonicalUrl ?? null;
  const providerLabel = resolvedVideo?.providerLabel ?? "Video";

  const presentation = resolvedVideo
    ? getEditorialVideoPresentationConfig(
        resolvedVideo.provider,
        resolvedVideo.aspectRatio,
      )
    : {
        badgeClassName: "bg-muted text-muted-foreground border-border",
        frameWrapperClassName:
          "relative w-full aspect-video bg-zinc-950 overflow-hidden",
        aspectLabel: "16:9",
      };

  const detectedDraftAdapter = useMemo(
    () => (urlDraft.trim() ? detectVideoProviderFromUrl(urlDraft) : null),
    [urlDraft],
  );

  const iframeKey = embedUrl ? `${embedUrl}#${retryNonce}` : "";
  const isIframeLoaded = Boolean(iframeKey) && iframeLoadedKey === iframeKey;
  const hasIframeError = Boolean(iframeKey) && iframeErrorKey === iframeKey;
  const isIframeTimedOut = Boolean(iframeKey) && iframeTimedOutKey === iframeKey;

  useEffect(() => {
    if (!iframeKey || isIframeLoaded || hasIframeError || isIframeTimedOut) {
      return;
    }
    const timeoutId = window.setTimeout(() => {
      setIframeTimedOutKey(iframeKey);
    }, 8000);
    return () => window.clearTimeout(timeoutId);
  }, [iframeKey, isIframeLoaded, hasIframeError, isIframeTimedOut]);

  const handleRetryEmbed = useCallback(() => {
    setIframeTimedOutKey(null);
    setIframeErrorKey(null);
    setIframeLoadedKey(null);
    setRetryNonce((prev) => prev + 1);
  }, []);

  const handleMove = useCallback(
    (direction: "up" | "down") => {
      if (!isEditable) return;
      const pos = typeof getPos === "function" ? getPos() : undefined;
      moveBlockNodeStep(editor, pos, direction);
    },
    [editor, getPos, isEditable],
  );

  const handleOpenUrlEditor = useCallback(() => {
    if (!isEditable) return;
    setUrlDraft(canonicalUrl ?? rawUrl);
    setUrlError(null);
    setIsEditingUrl(true);
  }, [isEditable, canonicalUrl, rawUrl]);

  const handleCancelUrlEdit = useCallback(() => {
    setUrlDraft(canonicalUrl ?? rawUrl);
    setUrlError(null);
    setIsEditingUrl(false);
  }, [canonicalUrl, rawUrl]);

  const handleSubmitUrlEdit = useCallback(
    (e?: React.FormEvent) => {
      e?.preventDefault();
      if (!isEditable) return;
      const parsed = parseEditorialVideoUrl(urlDraft);
      if (!parsed.ok) {
        setUrlError(parsed.error);
        return;
      }
      updateAttributes({
        provider: parsed.video.provider,
        videoId: parsed.video.videoId,
        url: parsed.video.canonicalUrl,
        aspectRatio: parsed.video.aspectRatio,
      });
      setUrlError(null);
      setIsEditingUrl(false);
    },
    [isEditable, urlDraft, updateAttributes],
  );

  const handleCommitCaption = useCallback(() => {
    if (!isEditable) return;
    const sanitized = sanitizeEditorialVideoCaption(captionDraft);
    updateAttributes({ caption: sanitized });
    setCaptionDraft(sanitized ?? "");
    setIsEditingCaption(false);
  }, [isEditable, captionDraft, updateAttributes]);

  const handleCancelCaption = useCallback(() => {
    setCaptionDraft(rawCaption);
    setIsEditingCaption(false);
  }, [rawCaption]);

  const handleDelete = useCallback(() => {
    if (!isEditable) return;
    const pos = typeof getPos === "function" ? getPos() : undefined;
    if (typeof pos === "number" && editor?.commands.deleteEditorialVideo) {
      editor.commands.deleteEditorialVideo(pos);
      return;
    }
    deleteNode();
  }, [isEditable, getPos, editor, deleteNode]);

  const stopProseMirrorEvent = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  return (
    <NodeViewWrapper
      as="figure"
      data-node="editorialVideo"
      data-provider={resolvedVideo?.provider ?? rawProvider ?? "youtube"}
      data-video-id={resolvedVideo?.videoId ?? rawVideoId}
      data-testid="editorial-video-node"
      className={`editorial-video-card group relative my-6 w-full max-w-full clear-both rounded-2xl border bg-[var(--overlay)] transition-all select-none overflow-hidden ${
        selected
          ? "border-primary ring-2 ring-primary/25 shadow-md"
          : "border-[var(--border)] shadow-xs hover:border-primary/40"
      }`}
    >
      {/* Barra superior contextual del bloque de video */}
      <div
        contentEditable={false}
        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-[var(--border)] bg-[var(--surface-secondary)]/70"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            data-testid="video-provider-badge"
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold border shrink-0 ${presentation.badgeClassName}`}
          >
            <Video className="w-3.5 h-3.5" />
            <span>{providerLabel}</span>
          </span>
          <span className="text-[11px] text-[var(--muted)] font-mono truncate hidden sm:inline">
            {resolvedVideo
              ? `ID: ${resolvedVideo.videoId} · ${presentation.aspectLabel}`
              : "Enlace inválido o no disponible"}
          </span>
        </div>

        <div
          className="flex items-center gap-1 shrink-0"
          onMouseDown={stopProseMirrorEvent}
        >
          {isEditable && (
            <>
              <button
                type="button"
                data-testid="video-move-up-btn"
                onClick={() => handleMove("up")}
                disabled={!moveBounds.canMoveUp}
                aria-label="Subir bloque de video"
                title="Subir bloque"
                className="inline-flex items-center justify-center w-7 h-7 rounded-md text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--overlay)] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-testid="video-move-down-btn"
                onClick={() => handleMove("down")}
                disabled={!moveBounds.canMoveDown}
                aria-label="Bajar bloque de video"
                title="Bajar bloque"
                className="inline-flex items-center justify-center w-7 h-7 rounded-md text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--overlay)] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-testid="video-edit-url-btn"
                onClick={handleOpenUrlEditor}
                aria-label="Cambiar enlace del video"
                title="Cambiar enlace del video"
                className="inline-flex items-center gap-1 px-2 h-7 rounded-md text-xs font-medium text-[var(--foreground)] hover:bg-[var(--overlay)] border border-transparent hover:border-[var(--border)] transition-colors cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Cambiar enlace</span>
              </button>
            </>
          )}

          {canonicalUrl && (
            <a
              href={canonicalUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="video-open-external-link"
              aria-label={`Abrir video en ${providerLabel} en una nueva pestaña`}
              title={`Abrir en ${providerLabel}`}
              className="inline-flex items-center justify-center w-7 h-7 rounded-md text-[var(--muted)] hover:text-primary hover:bg-[var(--overlay)] transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}

          {isEditable && (
            <button
              type="button"
              data-testid="video-delete-btn"
              onClick={handleDelete}
              aria-label="Eliminar video"
              title="Eliminar video"
              className="inline-flex items-center justify-center w-7 h-7 rounded-md text-[var(--muted)] hover:text-[var(--danger)] hover:bg-[var(--danger)]/10 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Formulario inline para reemplazar el enlace del video (autodetección multiplataforma) */}
      {isEditable && isEditingUrl && (
        <div
          contentEditable={false}
          data-testid="video-edit-url-form"
          className="px-3 py-2.5 border-b border-[var(--border)] bg-[var(--overlay)]"
          onMouseDown={stopProseMirrorEvent}
          onKeyDown={stopProseMirrorEvent}
        >
          <form onSubmit={handleSubmitUrlEdit} className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor={`video-edit-input-${resolvedVideo?.videoId ?? "new"}`}
                className="block text-xs font-semibold text-[var(--foreground)]"
              >
                Reemplazar URL del video (YouTube, TikTok, Instagram o Facebook)
              </label>
              {detectedDraftAdapter && (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                  Detectado: {detectedDraftAdapter.label}
                </span>
              )}
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <input
                id={`video-edit-input-${resolvedVideo?.videoId ?? "new"}`}
                type="text"
                data-testid="video-edit-url-input"
                value={urlDraft}
                onChange={(e) => {
                  setUrlDraft(e.target.value);
                  if (urlError) setUrlError(null);
                }}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === "Escape") {
                    e.preventDefault();
                    handleCancelUrlEdit();
                  }
                }}
                placeholder="https://www.youtube.com/..., tiktok.com/@.../video/..., instagram.com/reel/... o facebook.com/..."
                className={`flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-md border bg-[var(--surface-secondary)] text-[var(--foreground)] focus:outline-none focus:ring-2 ${
                  urlError
                    ? "border-[var(--danger)] focus:ring-[var(--danger)]"
                    : "border-[var(--border)] focus:ring-primary"
                }`}
                autoFocus
              />
              <div className="flex items-center justify-end gap-1.5 shrink-0">
                <button
                  type="button"
                  data-testid="video-edit-url-cancel"
                  onClick={handleCancelUrlEdit}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-md text-[var(--muted)] hover:bg-[var(--surface-secondary)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Cancelar</span>
                </button>
                <button
                  type="submit"
                  data-testid="video-edit-url-save"
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md bg-primary text-white hover:bg-primary/90 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Guardar</span>
                </button>
              </div>
            </div>
            {urlError && (
              <p
                role="alert"
                data-testid="video-edit-url-error"
                className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--danger)]"
              >
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{urlError}</span>
              </p>
            )}
          </form>
        </div>
      )}

      {/* Contenedor responsive adaptable al formato (16:9 horizontal / 9:16 o 4:5 vertical) */}
      <div
        contentEditable={false}
        className="w-full bg-[var(--surface-secondary)]/30 py-0 sm:py-2"
      >
        <div className={presentation.frameWrapperClassName}>
          {resolvedVideo && embedUrl && !hasIframeError ? (
            <>
              {!isIframeLoaded && !isIframeTimedOut && (
                <div
                  data-testid="video-loading-state"
                  className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-zinc-950/90 text-zinc-300 z-10 pointer-events-none"
                >
                  <Loader2 className="w-6 h-6 animate-spin text-primary" />
                  <span className="text-xs font-medium">
                    Cargando vista previa de {providerLabel}...
                  </span>
                </div>
              )}
              {!isIframeLoaded && isIframeTimedOut && (
                <div
                  data-testid="video-timeout-fallback"
                  className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-5 text-center bg-zinc-950/95 text-zinc-200 z-10"
                >
                  <AlertCircle className="w-7 h-7 text-amber-400" />
                  <div className="space-y-1 max-w-sm">
                    <p className="text-xs sm:text-sm font-semibold">
                      La vista previa de {providerLabel} tardó demasiado en responder
                    </p>
                    <p className="text-[11px] text-zinc-400">
                      El reproductor pudo haber sido bloqueado por la red, el navegador o la plataforma original.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      data-testid="video-retry-embed-btn"
                      onClick={handleRetryEmbed}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-white/10 text-white hover:bg-white/20 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Reintentar</span>
                    </button>
                    {isEditable && (
                      <button
                        type="button"
                        onClick={handleOpenUrlEditor}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-primary text-white hover:bg-primary/90 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Cambiar enlace</span>
                      </button>
                    )}
                    {canonicalUrl && (
                      <a
                        href={canonicalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-white/10 text-white hover:bg-white/20"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Abrir en {providerLabel}</span>
                      </a>
                    )}
                  </div>
                </div>
              )}
              <iframe
                key={iframeKey}
                src={embedUrl}
                title={
                  rawCaption
                    ? `Video de ${providerLabel}: ${rawCaption}`
                    : `Video de ${providerLabel}`
                }
                className="absolute inset-0 w-full h-full border-0"
                onLoad={() => setIframeLoadedKey(iframeKey)}
                onError={() => setIframeErrorKey(iframeKey)}
                {...resolvedVideo.iframeSecurityProps}
              />
            </>
          ) : (
            <div
              data-testid="video-error-state"
              className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center bg-zinc-950 text-zinc-200"
            >
              <AlertCircle className="w-8 h-8 text-amber-400" />
              <div className="space-y-1 max-w-md">
                <p className="text-sm font-semibold">
                  No se pudo cargar la vista previa del video
                </p>
                <p className="text-xs text-zinc-400">
                  Verifica que el enlace sea público y corresponda a una plataforma compatible, o ábrelo externamente.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {isEditable && (
                  <button
                    type="button"
                    onClick={handleOpenUrlEditor}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-primary text-white hover:bg-primary/90 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Cambiar enlace</span>
                  </button>
                )}
                {canonicalUrl && (
                  <a
                    href={canonicalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-white/10 text-white hover:bg-white/20"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Abrir en {providerLabel}</span>
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Nota discreta sobre restricciones de privacidad de plataforma (TikTok/Instagram/Facebook) */}
      {isEditable && resolvedVideo?.privacyHint && (
        <div
          contentEditable={false}
          className="px-3 py-1.5 border-t border-[var(--border)] bg-[var(--surface-secondary)]/40 flex items-center justify-between gap-2 text-[11px] text-[var(--muted)]"
        >
          <span className="flex items-center gap-1.5 min-w-0">
            <Info className="w-3.5 h-3.5 shrink-0 opacity-75" />
            <span className="truncate">{resolvedVideo.privacyHint}</span>
          </span>
          {canonicalUrl && (
            <a
              href={canonicalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 font-medium text-primary hover:underline"
            >
              Ver en {providerLabel}
            </a>
          )}
        </div>
      )}

      {/* Pie de video opcional */}
      {isEditable ? (
        <figcaption
          contentEditable={false}
          className="px-3 py-2 border-t border-[var(--border)] bg-[var(--overlay)]"
          onMouseDown={stopProseMirrorEvent}
          onKeyDown={stopProseMirrorEvent}
        >
          {isEditingCaption ? (
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                data-testid="video-caption-edit-input"
                aria-label="Pie de video"
                value={captionDraft}
                onChange={(e) => setCaptionDraft(e.target.value)}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleCommitCaption();
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    handleCancelCaption();
                  }
                }}
                onBlur={handleCommitCaption}
                placeholder="Escribe una descripción breve del video (opcional)..."
                maxLength={300}
                className="flex-1 min-w-0 px-2 py-1 text-xs rounded border border-[var(--border)] bg-[var(--surface-secondary)] text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-primary"
                autoFocus
              />
              <button
                type="button"
                aria-label="Guardar pie de video"
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleCommitCaption();
                }}
                className="p-1 rounded text-primary hover:bg-[var(--surface-secondary)] cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              data-testid="video-caption-trigger"
              onClick={() => {
                setCaptionDraft(rawCaption);
                setIsEditingCaption(true);
              }}
              className="w-full text-left flex items-center gap-1.5 text-xs text-[var(--muted)] hover:text-[var(--foreground)] transition-colors cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5 shrink-0 opacity-70" />
              {rawCaption ? (
                <span className="italic text-[var(--foreground)]/85 truncate">
                  {rawCaption}
                </span>
              ) : (
                <span className="opacity-75">Añadir pie de video (opcional)...</span>
              )}
            </button>
          )}
        </figcaption>
      ) : rawCaption ? (
        <figcaption className="px-4 py-2.5 text-center text-xs sm:text-sm italic text-muted-foreground border-t border-[var(--border)] bg-[var(--overlay)]">
          {rawCaption}
        </figcaption>
      ) : null}
    </NodeViewWrapper>
  );
}
