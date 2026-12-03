import type { DocumentJSON, TextAlignment } from "./document-schema";
import type { DocumentChangeEvent, DocumentConflictEvent } from "./sync";

export type DocumentProfileName = "basic" | "compact" | "document" | "news";

export interface DocumentFeatures {
  headings: (1 | 2 | 3 | 4 | 5 | 6)[] | boolean;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  bulletList: boolean;
  orderedList: boolean;
  textAlign: TextAlignment[] | boolean;
  textColor: boolean;
  textHighlight: boolean;
  clearFormat: boolean;
  history: boolean;
  /**
   * Fase 2: Control de interlineado (párrafos y encabezados).
   * Puede ser un array de opciones (ej. ["1", "1.15", "1.5", "2"]) o un booleano.
   */
  lineHeight: boolean | string[];
  /**
   * Fase 2: Control de espaciado anterior y posterior de párrafos.
   */
  paragraphSpacing: boolean;
  /**
   * Fase 2: Sangría izquierda y derecha de bloques.
   */
  indent: boolean;
  /**
   * Fase 2: Sangría de primera línea independiente para párrafos.
   */
  firstLineIndent: boolean;
  /**
   * Fase 3A: Soporte para inserción y renderizado de imágenes documentales.
   */
  images?: boolean;
  /**
   * Fase B: Soporte para inserción y edición de enlaces hipertexto.
   */
  link?: boolean;
  /**
   * Fase B: Soporte para citas en bloque (blockquote).
   */
  blockquote?: boolean;
  /**
   * Fase B: Soporte para separadores horizontales (horizontalRule).
   */
  horizontalRule?: boolean;
  /**
   * Fase B: Habilitación de la barra flotante contextual (Bubble Toolbar).
   */
  bubbleMenu?: boolean;
  /**
   * Fase 4.2: Soporte para composiciones de 2 y 3 columnas editoriales.
   */
  columns?: boolean;
  /**
   * Fase 4.3: Soporte para galerías editoriales de imágenes múltiples.
   */
  gallery?: boolean;
  /**
   * Fase 5.5: Soporte para bloques editoriales de video (YouTube).
   */
  video?: boolean;
}

export interface DocumentToolbarConfig {
  sticky?: boolean;
  showRibbon?: boolean;
  showStatusBar?: boolean;
}

export interface DocumentKeyboardOptions {
  /**
   * Comportamiento de la tecla Tab en párrafos:
   * - "navigate-form": Permite que Tab mueva el foco al siguiente campo del formulario (Por defecto, accesible).
   * - "indent-paragraphs": Captura Tab para sangrar el párrafo.
   */
  tabKeyBehavior?: "navigate-form" | "indent-paragraphs";
}

/**
 * Fase 3B.1: Contexto de ejecución inyectado por el editor a cada operación de carga de imagen.
 */
export interface DocumentImageUploadContext {
  /** Identificador único asignado por el editor a esta operación específica de carga */
  uploadId: string;
  /** Identificador unívoco de la sesión documental activa */
  sessionId: string;
  /** Identificador de la entidad activa en edición (si existe) */
  entityId?: string;
  /** Señal de cancelación estándar (AbortController.signal) */
  signal: AbortSignal;
  /** Notificador granular de progreso para actualizar la barra visual */
  onProgress?: (percent: number) => void;
}

/**
 * Fase 3B.1: Resultado devuelto por el adaptador de almacenamiento del consumidor.
 */
export interface DocumentImageUploadResult {
  /** URL canónica persistente devuelta por el servidor (HTTP/HTTPS o ruta interna autorizada) */
  src: string;
  /** Identificador único del asset en el backend (opcional) */
  assetId?: string | null;
  /** Ancho intrínseco detectado (opcional) */
  width?: number | null;
  /** Alto intrínseco detectado (opcional) */
  height?: number | null;
  /** Texto alternativo opcional */
  alt?: string | null;
  /** Pie de foto opcional */
  caption?: string | null;
}

/**
 * Fase 3B.1: Contrato genérico desacoplado para subida de imágenes documentales.
 * El consumidor adapta su servicio real (ej. uploadNewsAsset, S3, MinIO) sin que el editor conozca la infraestructura.
 */
export type DocumentImageUploadHandler = (
  file: File,
  context: DocumentImageUploadContext,
) => Promise<DocumentImageUploadResult>;

export interface DocumentImageUploadOptions {
  /** Tamaño máximo permitido en bytes (por defecto: 10 MB) */
  maxSizeBytes?: number;
  /** Lista de tipos MIME permitidos (por defecto: image/jpeg, image/png, image/webp) */
  allowedMimeTypes?: readonly string[];
}

export type DocumentImageUploadState =
  | "uploading"
  | "persisted"
  | "error"
  | "cancelled";

/**
 * Fase 3B.1: Registro interno de operación de carga administrado por el editor.
 */
export interface DocumentImageUploadRecord {
  uploadId: string;
  sessionId: string;
  entityId?: string;
  file: File;
  state: DocumentImageUploadState;
  progress: number;
  error: Error | null;
  abortController: AbortController;
  result: DocumentImageUploadResult | null;
  displaySrc?: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface DocumentSyncOptions {
  /**
   * Identificador único de la entidad (ej. news.id o category.id).
   * Al cambiar, fuerza un reinicio completo del editor iniciando una nueva sesión.
   */
  entityId?: string;
  /**
   * Número de versión del documento en la base de datos (concurrencia optimista).
   */
  serverVersion?: number;
  /**
   * Notificación cuando el servidor envía un valor distinto mientras el usuario edita.
   */
  onConflictDetected?: (conflict: DocumentConflictEvent) => void;
  /**
   * Confirmación estructurada de guardado que correlaciona entidad, solicitud y sesión.
   */
  acknowledgement?: import("./sync").DocumentSaveAcknowledgement | null;
}

export interface DocumentEditorProps {
  /**
   * Valor en modo controlado. Admite cadena HTML o estructura DocumentJSON.
   * Si es undefined, el editor opera en modo no controlado.
   */
  value?: string | DocumentJSON;
  /**
   * Valor inicial para el modo no controlado.
   */
  defaultValue?: string | DocumentJSON;
  /**
   * Disparado exclusivamente tras transacciones que modifican el contenido del documento.
   * NO se dispara por simples movimientos de cursor o cambios de selección.
   */
  onChange?: (event: DocumentChangeEvent) => void;
  /**
   * Perfil preconfigurado de capacidades.
   * @default "document"
   */
  profile?: DocumentProfileName;
  /**
   * Habilita o deshabilita la edición.
   * @default true
   */
  editable?: boolean;
  /**
   * Placeholder mostrado cuando el primer párrafo está vacío.
   */
  placeholder?: string;
  /**
   * Activación granular de extensiones que sobrescribe el perfil base.
   */
  features?: Partial<DocumentFeatures>;
  /**
   * Configuración de la interfaz visual de barras.
   */
  toolbar?: DocumentToolbarConfig;
  /**
   * Opciones de teclado y accesibilidad.
   */
  keyboard?: DocumentKeyboardOptions;
  /**
   * Opciones de sincronización y concurrencia.
   */
  sync?: DocumentSyncOptions;
  /**
   * Identificador de entidad directo (shorthand para sync.entityId).
   */
  entityId?: string;
  /**
   * Versión del servidor directa (shorthand para sync.serverVersion).
   */
  serverVersion?: number;
  /**
   * Confirmación declarativa estructurada de guardado (shorthand para sync.acknowledgement).
   * Correlaciona entidad, solicitud y revisión local para evitar contaminar sesiones.
   */
  acknowledgement?: import("./sync").DocumentSaveAcknowledgement | null;
  /**
   * La revisión local más alta confirmada por el servidor/consumidor (compatibilidad escalar).
   */
  acknowledgedLocalRevision?: number;
  /**
   * Shorthand para sync.onConflictDetected.
   */
  onConflictDetected?: (conflict: DocumentConflictEvent) => void;
  /**
   * Identificador para integración con etiquetas <label>.
   */
  id?: string;
  /**
   * Nombre del campo para compatibilidad con FormData.
   */
  name?: string;
  /**
   * Altura mínima del lienzo de redacción.
   * @default "240px"
   */
  minHeight?: string | number;
  /**
   * Clases adicionales para el contenedor exterior.
   */
  className?: string;
  /**
   * Clases adicionales para la hoja de edición.
   */
  editorClassName?: string;
  /**
   * Fase 3B.1: Adaptador inyectado por el consumidor para subida de imágenes a storage.
   */
  onImageUpload?: DocumentImageUploadHandler;
  /**
   * Fase 3B.1: Notificación opcional ante fallos durante la carga de imágenes.
   */
  onImageUploadError?: (error: Error, file: File, uploadId: string) => void;
  /**
   * Fase 3B.1: Opciones de validación de archivos de imagen (tamaño máximo, formatos).
   */
  imageUploadOptions?: DocumentImageUploadOptions;
  /**
   * Referencia imperativa tipada.
   */
  editorRef?: React.Ref<DocumentEditorRef>;
  /**
   * Fase B: Habilita o deshabilita la barra flotante contextual (Bubble Toolbar).
   * Si no se especifica, se rige por la configuración del perfil activo.
   */
  bubbleMenu?: boolean;
}

export interface DocumentEditorRef {
  /** Retorna la instancia subyacente de TipTap Editor para comandos avanzados o pruebas */
  getEditorInstance: () => import("@tiptap/react").Editor | null;
  /** Coloca el foco de escritura al final del documento */
  focus: () => void;
  /** Obtiene el HTML actual serializado */
  getHTML: () => string;
  /** Obtiene el AST DocumentJSON actual versionado */
  getJSON: () => DocumentJSON;
  /**
   * Consulta inmediata del estado vacío del documento (consistente con isBlank del onChange).
   * Retorna true si el documento carece de texto y solo contiene un bloque inicial vacío.
   */
  isEmpty: () => boolean;
  /**
   * Restablece el editor a su estado inicial o a un nuevo contenido provisto,
   * reiniciando revisiones, limpiando el historial de cambios (undo/redo),
   * y opcionalmente actualizando la versión base conocida del servidor.
   *
   * @param newContent Nuevo contenido en HTML o DocumentJSON. Si se omite, usa defaultValue o vacío.
   * @param newServerVersion Versión base del servidor a establecer. Si se omite, mantiene la actual.
   */
  reset: (newContent?: string | DocumentJSON, newServerVersion?: number) => void;
  /**
   * Confirma imperativamente un guardado exitoso asociando la solicitud.
   * Valida que la entidad coincida con la activa y que la revisión sea monotónica.
   * Retorna true si la confirmación fue aceptada, false si fue descartada (por desincronización o entidad distinta).
   */
  acknowledgeSave: (ack: import("./sync").DocumentSaveAcknowledgement) => boolean;
  /** Comprueba si el contenido actual difiere del contenido guardado */
  isDirty: () => boolean;
  /** Consulta el estado editable */
  isEditable: () => boolean;
  /** Alterna el modo editable en caliente */
  setEditable: (editable: boolean) => void;
  /** Retorna el número de revisión local actual */
  getLocalRevision: () => number;
  /** Retorna la revisión confirmada más alta conocida */
  getAcknowledgedRevision: () => number;
  /** Retorna el identificador unívoco de la sesión documental activa */
  getSessionId: () => string;
  /**
   * Fase 3B.1: Comprueba si existen operaciones de carga de imágenes en curso.
   */
  hasPendingUploads: () => boolean;
  /**
   * Fase 3B.1: Retorna la cantidad de operaciones de carga de imágenes actualmente activas.
   */
  getPendingUploadsCount: () => number;
  /**
   * Fase 3B.1: Comprueba si existen cargas que concluyeron con error y no han sido resueltas.
   */
  hasUploadErrors: () => boolean;
  /**
   * Fase 3B.1: Guarda de guardado. Retorna true únicamente cuando no existen cargas pendientes
   * ni errores de carga activos en el documento.
   */
  isDocumentReadyForSave: () => boolean;
  /**
   * Fase 3B.1: Inicia una operación de carga de imagen administrada por el editor.
   * Inserta un nodo documental transitorio, coordina con el adaptador y resuelve a URL persistente.
   */
  uploadImage: (file: File) => Promise<DocumentImageUploadResult | null>;
  /**
   * Fase 3B.1.1: Reintenta la carga de una imagen previamente fallida o cancelada utilizando
   * el archivo original conservado en memoria, actualizando el nodo in-situ si permanece en el documento.
   */
  retryImageUpload: (uploadId: string) => Promise<DocumentImageUploadResult | null>;
  /**
   * Fase 3B.1: Cancela cooperativamente una operación de carga mediante su uploadId.
   */
  cancelImageUpload: (uploadId: string) => boolean;
  /**
   * Fase 3B.1: Cancela todas las operaciones de carga activas de la sesión actual.
   */
  cancelAllImageUploads: () => void;
  /**
   * Fase 3B.1: Retorna la lista de registros de carga gestionados en la sesión.
   */
  getUploadRecords: () => DocumentImageUploadRecord[];
}
