import React from "react";

export interface RichTextContentProps {
  /**
   * HTML serializado (string) o ReactNode (como el editor inline o RichTextRender de Puck).
   */
  content: string | React.ReactNode;
  /**
   * Clases CSS adicionales para el contenedor `.editorial-content`.
   */
  className?: string;
  /**
   * Estilos inline opcionales para el contenedor `.editorial-content`.
   */
  style?: React.CSSProperties;
}

/**
 * Componente compartido para renderizar contenido de texto enriquecido
 * conservando íntegramente el contrato `.editorial-content` de la Fase 1.
 */
export function RichTextContent({
  content,
  className = "",
  style,
}: RichTextContentProps) {
  const combinedClassName = `editorial-content max-w-none ${className}`.trim();

  return (
    <div className={combinedClassName} style={style}>
      {typeof content === "string" ? (
        <div dangerouslySetInnerHTML={{ __html: content }} />
      ) : (
        content
      )}
    </div>
  );
}

