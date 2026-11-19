"use client";
import { Puck, usePuck } from "@puckeditor/core";
import "@puckeditor/core/puck.css";
import "./puck-theme.css";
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
import { cancelNewsUploadSession } from "../../actions/assets";
import { createPuckConfig } from "./config.client";
import { Maximize, Minimize, Eye, AlertTriangle } from "lucide-react";
import { NewsPreview } from "./NewsPreview";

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

interface StructuredBlock {
  type: string;
  props?: Record<string, unknown>;
}

interface NormalizedPuckData {
  root: {
    props: Record<string, unknown>;
    [key: string]: unknown;
  };
  content: StructuredBlock[];
  zones: Record<string, unknown>;
}

type ConfirmModalAction =
  | { type: "discard-content" }
  | { type: "discard-metadata" }
  | { type: "leave"; targetHref: string }
  | { type: "cancel-create"; targetHref: string }
  | null;

const normalizePuckData = (raw: unknown): NormalizedPuckData => {
  const safe =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const rawRoot =
    safe.root && typeof safe.root === "object"
      ? (safe.root as Record<string, unknown>)
      : {};
  const rootProps =
    rawRoot.props && typeof rawRoot.props === "object"
      ? (rawRoot.props as Record<string, unknown>)
      : {};

  const rawContent = Array.isArray(safe.content) ? safe.content : [];
  const content: StructuredBlock[] = rawContent.map((item) => {
    if (!item || typeof item !== "object") {
      return { type: "Unknown", props: {} };
    }
    const block = item as StructuredBlock;
    const blockProps =
      block.props && typeof block.props === "object" ? { ...block.props } : {};

    if (block.type === "Gallery" && Array.isArray(blockProps.images)) {
      blockProps.images = blockProps.images.map((img) => {
        if (!img || typeof img !== "object") return img;
        const imgObj = img as Record<string, unknown>;
        return {
          ...imgObj,
          radius: imgObj.radius !== undefined ? imgObj.radius : "16px",
        };
      });
    }

    return {
      ...block,
      props: blockProps,
    };
  });

  const rawZones =
    safe.zones && typeof safe.zones === "object"
      ? (safe.zones as Record<string, unknown>)
      : {};

  return {
    root: {
      ...rawRoot,
      props: rootProps,
    },
    content,
    zones: rawZones,
  };
};

const serializeComparablePuckData = (raw: unknown): string => {
  const norm = normalizePuckData(raw);
  return JSON.stringify({
    rootProps: norm.root.props || {},
    content: norm.content.map((block) => ({
      type: block.type,
      props: block.props || {},
    })),
    zones: norm.zones || {},
  });
};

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

interface CreateActionsProps {
  isSaving: boolean;
  uploadingCount: number;
  handleCreate: (data: unknown) => void;
  handleCancel: () => void;
  contentStatus: SaveStatus;
  isFullscreen: boolean;
  toggleFullscreen: () => void;
  openPreview: () => void;
}

const CreateActions = ({
  isSaving,
  uploadingCount,
  handleCreate,
  handleCancel,
  contentStatus,
  isFullscreen,
  toggleFullscreen,
  openPreview,
}: CreateActionsProps) => {
  const { appState } = usePuck();
  return (
    <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-4">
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
      >
        <Eye size={18} className="sm:hidden" />
        <span className="hidden sm:inline">Vista previa</span>
      </Button>
      <Button
        variant="secondary"
        size="sm"
        onPress={handleCancel}
        isDisabled={isSaving}
      >
        Cancelar
      </Button>
      <Button
        variant="primary"
        size="sm"
        onPress={() => handleCreate(appState.data)}
        isDisabled={uploadingCount > 0 || isSaving}
        isPending={isSaving}
      >
        {uploadingCount > 0 ? `Subiendo...` : "Crear"}
      </Button>
    </div>
  );
};

interface EditActionsProps {
  isSaving: boolean;
  isSavingMetadata: boolean;
  uploadingCount: number;
  handleSave: (data: unknown) => void;
  handleDiscard: () => void;
  contentDirty: boolean;
  contentStatus: SaveStatus;
  isFullscreen: boolean;
  toggleFullscreen: () => void;
  openPreview: () => void;
}

const EditActions = ({
  isSaving,
  isSavingMetadata,
  uploadingCount,
  handleSave,
  handleDiscard,
  contentDirty,
  contentStatus,
  isFullscreen,
  toggleFullscreen,
  openPreview,
}: EditActionsProps) => {
  const { appState } = usePuck();
  const isBusy = isSaving || isSavingMetadata;
  return (
    <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-4">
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
      >
        <Eye size={18} className="sm:hidden" />
        <span className="hidden sm:inline">Vista previa</span>
      </Button>
      <Button
        variant="secondary"
        size="sm"
        onPress={handleDiscard}
        isDisabled={!contentDirty || isBusy}
      >
        <span className="hidden sm:inline">Descartar cambios</span>
        <span className="inline sm:hidden">Descartar</span>
      </Button>
      <Button
        variant="primary"
        size="sm"
        onPress={() => handleSave(appState.data)}
        isDisabled={!contentDirty || uploadingCount > 0 || isBusy}
        isPending={isSaving}
      >
        {uploadingCount > 0 ? (
          `Subiendo...`
        ) : (
          <>
            <span className="hidden sm:inline">Guardar contenido</span>
            <span className="inline sm:hidden">Guardar</span>
          </>
        )}
      </Button>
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
  // even if a Server Action revalidates tags on the parent server route.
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

  // Puck Content State & Canonical Baseline
  const initialNormalizedPuck = useMemo(
    () =>
      normalizePuckData(
        initialData?.structuredContent && initialData.contentSchemaVersion === 1
          ? initialData.structuredContent
          : { content: [], root: { props: {} }, zones: {} },
      ),
    [initialData],
  );

  const [contentBaselineObj, setContentBaselineObj] =
    useState<NormalizedPuckData>(() => initialNormalizedPuck);
  const [puckData, setPuckData] = useState<NormalizedPuckData>(
    () => initialNormalizedPuck,
  );
  const [puckInstanceKey, setPuckInstanceKey] = useState(0);

  const [contentDirty, setContentDirty] = useState(false);
  const [contentStatus, setContentStatus] = useState<SaveStatus>(
    mode === "create" ? "Sin cambios" : "Guardado",
  );

  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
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

  const baselineComparableStr = useMemo(
    () => serializeComparablePuckData(contentBaselineObj),
    [contentBaselineObj],
  );

  const handlePuckChange = useCallback(
    (data: unknown) => {
      const normalized = normalizePuckData(data);
      setPuckData(normalized);
      const currentComparableStr = serializeComparablePuckData(normalized);

      if (currentComparableStr !== baselineComparableStr) {
        setContentDirty(true);
        setContentStatus((prev) =>
          prev === "Guardando..." ? prev : "Cambios sin guardar",
        );
      } else {
        setContentDirty(false);
        setContentStatus((prev) => {
          if (prev === "Guardando...") return prev;
          return mode === "create" ? "Sin cambios" : "Guardado";
        });
      }
    },
    [baselineComparableStr, mode],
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
      if (e.key === "Escape" && isFullscreen && !confirmModal && !isPreviewOpen) {
        setIsFullscreen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isFullscreen, confirmModal, isPreviewOpen]);

  useEffect(() => {
    getNewsCategories().then((res) => {
      if (!res.error && res.data) {
        setCategories(res.data);
      }
    });
  }, []);

  // Suprimir logs de "unhandledRejection: [object Event]" en el dev overlay de Next.js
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

  // In-app link and ButtonBack navigation protection (Sidebar, Breadcrumbs, Header links, ButtonBack)
  useEffect(() => {
    if (!hasUnsavedChanges) return;

    const handleInterceptButtonBack = (e: Event) => {
      if (isNavigatingAwayRef.current) return;
      const target = e.target as HTMLElement | null;
      const backBtn = target?.closest('button[aria-label="Volver"]');
      if (!backBtn) return;

      e.preventDefault();
      e.stopPropagation();
      if ("stopImmediatePropagation" in e && typeof e.stopImmediatePropagation === "function") {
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
      document.removeEventListener("pointerdown", handleInterceptButtonBack, true);
      document.removeEventListener("click", handleDocumentClick, true);
    };
  }, [hasUnsavedChanges, mode]);

  // Browser back/forward button protection (popstate) when there are unsaved changes
  useEffect(() => {
    if (hasUnsavedChanges && !hasHistoryGuardRef.current && !isNavigatingAwayRef.current) {
      window.history.pushState(window.history.state, "", window.location.href);
      hasHistoryGuardRef.current = true;
    } else if (!hasUnsavedChanges && hasHistoryGuardRef.current && !isNavigatingAwayRef.current) {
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
      // Only clear if the user removed the newly selected file; keep existing coverUrl if untouched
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

  const handleCreateNews = async (data: unknown) => {
    if (uploadingCount > 0) {
      toast.error("Hay subidas de archivos en curso, por favor espere.");
      return;
    }
    if (!title.trim() || !excerpt.trim()) {
      toast.error("El título y extracto son obligatorios.");
      return;
    }

    setIsSavingCreate(true);
    setContentStatus("Guardando...");
    const normalizedData = normalizePuckData(data);
    const payload = _buildMetadataPayload();
    payload.append("uploadSessionId", activeUploadSessionId);
    payload.append("structuredContent", JSON.stringify(normalizedData));
    payload.append("contentSchemaVersion", "1");
    payload.append("content", "Derivado por backend");

    const res = await addNews(payload);
    setIsSavingCreate(false);

    if (res.error) {
      toast.error(res.message);
      setContentStatus("Error");
      return;
    }

    isNavigatingAwayRef.current = true;
    setContentBaselineObj(normalizedData);
    setPuckData(normalizedData);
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

  const handleSavePuckContent = async (data: unknown) => {
    if (uploadingCount > 0) {
      toast.error("Hay subidas de archivos en curso, por favor espere.");
      return;
    }
    if (!initialData) return;

    setIsSavingContent(true);
    setContentStatus("Guardando...");

    const normalizedToSave = normalizePuckData(data);
    const payload = new FormData();
    payload.append("uploadSessionId", activeUploadSessionId);
    payload.append("structuredContent", JSON.stringify(normalizedToSave));
    payload.append("contentSchemaVersion", "1");

    const res = await editNews(initialData.id, currentSlug, payload);
    setIsSavingContent(false);

    if (res.error) {
      toast.error(res.message);
      setContentStatus("Error");
      return;
    }

    setContentBaselineObj(normalizedToSave);
    setPuckData(normalizedToSave);
    setContentDirty(false);
    setContentStatus("Guardado");
    toast.success("Contenido guardado correctamente");
  };

  const handleRequestDiscardPuckChanges = () => {
    if (!contentDirty || isAnySaving) return;
    setConfirmModal({ type: "discard-content" });
  };

  const executeDiscardPuckChanges = () => {
    const restored = normalizePuckData(
      JSON.parse(JSON.stringify(contentBaselineObj)),
    );
    setPuckData(restored);
    setContentDirty(false);
    setContentStatus(mode === "create" ? "Sin cambios" : "Guardado");
    setPuckInstanceKey((k) => k + 1);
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
      cancelNewsUploadSession(activeUploadSessionId).catch(() => { });
    }
    router.push(targetHref);
  };

  const addUploading = useCallback(() => setUploadingCount((c) => c + 1), []);
  const removeUploading = useCallback(
    () => setUploadingCount((c) => Math.max(0, c - 1)),
    [],
  );

  const config = useMemo(
    () =>
      createPuckConfig(
        activeUploadSessionId,
        addUploading,
        removeUploading,
        toast,
      ),
    [activeUploadSessionId, addUploading, removeUploading],
  );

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
      executeDiscardPuckChanges();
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

  return (
    <div className="flex flex-col gap-6">
      {/* SECCIÓN DATOS GENERALES */}
      <div className="bg-default-soft p-6 rounded-2xl shadow-sm border border-default-200">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-bold">Información General</h2>
          {mode === "edit" && <StatusIndicator status={metadataStatus} />}
        </div>
        <div className="grid grid-cols-1 gap-6">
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
      </div>

      {/* SECCIÓN PUCK */}
      <div
        className={`bg-default-soft ${isFullscreen ? "p-0" : "pt-6"} rounded-2xl ${isFullscreen ? "shadow-none border-none" : "shadow-sm border border-default-200"}`}
      >
        {!isFullscreen && (
          <h2 className="text-xl font-bold mb-4 mx-6">
            Contenido del Artículo (Editor Puck)
          </h2>
        )}
        <div
          className={
            isFullscreen
              ? "fixed inset-0 z-50 bg-white flex flex-col m-0 p-0 rounded-none h-dvh w-full"
              : "border border-default-200 rounded-lg overflow-auto h-200 min-h-150 relative flex flex-col mx-0 resize-y"
          }
        >
          <Puck
            key={puckInstanceKey}
            config={config}
            data={puckData as never}
            onChange={handlePuckChange}
            onPublish={
              mode === "create" ? handleCreateNews : handleSavePuckContent
            }
            overrides={{
              headerActions: () => {
                if (mode === "create") {
                  return (
                    <CreateActions
                      isSaving={isSavingCreate}
                      uploadingCount={uploadingCount}
                      handleCreate={handleCreateNews}
                      handleCancel={handleCancelCreate}
                      contentStatus={contentStatus}
                      isFullscreen={isFullscreen}
                      toggleFullscreen={() => setIsFullscreen(!isFullscreen)}
                      openPreview={() => setIsPreviewOpen(true)}
                    />
                  );
                }
                return (
                  <EditActions
                    isSaving={isSavingContent}
                    isSavingMetadata={isSavingGeneral}
                    uploadingCount={uploadingCount}
                    handleSave={handleSavePuckContent}
                    handleDiscard={handleRequestDiscardPuckChanges}
                    contentDirty={contentDirty}
                    contentStatus={contentStatus}
                    isFullscreen={isFullscreen}
                    toggleFullscreen={() => setIsFullscreen(!isFullscreen)}
                    openPreview={() => setIsPreviewOpen(true)}
                  />
                );
              },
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

      {isPreviewOpen && (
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
            content: "",
            tags: initialData?.tags || [],
            authorName,
            structuredContent: puckData,
            contentSchemaVersion: 1,
          }}
          puckConfig={config}
          isDirty={hasUnsavedChanges}
          onClose={() => setIsPreviewOpen(false)}
        />
      )}

      {/* MODAL DE CONFIRMACIÓN (DESCARTE / SALIDA CON CAMBIOS PENDIENTES) */}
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
