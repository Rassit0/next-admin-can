"use client";

import React, { useState, useRef, useEffect } from "react";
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
} from "lucide-react";
import type { DocumentFeatures } from "./types/editor-api";
import {
  DOCUMENT_COLOR_PALETTE,
  DOCUMENT_HIGHLIGHT_PALETTE,
} from "./extensions/marks";

export interface DocumentTopRibbonProps {
  editor: Editor | null;
  features: DocumentFeatures;
  readOnly?: boolean;
  className?: string;
}

export function DocumentTopRibbon({
  editor,
  features,
  readOnly = false,
  className = "",
}: DocumentTopRibbonProps) {
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [showHighlightPicker, setShowHighlightPicker] = useState(false);

  const colorPickerRef = useRef<HTMLDivElement>(null);
  const highlightPickerRef = useRef<HTMLDivElement>(null);

  // Cerrar pickers al hacer clic fuera
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        colorPickerRef.current &&
        !colorPickerRef.current.contains(event.target as Node)
      ) {
        setShowColorPicker(false);
      }
      if (
        highlightPickerRef.current &&
        !highlightPickerRef.current.contains(event.target as Node)
      ) {
        setShowHighlightPicker(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  if (!editor) {
    return (
      <div
        className={`flex items-center gap-1 p-2 border-b border-border bg-muted/40 animate-pulse h-11 ${className}`}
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

  const handleBlockChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    if (val === "paragraph") {
      editor.chain().focus().setParagraph().run();
    } else if (val.startsWith("h")) {
      const level = parseInt(val.replace("h", ""), 10) as 1 | 2 | 3 | 4 | 5 | 6;
      editor.chain().focus().toggleHeading({ level }).run();
    }
  };

  const allowedHeadingLevels =
    features.headings === false
      ? []
      : Array.isArray(features.headings)
        ? features.headings
        : [1, 2, 3, 4, 5, 6];

  const buttonBase =
    "p-1.5 rounded-md text-foreground hover:bg-muted transition-colors disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-ring";
  const buttonActive = "bg-primary/15 text-primary font-semibold hover:bg-primary/20";

  return (
    <div
      className={`flex flex-wrap items-center gap-1 px-3 py-1.5 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80 sticky top-0 z-10 text-sm select-none ${className}`}
      role="toolbar"
      aria-label="Herramientas del documento"
    >
      {/* 1. Selector de Formato de Bloque (Párrafo / Encabezados) */}
      <div className="flex items-center mr-1">
        <select
          value={currentBlock}
          onChange={handleBlockChange}
          disabled={readOnly}
          aria-label="Tipo de bloque de texto"
          className="h-8 px-2 py-1 text-xs font-medium rounded-md border border-input bg-background hover:bg-muted/50 focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-50"
        >
          <option value="paragraph">Párrafo</option>
          {allowedHeadingLevels.includes(1) && <option value="h1">Título 1 (H1)</option>}
          {allowedHeadingLevels.includes(2) && <option value="h2">Título 2 (H2)</option>}
          {allowedHeadingLevels.includes(3) && <option value="h3">Título 3 (H3)</option>}
          {allowedHeadingLevels.includes(4) && <option value="h4">Título 4 (H4)</option>}
          {allowedHeadingLevels.includes(5) && <option value="h5">Título 5 (H5)</option>}
          {allowedHeadingLevels.includes(6) && <option value="h6">Título 6 (H6)</option>}
        </select>
      </div>

      <div className="h-5 w-[1px] bg-border mx-1" aria-hidden="true" />

      {/* 2. Grupo Estilos Básicos (Bold, Italic, Underline, Strike) */}
      <div className="flex items-center gap-0.5">
        {features.bold && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().toggleBold().run()}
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
            onClick={() => editor.chain().focus().toggleItalic().run()}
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
            onClick={() => editor.chain().focus().toggleUnderline().run()}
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
            onClick={() => editor.chain().focus().toggleStrike().run()}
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
        <div className="h-5 w-[1px] bg-border mx-1" aria-hidden="true" />
      )}

      {/* 3. Grupo Colores (Color de Texto y Resaltado) */}
      <div className="flex items-center gap-0.5">
        {features.textColor && (
          <div className="relative" ref={colorPickerRef}>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setShowColorPicker(!showColorPicker);
                setShowHighlightPicker(false);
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
                className="absolute top-full left-0 mt-1 p-2 bg-popover text-popover-foreground rounded-lg shadow-lg border border-border z-50 grid grid-cols-4 gap-1.5 w-44"
                role="dialog"
                aria-label="Paleta de colores de texto"
              >
                {DOCUMENT_COLOR_PALETTE.map((swatch) => (
                  <button
                    key={swatch.value}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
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
                setShowHighlightPicker(!showHighlightPicker);
                setShowColorPicker(false);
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
                className="absolute top-full left-0 mt-1 p-2 bg-popover text-popover-foreground rounded-lg shadow-lg border border-border z-50 grid grid-cols-3 gap-1.5 w-36"
                role="dialog"
                aria-label="Paleta de resaltado"
              >
                {DOCUMENT_HIGHLIGHT_PALETTE.map((swatch) => (
                  <button
                    key={swatch.value}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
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
        <div className="h-5 w-[1px] bg-border mx-1" aria-hidden="true" />
      )}

      {/* 4. Grupo Alineación */}
      {features.textAlign !== false && (
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().setTextAlign("left").run()}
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
            onClick={() => editor.chain().focus().setTextAlign("center").run()}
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
            onClick={() => editor.chain().focus().setTextAlign("right").run()}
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
            onClick={() => editor.chain().focus().setTextAlign("justify").run()}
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

      {(features.bulletList || features.orderedList) && (
        <div className="h-5 w-[1px] bg-border mx-1" aria-hidden="true" />
      )}

      {/* 5. Grupo Listas */}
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

      {features.history && (
        <div className="h-5 w-[1px] bg-border mx-1" aria-hidden="true" />
      )}

      {/* 6. Grupo Historial (Deshacer / Rehacer) */}
      {features.history && (
        <div className="flex items-center gap-0.5 ml-auto">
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
    </div>
  );
}
