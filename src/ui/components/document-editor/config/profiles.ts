import type {
  DocumentFeatures,
  DocumentProfileName,
} from "../types/editor-api";

export const DOCUMENT_PROFILES: Record<DocumentProfileName, DocumentFeatures> = {
  basic: {
    headings: false,
    bold: true,
    italic: true,
    underline: true,
    strike: false,
    bulletList: true,
    orderedList: true,
    textAlign: false,
    textColor: false,
    textHighlight: false,
    clearFormat: true,
    history: true,
  },
  compact: {
    headings: [2, 3],
    bold: true,
    italic: true,
    underline: true,
    strike: true,
    bulletList: true,
    orderedList: true,
    textAlign: ["left", "center", "right"],
    textColor: false,
    textHighlight: false,
    clearFormat: true,
    history: true,
  },
  document: {
    headings: [1, 2, 3, 4, 5, 6],
    bold: true,
    italic: true,
    underline: true,
    strike: true,
    bulletList: true,
    orderedList: true,
    textAlign: ["left", "center", "right", "justify"],
    textColor: true,
    textHighlight: true,
    clearFormat: true,
    history: true,
  },
  news: {
    headings: [1, 2, 3, 4, 5, 6],
    bold: true,
    italic: true,
    underline: true,
    strike: true,
    bulletList: true,
    orderedList: true,
    textAlign: ["left", "center", "right", "justify"],
    textColor: true,
    textHighlight: true,
    clearFormat: true,
    history: true,
  },
};

export function resolveDocumentProfile(
  profileInput: DocumentProfileName = "document",
  featuresOverride?: Partial<DocumentFeatures>,
): DocumentFeatures {
  const baseProfile = DOCUMENT_PROFILES[profileInput] || DOCUMENT_PROFILES.document;

  if (!featuresOverride) {
    return { ...baseProfile };
  }

  return {
    ...baseProfile,
    ...featuresOverride,
  };
}
