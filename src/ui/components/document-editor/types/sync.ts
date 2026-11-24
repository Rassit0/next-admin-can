import type { DocumentJSON } from "./document-schema";

/**
 * Contrato de sincronización, concurrencia y versionado del DocumentEditor.
 *
 * Separa de forma estricta:
 * - `localRevision`: Contador monotónico local del editor (+1 por transacción con docChanged).
 * - `acknowledgedLocalRevision`: Última revisión local confirmada por el servidor/consumidor.
 * - `serverVersion`: Versión del documento conocida/confirmada por el servidor.
 * - `contentHash`: Hash determinista para supresión rápida de ecos de React.
 */

export interface DocumentChangeEvent {
  /** Identificador de la entidad activa (evita mezclar contextos) */
  entityId?: string;
  /** Identificador único de la sesión documental activa */
  sessionId: string;
  /**
   * Contador monotónico estrictamente creciente de modificaciones locales.
   * Inicia en 0 y se incrementa en +1 por cada transacción que muta el contenido.
   * NO se incrementa por selecciones, movimientos de cursor ni ecos de props.
   */
  localRevision: number;
  /** HTML semántico serializado */
  html: string;
  /** AST canónico versionado */
  json: DocumentJSON;
  /** Hash digest del contenido para supresión rápida de ecos */
  contentHash: string;
  /** Indica si el documento está completamente vacío */
  isBlank: boolean;
  characterCount: number;
  wordCount: number;
}

export interface DocumentSaveContext {
  entityId: string;
  /** Identificador único de la sesión documental activa en el editor */
  sessionId: string;
  /** Identificador único correlativo de la solicitud de red (UUID o monotonic) */
  saveRequestId: string;
  /** La revisión local exacta del editor que se está enviando al servidor */
  localRevision: number;
  /** La versión del servidor sobre la cual se basó esta edición (optimistic locking) */
  baseServerVersion: number;
  /** Payload documental a persistir */
  content: DocumentJSON;
}

export interface DocumentSaveAcknowledgement {
  /** Identificador de la entidad a la que pertenece el guardado */
  entityId: string;
  /** Identificador correlativo de la solicitud de guardado */
  saveRequestId?: string;
  /** Identificador de la sesión documental en la que se generó la solicitud */
  sessionId?: string;
  /** Revisión local confirmada por el servidor */
  acknowledgedLocalRevision: number;
  /** Nueva versión confirmada asignada por el backend */
  serverVersion?: number;
}

export interface DocumentConflictEvent {
  entityId: string;
  /** Identificador de la sesión documental en la que ocurrió el conflicto */
  sessionId?: string;
  serverVersion: number;
  localRevision: number;
  acknowledgedLocalRevision: number;
  uncommittedLocalChanges: boolean;
  serverContent: string | DocumentJSON;
  localContent: DocumentJSON;
  reason: "outdated_server_version" | "concurrent_modification" | "same_version_content_mismatch";
}
