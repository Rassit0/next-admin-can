export type RichTextProfileName =
  | "news"
  | "compact"
  | "basic"
  | "document"
  | "heading"
  | "quote";

export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;
export type TextAlignment = "left" | "center" | "right" | "justify";
export type RichTextAlignment = TextAlignment;

export type LineHeightValue = "1" | "1.15" | "1.25" | "1.5" | "1.75" | "2";
export type ParagraphSpacingValue = "0px" | "4px" | "8px" | "16px" | "24px";

export interface RichTextProfileFeatures {
  headings: HeadingLevel[] | false;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  bulletList: boolean;
  orderedList: boolean;
  blockquote: boolean;
  textAlign: TextAlignment[] | false;
  lineHeight: boolean;
  paragraphSpacing: boolean;
  fontSize: boolean;
  textColor: boolean;
  textHighlight: boolean;
  link: boolean;
  clearFormat: boolean;
  history: boolean;
  code: boolean;
  codeBlock: boolean;
  horizontalRule: boolean;
}

export interface RichTextProfileConfig {
  name: RichTextProfileName;
  label: string;
  compactToolbar?: boolean;
  initialHeight?: number | string;
  features: RichTextProfileFeatures;
}

export const RICH_TEXT_PROFILES: Record<
  RichTextProfileName,
  RichTextProfileConfig
> = {
  news: {
    name: "news",
    label: "Editor de Noticias",
    compactToolbar: false,
    initialHeight: 220,
    features: {
      headings: [1, 2, 3, 4, 5, 6],
      bold: true,
      italic: true,
      underline: true,
      strike: true,
      bulletList: true,
      orderedList: true,
      blockquote: true,
      textAlign: ["left", "center", "right", "justify"],
      lineHeight: true,
      paragraphSpacing: true,
      fontSize: true,
      textColor: true,
      textHighlight: true,
      link: true,
      clearFormat: true,
      history: true,
      code: true,
      codeBlock: true,
      horizontalRule: true,
    },
  },
  compact: {
    name: "compact",
    label: "Editor Compacto",
    compactToolbar: true,
    initialHeight: 192,
    features: {
      headings: [1, 2, 3, 4, 5, 6],
      bold: true,
      italic: true,
      underline: true,
      strike: true,
      bulletList: true,
      orderedList: true,
      blockquote: true,
      textAlign: ["left", "center", "right", "justify"],
      lineHeight: false,
      paragraphSpacing: false,
      fontSize: false,
      textColor: false,
      textHighlight: false,
      link: true,
      clearFormat: true,
      history: true,
      code: true,
      codeBlock: true,
      horizontalRule: true,
    },
  },
  basic: {
    name: "basic",
    label: "Editor Básico",
    compactToolbar: true,
    initialHeight: 140,
    features: {
      headings: false,
      bold: true,
      italic: true,
      underline: true,
      strike: false,
      bulletList: true,
      orderedList: true,
      blockquote: false,
      textAlign: false,
      lineHeight: false,
      paragraphSpacing: false,
      fontSize: false,
      textColor: false,
      textHighlight: false,
      link: true,
      clearFormat: true,
      history: true,
      code: false,
      codeBlock: false,
      horizontalRule: false,
    },
  },
  document: {
    name: "document",
    label: "Editor Documental",
    compactToolbar: false,
    initialHeight: 360,
    features: {
      headings: [1, 2, 3, 4, 5, 6],
      bold: true,
      italic: true,
      underline: true,
      strike: true,
      bulletList: true,
      orderedList: true,
      blockquote: true,
      textAlign: ["left", "center", "right", "justify"],
      lineHeight: true,
      paragraphSpacing: true,
      fontSize: true,
      textColor: true,
      textHighlight: true,
      link: true,
      clearFormat: true,
      history: true,
      code: true,
      codeBlock: true,
      horizontalRule: true,
    },
  },
  heading: {
    name: "heading",
    label: "Encabezado",
    compactToolbar: true,
    initialHeight: 60,
    features: {
      headings: false,
      bold: true,
      italic: true,
      underline: true,
      strike: false,
      bulletList: false,
      orderedList: false,
      blockquote: false,
      textAlign: false,
      lineHeight: false,
      paragraphSpacing: false,
      fontSize: false,
      textColor: true,
      textHighlight: true,
      link: true,
      clearFormat: true,
      history: true,
      code: false,
      codeBlock: false,
      horizontalRule: false,
    },
  },
  quote: {
    name: "quote",
    label: "Cita Editorial",
    compactToolbar: true,
    initialHeight: 80,
    features: {
      headings: false,
      bold: true,
      italic: true,
      underline: true,
      strike: true,
      bulletList: false,
      orderedList: false,
      blockquote: false,
      textAlign: false,
      lineHeight: false,
      paragraphSpacing: false,
      fontSize: false,
      textColor: true,
      textHighlight: true,
      link: true,
      clearFormat: true,
      history: true,
      code: false,
      codeBlock: false,
      horizontalRule: false,
    },
  },
};

export const getRichTextProfile = (
  profile: RichTextProfileName | RichTextProfileConfig = "news",
): RichTextProfileConfig => {
  if (typeof profile === "string") {
    return RICH_TEXT_PROFILES[profile] || RICH_TEXT_PROFILES.news;
  }
  return profile;
};

export const resolveRichTextProfile = getRichTextProfile;
