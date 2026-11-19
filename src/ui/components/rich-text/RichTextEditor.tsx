"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import type { EditorProps } from "@tiptap/pm/view";
import {
  resolveRichTextProfile,
  type RichTextProfileConfig,
  type RichTextProfileName,
} from "./config/profiles";
import { computeRichTextToolbarState } from "./config/selector";
import { createRichTextExtensions } from "./extensions";
import { RichTextToolbar } from "./RichTextToolbar";
import { RichTextBubbleToolbar } from "./RichTextBubbleToolbar";

export interface RichTextEditorProps {
  /**
   * Contenido HTML controlado.
   */
  value?: string;
  /**
   * Contenido HTML inicial no controlado.
   */
  defaultValue?: string;
  /**
   * Callback disparado cuando el usuario modifica el contenido del editor.
   */
  onChange?: (html: string) => void;
  /**
   * Perfil de capacidades del editor (`news`, `compact`, `basic`, `document` o configuración personalizada).
   * @default "news"
   */
  profile?: RichTextProfileName | RichTextProfileConfig;
  /**
   * Deshabilita la edición y los controles de formato.
   * @default false
   */
  readOnly?: boolean;
  /**
   * Texto guía accesible para el área editable.
   */
  placeholder?: string;
  /**
   * Identificador opcional para el contenedor o integración con formularios.
   */
  id?: string;
  /**
   * Nombre del campo para formularios.
   */
  name?: string;
  /**
   * Clases adicionales para el contenedor raíz del editor.
   */
  className?: string;
  /**
   * Clases adicionales para el área de contenido `.editorial-content`.
   */
  editorClassName?: string;
  /**
   * Altura mínima del área editable.
   * @default "160px"
   */
  minHeight?: string | number;
  /**
   * Props adicionales de ProseMirror (`editorProps`) para extensibilidad futura (ej. Fase 3B).
   */
  editorProps?: EditorProps;
  /**
   * Controla si TipTap renderiza inmediatamente en el primer ciclo (útil en tests).
   * En SSR de Next.js se mantiene `false` por defecto para evitar desajustes de hidratación.
   * @default false
   */
  immediatelyRender?: boolean;
  /**
   * Habilita la barra de formato contextual flotante (Bubble Toolbar) sobre selecciones de texto.
   * @default false
   */
  bubbleMenu?: boolean;
}

/**
 * Editor de texto enriquecido centralizado e independiente de Puck.
 * Reutilizable en cualquier formulario o módulo de Gestión360.
 */
export function RichTextEditor({
  value,
  defaultValue = "",
  onChange,
  profile: profileInput = "news",
  readOnly = false,
  placeholder,
  id,
  name,
  className = "",
  editorClassName = "",
  minHeight = "160px",
  editorProps,
  immediatelyRender = false,
  bubbleMenu = false,
}: RichTextEditorProps) {
  const resolvedProfile = useMemo(
    () => resolveRichTextProfile(profileInput),
    [profileInput],
  );

  const extensions = useMemo(
    () => createRichTextExtensions(resolvedProfile, { forPuck: false }),
    [resolvedProfile],
  );

  const initialContent = value !== undefined ? value : defaultValue;
  const onChangeRef = useRef(onChange);
  const lastSyncedHtmlRef = useRef<string>(initialContent);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const editor = useEditor(
    {
      extensions,
      content: initialContent,
      editable: !readOnly,
      immediatelyRender,
      editorProps: {
        ...editorProps,
        attributes: {
          role: "textbox",
          "aria-multiline": "true",
          ...(placeholder ? { "aria-placeholder": placeholder, "data-placeholder": placeholder } : {}),
          ...(id ? { id } : {}),
          class: "focus:outline-none min-h-[inherit]",
          ...(typeof editorProps?.attributes === "object"
            ? editorProps.attributes
            : {}),
        },
      },
      onUpdate: ({ editor: currentEditor }) => {
        const html = currentEditor.getHTML();
        if (html === lastSyncedHtmlRef.current) {
          return;
        }
        lastSyncedHtmlRef.current = html;
        onChangeRef.current?.(html);
      },
    },
    [extensions],
  );

  // Sincronización controlada sin bucles de actualización ni pérdida de cursor
  useEffect(() => {
    if (!editor || value === undefined) return;
    if (value === lastSyncedHtmlRef.current) return;

    const currentHtml = editor.getHTML();
    if (value === currentHtml) {
      lastSyncedHtmlRef.current = value;
      return;
    }

    lastSyncedHtmlRef.current = value;
    const { from, to } = editor.state.selection;
    editor.commands.setContent(value, { emitUpdate: false });

    const docSize = editor.state.doc.content.size;
    if (from <= docSize && to <= docSize) {
      editor.commands.setTextSelection({ from, to });
    }
  }, [editor, value]);

  // Sincronización del estado readOnly / editable
  useEffect(() => {
    if (!editor) return;
    const shouldBeEditable = !readOnly;
    if (editor.isEditable !== shouldBeEditable) {
      editor.setEditable(shouldBeEditable, false);
    }
  }, [editor, readOnly]);

  const editorState = useEditorState({
    editor,
    selector: ({ editor: currentEditor }) =>
      computeRichTextToolbarState(currentEditor, readOnly),
  });

  return (
    <div
      data-testid="rich-text-editor"
      data-profile={resolvedProfile.name}
      data-readonly={readOnly ? "true" : "false"}
      className={`flex flex-col rounded-lg border border-[var(--border)] bg-background shadow-2xs transition-colors focus-within:border-primary ${
        readOnly ? "opacity-80" : ""
      } ${className}`.trim()}
    >
      <RichTextToolbar
        editor={editor}
        editorState={editorState}
        profile={resolvedProfile}
        readOnly={readOnly}
        inline={false}
      />

      {bubbleMenu && (
        <RichTextBubbleToolbar
          editor={editor}
          editorState={editorState}
          profile={resolvedProfile}
          readOnly={readOnly}
        />
      )}

      <div
        onClick={() => {
          if (editor && !readOnly && !editor.isFocused) {
            editor.commands.focus();
          }
        }}
        style={{ minHeight }}
        className={`editorial-content max-w-none cursor-text px-3 py-2.5 ${editorClassName}`.trim()}
      >
        <EditorContent editor={editor} />
      </div>

      {name ? (
        <input
          type="hidden"
          name={name}
          value={value !== undefined ? value : (editor?.getHTML() ?? defaultValue)}
          readOnly
        />
      ) : null}
    </div>
  );
}

