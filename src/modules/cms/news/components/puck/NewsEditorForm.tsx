"use client";

import {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from "react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import {
  Input,
  Select,
  ListBox,
  TextField,
  Label,
  TextArea,
  Button,
  Modal,
} from "@heroui/react";
import { FileUploader } from "@/ui/components/file-uploader/FileUploader";
import { getNewsCategories, INewsCategory } from "@/modules/cms/news-categories";
import { INews, NewsStatus } from "../../interfaces/news.interface";
import { addNews } from "../../actions/add";
import { editNews } from "../../actions/edit";
import { uploadNewsAsset, cancelNewsUploadSession } from "../../actions/assets";
import {
  Maximize,
  Minimize,
  Eye,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  SlidersHorizontal,
  Check,
} from "lucide-react";
import { NewsPreview } from "./NewsPreview";
import { serverConfig } from "./config.server";
import {
  DocumentEditor,
  MAX_EDITORIAL_GALLERY_IMAGES,
} from "@/ui/components/document-editor";
import type {
  DocumentEditorRef,
  DocumentImageUploadHandler,
} from "@/ui/components/document-editor/types/editor-api";
import type { DocumentChangeEvent } from "@/ui/components/document-editor/types/sync";
import {
  newsToDocumentEditorContent,
  documentEditorToNewsPayload,
  type NormalizedStructuredContent,
} from "../../adapters/document-news-adapter";

interface Props {
  mode: "create" | "edit";
  uploadSessionId: string;
  initialData?: INews;
}

type SaveStatus =
  | "Guardado"
  | "Cambios sin guardar"
  | "Guardando..."
  | "Error"
  | "Sin cambios";

type ConfirmModalAction =
  | { type: "discard-content" }
  | { type: "discard-metadata" }
  | { type: "leave"; targetHref: string }
  | { type: "cancel-create"; targetHref: string }
  | null;

const StatusIndicator = ({ status }: { status: SaveStatus }) => {
  if (status === "Guardado")
    return (
      <span className="text-success text-sm font-medium mr-2">✓ Guardado</span>
    );
  if (status === "Cambios sin guardar")
    return (
      <span className="text-warning text-sm font-medium mr-2">
        ● Cambios sin guardar
      </span>
    );
  if (status === "Guardando...")
    return (
      <span className="text-default-500 text-sm font-medium mr-2">
        ◌ Guardando...
      </span>
    );
  if (status === "Error")
    return (
      <span className="text-danger text-sm font-medium mr-2">
        ⚠ No se pudo guardar
      </span>
    );
  return null;
};

interface EditorActionsProps {
  mode: "create" | "edit";
  isSaving: boolean;
  isSavingMetadata?: boolean;
  uploadingCount: number;
  contentDirty: boolean;
  metadataDirty?: boolean;
  contentStatus: SaveStatus;
  metadataStatus?: SaveStatus;
  isFullscreen: boolean;
  toggleFullscreen: () => void;
  openPreview: () => void;
  onSaveContent: () => void;
  onSaveMetadata?: () => void;
  onSaveAll?: () => void;
  onDiscardContent?: () => void;
  onCancelCreate?: () => void;
}

const EditorActions = ({
  mode,
  isSaving,
  isSavingMetadata = false,
  uploadingCount,
  contentDirty,
  metadataDirty = false,
  contentStatus,
  isFullscreen,
  toggleFullscreen,
  openPreview,
  onSaveContent,
  onSaveAll,
  onDiscardContent,
  onCancelCreate,
}: EditorActionsProps) => {
  const isBusy = isSaving || isSavingMetadata;
  const isBothDirty = contentDirty && metadataDirty;

  return (
    <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-3">
      <StatusIndicator status={contentStatus} />

      <Button
        variant="ghost"
        size="sm"
        onPress={toggleFullscreen}
        className="min-w-10 px-2"
        aria-label={
          isFullscreen ? "Salir de pantalla completa" : "Pantalla completa"
        }
      >
        {isFullscreen ? <Minimize size={18} /> : <Maximize size={18} />}
      </Button>

      <Button
        variant="ghost"
        size="sm"
        onPress={openPreview}
        className="min-w-10 px-2"
        aria-label="Vista previa"
      >
        <Eye size={18} className="sm:hidden" />
        <span className="hidden sm:inline">Vista previa</span>
      </Button>

      {mode === "create" ? (
        <>
          <Button
            variant="secondary"
            size="sm"
            onPress={onCancelCreate}
            isDisabled={isSaving}
          >
            Cancelar
          </Button>
          <Button
            variant="primary"
            size="sm"
            onPress={onSaveContent}
            isDisabled={uploadingCount > 0 || isSaving}
            isPending={isSaving}
          >
            {uploadingCount > 0 ? "Subiendo..." : "Crear Noticia"}
          </Button>
        </>
      ) : (
        <>
          <Button
            variant="secondary"
            size="sm"
            onPress={onDiscardContent}
            isDisabled={!contentDirty || isBusy}
          >
            <span className="hidden sm:inline">Descartar cambios</span>
            <span className="inline sm:hidden">Descartar</span>
          </Button>

          {isBothDirty && onSaveAll && (
            <Button
              variant="primary"
              size="sm"
              onPress={onSaveAll}
              isDisabled={uploadingCount > 0 || isBusy}
              isPending={isBusy}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {uploadingCount > 0 ? (
                "Subiendo..."
              ) : (
                <>
                  <Check size={16} className="sm:mr-1" />
                  <span className="hidden sm:inline">Guardar todo</span>
                  <span className="inline sm:hidden">Todo</span>
                </>
              )}
            </Button>
          )}

          <Button
            variant={isBothDirty ? "secondary" : "primary"}
            size="sm"
            onPress={onSaveContent}
            isDisabled={!contentDirty || uploadingCount > 0 || isBusy}
            isPending={isSaving}
          >
            {uploadingCount > 0 ? (
              "Subiendo..."
            ) : (
              <>
                <span className="hidden sm:inline">Guardar contenido</span>
                <span className="inline sm:hidden">Guardar</span>
              </>
            )}
          </Button>
        </>
      )}
    </div>
  );
};

export const NewsEditorForm = ({
  mode,
  uploadSessionId,
  initialData,
}: Props) => {
  const router = useRouter();

  // Keep a stable uploadSessionId across the entire client editing session
  const [activeUploadSessionId] = useState(() => uploadSessionId);
  const [currentSlug, setCurrentSlug] = useState(initialData?.slug || "");

  // General Form State
  const initialPublishedAt = initialData?.publishedAt
    ? new Date(initialData.publishedAt).toISOString().slice(0, 16)
    : "";

  const [title, setTitle] = useState(initialData?.title || "");
  const [excerpt, setExcerpt] = useState(initialData?.excerpt || "");
  const [categoryId, setCategoryId] = useState(initialData?.category?.id || "");
  const [authorName, setAuthorName] = useState(initialData?.authorName || "");
  const [status, setStatus] = useState<NewsStatus>(
    initialData?.status || "DRAFT",
  );
  const [publishedAt, setPublishedAt] = useState(initialPublishedAt);

  const [coverFiles, setCoverFiles] = useState<File[]>([]);
  const [coverUrl, setCoverUrl] = useState(initialData?.imageUrl || "");
  const [coverUploaderKey, setCoverUploaderKey] = useState(0);

  const [categories, setCategories] = useState<INewsCategory[]>([]);
  const [isMetadataExpanded, setIsMetadataExpanded] = useState(true);
  const [isMetadataModalOpen, setIsMetadataModalOpen] = useState(false);

  // Metadata Baseline & Dirty State
  const [metadataBaseline, setMetadataBaseline] = useState({
    title: initialData?.title || "",
    excerpt: initialData?.excerpt || "",
    categoryId: initialData?.category?.id || "",
    authorName: initialData?.authorName || "",
    status: (initialData?.status || "DRAFT") as NewsStatus,
    publishedAt: initialPublishedAt,
    coverUrl: initialData?.imageUrl || "",
  });

  const [metadataSaveError, setMetadataSaveError] = useState(false);

  const metadataDirty =
    title !== metadataBaseline.title ||
    excerpt !== metadataBaseline.excerpt ||
    categoryId !== metadataBaseline.categoryId ||
    authorName !== metadataBaseline.authorName ||
    status !== metadataBaseline.status ||
    publishedAt !== metadataBaseline.publishedAt ||
    coverFiles.length > 0 ||
    coverUrl !== metadataBaseline.coverUrl;

  // DocumentEditor Content State & Adaptation
  const documentEditorRef = useRef<DocumentEditorRef>(null);

  const initialEditorState = useMemo(
    () => newsToDocumentEditorContent(initialData),
    [initialData],
  );

  const latestChangeEventRef = useRef<DocumentChangeEvent | null>(null);
  const baselineHashRef = useRef<string>("");

  const [editorResetKey, setEditorResetKey] = useState(0);
  const [contentDirty, setContentDirty] = useState(false);
  const [contentStatus, setContentStatus] = useState<SaveStatus>(
    mode === "create" ? "Sin cambios" : "Guardado",
  );

  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [previewData, setPreviewData] = useState<{
    html: string;
    structured: NormalizedStructuredContent;
  } | null>(null);
  const [confirmModal, setConfirmModal] = useState<ConfirmModalAction>(null);

  // Uploading and Saving states
  const [uploadingCount, setUploadingCount] = useState(0);
  const [isSavingGeneral, setIsSavingGeneral] = useState(false);
  const [isSavingContent, setIsSavingContent] = useState(false);
  const [isSavingCreate, setIsSavingCreate] = useState(false);

  const isAnySaving = isSavingGeneral || isSavingContent || isSavingCreate;
  const hasUnsavedChanges = metadataDirty || contentDirty;
  const isNavigatingAwayRef = useRef(false);
  const hasHistoryGuardRef = useRef(false);
  const isPoppingGuardRef = useRef(false);

  const addUploading = useCallback(() => setUploadingCount((c) => c + 1), []);
  const removeUploading = useCallback(
    () => setUploadingCount((c) => Math.max(0, c - 1)),
    [],
  );

  // Event handler for DocumentEditor changes
  const handleEditorChange = useCallback(
    (event: DocumentChangeEvent) => {
      latestChangeEventRef.current = event;

      // On initial mount or first transaction, capture initial hash baseline
      if (!baselineHashRef.current) {
        baselineHashRef.current = event.contentHash;
        return;
      }

      const isChanged = event.contentHash !== baselineHashRef.current;
      setContentDirty(isChanged);
      setContentStatus((prev) => {
        if (prev === "Guardando...") return prev;
        if (isChanged) return "Cambios sin guardar";
        return mode === "create" ? "Sin cambios" : "Guardado";
      });
    },
    [mode],
  );

  // Image upload handler connected to backend assets service
  const handleDocumentImageUpload: DocumentImageUploadHandler = useCallback(
    async (file) => {
      addUploading();
      try {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("uploadSessionId", activeUploadSessionId);

        const res = await uploadNewsAsset(activeUploadSessionId, formData);
        if (res?.error || !res?.data) {
          const msg = res?.message || "Error al subir la imagen en el servidor";
          toast.error(msg);
          throw new Error(msg);
        }

        toast.success("Imagen subida correctamente");
        return {
          src: res.data.url,
          assetId: res.data.id,
          alt: file.name.replace(/\.[^/.]+$/, ""),
        };
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Error de red al subir imagen";
        toast.error(message);
        throw err;
      } finally {
        removeUploading();
      }
    },
    [activeUploadSessionId, addUploading, removeUploading],
  );

  // Fullscreen mode
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    if (isFullscreen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isFullscreen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === "Escape" &&
        isFullscreen &&
        !confirmModal &&
        !isPreviewOpen &&
        !isMetadataModalOpen
      ) {
        setIsFullscreen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isFullscreen, confirmModal, isPreviewOpen, isMetadataModalOpen]);

  useEffect(() => {
    getNewsCategories().then((res) => {
      if (!res.error && res.data) {
        setCategories(res.data);
      }
    });
  }, []);

  // Suppress unhandledRejection: [object Event] on Next.js dev overlay
  useEffect(() => {
    if (process.env.NODE_ENV !== "development") return;

    const handleRejection = (e: PromiseRejectionEvent) => {
      if (e.reason instanceof Event && e.reason.type === "error") {
        const target = e.reason.target as HTMLElement;
        if (target && target.tagName === "LINK") {
          e.preventDefault();
        }
      }
    };

    window.addEventListener("unhandledrejection", handleRejection);
    return () =>
      window.removeEventListener("unhandledrejection", handleRejection);
  }, []);

  // Browser tab close / refresh protection when there are unsaved changes
  useEffect(() => {
    if (!hasUnsavedChanges) return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isNavigatingAwayRef.current) return;
      e.preventDefault();
      e.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedChanges]);

  // In-app link and ButtonBack navigation protection
  useEffect(() => {
    if (!hasUnsavedChanges) return;

    const handleInterceptButtonBack = (e: Event) => {
      if (isNavigatingAwayRef.current) return;
      const target = e.target as HTMLElement | null;
      const backBtn = target?.closest('button[aria-label="Volver"]');
      if (!backBtn) return;

      e.preventDefault();
      e.stopPropagation();
      if (
        "stopImmediatePropagation" in e &&
        typeof e.stopImmediatePropagation === "function"
      ) {
        e.stopImmediatePropagation();
      }
      setConfirmModal({
        type: mode === "create" ? "cancel-create" : "leave",
        targetHref: "/admin/web/news",
      });
    };

    const handleDocumentClick = (e: MouseEvent) => {
      if (isNavigatingAwayRef.current) return;
      if (e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

      const target = e.target as HTMLElement | null;
      const backBtn = target?.closest('button[aria-label="Volver"]');
      if (backBtn) {
        handleInterceptButtonBack(e);
        return;
      }

      const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;

      if (
        anchor.target === "_blank" ||
        anchor.hasAttribute("download") ||
        anchor.getAttribute("rel") === "external"
      ) {
        return;
      }

      const rawHref = anchor.getAttribute("href");
      if (
        !rawHref ||
        rawHref.startsWith("#") ||
        rawHref.startsWith("javascript:") ||
        rawHref.startsWith("mailto:") ||
        rawHref.startsWith("tel:")
      ) {
        return;
      }

      try {
        const destUrl = new URL(rawHref, window.location.origin);
        if (destUrl.origin !== window.location.origin) return;

        const currentPathWithSearch =
          window.location.pathname + window.location.search;
        const destPathWithSearch = destUrl.pathname + destUrl.search;

        if (currentPathWithSearch === destPathWithSearch) return;

        e.preventDefault();
        e.stopPropagation();
        setConfirmModal({
          type: mode === "create" ? "cancel-create" : "leave",
          targetHref: destPathWithSearch + destUrl.hash,
        });
      } catch {
        // Ignore malformed URLs
      }
    };

    document.addEventListener("pointerdown", handleInterceptButtonBack, true);
    document.addEventListener("click", handleDocumentClick, true);
    return () => {
      document.removeEventListener(
        "pointerdown",
        handleInterceptButtonBack,
        true,
      );
      document.removeEventListener("click", handleDocumentClick, true);
    };
  }, [hasUnsavedChanges, mode]);

  // Browser popstate history guard
  useEffect(() => {
    if (
      hasUnsavedChanges &&
      !hasHistoryGuardRef.current &&
      !isNavigatingAwayRef.current
    ) {
      window.history.pushState(window.history.state, "", window.location.href);
      hasHistoryGuardRef.current = true;
    } else if (
      !hasUnsavedChanges &&
      hasHistoryGuardRef.current &&
      !isNavigatingAwayRef.current
    ) {
      hasHistoryGuardRef.current = false;
      isPoppingGuardRef.current = true;
      window.history.back();
    }
  }, [hasUnsavedChanges]);

  useEffect(() => {
    const handlePopState = (e: PopStateEvent) => {
      if (isPoppingGuardRef.current) {
        isPoppingGuardRef.current = false;
        e.stopImmediatePropagation();
        return;
      }
      if (!hasUnsavedChanges || isNavigatingAwayRef.current) return;

      e.stopImmediatePropagation();
      window.history.pushState(window.history.state, "", window.location.href);
      hasHistoryGuardRef.current = true;
      setConfirmModal({
        type: mode === "create" ? "cancel-create" : "leave",
        targetHref: "/admin/web/news",
      });
    };

    window.addEventListener("popstate", handlePopState, true);
    return () => window.removeEventListener("popstate", handlePopState, true);
  }, [hasUnsavedChanges, mode]);

  const handleUploadImage = (newFiles: File[]) => {
    setCoverFiles(newFiles);
    setMetadataSaveError(false);
    if (newFiles.length === 0 && coverFiles.length > 0) {
      setCoverUrl(metadataBaseline.coverUrl);
    }
  };

  const _buildMetadataPayload = () => {
    const payload = new FormData();
    payload.append("title", title);
    payload.append("excerpt", excerpt);
    if (categoryId) payload.append("categoryId", categoryId);
    if (authorName) payload.append("authorName", authorName);
    payload.append("status", status);
    if (publishedAt) {
      payload.append("publishedAt", new Date(publishedAt).toISOString());
    }
    if (coverFiles.length > 0) {
      payload.append("cover", coverFiles[0]);
    } else if (
      (initialData?.imageUrl || metadataBaseline.coverUrl) &&
      !coverUrl
    ) {
      payload.append("removeImageUrl", "true");
    }
    return payload;
  };

  const validateDocumentImagesReadyForSave = (): boolean => {
    if (uploadingCount > 0 || documentEditorRef.current?.hasPendingUploads()) {
      toast.error("Hay subidas de archivos en curso, por favor espere a que finalicen.");
      return false;
    }
    if (
      documentEditorRef.current?.hasUploadErrors() ||
      (documentEditorRef.current && !documentEditorRef.current.isDocumentReadyForSave())
    ) {
      toast.error(
        "Hay imágenes con errores de carga en el documento. Reintenta su carga o elimínalas antes de guardar la noticia.",
      );
      return false;
    }

    // Fase 4.2.1: Comprobar que las columnas editoriales cumplan las reglas de persistencia segura
    const docJSON = documentEditorRef.current?.getJSON() || latestChangeEventRef.current?.json;
    const contentList = docJSON?.doc?.content;
    if (Array.isArray(contentList)) {
      for (const block of contentList) {
        if (block.type === "editorialColumns") {
          const cols = (block.attrs as { columns?: number })?.columns === 3 ? 3 : 2;
          let imgCount = 0;

          const countImages = (node: { type?: string; content?: unknown[] }) => {
            if (node.type === "documentImage") {
              imgCount++;
            }
            if (Array.isArray(node.content)) {
              for (const child of node.content) {
                countImages(child as { type?: string; content?: unknown[] });
              }
            }
          };

          countImages(block as { type?: string; content?: unknown[] });

          if (cols === 3 && imgCount > 0) {
            toast.error(
              "Las composiciones de 3 columnas solo admiten texto. Para usar imágenes, mantén 2 columnas (Imagen + Texto) o coloca la imagen fuera de las columnas.",
            );
            return false;
          }

          if (cols === 2 && imgCount > 1) {
            toast.error(
              `Una composición de 2 columnas admite como máximo una imagen combinada con texto. Tienes ${imgCount} imágenes en esta estructura. Sepáralas o colócalas fuera de las columnas antes de guardar.`,
            );
            return false;
          }

          const colRatio = (block.attrs as { ratio?: string })?.ratio;
          if (cols === 2 && imgCount === 1 && colRatio === "40-60") {
            toast.error(
              "Las composiciones de Imagen + Texto admiten únicamente las proporciones 50/50 y 60/40. Cambia la proporción antes de guardar para evitar pérdida de diseño.",
            );
            return false;
          }
        }

        // Fase 4.3 y 4.3.1: Validaciones preventivas de galerías editoriales
        if (block.type === "editorialGallery") {
          const galleryAttrs = block.attrs as unknown as { images?: Array<Record<string, unknown>> } | undefined;
          const galImages = Array.isArray(galleryAttrs?.images) ? galleryAttrs.images : [];

          if (galImages.length === 0) {
            toast.error(
              "Hay una galería editorial vacía en el documento. Agrega imágenes o elimina la galería antes de guardar.",
            );
            return false;
          }

          if (galImages.length > MAX_EDITORIAL_GALLERY_IMAGES) {
            toast.error(
              `Una galería editorial contiene ${galImages.length} imágenes, superando el límite máximo permitido de ${MAX_EDITORIAL_GALLERY_IMAGES}. Reduce la cantidad de imágenes antes de guardar.`,
            );
            return false;
          }

          for (const img of galImages) {
            if (img?.status === "uploading" || img?.uploadId) {
              toast.error(
                "Hay imágenes de galería en proceso de subida. Por favor espera a que finalicen antes de guardar.",
              );
              return false;
            }
            if (img?.status === "error") {
              toast.error(
                "Hay imágenes con error en una galería editorial. Elimínalas o vuelve a subirlas antes de guardar.",
              );
              return false;
            }
            if (!img?.assetId || !img?.src) {
              toast.error(
                "Hay imágenes no resueltas en una galería. Asegúrate de que todas tengan un asset válido antes de guardar.",
              );
              return false;
            }
          }
        }
      }
    }

    return true;
  };

  const getCurrentStructuredPayload = (eventOverride?: DocumentChangeEvent | null) => {
    const event = eventOverride !== undefined ? eventOverride : latestChangeEventRef.current;
    if (event) {
      return documentEditorToNewsPayload({
        json: event.json,
        html: event.html,
      });
    }

    // Si aún no hubo transacciones de edición, leer el estado actual ya hidratado en DocumentEditor
    const liveJson = documentEditorRef.current?.getJSON();
    const liveHtml = documentEditorRef.current?.getHTML() || "";
    if (liveJson) {
      return documentEditorToNewsPayload({
        json: liveJson,
        html: liveHtml,
      });
    }

    return documentEditorToNewsPayload({
      json: {
        schemaVersion: 1,
        schemaType: "gestion360/document",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        doc: { type: "doc", content: [] },
      },
      html: "",
    });
  };

  const handleCreateNews = async () => {
    if (!validateDocumentImagesReadyForSave()) return;
    if (!title.trim() || !excerpt.trim()) {
      toast.error("El título y extracto son obligatorios.");
      return;
    }

    // Capturar la instantánea exacta que se persistirá
    const savedEvent = latestChangeEventRef.current;
    const savedHash = savedEvent?.contentHash || "";
    const savedRevision = savedEvent?.localRevision ?? 0;

    setIsSavingCreate(true);
    setContentStatus("Guardando...");

    const structuredPayload = getCurrentStructuredPayload(savedEvent);
    const payload = _buildMetadataPayload();
    payload.append("uploadSessionId", activeUploadSessionId);
    payload.append(
      "structuredContent",
      JSON.stringify(structuredPayload.structuredContent),
    );
    payload.append(
      "contentSchemaVersion",
      String(structuredPayload.contentSchemaVersion),
    );
    payload.append(
      "content",
      structuredPayload.derivedPlainText || "Derivado por backend",
    );

    const res = await addNews(payload);
    setIsSavingCreate(false);

    if (res.error) {
      toast.error(res.message);
      setContentStatus("Error");
      return;
    }

    isNavigatingAwayRef.current = true;
    if (savedEvent) {
      baselineHashRef.current = savedHash;
      documentEditorRef.current?.acknowledgeSave({
        entityId: res.data?.id || "new-news",
        acknowledgedLocalRevision: savedRevision,
      });
    }
    setContentDirty(false);
    setContentStatus("Guardado");
    toast.success("Noticia creada correctamente");
    router.push("/admin/web/news");
  };

  const handleSaveMetadata = async () => {
    if (uploadingCount > 0) {
      toast.error("Hay subidas de archivos en curso, por favor espere.");
      return;
    }
    if (!title.trim() || !excerpt.trim()) {
      toast.error("El título y extracto son obligatorios.");
      return;
    }
    if (!initialData) return;

    setIsSavingGeneral(true);
    setMetadataSaveError(false);
    const payload = _buildMetadataPayload();

    const res = await editNews(initialData.id, currentSlug, payload);
    setIsSavingGeneral(false);

    if (res.error) {
      setMetadataSaveError(true);
      toast.error(res.message);
      return;
    }

    const savedData = res.data;
    const nextCoverUrl =
      savedData?.imageUrl !== undefined
        ? savedData.imageUrl || ""
        : coverFiles.length > 0
          ? coverUrl
          : coverUrl;
    const nextPublishedAt =
      savedData?.publishedAt !== undefined
        ? savedData.publishedAt
          ? new Date(savedData.publishedAt).toISOString().slice(0, 16)
          : ""
        : publishedAt;

    if (savedData?.slug) {
      setCurrentSlug(savedData.slug);
    }

    setCoverFiles([]);
    setCoverUrl(nextCoverUrl);
    setPublishedAt(nextPublishedAt);
    setCoverUploaderKey((k) => k + 1);

    setMetadataBaseline({
      title,
      excerpt,
      categoryId,
      authorName,
      status,
      publishedAt: nextPublishedAt,
      coverUrl: nextCoverUrl,
    });

    toast.success("Información general guardada correctamente");
  };

  const handleSaveContent = async () => {
    if (!validateDocumentImagesReadyForSave()) return;
    if (!initialData) return;

    // Capturar la instantánea exacta que se persistirá
    const savedEvent = latestChangeEventRef.current;
    const savedHash = savedEvent?.contentHash || "";
    const savedRevision = savedEvent?.localRevision ?? 0;

    setIsSavingContent(true);
    setContentStatus("Guardando...");

    const structuredPayload = getCurrentStructuredPayload(savedEvent);
    const payload = new FormData();
    payload.append("uploadSessionId", activeUploadSessionId);
    payload.append(
      "structuredContent",
      JSON.stringify(structuredPayload.structuredContent),
    );
    payload.append(
      "contentSchemaVersion",
      String(structuredPayload.contentSchemaVersion),
    );
    payload.append(
      "content",
      structuredPayload.derivedPlainText || "Derivado por backend",
    );

    const res = await editNews(initialData.id, currentSlug, payload);
    setIsSavingContent(false);

    if (res.error) {
      toast.error(res.message);
      setContentStatus("Error");
      return;
    }

    // Reconocer exactamente la revisión enviada (savedRevision), nunca una posterior
    if (savedEvent) {
      baselineHashRef.current = savedHash;
      documentEditorRef.current?.acknowledgeSave({
        entityId: initialData.id,
        acknowledgedLocalRevision: savedRevision,
      });
    }

    // Comprobar si el usuario escribió durante la espera de red
    const currentHash = latestChangeEventRef.current?.contentHash || "";
    const hasSubsequentEdits = currentHash !== savedHash;

    if (hasSubsequentEdits) {
      setContentDirty(true);
      setContentStatus("Cambios sin guardar");
    } else {
      setContentDirty(false);
      setContentStatus("Guardado");
    }

    toast.success("Contenido del artículo guardado correctamente");
  };

  const handleSaveAll = async () => {
    if (isAnySaving || isSavingGeneral || isSavingContent || isSavingCreate) return;
    if (uploadingCount > 0) {
      toast.error("Hay subidas de archivos en curso, por favor espere.");
      return;
    }
    if (metadataDirty && (!title.trim() || !excerpt.trim())) {
      toast.error("El título y extracto son obligatorios.");
      return;
    }
    if (contentDirty && !validateDocumentImagesReadyForSave()) {
      return;
    }

    if (metadataDirty && contentDirty) {
      setIsSavingGeneral(true);
      setIsSavingContent(true);
      setContentStatus("Guardando...");

      try {
        const metaPayload = _buildMetadataPayload();
        const metaRes = await editNews(initialData!.id, currentSlug, metaPayload);
        if (metaRes.error) {
          setIsSavingGeneral(false);
          setIsSavingContent(false);
          setMetadataSaveError(true);
          setContentStatus("Error");
          toast.error(metaRes.message);
          return;
        }

        const savedData = metaRes.data;
        const nextCoverUrl =
          savedData?.imageUrl !== undefined ? savedData.imageUrl || "" : coverUrl;
        const nextPublishedAt = savedData?.publishedAt
          ? new Date(savedData.publishedAt).toISOString().slice(0, 16)
          : publishedAt;
        if (savedData?.slug) setCurrentSlug(savedData.slug);
        setCoverFiles([]);
        setCoverUrl(nextCoverUrl);
        setPublishedAt(nextPublishedAt);
        setCoverUploaderKey((k) => k + 1);
        setMetadataBaseline({
          title,
          excerpt,
          categoryId,
          authorName,
          status,
          publishedAt: nextPublishedAt,
          coverUrl: nextCoverUrl,
        });
        setIsSavingGeneral(false);

        const savedEvent = latestChangeEventRef.current;
        const savedHash = savedEvent?.contentHash || "";
        const savedRevision = savedEvent?.localRevision ?? 0;
        const structuredPayload = getCurrentStructuredPayload(savedEvent);
        const contentPayload = new FormData();
        contentPayload.append("uploadSessionId", activeUploadSessionId);
        contentPayload.append(
          "structuredContent",
          JSON.stringify(structuredPayload.structuredContent)
        );
        contentPayload.append(
          "contentSchemaVersion",
          String(structuredPayload.contentSchemaVersion)
        );
        contentPayload.append(
          "content",
          structuredPayload.derivedPlainText || "Derivado por backend"
        );

        const contentRes = await editNews(
          initialData!.id,
          savedData?.slug || currentSlug,
          contentPayload
        );
        setIsSavingContent(false);
        if (contentRes.error) {
          setContentStatus("Error");
          toast.error(contentRes.message);
          return;
        }

        if (savedEvent) {
          baselineHashRef.current = savedHash;
          documentEditorRef.current?.acknowledgeSave({
            entityId: initialData!.id,
            acknowledgedLocalRevision: savedRevision,
          });
        }
        const currentHash = latestChangeEventRef.current?.contentHash || "";
        const hasSubsequentEdits = currentHash !== savedHash;

        if (hasSubsequentEdits) {
          setContentDirty(true);
          setContentStatus("Cambios sin guardar");
          toast.success("Metadatos guardados, pero el documento tiene modificaciones posteriores pendientes");
        } else {
          setContentDirty(false);
          setContentStatus("Guardado");
          toast.success("Noticia y contenido guardados correctamente");
        }
      } catch {
        setIsSavingGeneral(false);
        setIsSavingContent(false);
        setContentStatus("Error");
        toast.error("Ocurrió un error al guardar la noticia");
      }
    } else if (metadataDirty) {
      await handleSaveMetadata();
    } else if (contentDirty) {
      await handleSaveContent();
    }
  };

  const handleRequestDiscardContentChanges = () => {
    if (!contentDirty || isAnySaving) return;
    setConfirmModal({ type: "discard-content" });
  };

  const executeDiscardContentChanges = () => {
    latestChangeEventRef.current = null;
    baselineHashRef.current = "";
    setContentDirty(false);
    setContentStatus(mode === "create" ? "Sin cambios" : "Guardado");
    setEditorResetKey((k) => k + 1);
    setConfirmModal(null);
    toast.success("Cambios descartados, se restauró el contenido guardado");
  };

  const handleRequestDiscardMetadataChanges = () => {
    if (!metadataDirty || isAnySaving) return;
    setConfirmModal({ type: "discard-metadata" });
  };

  const executeDiscardMetadataChanges = () => {
    setTitle(metadataBaseline.title);
    setExcerpt(metadataBaseline.excerpt);
    setCategoryId(metadataBaseline.categoryId);
    setAuthorName(metadataBaseline.authorName);
    setStatus(metadataBaseline.status);
    setPublishedAt(metadataBaseline.publishedAt);
    setCoverUrl(metadataBaseline.coverUrl);
    setCoverFiles([]);
    setCoverUploaderKey((k) => k + 1);
    setMetadataSaveError(false);
    setConfirmModal(null);
    toast.success(
      "Cambios generales descartados, se restauró la información guardada",
    );
  };

  const handleCancelCreate = async () => {
    if (hasUnsavedChanges) {
      setConfirmModal({
        type: "cancel-create",
        targetHref: "/admin/web/news",
      });
      return;
    }
    isNavigatingAwayRef.current = true;
    await cancelNewsUploadSession(activeUploadSessionId);
    router.push("/admin/web/news");
  };

  const handleBackToNews = () => {
    if (hasUnsavedChanges) {
      setConfirmModal({
        type: "leave",
        targetHref: "/admin/web/news",
      });
      return;
    }
    isNavigatingAwayRef.current = true;
    router.push("/admin/web/news");
  };

  const executeConfirmedNavigation = async (
    targetHref: string,
    shouldCancelSession: boolean,
  ) => {
    setConfirmModal(null);
    isNavigatingAwayRef.current = true;
    if (shouldCancelSession) {
      await cancelNewsUploadSession(activeUploadSessionId);
    } else {
      cancelNewsUploadSession(activeUploadSessionId).catch(() => {});
    }
    router.push(targetHref);
  };

  const metadataStatus: SaveStatus = isSavingGeneral
    ? "Guardando..."
    : metadataSaveError
      ? "Error"
      : metadataDirty
        ? "Cambios sin guardar"
        : mode === "edit"
          ? "Guardado"
          : "Sin cambios";

  const handleConfirmModalAction = () => {
    if (!confirmModal) return;
    if (confirmModal.type === "discard-content") {
      executeDiscardContentChanges();
      return;
    }
    if (confirmModal.type === "discard-metadata") {
      executeDiscardMetadataChanges();
      return;
    }
    executeConfirmedNavigation(
      confirmModal.targetHref,
      confirmModal.type === "cancel-create",
    );
  };

  const getConfirmModalText = () => {
    if (!confirmModal) return null;

    if (confirmModal.type === "discard-content") {
      return {
        title: "Descartar cambios del contenido",
        description:
          "¿Estás seguro de que deseas descartar las modificaciones realizadas en el editor? Se restaurará el último contenido guardado.",
        confirmLabel: "Descartar cambios",
      };
    }

    if (confirmModal.type === "discard-metadata") {
      return {
        title: "Descartar cambios generales",
        description:
          "¿Estás seguro de que deseas descartar las modificaciones en la información general? Se restaurarán los últimos valores guardados.",
        confirmLabel: "Descartar cambios",
      };
    }

    const pendingParts: string[] = [];
    if (metadataDirty) pendingParts.push("la información general");
    if (contentDirty) pendingParts.push("el contenido del artículo");

    return {
      title: "Salir sin guardar cambios",
      description: `Tienes cambios sin guardar en ${pendingParts.join(" y ")}. Si sales ahora, estas modificaciones se perderán.`,
      confirmLabel: "Salir sin guardar",
    };
  };

  const modalConfig = getConfirmModalText();

  const handleOpenPreview = () => {
    const structuredPayload = getCurrentStructuredPayload();
    setPreviewData({
      html: latestChangeEventRef.current?.html || "",
      structured: structuredPayload.structuredContent,
    });
    setIsPreviewOpen(true);
  };

  return (
    <div className="flex flex-col gap-6">
      {/* SECCIÓN DATOS GENERALES Y METADATOS COMPACTA */}
      <div className="bg-default-soft rounded-2xl shadow-sm border border-default-200 overflow-hidden transition-all">
        {/* Encabezado colapsable */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5 cursor-pointer select-none bg-default-100/50 hover:bg-default-100/80 transition-colors"
          onClick={() => setIsMetadataExpanded(!isMetadataExpanded)}
        >
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <SlidersHorizontal className="h-4 w-4 text-primary" />
            <h2 className="font-bold text-base text-foreground">
              Información General
            </h2>

            {/* Badges de resumen compacto */}
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="rounded-full bg-default-200/70 px-2.5 py-0.5 font-medium text-foreground">
                {categories.find((c) => c.id === categoryId)?.name || "Sin categoría"}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 font-medium ${
                  status === "PUBLISHED"
                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                    : status === "ARCHIVED"
                    ? "bg-default-200 text-default-700"
                    : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                }`}
              >
                {status === "PUBLISHED"
                  ? "Publicado"
                  : status === "ARCHIVED"
                  ? "Archivado"
                  : "Borrador"}
              </span>
              {coverUrl && (
                <span className="rounded-full bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 px-2.5 py-0.5 font-medium">
                  Con portada
                </span>
              )}
              {metadataDirty && (
                <span className="rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 px-2.5 py-0.5 font-medium flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
                  Cambios sin guardar
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {mode === "edit" && <StatusIndicator status={metadataStatus} />}
            <Button
              variant="ghost"
              size="sm"
              isIconOnly
              aria-label={
                isMetadataExpanded
                  ? "Contraer metadatos"
                  : "Expandir metadatos"
              }
              className="text-muted-foreground hover:text-foreground"
            >
              {isMetadataExpanded ? (
                <ChevronUp size={18} />
              ) : (
                <ChevronDown size={18} />
              )}
            </Button>
          </div>
        </div>

        {/* Contenido colapsable */}
        {isMetadataExpanded && (
          <div className="p-4 sm:p-6 border-t border-default-200 grid grid-cols-1 gap-6">
            <TextField isRequired variant="secondary">
              <Label>Título</Label>
              <Input
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setMetadataSaveError(false);
                }}
              />
            </TextField>

            <TextField isRequired variant="secondary">
              <Label>Extracto (Resumen)</Label>
              <TextArea
                value={excerpt}
                onChange={(e) => {
                  setExcerpt(e.target.value);
                  setMetadataSaveError(false);
                }}
              />
            </TextField>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Select
                variant="secondary"
                placeholder="Seleccione una categoría"
                value={categoryId}
                onChange={(key) => {
                  if (key) {
                    setCategoryId(String(key));
                    setMetadataSaveError(false);
                  }
                }}
              >
                <Label>Categoría</Label>
                <Select.Trigger>
                  <Select.Value />
                  <Select.Indicator />
                </Select.Trigger>
                <Select.Popover>
                  <ListBox items={categories}>
                    {(cat) => (
                      <ListBox.Item id={cat.id} textValue={cat.name}>
                        {cat.name}
                      </ListBox.Item>
                    )}
                  </ListBox>
                </Select.Popover>
              </Select>

              <TextField variant="secondary">
                <Label>Autor</Label>
                <Input
                  value={authorName}
                  onChange={(e) => {
                    setAuthorName(e.target.value);
                    setMetadataSaveError(false);
                  }}
                />
              </TextField>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Select
                isRequired
                variant="secondary"
                value={status}
                onChange={(key) => {
                  if (key) {
                    setStatus(key as NewsStatus);
                    setMetadataSaveError(false);
                  }
                }}
              >
                <Label>Estado</Label>
                <Select.Trigger>
                  <Select.Value />
                  <Select.Indicator />
                </Select.Trigger>
                <Select.Popover>
                  <ListBox>
                    <ListBox.Item id="DRAFT" textValue="Borrador">
                      Borrador
                    </ListBox.Item>
                    <ListBox.Item id="PUBLISHED" textValue="Publicado">
                      Publicado
                    </ListBox.Item>
                    <ListBox.Item id="ARCHIVED" textValue="Archivado">
                      Archivado
                    </ListBox.Item>
                  </ListBox>
                </Select.Popover>
              </Select>

              <TextField variant="secondary">
                <Label>Fecha de Publicación (Opcional)</Label>
                <Input
                  type="datetime-local"
                  value={publishedAt}
                  onChange={(e) => {
                    setPublishedAt(e.target.value);
                    setMetadataSaveError(false);
                  }}
                />
              </TextField>
            </div>

            <div className="flex flex-col gap-2">
              <label className="text-sm font-medium">Portada</label>
              <FileUploader
                key={coverUploaderKey}
                files={coverFiles}
                onFilesChange={handleUploadImage}
                maxFiles={1}
                accept="image/jpeg, image/png, image/webp"
                maxSizeMB={20}
              />
              {coverUrl && (
                <div className="mt-2 text-sm text-success flex items-center justify-between">
                  <span>
                    ✓ Imagen actual:{" "}
                    {coverUrl.substring(coverUrl.lastIndexOf("/") + 1)}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setCoverUrl("");
                      setMetadataSaveError(false);
                    }}
                    className="text-danger hover:underline cursor-pointer ml-4"
                  >
                    Eliminar
                  </button>
                </div>
              )}
            </div>

            {mode === "edit" && (
              <div className="flex flex-wrap justify-end gap-3 mt-4 border-t border-default-200 pt-4">
                <Button
                  variant="secondary"
                  onPress={handleRequestDiscardMetadataChanges}
                  isDisabled={!metadataDirty || isAnySaving}
                >
                  Descartar cambios
                </Button>
                <Button
                  variant="primary"
                  onPress={handleSaveMetadata}
                  isDisabled={!metadataDirty || isAnySaving || uploadingCount > 0}
                  isPending={isSavingGeneral}
                >
                  Guardar cambios
                </Button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* SECCIÓN DOCUMENT EDITOR — REDACCIÓN CONTINUA TIPO WORD */}
      <div
        className={`bg-default-soft ${isFullscreen ? "p-0" : "p-6"} rounded-2xl ${
          isFullscreen
            ? "shadow-none border-none"
            : "shadow-sm border border-default-200"
        }`}
      >
        {!isFullscreen && (
          <div className="flex flex-wrap items-center justify-between gap-4 mb-4 pb-4 border-b border-default-200">
            <div>
              <h2 className="text-xl font-bold">Contenido del Artículo</h2>
              <p className="text-sm text-default-500">
                Lienzo editorial continuo tipo Word para redactar el cuerpo de la noticia.
              </p>
            </div>
            <EditorActions
              mode={mode}
              isSaving={mode === "create" ? isSavingCreate : isSavingContent}
              isSavingMetadata={isSavingGeneral}
              uploadingCount={uploadingCount}
              contentDirty={contentDirty}
              metadataDirty={metadataDirty}
              contentStatus={contentStatus}
              metadataStatus={metadataStatus}
              isFullscreen={isFullscreen}
              toggleFullscreen={() => setIsFullscreen(!isFullscreen)}
              openPreview={handleOpenPreview}
              onSaveContent={
                mode === "create" ? handleCreateNews : handleSaveContent
              }
              onSaveMetadata={handleSaveMetadata}
              onSaveAll={handleSaveAll}
              onDiscardContent={handleRequestDiscardContentChanges}
              onCancelCreate={handleCancelCreate}
            />
          </div>
        )}

        <div
          className={
            isFullscreen
              ? "fixed inset-0 z-50 bg-background flex flex-col m-0 p-0 rounded-none h-dvh w-full overflow-hidden"
              : "flex flex-col relative w-full"
          }
        >
          {isFullscreen && (
            <div className="flex flex-wrap items-center justify-between border-b border-default-200 bg-default-soft px-4 sm:px-6 py-2.5 sm:py-3 shrink-0 gap-3">
              <div className="flex items-center gap-2 flex-1 min-w-[200px] max-w-xl">
                <span className="text-xs font-bold uppercase tracking-wider text-primary shrink-0 hidden sm:inline">
                  Título:
                </span>
                <Input
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setMetadataSaveError(false);
                  }}
                  placeholder="Escribe el título de la noticia..."
                  className="font-bold text-sm sm:text-base bg-background/80 hover:bg-background focus:bg-background transition-colors h-9 border border-default-300 rounded-lg px-3"
                  aria-label="Título de la noticia en pantalla completa"
                />
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onPress={() => setIsMetadataModalOpen(true)}
                  className="relative flex items-center gap-1.5 h-9"
                  aria-label="Editar metadatos y publicación"
                >
                  <SlidersHorizontal size={16} />
                  <span className="hidden sm:inline">Metadatos</span>
                  {metadataDirty && (
                    <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse ml-0.5" />
                  )}
                </Button>

                <EditorActions
                  mode={mode}
                  isSaving={mode === "create" ? isSavingCreate : isSavingContent}
                  isSavingMetadata={isSavingGeneral}
                  uploadingCount={uploadingCount}
                  contentDirty={contentDirty}
                  metadataDirty={metadataDirty}
                  contentStatus={contentStatus}
                  metadataStatus={metadataStatus}
                  isFullscreen={isFullscreen}
                  toggleFullscreen={() => setIsFullscreen(!isFullscreen)}
                  openPreview={handleOpenPreview}
                  onSaveContent={
                    mode === "create" ? handleCreateNews : handleSaveContent
                  }
                  onSaveMetadata={handleSaveMetadata}
                  onSaveAll={handleSaveAll}
                  onDiscardContent={handleRequestDiscardContentChanges}
                  onCancelCreate={handleCancelCreate}
                />
              </div>
            </div>
          )}

          <DocumentEditor
            editorRef={documentEditorRef}
            key={editorResetKey}
            profile="news"
            defaultValue={initialEditorState.initialContent}
            onChange={handleEditorChange}
            onImageUpload={handleDocumentImageUpload}
            placeholder="Escribe el cuerpo de tu noticia aquí..."
            className={
              isFullscreen
                ? "flex-1 min-h-0 h-full border-none rounded-none shadow-none"
                : "w-full"
            }
            minHeight={isFullscreen ? "0px" : "600px"}
            toolbar={{
              sticky: true,
              showRibbon: true,
              showStatusBar: true,
            }}
          />
        </div>
      </div>

      {mode === "edit" && !isFullscreen && (
        <div className="flex justify-start mt-4">
          <Button variant="secondary" onPress={handleBackToNews}>
            Volver a noticias
          </Button>
        </div>
      )}

      {isPreviewOpen && previewData && (
        <NewsPreview
          article={{
            id: initialData?.id || "preview-id",
            slug: currentSlug || "preview-slug",
            title,
            excerpt,
            imageUrl: coverUrl,
            category: categories.find((c) => c.id === categoryId)?.name || "",
            categoryId,
            publishedAt: publishedAt || new Date().toISOString(),
            content: previewData.html,
            tags: initialData?.tags || [],
            authorName,
            structuredContent: previewData.structured,
            contentSchemaVersion: 1,
          }}
          puckConfig={serverConfig}
          isDirty={hasUnsavedChanges}
          onClose={() => setIsPreviewOpen(false)}
        />
      )}

      {/* MODAL DE METADATOS EN PANTALLA COMPLETA */}
      <Modal.Backdrop
        isOpen={isMetadataModalOpen}
        onOpenChange={(open) => setIsMetadataModalOpen(open)}
        className="z-100"
      >
        <Modal.Container placement="auto" scroll="outside" className="z-100">
          <Modal.Dialog className="sm:max-w-2xl bg-background-tertiary">
            <Modal.CloseTrigger />
            <Modal.Header>
              <div className="flex gap-2 items-center">
                <Modal.Icon className="bg-primary/10 text-primary">
                  <SlidersHorizontal size={20} />
                </Modal.Icon>
                <Modal.Heading>Metadatos y Configuración de Publicación</Modal.Heading>
              </div>
            </Modal.Header>
            <Modal.Body className="p-6 max-h-[70vh] overflow-y-auto space-y-4">
              <TextField isRequired variant="secondary">
                <Label>Título</Label>
                <Input
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setMetadataSaveError(false);
                  }}
                  placeholder="Título de la noticia"
                />
              </TextField>

              <TextField isRequired variant="secondary">
                <Label>Extracto (Resumen)</Label>
                <TextArea
                  value={excerpt}
                  onChange={(e) => {
                    setExcerpt(e.target.value);
                    setMetadataSaveError(false);
                  }}
                  placeholder="Resumen o bajada editorial"
                />
              </TextField>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Select
                  variant="secondary"
                  placeholder="Seleccione una categoría"
                  value={categoryId}
                  onChange={(key) => {
                    if (key) {
                      setCategoryId(String(key));
                      setMetadataSaveError(false);
                    }
                  }}
                >
                  <Label>Categoría</Label>
                  <Select.Trigger>
                    <Select.Value />
                    <Select.Indicator />
                  </Select.Trigger>
                  <Select.Popover>
                    <ListBox items={categories}>
                      {(cat) => (
                        <ListBox.Item id={cat.id} textValue={cat.name}>
                          {cat.name}
                        </ListBox.Item>
                      )}
                    </ListBox>
                  </Select.Popover>
                </Select>

                <TextField variant="secondary">
                  <Label>Autor</Label>
                  <Input
                    value={authorName}
                    onChange={(e) => {
                      setAuthorName(e.target.value);
                      setMetadataSaveError(false);
                    }}
                    placeholder="Nombre del autor o redacción"
                  />
                </TextField>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Select
                  isRequired
                  variant="secondary"
                  value={status}
                  onChange={(key) => {
                    if (key) {
                      setStatus(key as NewsStatus);
                      setMetadataSaveError(false);
                    }
                  }}
                >
                  <Label>Estado</Label>
                  <Select.Trigger>
                    <Select.Value />
                    <Select.Indicator />
                  </Select.Trigger>
                  <Select.Popover>
                    <ListBox>
                      <ListBox.Item id="DRAFT" textValue="Borrador">
                        Borrador
                      </ListBox.Item>
                      <ListBox.Item id="PUBLISHED" textValue="Publicado">
                        Publicado
                      </ListBox.Item>
                      <ListBox.Item id="ARCHIVED" textValue="Archivado">
                        Archivado
                      </ListBox.Item>
                    </ListBox>
                  </Select.Popover>
                </Select>

                <TextField variant="secondary">
                  <Label>Fecha de Publicación (Opcional)</Label>
                  <Input
                    type="datetime-local"
                    value={publishedAt}
                    onChange={(e) => {
                      setPublishedAt(e.target.value);
                      setMetadataSaveError(false);
                    }}
                  />
                </TextField>
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-sm font-medium">Portada</label>
                <FileUploader
                  key={`modal-${coverUploaderKey}`}
                  files={coverFiles}
                  onFilesChange={handleUploadImage}
                  maxFiles={1}
                  accept="image/jpeg, image/png, image/webp"
                  maxSizeMB={20}
                />
                {coverUrl && (
                  <div className="mt-2 text-sm text-success flex items-center justify-between">
                    <span>
                      ✓ Imagen actual:{" "}
                      {coverUrl.substring(coverUrl.lastIndexOf("/") + 1)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setCoverUrl("");
                        setMetadataSaveError(false);
                      }}
                      className="text-danger hover:underline cursor-pointer ml-4"
                    >
                      Eliminar
                    </button>
                  </div>
                )}
              </div>
            </Modal.Body>
            <Modal.Footer>
              <Button
                variant="secondary"
                onPress={() => setIsMetadataModalOpen(false)}
              >
                Cerrar
              </Button>
              {mode === "edit" ? (
                <Button
                  variant="primary"
                  onPress={async () => {
                    await handleSaveMetadata();
                    setIsMetadataModalOpen(false);
                  }}
                  isDisabled={!metadataDirty || isAnySaving || uploadingCount > 0}
                  isPending={isSavingGeneral}
                >
                  Guardar cambios
                </Button>
              ) : (
                <Button
                  variant="primary"
                  onPress={() => setIsMetadataModalOpen(false)}
                >
                  Aceptar
                </Button>
              )}
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>

      {/* MODAL DE CONFIRMACIÓN */}
      <Modal.Backdrop
        isOpen={Boolean(confirmModal)}
        onOpenChange={(open) => {
          if (!open) setConfirmModal(null);
        }}
        className="z-100"
      >
        <Modal.Container placement="auto" scroll="outside" className="z-100">
          <Modal.Dialog className="sm:max-w-md bg-background-tertiary">
            <Modal.CloseTrigger />
            {modalConfig && (
              <>
                <Modal.Header>
                  <div className="flex gap-2 items-center">
                    <Modal.Icon className="bg-warning/10 text-warning">
                      <AlertTriangle size={20} />
                    </Modal.Icon>
                    <Modal.Heading>{modalConfig.title}</Modal.Heading>
                  </div>
                </Modal.Header>
                <Modal.Body className="p-6">
                  <p className="text-sm text-muted">
                    {modalConfig.description}
                  </p>
                </Modal.Body>
                <Modal.Footer>
                  <Button
                    variant="secondary"
                    onPress={() => setConfirmModal(null)}
                  >
                    Seguir editando
                  </Button>
                  <Button variant="danger" onPress={handleConfirmModalAction}>
                    {modalConfig.confirmLabel}
                  </Button>
                </Modal.Footer>
              </>
            )}
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </div>
  );
};
