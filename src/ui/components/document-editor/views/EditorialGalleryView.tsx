/* eslint-disable @next/next/no-img-element */
"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import type { NodeViewProps } from "@tiptap/react";
import { NodeViewWrapper } from "@tiptap/react";
import { NodeSelection } from "@tiptap/pm/state";
import {
  LayoutGrid,
  Columns2,
  Columns3,
  Columns4,
  SlidersHorizontal,
  Plus,
  Trash2,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  Loader2,
  Images,
  Edit2,
  Check,
  RefreshCw,
  RotateCcw,
  Crop,
  Move,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  MAX_EDITORIAL_GALLERY_IMAGES,
  type EditorialGalleryAttrs,
  type EditorialGalleryItem,
  type EditorialGalleryLayout,
  type EditorialGalleryMosaicVariant,
  type EditorialGalleryGap,
  type EditorialGalleryColumns,
  type EditorialGalleryImageFit,
  type EditorialGalleryFocalPreset,
  type EditorialGalleryImagePresentation,
} from "../types/document-schema";
import {
  getGalleryContainerClasses,
  getGalleryItemClasses,
  MOSAIC_VARIANT_OPTIONS,
  resolveMosaicVariant,
} from "../utils/gallery-layout";
import {
  DEFAULT_GALLERY_IMAGE_PRESENTATION,
  GALLERY_FOCAL_PRESETS,
  clampFocalPercent,
  resolveGalleryImagePresentation,
  isDefaultGalleryImagePresentation,
  getActiveFocalPreset,
  getFocalPresetCoords,
  getGalleryImageVisualStyles,
  evaluatePresentationAfterReplace,
} from "../utils/gallery-image-presentation";
import type { DocumentImageUploadResult } from "../types/editor-api";

let galleryLocalIdCounter = 0;

function createGalleryLocalId(prefix: string): string {
  galleryLocalIdCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${galleryLocalIdCounter.toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

async function measureLocalImageDimensions(
  previewUrl: string,
): Promise<{ width: number; height: number } | null> {
  if (
    typeof window === "undefined" ||
    typeof window.Image !== "function" ||
    !previewUrl
  ) {
    return null;
  }
  return new Promise((resolve) => {
    const img = new window.Image();
    const timer = window.setTimeout(() => resolve(null), 150);
    img.onload = () => {
      window.clearTimeout(timer);
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        resolve({ width: img.naturalWidth, height: img.naturalHeight });
      } else {
        resolve(null);
      }
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = previewUrl;
  });
}

function MosaicVariantMiniIcon({ variant }: { variant: EditorialGalleryMosaicVariant }) {
  switch (variant) {
    case "featured-right":
      return (
        <svg viewBox="0 0 16 14" className="w-3.5 h-3.5 shrink-0" fill="currentColor" aria-hidden="true">
          <rect x="0.5" y="1" width="5" height="5.2" rx="1" opacity="0.7" />
          <rect x="0.5" y="7.8" width="5" height="5.2" rx="1" opacity="0.7" />
          <rect x="7" y="1" width="8.5" height="12" rx="1.2" />
        </svg>
      );
    case "featured-top":
      return (
        <svg viewBox="0 0 16 14" className="w-3.5 h-3.5 shrink-0" fill="currentColor" aria-hidden="true">
          <rect x="0.5" y="1" width="15" height="6.2" rx="1.2" />
          <rect x="0.5" y="8.8" width="4.2" height="4.2" rx="0.9" opacity="0.7" />
          <rect x="5.9" y="8.8" width="4.2" height="4.2" rx="0.9" opacity="0.7" />
          <rect x="11.3" y="8.8" width="4.2" height="4.2" rx="0.9" opacity="0.7" />
        </svg>
      );
    case "editorial-bento":
      return (
        <svg viewBox="0 0 16 14" className="w-3.5 h-3.5 shrink-0" fill="currentColor" aria-hidden="true">
          <rect x="0.5" y="1" width="9.5" height="5.2" rx="1" />
          <rect x="11.3" y="1" width="4.2" height="5.2" rx="1" opacity="0.7" />
          <rect x="0.5" y="7.8" width="4.2" height="5.2" rx="1" opacity="0.7" />
          <rect x="6" y="7.8" width="9.5" height="5.2" rx="1" />
        </svg>
      );
    case "featured-left":
    default:
      return (
        <svg viewBox="0 0 16 14" className="w-3.5 h-3.5 shrink-0" fill="currentColor" aria-hidden="true">
          <rect x="0.5" y="1" width="8.5" height="12" rx="1.2" />
          <rect x="10.5" y="1" width="5" height="5.2" rx="1" opacity="0.7" />
          <rect x="10.5" y="7.8" width="5" height="5.2" rx="1" opacity="0.7" />
        </svg>
      );
  }
}

export const EditorialGalleryView: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
  deleteNode,
  editor,
  selected,
  getPos,
}) => {
  const [isHovered, setIsHovered] = useState(false);
  const [selectedImageId, setSelectedImageId] = useState<string | null>(null);
  const [editingImageId, setEditingImageId] = useState<string | null>(null);
  const [editAlt, setEditAlt] = useState("");
  const [editCaption, setEditCaption] = useState("");

  // Estado de edición individual de encuadre / presentación (Grid 2/3/4, Mosaic, Strip)
  const [framingImageId, setFramingImageId] = useState<string | null>(null);
  const [draftFit, setDraftFit] = useState<EditorialGalleryImageFit>("cover");
  const [draftPosX, setDraftPosX] = useState<number>(50);
  const [draftPosY, setDraftPosY] = useState<number>(50);
  const [isDraggingFrame, setIsDraggingFrame] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const replaceFileInputRef = useRef<HTMLInputElement>(null);
  const replacingItemIdRef = useRef<string | null>(null);
  const fileCacheRef = useRef<Map<string, File>>(new Map());
  const objectUrlsRef = useRef<Set<string>>(new Set());
  const naturalDimsRef = useRef<Map<string, { width: number; height: number }>>(
    new Map(),
  );
  const dragOriginRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startPosX: number;
    startPosY: number;
    width: number;
    height: number;
    fit: EditorialGalleryImageFit;
  } | null>(null);

  const attrs = node.attrs as EditorialGalleryAttrs;
  const galleryId = attrs.galleryId;
  const layout: EditorialGalleryLayout = attrs.layout || "grid";
  const columns: EditorialGalleryColumns =
    attrs.columns === 4 ? 4 : attrs.columns === 3 ? 3 : 2;
  const mosaicVariant: EditorialGalleryMosaicVariant = resolveMosaicVariant(
    attrs.mosaicVariant,
  );
  const gap: EditorialGalleryGap = attrs.gap || "medium";
  const images: EditorialGalleryItem[] = Array.isArray(attrs.images)
    ? attrs.images
    : [];

  const isEditable = editor.isEditable;
  const effectiveSelectedImageId =
    selectedImageId && images.some((i) => i.id === selectedImageId)
      ? selectedImageId
      : null;
  const uploadingCount = images.filter((i) => i.status === "uploading").length;
  const errorCount = images.filter((i) => i.status === "error").length;

  // Limpieza segura de object URLs temporales al desmontar el NodeView
  useEffect(() => {
    const urls = objectUrlsRef.current;
    return () => {
      if (typeof window !== "undefined" && window.URL?.revokeObjectURL) {
        urls.forEach((url) => {
          try {
            window.URL.revokeObjectURL(url);
          } catch {
            // ignore
          }
        });
      }
      urls.clear();
    };
  }, []);

  const createPreviewUrl = useCallback((file: File): string => {
    if (typeof window !== "undefined" && window.URL?.createObjectURL) {
      try {
        const url = window.URL.createObjectURL(file);
        objectUrlsRef.current.add(url);
        return url;
      } catch {
        return "";
      }
    }
    return "";
  }, []);

  const revokePreviewUrl = useCallback((url?: string | null) => {
    if (!url || !url.startsWith("blob:")) return;
    if (typeof window !== "undefined" && window.URL?.revokeObjectURL) {
      try {
        window.URL.revokeObjectURL(url);
      } catch {
        // ignore
      }
    }
    objectUrlsRef.current.delete(url);
  }, []);

  // Obtener la posición y el nodo vivos de esta galería en el estado actual de ProseMirror
  const getLiveGalleryTarget = useCallback((): {
    pos: number;
    attrs: EditorialGalleryAttrs;
  } | null => {
    if (!editor || editor.isDestroyed) return null;
    const { doc, schema } = editor.state;
    const galleryType = schema.nodes.editorialGallery;
    if (!galleryType) return null;

    // 1. Buscar por galleryId estable (inmune a desplazamientos de posición)
    if (typeof galleryId === "string" && galleryId.trim().length > 0) {
      let found: { pos: number; attrs: EditorialGalleryAttrs } | null = null;
      doc.descendants((n, p) => {
        if (found) return false;
        if (n.type === galleryType && n.attrs?.galleryId === galleryId) {
          found = { pos: p, attrs: n.attrs as EditorialGalleryAttrs };
          return false;
        }
        return true;
      });
      if (found) return found;
    }

    // 2. Fallback seguro por getPos() cuando la galería fue rehidratada sin galleryId
    if (typeof getPos === "function") {
      try {
        const p = getPos();
        if (typeof p === "number" && p >= 0 && p < doc.content.size) {
          const n = doc.nodeAt(p);
          if (n && n.type === galleryType) {
            return { pos: p, attrs: n.attrs as EditorialGalleryAttrs };
          }
        }
      } catch {
        // ignore
      }
    }

    return null;
  }, [editor, galleryId, getPos]);

  // Seleccionar el nodo de galería al hacer clic sobre el contenedor
  const selectGalleryNode = useCallback(() => {
    if (!isEditable || !editor || editor.isDestroyed) return;
    const live = getLiveGalleryTarget();
    if (!live) return;
    try {
      const { selection } = editor.state;
      if (
        selection instanceof NodeSelection &&
        selection.from === live.pos &&
        selection.node.type.name === "editorialGallery"
      ) {
        return;
      }
      const tr = editor.state.tr.setSelection(
        NodeSelection.create(editor.state.doc, live.pos),
      );
      editor.view.dispatch(tr);
    } catch {
      // ignore
    }
  }, [editor, getLiveGalleryTarget, isEditable]);

  // Storage reactivo de carga pura de archivos (sin insertar nodos documentImage)
  const getAssetUploader = useCallback(():
    | ((file: File) => Promise<DocumentImageUploadResult>)
    | null => {
    const storage = (editor?.storage as Record<string, unknown>)?.documentImage as
      | {
          uploadAssetFile?: (file: File) => Promise<DocumentImageUploadResult>;
        }
      | undefined;
    return typeof storage?.uploadAssetFile === "function"
      ? storage.uploadAssetFile
      : null;
  }, [editor]);

  // Cambiar layout
  const handleLayoutChange = (newLayout: EditorialGalleryLayout) => {
    selectGalleryNode();
    updateAttributes({ layout: newLayout });
  };

  // Cambiar columnas
  const handleColumnsChange = (newCols: EditorialGalleryColumns) => {
    selectGalleryNode();
    updateAttributes({ columns: newCols });
  };

  // Cambiar variante de Mosaico
  const handleMosaicVariantChange = (
    newVariant: EditorialGalleryMosaicVariant,
  ) => {
    selectGalleryNode();
    updateAttributes({ mosaicVariant: newVariant });
  };

  // Cambiar gap
  const handleGapChange = (newGap: EditorialGalleryGap) => {
    selectGalleryNode();
    updateAttributes({ gap: newGap });
  };

  // Abrir selector múltiple de archivos con guardia preventiva
  const handleTriggerAddImages = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    selectGalleryNode();
    const liveCount = getLiveGalleryTarget()?.attrs.images?.length ?? images.length;
    if (liveCount >= MAX_EDITORIAL_GALLERY_IMAGES) {
      toast.warning(
        `La galería ya alcanzó el límite máximo de ${MAX_EDITORIAL_GALLERY_IMAGES} imágenes.`,
      );
      return;
    }
    fileInputRef.current?.click();
  };

  // Subir un archivo individual hacia un ítem provisional ya insertado en el nodo galería
  const runUploadForGalleryItem = useCallback(
    async (
      file: File,
      itemId: string,
      uploadId: string,
      previewUrl: string,
      targetGalleryId?: string,
      replaceContext?: {
        previousPresentation: EditorialGalleryImagePresentation;
        previousWidth?: number | null;
        previousHeight?: number | null;
      },
    ) => {
      const uploadAssetFile = getAssetUploader();
      if (!uploadAssetFile) {
        if (!editor.isDestroyed) {
          editor.commands.resolveGalleryImageUpload({
            galleryId: targetGalleryId,
            itemId,
            uploadId,
            patch: {
              status: "error",
              error: "No se configuró adaptador de subida de imágenes.",
            },
            addToHistory: false,
          });
        }
        return;
      }

      try {
        const result = await uploadAssetFile(file);
        if (editor.isDestroyed) {
          revokePreviewUrl(previewUrl);
          return;
        }

        if (result?.src && result.assetId) {
          let nextWidth =
            typeof result.width === "number" && result.width > 0
              ? result.width
              : null;
          let nextHeight =
            typeof result.height === "number" && result.height > 0
              ? result.height
              : null;

          if (replaceContext && (!nextWidth || !nextHeight) && previewUrl) {
            const measuredDims = await measureLocalImageDimensions(previewUrl);
            if (measuredDims) {
              nextWidth = measuredDims.width;
              nextHeight = measuredDims.height;
            }
          }

          if (nextWidth && nextHeight) {
            naturalDimsRef.current.set(itemId, {
              width: nextWidth,
              height: nextHeight,
            });
          }

          let presentationPatch: Partial<EditorialGalleryItem> = {};
          if (replaceContext) {
            const evaluation = evaluatePresentationAfterReplace({
              previousPresentation: replaceContext.previousPresentation,
              previousWidth: replaceContext.previousWidth,
              previousHeight: replaceContext.previousHeight,
              nextWidth,
              nextHeight,
            });
            if (evaluation.wasReset) {
              presentationPatch = {
                fit: evaluation.presentation.fit,
                positionX: evaluation.presentation.positionX,
                positionY: evaluation.presentation.positionY,
              };
              toast.info(
                "Se restableció el encuadre porque la nueva imagen tiene una proporción muy distinta (Alt y pie de foto conservados).",
              );
            }
          }

          editor.commands.resolveGalleryImageUpload({
            galleryId: targetGalleryId,
            itemId,
            uploadId,
            patch: {
              src: result.src,
              assetId: result.assetId,
              displaySrc: undefined,
              uploadId: undefined,
              status: "completed",
              error: undefined,
              ...(nextWidth ? { naturalWidth: nextWidth } : {}),
              ...(nextHeight ? { naturalHeight: nextHeight } : {}),
              ...presentationPatch,
            },
            addToHistory: false,
          });
          fileCacheRef.current.delete(itemId);
          revokePreviewUrl(previewUrl);
        } else {
          editor.commands.resolveGalleryImageUpload({
            galleryId: targetGalleryId,
            itemId,
            uploadId,
            patch: {
              status: "error",
              error: "Respuesta incompleta del servidor al subir la imagen.",
            },
            addToHistory: false,
          });
        }
      } catch (err: unknown) {
        if (editor.isDestroyed) {
          revokePreviewUrl(previewUrl);
          return;
        }
        const message =
          err instanceof Error ? err.message : "Error al subir la imagen.";
        editor.commands.resolveGalleryImageUpload({
          galleryId: targetGalleryId,
          itemId,
          uploadId,
          patch: {
            status: "error",
            error: message,
          },
          addToHistory: false,
        });
      }
    },
    [editor, getAssetUploader, revokePreviewUrl],
  );

  // Subir múltiples archivos seleccionados exclusivamente hacia esta galería
  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const files = Array.from(fileList);
    e.target.value = "";

    const liveTarget = getLiveGalleryTarget();
    if (!liveTarget) return;

    const currentImages = Array.isArray(liveTarget.attrs.images)
      ? liveTarget.attrs.images
      : [];
    const availableSlots = Math.max(
      0,
      MAX_EDITORIAL_GALLERY_IMAGES - currentImages.length,
    );

    if (availableSlots <= 0) {
      toast.warning(
        `La galería ya alcanzó el límite máximo de ${MAX_EDITORIAL_GALLERY_IMAGES} imágenes.`,
      );
      return;
    }

    const filesToUpload = files.slice(0, availableSlots);
    const rejectedCount = files.length - filesToUpload.length;

    if (rejectedCount > 0) {
      toast.warning(
        `Se admitieron ${filesToUpload.length} imagen(es). Se omitieron ${rejectedCount} archivo(s) para respetar el límite máximo de ${MAX_EDITORIAL_GALLERY_IMAGES} imágenes por galería.`,
      );
    }

    const provisionalItems: EditorialGalleryItem[] = filesToUpload.map(
      (file, idx) => {
        const itemId = createGalleryLocalId(`img-${idx}`);
        const uploadId = createGalleryLocalId(`gal-up-${idx}`);
        const localUrl = createPreviewUrl(file);
        fileCacheRef.current.set(itemId, file);

        return {
          id: itemId,
          src: "",
          displaySrc: localUrl,
          alt: file.name.replace(/\.[^/.]+$/, ""),
          caption: "",
          uploadId,
          status: "uploading",
        };
      },
    );

    // 1. Insertar todo el lote provisional en una única transacción atómica sobre el nodo vivo
    const added = editor.commands.addGalleryImagesByTarget(provisionalItems, {
      galleryId: liveTarget.attrs.galleryId,
      pos: liveTarget.pos,
    });

    if (!added) {
      provisionalItems.forEach((item) => {
        fileCacheRef.current.delete(item.id);
        revokePreviewUrl(item.displaySrc);
      });
      return;
    }

    // 2. Ejecutar cargas puras en paralelo; cada resolución localiza el nodo vivo por identidad
    await Promise.all(
      filesToUpload.map((file, idx) => {
        const provItem = provisionalItems[idx];
        return runUploadForGalleryItem(
          file,
          provItem.id,
          provItem.uploadId!,
          provItem.displaySrc || "",
          liveTarget.attrs.galleryId,
        );
      }),
    );
  };

  // Reintentar la subida de una imagen fallida conservando su posición y metadatos
  const handleRetryImage = async (img: EditorialGalleryItem) => {
    const cachedFile = fileCacheRef.current.get(img.id);
    if (!cachedFile) {
      replacingItemIdRef.current = img.id;
      replaceFileInputRef.current?.click();
      return;
    }

    const liveTarget = getLiveGalleryTarget();
    if (!liveTarget) return;

    const newUploadId = createGalleryLocalId("gal-retry");
    const previewUrl = img.displaySrc || createPreviewUrl(cachedFile);

    editor.commands.resolveGalleryImageUpload({
      galleryId: liveTarget.attrs.galleryId,
      itemId: img.id,
      uploadId: img.uploadId || undefined,
      patch: {
        displaySrc: previewUrl,
        uploadId: newUploadId,
        status: "uploading",
        error: undefined,
      },
      addToHistory: false,
    });

    await runUploadForGalleryItem(
      cachedFile,
      img.id,
      newUploadId,
      previewUrl,
      liveTarget.attrs.galleryId,
    );
  };

  // Abrir selector de reemplazo para una imagen específica identificada por ID estable
  const handleTriggerReplaceImage = (itemId: string) => {
    selectGalleryNode();
    replacingItemIdRef.current = itemId;
    replaceFileInputRef.current?.click();
  };

  // Reemplazar archivo de imagen existente conservando estrictamente posición, alt y caption
  const handleReplaceFileSelected = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    const targetItemId = replacingItemIdRef.current;
    replacingItemIdRef.current = null;
    e.target.value = "";

    if (!file || !targetItemId) return;

    const liveTarget = getLiveGalleryTarget();
    if (!liveTarget) return;

    const existingItem = (liveTarget.attrs.images || []).find(
      (img) => img.id === targetItemId,
    );
    if (!existingItem) return;

    const previousDims = naturalDimsRef.current.get(targetItemId);
    const previousPresentation = resolveGalleryImagePresentation(existingItem);
    const uploadId = createGalleryLocalId("gal-rep");
    const localUrl = createPreviewUrl(file);
    fileCacheRef.current.set(targetItemId, file);

    if (framingImageId === targetItemId) {
      setFramingImageId(null);
    }

    editor.commands.updateGalleryImageById({
      galleryId: liveTarget.attrs.galleryId,
      itemId: targetItemId,
      pos: liveTarget.pos,
      patch: {
        displaySrc: localUrl,
        uploadId,
        status: "uploading",
        error: undefined,
      },
    });

    await runUploadForGalleryItem(
      file,
      targetItemId,
      uploadId,
      localUrl,
      liveTarget.attrs.galleryId,
      {
        previousPresentation,
        previousWidth: existingItem.naturalWidth ?? previousDims?.width ?? null,
        previousHeight: existingItem.naturalHeight ?? previousDims?.height ?? null,
      },
    );
  };

  // Reordenar imágenes (mover izquierda/derecha) sobre el nodo vivo
  const handleMoveImage = (index: number, direction: "left" | "right") => {
    const liveTarget = getLiveGalleryTarget();
    const currentList = liveTarget?.attrs.images ?? images;
    const targetIndex = direction === "left" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= currentList.length) return;

    if (liveTarget) {
      editor.commands.reorderGalleryImages(index, targetIndex, liveTarget.pos);
    } else {
      const list = [...currentList];
      const [moved] = list.splice(index, 1);
      list.splice(targetIndex, 0, moved);
      updateAttributes({ images: list });
    }
  };

  // Quitar imagen individual de la galería (nunca elimina la galería completa)
  const handleRemoveImage = (index: number) => {
    const liveTarget = getLiveGalleryTarget();
    const currentList = liveTarget?.attrs.images ?? images;
    const targetImg = currentList[index];
    if (targetImg) {
      fileCacheRef.current.delete(targetImg.id);
      revokePreviewUrl(targetImg.displaySrc);
      if (editingImageId === targetImg.id) {
        setEditingImageId(null);
      }
      if (framingImageId === targetImg.id) {
        setFramingImageId(null);
      }
      naturalDimsRef.current.delete(targetImg.id);
    }

    if (liveTarget) {
      editor.commands.removeGalleryImage(index, liveTarget.pos);
    } else {
      const list = [...currentList];
      list.splice(index, 1);
      updateAttributes({ images: list });
    }
  };

  // Iniciar edición de metadatos (alt/caption)
  const handleStartEditMeta = (img: EditorialGalleryItem) => {
    selectGalleryNode();
    setFramingImageId(null);
    setEditingImageId(img.id);
    setEditAlt(img.alt || "");
    setEditCaption(img.caption || "");
  };

  // Iniciar modo de ajuste/encuadre individual de imagen
  const handleStartEditFraming = (img: EditorialGalleryItem) => {
    selectGalleryNode();
    setEditingImageId(null);
    const resolved = resolveGalleryImagePresentation(img);
    setFramingImageId(img.id);
    setDraftFit(resolved.fit);
    setDraftPosX(resolved.positionX);
    setDraftPosY(resolved.positionY);
  };

  // Aplicar preset focal (Centro, Arriba, Abajo, Izquierda, Derecha)
  const handleApplyFocalPreset = (preset: EditorialGalleryFocalPreset) => {
    const coords = getFocalPresetCoords(preset);
    setDraftPosX(coords.positionX);
    setDraftPosY(coords.positionY);
  };

  // Restablecer encuadre en borrador (sin tocar alt, caption, orden ni assetId)
  const handleResetDraftFraming = () => {
    setDraftFit(DEFAULT_GALLERY_IMAGE_PRESENTATION.fit);
    setDraftPosX(DEFAULT_GALLERY_IMAGE_PRESENTATION.positionX);
    setDraftPosY(DEFAULT_GALLERY_IMAGE_PRESENTATION.positionY);
  };

  // Cancelar edición de encuadre restaurando estado guardado
  const handleCancelFraming = () => {
    dragOriginRef.current = null;
    setIsDraggingFrame(false);
    setFramingImageId(null);
  };

  // Confirmar y persistir el encuadre individual sobre el nodo vivo
  const handleSaveFraming = (imgId: string) => {
    const nextFit: EditorialGalleryImageFit = draftFit === "contain" ? "contain" : "cover";
    const nextPosX = clampFocalPercent(draftPosX, 50);
    const nextPosY = clampFocalPercent(draftPosY, 50);

    const liveTarget = getLiveGalleryTarget();
    if (liveTarget) {
      editor.commands.updateGalleryImageById({
        galleryId: liveTarget.attrs.galleryId,
        itemId: imgId,
        pos: liveTarget.pos,
        patch: {
          fit: nextFit,
          positionX: nextPosX,
          positionY: nextPosY,
        },
      });
    } else {
      const list = images.map((img) =>
        img.id === imgId
          ? {
              ...img,
              fit: nextFit,
              positionX: nextPosX,
              positionY: nextPosY,
            }
          : img,
      );
      updateAttributes({ images: list });
    }
    dragOriginRef.current = null;
    setIsDraggingFrame(false);
    setFramingImageId(null);
  };

  // Arrastre directo sobre la celda para desplazar el punto focal dentro de los límites [0, 100]
  const handleFramingPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    imgId: string,
  ) => {
    if (framingImageId !== imgId) return;
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.preventDefault();
    e.stopPropagation();

    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    dragOriginRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPosX: draftPosX,
      startPosY: draftPosY,
      width: rect.width,
      height: rect.height,
      fit: draftFit,
    };
    setIsDraggingFrame(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore en entornos sin pointer capture (ej. JSDOM)
    }
  };

  const handleFramingPointerMove = (
    e: React.PointerEvent<HTMLDivElement>,
    imgId: string,
  ) => {
    const origin = dragOriginRef.current;
    if (!origin || framingImageId !== imgId || origin.pointerId !== e.pointerId) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();

    const dxPct = ((e.clientX - origin.startClientX) / origin.width) * 100;
    const dyPct = ((e.clientY - origin.startClientY) / origin.height) * 100;

    // En modo `cover`, arrastrar la foto hacia la derecha revela más del lado izquierdo (reduce positionX).
    // En modo `contain`, arrastrar hacia la derecha desplaza la imagen hacia la derecha (aumenta positionX).
    const direction = origin.fit === "contain" ? 1 : -1;
    const nextX = clampFocalPercent(origin.startPosX + direction * dxPct, 50);
    const nextY = clampFocalPercent(origin.startPosY + direction * dyPct, 50);

    setDraftPosX(nextX);
    setDraftPosY(nextY);
  };

  const handleFramingPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const origin = dragOriginRef.current;
    if (!origin || origin.pointerId !== e.pointerId) return;
    e.stopPropagation();
    dragOriginRef.current = null;
    setIsDraggingFrame(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
  };

  // Guardar metadatos editados por ID estable
  const handleSaveMeta = (imgId: string) => {
    const liveTarget = getLiveGalleryTarget();
    if (liveTarget) {
      editor.commands.updateGalleryImageById({
        galleryId: liveTarget.attrs.galleryId,
        itemId: imgId,
        pos: liveTarget.pos,
        patch: {
          alt: editAlt.trim(),
          caption: editCaption.trim() || undefined,
        },
      });
    } else {
      const list = images.map((img) =>
        img.id === imgId
          ? {
              ...img,
              alt: editAlt.trim(),
              caption: editCaption.trim() || undefined,
            }
          : img,
      );
      updateAttributes({ images: list });
    }
    setEditingImageId(null);
  };

  // Eliminar galería completa
  const handleDeleteGallery = (e: React.MouseEvent) => {
    e.stopPropagation();
    images.forEach((img) => {
      fileCacheRef.current.delete(img.id);
      revokePreviewUrl(img.displaySrc);
    });
    deleteNode();
  };

  const containerClasses = getGalleryContainerClasses(layout, columns, gap);

  return (
    <NodeViewWrapper
      className="editorial-gallery-wrapper relative my-6 select-none group"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onClick={selectGalleryNode}
      data-node-view-wrapper=""
      data-node="editorialGallery"
      data-gallery-id={galleryId || undefined}
      data-layout={layout}
      data-columns={columns}
      data-mosaic-variant={layout === "mosaic" ? mosaicVariant : undefined}
      data-gap={gap}
    >
      {/* Inputs de archivo ocultos */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFilesSelected}
        className="hidden"
        aria-hidden="true"
        data-testid="editorial-gallery-file-input"
      />

      <input
        ref={replaceFileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleReplaceFileSelected}
        className="hidden"
        aria-hidden="true"
        data-testid="editorial-gallery-replace-input"
      />

      {/* Contenedor Editorial Unificado de la Galería */}
      <div
        className={`editorial-gallery-canvas rounded-xl border transition-all overflow-hidden bg-[var(--surface)] ${
          selected
            ? "border-[#0284c7] ring-2 ring-[#0284c7]/25"
            : isHovered
            ? "border-[var(--foreground)]/25"
            : "border-[var(--border)]"
        }`}
      >
        {/* 1. Barra de Herramientas Editorial Integrada (alto contraste en modo claro y oscuro) */}
        {isEditable && (
          <div
            contentEditable={false}
            data-testid="editorial-gallery-toolbar"
            onMouseDown={(e) => {
              // Evitar que el clic en los botones robe la selección de ProseMirror de forma anómala
              e.stopPropagation();
            }}
            className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b text-xs transition-colors bg-[var(--surface-secondary)] ${
              selected ? "border-[#0284c7]/45" : "border-[var(--border)]"
            }`}
          >
            {/* Identificador, contador y estado de carga */}
            <div className="flex items-center gap-2 font-semibold text-[var(--foreground)]">
              <Images className="w-4 h-4 text-[#0284c7] [.dark_&]:text-[#38bdf8] shrink-0" />
              <span>Galería</span>
              <span
                data-testid="editorial-gallery-counter"
                className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums transition-colors border ${
                  images.length >= MAX_EDITORIAL_GALLERY_IMAGES
                    ? "bg-[#fef3c7] text-[#92400e] border-[#f59e0b]/50 [.dark_&]:bg-[#f59e0b]/20 [.dark_&]:text-[#fde68a]"
                    : "bg-[var(--surface)] text-[var(--foreground)] border-[var(--border)]"
                }`}
              >
                {images.length}/{MAX_EDITORIAL_GALLERY_IMAGES}
              </span>

              {uploadingCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#e0f2fe] text-[#075985] border border-[#0284c7]/30 [.dark_&]:bg-[#0284c7]/25 [.dark_&]:text-[#bae6fd]">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  <span>Subiendo {uploadingCount}...</span>
                </span>
              )}

              {errorCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#fee2e2] text-[#991b1b] border border-[#dc2626]/30 [.dark_&]:bg-[#ef4444]/20 [.dark_&]:text-[#fecaca]">
                  <AlertTriangle className="w-3 h-3" />
                  <span>{errorCount} con error</span>
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Selector de Layout */}
              <div
                className="flex items-center bg-black/[0.06] [.dark_&]:bg-black/35 p-0.5 rounded-lg border border-[var(--border)]"
                role="group"
                aria-label="Diseño de galería"
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleLayoutChange("grid");
                  }}
                  aria-pressed={layout === "grid"}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer border ${
                    layout === "grid"
                      ? "bg-[var(--surface)] text-[#0d4eab] border-[#0284c7]/35 shadow-xs font-semibold [.dark_&]:bg-[#0284c7]/30 [.dark_&]:text-white [.dark_&]:border-[#38bdf8]/60"
                      : "border-transparent text-[var(--foreground)]/80 hover:text-[var(--foreground)] hover:bg-[var(--surface)]/70"
                  }`}
                  title="Diseño en Cuadrícula regular"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>Cuadrícula</span>
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleLayoutChange("mosaic");
                  }}
                  aria-pressed={layout === "mosaic"}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer border ${
                    layout === "mosaic"
                      ? "bg-[var(--surface)] text-[#0d4eab] border-[#0284c7]/35 shadow-xs font-semibold [.dark_&]:bg-[#0284c7]/30 [.dark_&]:text-white [.dark_&]:border-[#38bdf8]/60"
                      : "border-transparent text-[var(--foreground)]/80 hover:text-[var(--foreground)] hover:bg-[var(--surface)]/70"
                  }`}
                  title="Diseño en Mosaico editorial asimétrico (con imagen principal destacada)"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Mosaico</span>
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleLayoutChange("strip");
                  }}
                  aria-pressed={layout === "strip"}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer border ${
                    layout === "strip"
                      ? "bg-[var(--surface)] text-[#0d4eab] border-[#0284c7]/35 shadow-xs font-semibold [.dark_&]:bg-[#0284c7]/30 [.dark_&]:text-white [.dark_&]:border-[#38bdf8]/60"
                      : "border-transparent text-[var(--foreground)]/80 hover:text-[var(--foreground)] hover:bg-[var(--surface)]/70"
                  }`}
                  title="Diseño en Tira horizontal deslizable"
                >
                  <Images className="w-3.5 h-3.5" />
                  <span>Tira</span>
                </button>
              </div>

              {/* Selector de Columnas (solo para grid) */}
              {layout === "grid" && (
                <div
                  className="flex items-center bg-black/[0.06] [.dark_&]:bg-black/35 p-0.5 rounded-lg border border-[var(--border)]"
                  role="group"
                  aria-label="Columnas de cuadrícula"
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleColumnsChange(2);
                    }}
                    aria-pressed={columns === 2}
                    aria-label="2 Columnas"
                    className={`px-2 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer border ${
                      columns === 2
                        ? "bg-[var(--surface)] text-[#0d4eab] border-[#0284c7]/35 shadow-xs font-semibold [.dark_&]:bg-[#0284c7]/30 [.dark_&]:text-white [.dark_&]:border-[#38bdf8]/60"
                        : "border-transparent text-[var(--foreground)]/80 hover:text-[var(--foreground)] hover:bg-[var(--surface)]/70"
                    }`}
                    title="2 Columnas"
                  >
                    <Columns2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleColumnsChange(3);
                    }}
                    aria-pressed={columns === 3}
                    aria-label="3 Columnas"
                    className={`px-2 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer border ${
                      columns === 3
                        ? "bg-[var(--surface)] text-[#0d4eab] border-[#0284c7]/35 shadow-xs font-semibold [.dark_&]:bg-[#0284c7]/30 [.dark_&]:text-white [.dark_&]:border-[#38bdf8]/60"
                        : "border-transparent text-[var(--foreground)]/80 hover:text-[var(--foreground)] hover:bg-[var(--surface)]/70"
                    }`}
                    title="3 Columnas"
                  >
                    <Columns3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleColumnsChange(4);
                    }}
                    aria-pressed={columns === 4}
                    aria-label="4 Columnas"
                    className={`px-2 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer border ${
                      columns === 4
                        ? "bg-[var(--surface)] text-[#0d4eab] border-[#0284c7]/35 shadow-xs font-semibold [.dark_&]:bg-[#0284c7]/30 [.dark_&]:text-white [.dark_&]:border-[#38bdf8]/60"
                        : "border-transparent text-[var(--foreground)]/80 hover:text-[var(--foreground)] hover:bg-[var(--surface)]/70"
                    }`}
                    title="4 Columnas"
                  >
                    <Columns4 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Selector de variantes de Mosaico (4 composiciones editoriales persistentes) */}
              {layout === "mosaic" && (
                <div
                  className="flex items-center bg-black/[0.06] [.dark_&]:bg-black/35 p-0.5 rounded-lg border border-[var(--border)]"
                  role="group"
                  aria-label="Diseño de mosaico"
                >
                  {MOSAIC_VARIANT_OPTIONS.map((opt) => {
                    const isActive = mosaicVariant === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleMosaicVariantChange(opt.id);
                        }}
                        aria-pressed={isActive}
                        aria-label={opt.label}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer border ${
                          isActive
                            ? "bg-[var(--surface)] text-[#0d4eab] border-[#0284c7]/35 shadow-xs font-semibold [.dark_&]:bg-[#0284c7]/30 [.dark_&]:text-white [.dark_&]:border-[#38bdf8]/60"
                            : "border-transparent text-[var(--foreground)]/80 hover:text-[var(--foreground)] hover:bg-[var(--surface)]/70"
                        }`}
                        title={`${opt.label}: ${opt.description}`}
                      >
                        <MosaicVariantMiniIcon variant={opt.id} />
                        <span>{opt.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>
              )}
              {layout === "strip" && (
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-[var(--surface)] text-[var(--foreground)]/85 border border-[var(--border)]">
                  <span>Tira deslizable</span>
                </span>
              )}

              {/* Selector de Gap */}
              <div
                className="flex items-center bg-black/[0.06] [.dark_&]:bg-black/35 p-0.5 rounded-lg border border-[var(--border)] text-[11px]"
                role="group"
                aria-label="Separación de galería"
              >
                {(["compact", "medium", "wide"] as EditorialGalleryGap[]).map(
                  (g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleGapChange(g);
                      }}
                      aria-pressed={gap === g}
                      className={`px-2 py-1 rounded-md capitalize transition-colors cursor-pointer border ${
                        gap === g
                          ? "bg-[var(--surface)] text-[#0d4eab] border-[#0284c7]/35 shadow-xs font-semibold [.dark_&]:bg-[#0284c7]/30 [.dark_&]:text-white [.dark_&]:border-[#38bdf8]/60"
                          : "border-transparent text-[var(--foreground)]/80 hover:text-[var(--foreground)] hover:bg-[var(--surface)]/70"
                      }`}
                      title={`Espaciado ${g}`}
                    >
                      {g === "compact" ? "Comp" : g === "medium" ? "Med" : "Amp"}
                    </button>
                  ),
                )}
              </div>

              <div className="h-4 w-[1px] bg-[var(--border)] mx-0.5" />

              {/* Botón Agregar Imágenes */}
              <button
                type="button"
                onClick={handleTriggerAddImages}
                disabled={images.length >= MAX_EDITORIAL_GALLERY_IMAGES}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                  images.length >= MAX_EDITORIAL_GALLERY_IMAGES
                    ? "bg-[var(--default)] text-[var(--foreground)]/40 cursor-not-allowed"
                    : "bg-[#0284c7] text-white hover:bg-[#0369a1] shadow-2xs cursor-pointer"
                }`}
                title={
                  images.length >= MAX_EDITORIAL_GALLERY_IMAGES
                    ? `Límite alcanzado (${MAX_EDITORIAL_GALLERY_IMAGES}/${MAX_EDITORIAL_GALLERY_IMAGES} imágenes)`
                    : "Agregar más imágenes a esta galería"
                }
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Agregar</span>
              </button>

              {/* Botón Eliminar Galería */}
              <button
                type="button"
                onClick={handleDeleteGallery}
                aria-label="Eliminar galería"
                className="p-1.5 rounded-md text-[var(--foreground)]/75 hover:text-[#dc2626] hover:bg-[#dc2626]/10 [.dark_&]:hover:text-[#f87171] [.dark_&]:hover:bg-[#ef4444]/15 transition-colors cursor-pointer"
                title="Eliminar galería completa (no elimina los archivos del almacenamiento)"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* 2. Cuerpo de la Galería */}
        <div className="p-3">
          {/* Estado Vacío */}
          {images.length === 0 ? (
            <div
              onClick={handleTriggerAddImages}
              data-testid="editorial-gallery-empty-state"
              className="flex flex-col items-center justify-center py-10 px-4 border-2 border-dashed border-[var(--border)] rounded-lg bg-[var(--surface-secondary)]/70 hover:bg-[var(--surface-secondary)] cursor-pointer transition-colors text-center"
            >
              <div className="w-12 h-12 rounded-full bg-[#0284c7]/12 text-[#0284c7] [.dark_&]:bg-[#38bdf8]/15 [.dark_&]:text-[#38bdf8] flex items-center justify-center mb-2">
                <Images className="w-6 h-6" />
              </div>
              <h4 className="text-sm font-semibold text-[var(--foreground)] mb-1">
                Galería editorial vacía
              </h4>
              <p className="text-xs text-[var(--foreground)]/75 max-w-sm mb-3">
                Selecciona hasta {MAX_EDITORIAL_GALLERY_IMAGES} imágenes (JPEG,
                PNG o WebP) para componer una cuadrícula de 2, 3 o 4 columnas,
                un mosaico dinámico o una tira horizontal deslizable.
              </p>
              <button
                type="button"
                onClick={handleTriggerAddImages}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#0284c7] text-white hover:bg-[#0369a1] text-xs font-semibold shadow-xs transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Seleccionar imágenes</span>
              </button>
            </div>
          ) : (
            /* Renderizado unificado según layout y reglas de gallery-layout.ts */
            <div
              className={`editorial-gallery-grid editorial-gallery__items ${containerClasses}`}
              data-testid="editorial-gallery-grid"
            >
              {images.map((img, idx) => {
                const isUploading = img.status === "uploading";
                const isError = img.status === "error";
                const isFramingThis = framingImageId === img.id;
                const isSelectedItem = effectiveSelectedImageId === img.id;
                const { wrapperClasses, aspectClasses } = getGalleryItemClasses(
                  layout,
                  idx,
                  images.length,
                  columns,
                  mosaicVariant,
                );
                const imagePreviewSrc = img.src || img.displaySrc || "";
                const effectivePresentation = isFramingThis
                  ? {
                      fit: draftFit,
                      positionX: draftPosX,
                      positionY: draftPosY,
                    }
                  : resolveGalleryImagePresentation(img);
                const visualStyles = getGalleryImageVisualStyles(
                  effectivePresentation,
                );
                const hasCustomFraming = !isDefaultGalleryImagePresentation(img);
                const activePreset = isFramingThis
                  ? getActiveFocalPreset(draftPosX, draftPosY)
                  : null;

                return (
                  <div
                    key={img.id}
                    data-testid="editorial-gallery-item"
                    data-image-id={img.id}
                    data-selected={isSelectedItem ? "true" : undefined}
                    data-status={img.status || "completed"}
                    data-fit={visualStyles.presentation.fit}
                    data-position-x={visualStyles.presentation.positionX}
                    data-position-y={visualStyles.presentation.positionY}
                    tabIndex={isEditable && !isFramingThis ? 0 : undefined}
                    aria-label={
                      isEditable
                        ? `Imagen ${idx + 1} de ${images.length}${img.alt ? `: ${img.alt}` : ""}${isSelectedItem ? " (seleccionada)" : ""}`
                        : undefined
                    }
                    onKeyDown={(e) => {
                      if (!isEditable || isFramingThis || editingImageId === img.id) return;
                      const target = e.target as HTMLElement;
                      if (target.tagName === "INPUT" || target.tagName === "TEXTAREA") return;
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        selectGalleryNode();
                        setSelectedImageId(img.id);
                      } else if (e.key === "Escape" && isSelectedItem) {
                        e.preventDefault();
                        setSelectedImageId(null);
                      } else if (e.key === "ArrowLeft" && isSelectedItem && idx > 0) {
                        e.preventDefault();
                        handleMoveImage(idx, "left");
                      } else if (
                        e.key === "ArrowRight" &&
                        isSelectedItem &&
                        idx < images.length - 1
                      ) {
                        e.preventDefault();
                        handleMoveImage(idx, "right");
                      }
                    }}
                    className={`editorial-gallery-item-wrapper editorial-gallery__item relative group/item flex flex-col rounded-lg overflow-hidden border transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0284c7] ${
                      isFramingThis || isSelectedItem
                        ? "border-[#0284c7] ring-2 ring-[#0284c7]/45 bg-[var(--surface)] shadow-sm"
                        : "border-[var(--border)] bg-[var(--surface-secondary)]"
                    } ${wrapperClasses}`}
                  >
                    {/* Contenedor de Imagen con selección táctil explícita y soporte de arrastre focal */}
                    <div
                      data-gallery-framing-surface={isFramingThis ? "true" : undefined}
                      onClick={(e) => {
                        if (!isEditable || isFramingThis || isUploading || isError) return;
                        e.stopPropagation();
                        selectGalleryNode();
                        setSelectedImageId((prev) => (prev === img.id ? prev : img.id));
                      }}
                      onPointerDown={(e) => handleFramingPointerDown(e, img.id)}
                      onPointerMove={(e) => handleFramingPointerMove(e, img.id)}
                      onPointerUp={handleFramingPointerUp}
                      onPointerCancel={handleFramingPointerUp}
                      className={`relative w-full grow overflow-hidden ${visualStyles.frameClassName} ${aspectClasses} ${
                        isFramingThis
                          ? isDraggingFrame
                            ? "cursor-grabbing touch-none select-none"
                            : "cursor-grab touch-none select-none"
                          : isEditable
                          ? "cursor-pointer"
                          : ""
                      }`}
                    >
                      {imagePreviewSrc ? (
                        <img
                          src={imagePreviewSrc}
                          alt={img.alt || ""}
                          draggable={false}
                          onLoad={(e) => {
                            const el = e.currentTarget;
                            if (el.naturalWidth > 0 && el.naturalHeight > 0) {
                              naturalDimsRef.current.set(img.id, {
                                width: el.naturalWidth,
                                height: el.naturalHeight,
                              });
                            }
                          }}
                          style={visualStyles.imgStyle}
                          className={`absolute inset-0 w-full h-full rounded-none border-0 ${visualStyles.imgClassName} ${
                            isFramingThis
                              ? ""
                              : "transition-transform duration-300 group-hover/item:scale-102"
                          } ${isUploading ? "opacity-60 blur-xs" : ""}`}
                        />
                      ) : (
                        <div className="absolute inset-0 w-full h-full flex items-center justify-center bg-[var(--surface-secondary)] text-[var(--foreground)]/70 text-xs">
                          Sin vista previa
                        </div>
                      )}

                      {/* Guías visuales y punto focal durante el modo Ajustar Encuadre */}
                      {isFramingThis && !isUploading && !isError && (
                        <div
                          className="pointer-events-none absolute inset-0 z-10"
                          aria-hidden="true"
                        >
                          {/* Cuadrícula sutil de tercios */}
                          <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 opacity-45">
                            <div className="border-r border-b border-white/70" />
                            <div className="border-r border-b border-white/70" />
                            <div className="border-b border-white/70" />
                            <div className="border-r border-b border-white/70" />
                            <div className="border-r border-b border-white/70" />
                            <div className="border-b border-white/70" />
                            <div className="border-r border-white/70" />
                            <div className="border-r border-white/70" />
                            <div />
                          </div>

                          {/* Indicador de punto focal en tiempo real */}
                          <div
                            className="absolute w-4 h-4 -ml-2 -mt-2 rounded-full border-2 border-white bg-[#0284c7]/80 shadow-md ring-2 ring-black/40"
                            style={{
                              left: `${draftPosX}%`,
                              top: `${draftPosY}%`,
                            }}
                          />

                          {/* Etiqueta guía compacta */}
                          <div className="absolute bottom-2 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/75 text-white text-[10px] font-medium whitespace-nowrap backdrop-blur-xs">
                            <Move className="w-3 h-3" />
                            <span>
                              Arrastra para encuadrar ({draftPosX}%, {draftPosY}%)
                            </span>
                          </div>
                        </div>
                      )}

                      {/* Estado de Carga (Spinner) */}
                      {isUploading && (
                        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/45 text-white text-xs gap-1.5 p-2 text-center">
                          <Loader2 className="w-6 h-6 animate-spin text-[#38bdf8]" />
                          <span className="font-medium">Subiendo imagen...</span>
                        </div>
                      )}

                      {/* Estado de Error con acciones directas de Reintento / Reemplazo / Quitar */}
                      {isError && (
                        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-destructive/85 text-destructive-foreground text-xs gap-1.5 p-2 text-center">
                          <AlertTriangle className="w-5 h-5" />
                          <span className="font-semibold text-[11px]">
                            Error al subir
                          </span>
                          <span className="text-[10px] opacity-90 line-clamp-2">
                            {img.error || "Fallo de conexión"}
                          </span>
                          {isEditable && (
                            <div className="flex items-center gap-1 mt-1">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleRetryImage(img);
                                }}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/20 hover:bg-white/30 text-white text-[10px] font-medium transition-colors cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Reintentar</span>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleRemoveImage(idx);
                                }}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-black/30 hover:bg-black/50 text-white text-[10px] font-medium transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Quitar</span>
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Controles Flotantes sobre la Imagen (visibles siempre al seleccionar esta imagen en táctil/tablet/desktop o al pasar el puntero) */}
                      {isEditable && !isUploading && !isError && !isFramingThis && (
                        <div
                          contentEditable={false}
                          data-testid={`gallery-item-controls-${idx}`}
                          onMouseDown={(e) => e.stopPropagation()}
                          onClick={(e) => e.stopPropagation()}
                          className={`absolute top-1.5 inset-x-1.5 z-10 flex flex-wrap items-center justify-between gap-1 transition-opacity bg-black/80 rounded-lg px-1.5 py-1 text-white text-xs backdrop-blur-xs ${
                            isSelectedItem
                              ? "opacity-100"
                              : "opacity-0 group-hover/item:opacity-100 group-focus-within/item:opacity-100"
                          }`}
                        >
                          {/* Índice y Botones de Reordenamiento */}
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              disabled={idx === 0}
                              aria-label="Mover imagen hacia atrás"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedImageId(img.id);
                                handleMoveImage(idx, "left");
                              }}
                              className="inline-flex items-center justify-center min-w-[30px] min-h-[30px] sm:min-w-[26px] sm:min-h-[26px] p-1 rounded hover:bg-white/20 disabled:opacity-30 disabled:hover:bg-transparent transition-colors cursor-pointer"
                              title="Mover imagen hacia atrás"
                            >
                              <ChevronLeft className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                            </button>
                            <span className="text-[11px] font-semibold tabular-nums px-1">
                              {idx + 1}
                            </span>
                            <button
                              type="button"
                              disabled={idx === images.length - 1}
                              aria-label="Mover imagen hacia adelante"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedImageId(img.id);
                                handleMoveImage(idx, "right");
                              }}
                              className="inline-flex items-center justify-center min-w-[30px] min-h-[30px] sm:min-w-[26px] sm:min-h-[26px] p-1 rounded hover:bg-white/20 disabled:opacity-30 disabled:hover:bg-transparent transition-colors cursor-pointer"
                              title="Mover imagen hacia adelante"
                            >
                              <ChevronRight className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                            </button>
                          </div>

                          {/* Botones de Encuadre, Reemplazo, Edición Alt/Caption, Eliminación y Cerrar selección */}
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              aria-label="Editar encuadre"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedImageId(img.id);
                                handleStartEditFraming(img);
                              }}
                              className={`inline-flex items-center justify-center min-w-[30px] min-h-[30px] sm:min-w-[26px] sm:min-h-[26px] p-1 rounded transition-colors cursor-pointer ${
                                hasCustomFraming
                                  ? "bg-[#0284c7] text-white hover:bg-[#0369a1]"
                                  : "hover:bg-white/20 text-white"
                              }`}
                              title={
                                hasCustomFraming
                                  ? `Editar encuadre (${visualStyles.presentation.fit === "contain" ? "Contener" : "Cubrir"} · ${visualStyles.presentation.positionX}% ${visualStyles.presentation.positionY}%)`
                                  : "Editar encuadre (Ajustar imagen)"
                              }
                            >
                              <Crop className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label="Reemplazar archivo de imagen"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedImageId(img.id);
                                handleTriggerReplaceImage(img.id);
                              }}
                              className="inline-flex items-center justify-center min-w-[30px] min-h-[30px] sm:min-w-[26px] sm:min-h-[26px] p-1 rounded hover:bg-white/20 transition-colors cursor-pointer"
                              title="Reemplazar archivo de imagen (conserva metadatos)"
                            >
                              <RefreshCw className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label="Editar texto alternativo y pie de foto"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedImageId(img.id);
                                handleStartEditMeta(img);
                              }}
                              className="inline-flex items-center justify-center min-w-[30px] min-h-[30px] sm:min-w-[26px] sm:min-h-[26px] p-1 rounded hover:bg-white/20 transition-colors cursor-pointer"
                              title="Editar texto alternativo y pie de foto"
                            >
                              <Edit2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label="Quitar esta imagen de la galería"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (selectedImageId === img.id) setSelectedImageId(null);
                                handleRemoveImage(idx);
                              }}
                              className="inline-flex items-center justify-center min-w-[30px] min-h-[30px] sm:min-w-[26px] sm:min-h-[26px] p-1 rounded hover:bg-red-600/80 text-white transition-colors cursor-pointer"
                              title="Quitar esta imagen de la galería"
                            >
                              <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                            </button>
                            {isSelectedItem && (
                              <button
                                type="button"
                                data-testid={`gallery-item-deselect-${idx}`}
                                aria-label="Cerrar selección de imagen"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedImageId(null);
                                }}
                                className="inline-flex items-center justify-center min-w-[30px] min-h-[30px] sm:min-w-[26px] sm:min-h-[26px] p-1 rounded hover:bg-white/20 text-white/90 transition-colors cursor-pointer"
                                title="Cerrar selección"
                              >
                                <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Pie de Foto / Caption */}
                    {img.caption && editingImageId !== img.id && !isFramingThis && (
                      <div className="p-2 text-center text-xs text-[var(--foreground)]/85 border-t border-[var(--border)] bg-[var(--surface-secondary)]">
                        <span className="line-clamp-2">{img.caption}</span>
                      </div>
                    )}

                    {/* Panel Inline Compacto de Edición de Encuadre / Presentación */}
                    {isFramingThis && (
                      <div
                        contentEditable={false}
                        data-gallery-framing-panel="true"
                        data-testid="editorial-gallery-framing-panel"
                        onMouseDown={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => e.stopPropagation()}
                        className="p-2.5 bg-[var(--surface)] border-t border-[var(--border)] text-xs flex flex-col gap-2.5"
                      >
                        {/* Presentación: Cubrir vs Contener */}
                        <div className="flex flex-col gap-1">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--foreground)]/75">
                            Presentación
                          </span>
                          <div
                            className="grid grid-cols-2 gap-1 bg-black/[0.06] [.dark_&]:bg-black/35 p-0.5 rounded-lg border border-[var(--border)]"
                            role="group"
                            aria-label="Modo de ajuste de imagen"
                          >
                            <button
                              type="button"
                              aria-pressed={draftFit === "cover"}
                              onClick={() => setDraftFit("cover")}
                              className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer border ${
                                draftFit === "cover"
                                  ? "bg-[var(--surface)] text-[#0d4eab] border-[#0284c7]/35 shadow-xs font-semibold [.dark_&]:bg-[#0284c7]/30 [.dark_&]:text-white [.dark_&]:border-[#38bdf8]/60"
                                  : "border-transparent text-[var(--foreground)]/80 hover:text-[var(--foreground)] hover:bg-[var(--surface)]/70"
                              }`}
                            >
                              Cubrir
                            </button>
                            <button
                              type="button"
                              aria-pressed={draftFit === "contain"}
                              onClick={() => setDraftFit("contain")}
                              className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer border ${
                                draftFit === "contain"
                                  ? "bg-[var(--surface)] text-[#0d4eab] border-[#0284c7]/35 shadow-xs font-semibold [.dark_&]:bg-[#0284c7]/30 [.dark_&]:text-white [.dark_&]:border-[#38bdf8]/60"
                                  : "border-transparent text-[var(--foreground)]/80 hover:text-[var(--foreground)] hover:bg-[var(--surface)]/70"
                              }`}
                            >
                              Contener
                            </button>
                          </div>
                        </div>

                        {/* Presets de Posición */}
                        <div className="flex flex-col gap-1">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--foreground)]/75">
                            Posición
                          </span>
                          <div
                            className="flex flex-wrap gap-1"
                            role="group"
                            aria-label="Posición preestablecida de imagen"
                          >
                            {GALLERY_FOCAL_PRESETS.map((preset) => {
                              const isActive = activePreset === preset.id;
                              return (
                                <button
                                  key={preset.id}
                                  type="button"
                                  aria-pressed={isActive}
                                  onClick={() => handleApplyFocalPreset(preset.id)}
                                  className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer border ${
                                    isActive
                                      ? "bg-[#0284c7]/15 text-[#0d4eab] border-[#0284c7]/50 font-semibold [.dark_&]:bg-[#0284c7]/30 [.dark_&]:text-white [.dark_&]:border-[#38bdf8]/60"
                                      : "bg-[var(--surface-secondary)] text-[var(--foreground)]/80 border-[var(--border)] hover:text-[var(--foreground)] hover:bg-[var(--surface)]"
                                  }`}
                                >
                                  {preset.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Ajuste preciso (Horizontal y Vertical 0-100%) */}
                        <div className="grid grid-cols-1 gap-1.5">
                          <label className="flex flex-col gap-0.5">
                            <div className="flex items-center justify-between text-[10px] font-semibold text-[var(--foreground)]/75">
                              <span>Horizontal</span>
                              <span className="tabular-nums font-bold text-[var(--foreground)]">
                                {draftPosX}%
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              step={1}
                              value={draftPosX}
                              aria-label="Posición horizontal"
                              onChange={(e) =>
                                setDraftPosX(clampFocalPercent(e.target.value, 50))
                              }
                              className="w-full h-1.5 accent-[#0284c7] cursor-pointer"
                            />
                          </label>

                          <label className="flex flex-col gap-0.5">
                            <div className="flex items-center justify-between text-[10px] font-semibold text-[var(--foreground)]/75">
                              <span>Vertical</span>
                              <span className="tabular-nums font-bold text-[var(--foreground)]">
                                {draftPosY}%
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              step={1}
                              value={draftPosY}
                              aria-label="Posición vertical"
                              onChange={(e) =>
                                setDraftPosY(clampFocalPercent(e.target.value, 50))
                              }
                              className="w-full h-1.5 accent-[#0284c7] cursor-pointer"
                            />
                          </label>
                        </div>

                        {/* Acciones: Restablecer / Cancelar / Confirmar */}
                        <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-[var(--border)]">
                          <button
                            type="button"
                            onClick={handleResetDraftFraming}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded border border-[var(--border)] text-[var(--foreground)]/80 hover:text-[var(--foreground)] hover:bg-[var(--surface-secondary)] transition-colors cursor-pointer"
                            title="Restablecer encuadre predeterminado (sin cambiar Alt ni pie de foto)"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Restablecer</span>
                          </button>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={handleCancelFraming}
                              className="px-2.5 py-1 text-[11px] rounded border border-[var(--border)] text-[var(--foreground)]/80 hover:bg-[var(--surface-secondary)] transition-colors cursor-pointer"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSaveFraming(img.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] rounded bg-[#0284c7] text-white hover:bg-[#0369a1] font-semibold transition-colors cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Confirmar</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Panel Inline de Edición de Metadatos (Alt & Caption) con aislamiento de teclado/ratón */}
                    {editingImageId === img.id && (
                      <div
                        contentEditable={false}
                        onMouseDown={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => e.stopPropagation()}
                        className="p-2.5 bg-[var(--surface)] border-t border-[var(--border)] text-xs flex flex-col gap-2"
                      >
                        <div>
                          <label className="text-[10px] font-bold uppercase tracking-wider text-[var(--foreground)]/75 block mb-0.5">
                            Texto alternativo (Alt)
                          </label>
                          <input
                            type="text"
                            value={editAlt}
                            onChange={(e) => setEditAlt(e.target.value)}
                            placeholder="Descripción para accesibilidad..."
                            className="w-full px-2 py-1.5 text-xs rounded border border-[var(--border)] bg-[var(--field-background)] text-[var(--field-foreground)] focus:outline-hidden focus:ring-2 focus:ring-[#0284c7]"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-bold uppercase tracking-wider text-[var(--foreground)]/75 block mb-0.5">
                            Pie de foto (Caption)
                          </label>
                          <input
                            type="text"
                            value={editCaption}
                            onChange={(e) => setEditCaption(e.target.value)}
                            placeholder="Pie de foto visible..."
                            className="w-full px-2 py-1.5 text-xs rounded border border-[var(--border)] bg-[var(--field-background)] text-[var(--field-foreground)] focus:outline-hidden focus:ring-2 focus:ring-[#0284c7]"
                          />
                        </div>
                        <div className="flex items-center justify-end gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => setEditingImageId(null)}
                            className="px-2.5 py-1 text-xs rounded border border-[var(--border)] text-[var(--foreground)]/80 hover:bg-[var(--surface-secondary)] transition-colors cursor-pointer"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveMeta(img.id)}
                            className="inline-flex items-center gap-1 px-3 py-1 text-xs rounded bg-[#0284c7] text-white hover:bg-[#0369a1] font-semibold transition-colors cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Guardar</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </NodeViewWrapper>
  );
};
