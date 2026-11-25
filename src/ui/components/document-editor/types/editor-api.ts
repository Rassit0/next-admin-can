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
}

export interface DocumentToolbarConfig {
  sticky?: boolean;
  showRibbon?: boolean;
}

export interface DocumentKeyboardOptions {
  /**
   * Comportamiento de la tecla Tab en párrafos:
   * - "navigate-form": Permite que Tab mueva el foco al siguiente campo del formulario (Por defecto, accesible).
   * - "indent-paragraphs": Captura Tab para sangrar el párrafo.
   */
  tabKeyBehavior?: "navigate-form" | "indent-paragraphs";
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
   * Referencia imperativa tipada.
   */
  editorRef?: React.Ref<DocumentEditorRef>;
}

export interface DocumentEditorRef {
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
}
