"use client";

import React from "react";
import {
  createUsePuck,
  type CustomField,
  type RichtextField,
} from "@puckeditor/core";
import type { Editor } from "@tiptap/core";
import {
  PUCK_DISABLED_BUILTIN_OPTIONS,
  RichTextBubbleToolbar,
  RichTextEditor,
  RichTextToolbar,
  computeRichTextToolbarState,
  createRichTextExtensions,
  resolveRichTextProfile,
  selectRichTextState,
  type RichTextHistoryOverride,
  type RichTextProfileConfig,
  type RichTextProfileName,
  type RichTextToolbarState,
} from "@/ui/components/rich-text";

const usePuckSelector = createUsePuck();

export interface PuckRichTextToolbarBridgeProps {
  editor: Editor | null;
  editorState: Record<string, unknown> | null;
  readOnly: boolean;
  inline: boolean;
  profile: RichTextProfileConfig;
  /**
   * Permite inyectar un override explícito de historial (útil en tests unitarios sin contexto Puck).
   */
  historyOverride?: RichTextHistoryOverride;
}

function PuckConnectedToolbar({
  editor,
  editorState,
  readOnly,
  inline,
  profile,
}: Omit<PuckRichTextToolbarBridgeProps, "historyOverride">) {
  const history = usePuckSelector((state) => state.history);

  const puckHistoryOverride: RichTextHistoryOverride = {
    canUndo: Boolean(history?.hasPast),
    canRedo: Boolean(history?.hasFuture),
    onUndo: () => {
      history?.back?.();
    },
    onRedo: () => {
      history?.forward?.();
    },
  };

  const normalizedState =
    (editorState as unknown as RichTextToolbarState | null) ??
    computeRichTextToolbarState(editor, readOnly);

  return (
    <RichTextToolbar
      editor={editor}
      editorState={normalizedState}
      profile={profile}
      readOnly={readOnly}
      inline={inline}
      historyOverride={puckHistoryOverride}
    />
  );
}

/**
 * Puente que conecta la barra centralizada `<RichTextToolbar />` con el editor
 * sincronizado de Puck (canvas inline + panel lateral) y su historial global.
 */
export function PuckRichTextToolbarBridge({
  editor,
  editorState,
  readOnly,
  inline,
  profile,
  historyOverride,
}: PuckRichTextToolbarBridgeProps) {
  if (historyOverride) {
    const normalizedState =
      (editorState as unknown as RichTextToolbarState | null) ??
      computeRichTextToolbarState(editor, readOnly);

    return (
      <RichTextToolbar
        editor={editor}
        editorState={normalizedState}
        profile={profile}
        readOnly={readOnly}
        inline={inline}
        historyOverride={historyOverride}
      />
    );
  }

  return (
    <PuckConnectedToolbar
      editor={editor}
      editorState={editorState}
      readOnly={readOnly}
      inline={inline}
      profile={profile}
    />
  );
}

export interface CreatePuckRichTextFieldOptions {
  label?: string;
  contentEditable?: boolean;
  visible?: boolean;
  initialHeight?: React.CSSProperties["height"];
}

/**
 * Crea una definición de campo `richtext` de Puck respaldada al 100% por
 * el motor centralizado de `src/ui/components/rich-text`:
 * - Mismas extensiones TipTap (`createRichTextExtensions`)
 * - Mismo selector reactivo (`selectRichTextState`)
 * - Misma barra de herramientas (`<RichTextToolbar />`) en edición inline y en sidebar
 * - Undo/Redo sincronizado con el historial unificado de Puck
 */
export function createPuckRichTextField(
  profileInput: RichTextProfileName | RichTextProfileConfig = "news",
  fieldOptions: CreatePuckRichTextFieldOptions = {},
): RichtextField {
  const profile = resolveRichTextProfile(profileInput);
  const extensions = createRichTextExtensions(profile, { forPuck: true });

  const textAlignOption =
    profile.features.textAlign !== false
      ? {
          types: ["heading", "paragraph"],
          alignments: profile.features.textAlign,
          defaultAlignment: "left" as const,
        }
      : false;

  return {
    type: "richtext",
    ...(fieldOptions.label ? { label: fieldOptions.label } : {}),
    ...(fieldOptions.contentEditable !== undefined
      ? { contentEditable: fieldOptions.contentEditable }
      : {}),
    ...(fieldOptions.visible !== undefined
      ? { visible: fieldOptions.visible }
      : {}),
    ...(fieldOptions.initialHeight !== undefined
      ? { initialHeight: fieldOptions.initialHeight }
      : {}),
    options: {
      ...PUCK_DISABLED_BUILTIN_OPTIONS,
      textAlign: textAlignOption,
    },
    tiptap: {
      extensions,
      selector: selectRichTextState as unknown as NonNullable<
        NonNullable<RichtextField["tiptap"]>["selector"]
      >,
    },
    renderMenu: ({ editor, editorState, readOnly }) => (
      <PuckRichTextToolbarBridge
        editor={editor}
        editorState={editorState as Record<string, unknown> | null}
        readOnly={readOnly}
        inline={false}
        profile={profile}
      />
    ),
    renderInlineMenu: ({ editor, editorState, readOnly }) => (
      <RichTextBubbleToolbar
        editor={editor}
        editorState={editorState as RichTextToolbarState | null}
        readOnly={readOnly}
        profile={profile}
        testId="rich-text-toolbar"
      />
    ),
  };
}

/**
 * Adaptador alternativo basado en `type: "custom"` que monta directamente `<RichTextEditor />`
 * en el panel lateral de Puck para campos que no requieran edición inline en canvas.
 */
export function createPuckCustomRichTextField(
  profileInput: RichTextProfileName | RichTextProfileConfig = "news",
  fieldOptions: { label?: string; placeholder?: string } = {},
): CustomField<string> {
  const profile = resolveRichTextProfile(profileInput);

  return {
    type: "custom",
    ...(fieldOptions.label ? { label: fieldOptions.label } : {}),
    render: ({ value, onChange, readOnly, name }) => (
      <RichTextEditor
        name={name}
        value={typeof value === "string" ? value : ""}
        onChange={onChange}
        profile={profile}
        readOnly={readOnly}
        placeholder={fieldOptions.placeholder}
      />
    ),
  };
}

/**
 * Crea una definición de campo `richtext` de Puck especializada para bloques de texto enriquecido (RichText).
 * Configura el perfil declarativo `news` (multi-párrafo, listas, enlaces, formatos, Bubble Toolbar).
 * Habilita contentEditable: true para edición interactiva en canvas y visible: false para ocultarlo del inspector.
 */
export function createPuckRichTextBlockField(
  fieldOptions: CreatePuckRichTextFieldOptions = {},
): RichtextField {
  return createPuckRichTextField("news", {
    label: fieldOptions.label ?? "Texto enriquecido",
    contentEditable: true,
    visible: false,
    ...fieldOptions,
  });
}

/**
 * Crea una definición de campo `richtext` de Puck especializada para títulos y encabezados (Heading).
 * Configura el perfil declarativo `heading` (sin párrafos ni bloques, con supresión de Enter,
 * marcas de estilo inline y barra flotante contextual RichTextBubbleToolbar).
 * Habilita contentEditable: true para edición interactiva en canvas y visible: false para ocultarlo del inspector.
 */
export function createPuckHeadingField(
  fieldOptions: CreatePuckRichTextFieldOptions = {},
): RichtextField {
  return createPuckRichTextField("heading", {
    label: fieldOptions.label ?? "Texto del encabezado",
    contentEditable: true,
    visible: false,
    ...fieldOptions,
  });
}

/**
 * Crea una definición de campo `richtext` de Puck especializada para citas editoriales (Quote).
 * Configura el perfil declarativo `quote` (sin párrafos independientes, con saltos suaves <br>,
 * marcas de estilo inline y barra flotante contextual RichTextBubbleToolbar).
 * Habilita contentEditable: true para edición interactiva en canvas y visible: false para ocultarlo del inspector.
 */
export function createPuckQuoteField(
  fieldOptions: CreatePuckRichTextFieldOptions = {},
): RichtextField {
  return createPuckRichTextField("quote", {
    label: fieldOptions.label ?? "Texto de la cita",
    contentEditable: true,
    visible: false,
    ...fieldOptions,
  });
}
