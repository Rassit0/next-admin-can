export interface LightboxImageItem {
  /** Identificador estable opcional de la imagen */
  id?: string;
  /** URL de la imagen (HTTP/HTTPS, ruta relativa o vista previa local) */
  src: string;
  /** Texto alternativo para accesibilidad */
  alt?: string;
  /** Pie de foto o descripción opcional */
  caption?: string;
  /** Desactiva optimización de next/image solo para esta imagen (ej. URL con autenticación privada) */
  unoptimized?: boolean;
}

export interface ImageLightboxProps {
  /** Controla si el visualizador está visible */
  isOpen: boolean;
  /** Callback invocado cuando el usuario solicita cerrar el visualizador */
  onClose: () => void;
  /**
   * Imagen individual para usos simples sin necesidad de crear una colección.
   * Si se proporciona `images` con elementos válidos, `images` tiene prioridad.
   */
  image?: LightboxImageItem | null;
  /** Colección ordenada de imágenes para navegación secuencial */
  images?: readonly LightboxImageItem[];
  /** Índice inicial al abrir una colección (por defecto `0`) */
  initialIndex?: number;
  /** Identificador inicial al abrir una colección (tiene prioridad sobre `initialIndex` si existe) */
  initialImageId?: string;
  /** Índice controlado externamente (opcional) */
  activeIndex?: number;
  /** Callback notificado al cambiar la imagen activa dentro de la colección */
  onIndexChange?: (index: number, item: LightboxImageItem) => void;
  /** Habilita navegación circular del final al inicio y viceversa (por defecto `true`) */
  loop?: boolean;
  /** Permite cerrar haciendo clic sobre el fondo oscuro exterior (por defecto `true`) */
  closeOnBackdropClick?: boolean;
  /** Permite cerrar presionando la tecla Escape (por defecto `true`) */
  closeOnEscape?: boolean;
  /** Desactiva la optimización de next/image para todas las imágenes de esta instancia (solo cuando sea estrictamente necesario) */
  unoptimized?: boolean;
  /** Atributo `sizes` responsivo para `next/image` (por defecto `"(max-width: 640px) 86vw, (max-width: 1280px) 82vw, 1024px"`) */
  sizes?: string;
  /** Etiqueta accesible del diálogo (por defecto `"Visualizador de imágenes"`) */
  ariaLabel?: string;
  /** Etiqueta accesible del botón cerrar (por defecto `"Cerrar visualizador"`) */
  closeAriaLabel?: string;
  /** Clases CSS adicionales para el contenedor raíz del diálogo */
  className?: string;
}

export interface UseImageLightboxReturn {
  /** Indica si el visualizador está abierto */
  isOpen: boolean;
  /** Colección activa actual (1 elemento para imagen individual, N para galería) */
  images: LightboxImageItem[];
  /** Índice inicial activo */
  initialIndex: number;
  /** Abre una imagen individual */
  openImage: (image: LightboxImageItem) => void;
  /** Abre una colección en el índice o identificador indicado */
  openGallery: (
    images: readonly LightboxImageItem[],
    startAt?: number | string,
  ) => void;
  /** Cierra el visualizador */
  close: () => void;
  /** Props listos para pasar directamente a `<ImageLightbox />` */
  lightboxProps: Pick<
    ImageLightboxProps,
    "isOpen" | "onClose" | "images" | "initialIndex"
  >;
}
