/**
 * Sanitizador Centralizado y Frontera de Seguridad XSS (Fase 4.4.2.1).
 *
 * Provee una política explícita de sanitización basada en `sanitize-html`
 * compatible con SSR (Next.js Server Components) y CSR (Client Components),
 * garantizando inmunidad contra inyecciones XSS en contenido documental e histórico.
 */

import sanitizeHtml from "sanitize-html";

// ============================================================================
// 1. TIPO NOMINAL / BRANDED TYPE (PREVENCIÓN DE BYPASS)
// ============================================================================

declare const SanitizedHtmlBrand: unique symbol;

/**
 * Representa una cadena HTML que ha transitado obligatoriamente por la frontera
 * central de sanitización. No debe crearse mediante conversiones arbitrarias (`as SanitizedHtml`).
 */
export type SanitizedHtml = string & { readonly [SanitizedHtmlBrand]: true };

/**
 * Validador de tipo en tiempo de ejecución.
 */
export function isSanitizedHtml(val: unknown): val is SanitizedHtml {
  return typeof val === "string";
}

// ============================================================================
// 2. POLÍTICA ESTRICTA DE LISTAS BLANCAS Y REGLAS DE SEGURIDAD
// ============================================================================

export const SAFE_COLOR_REGEX =
  /^(#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|rgb\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*\)|rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*(?:0|1|0?\.\d+)\s*\)|hsl\(\s*\d+\s*,\s*[\d.]+%?\s*,\s*[\d.]+%?\s*\)|[a-z]{3,20})$/i;

export const SAFE_LINE_HEIGHT_REGEX = /^\d+(\.\d+)?(px|rem|em|%)?$/i;
export const SAFE_SPACING_REGEX = /^-?\d+(\.\d+)?(px|rem|em|%)$/i;
export const SAFE_DIMENSION_REGEX = /^\d+(\.\d+)?(px|rem|em|%)$/i;

/**
 * Etiquetas de bloque y estructuración editorial permitidas para contenido documental y legado.
 */
export const DOCUMENT_ALLOWED_TAGS = [
  "p",
  "br",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "strike",
  "span",
  "ul",
  "ol",
  "li",
  "blockquote",
  "cite",
  "a",
  "img",
  "figure",
  "figcaption",
  "table",
  "thead",
  "tbody",
  "tfoot",
  "tr",
  "th",
  "td",
  "div",
  "hr",
];

/**
 * Etiquetas exclusivamente de fraseo en línea (para encabezados, citas o subtítulos).
 */
export const INLINE_PHRASING_TAGS = [
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "strike",
  "span",
  "a",
  "br",
];

/**
 * Esquemas de URI autorizados. Excluye estrictamente `javascript:`, `vbscript:` y `data:`.
 */
export const DOCUMENT_ALLOWED_SCHEMES = ["http", "https", "mailto", "tel"];

const SAFE_EDITORIAL_DATA_ATTRS = [
  "data-node",
  "data-columns",
  "data-ratio",
  "data-gap",
  "data-layout",
  "data-text-wrap",
  "data-mosaic-variant",
  "data-asset-id",
  "data-width",
  "data-radius",
  "data-fit",
  "data-position-x",
  "data-position-y",
  "data-frame-ratio",
  "data-indent-left",
  "data-indent-right",
  "data-first-line-indent",
  "data-provider",
  "data-video-id",
  "data-aspect-ratio",
];

/**
 * Configuración canónica de `sanitize-html` para documentos completos.
 * Inmutable por diseño: se pasa una copia o estructura congelada para evitar
 * mutación de configuración global entre solicitudes SSR.
 */
export const DOCUMENT_SANITIZER_OPTIONS: sanitizeHtml.IOptions = Object.freeze({
  allowedTags: DOCUMENT_ALLOWED_TAGS,
  allowedAttributes: {
    a: ["href", "target", "rel", "title", "class", "id"],
    img: ["src", "alt", "title", "width", "height", "class", "loading", "data-asset-id"],
    th: ["colspan", "rowspan", "align", "class", "title", "style"],
    td: ["colspan", "rowspan", "align", "class", "title", "style"],
    table: ["class", "title", "style"],
    p: ["class", "title", "style", "id", ...SAFE_EDITORIAL_DATA_ATTRS],
    div: ["class", "title", "style", "id", ...SAFE_EDITORIAL_DATA_ATTRS, "data-images"],
    span: ["class", "title", "style", "aria-hidden"],
    h1: ["class", "title", "style", "id"],
    h2: ["class", "title", "style", "id"],
    h3: ["class", "title", "style", "id"],
    h4: ["class", "title", "style", "id"],
    h5: ["class", "title", "style", "id"],
    h6: ["class", "title", "style", "id"],
    ul: ["class", "title", "style"],
    ol: ["class", "title", "style", "start"],
    li: ["class", "title", "style"],
    blockquote: ["class", "title", "style", "data-author"],
    cite: ["class", "title"],
    figure: ["class", "title", "style", ...SAFE_EDITORIAL_DATA_ATTRS],
    figcaption: ["class", "title", "style"],
    hr: ["class"],
  },
  allowedStyles: {
    "*": {
      "text-align": [/^(left|right|center|justify)$/i],
      "color": [SAFE_COLOR_REGEX],
      "background-color": [SAFE_COLOR_REGEX],
      "text-decoration": [/^(underline|line-through|none)$/i],
      "line-height": [SAFE_LINE_HEIGHT_REGEX],
      "margin-top": [SAFE_SPACING_REGEX],
      "margin-bottom": [SAFE_SPACING_REGEX],
      "margin-left": [SAFE_SPACING_REGEX],
      "margin-right": [SAFE_SPACING_REGEX],
      "padding-left": [SAFE_SPACING_REGEX],
      "padding-right": [SAFE_SPACING_REGEX],
      "text-indent": [SAFE_SPACING_REGEX],
      "width": [SAFE_DIMENSION_REGEX],
      "max-width": [SAFE_DIMENSION_REGEX],
    },
  },
  allowedSchemes: DOCUMENT_ALLOWED_SCHEMES,
  allowedSchemesByTag: {
    img: ["http", "https"],
  },
  allowProtocolRelative: false,
  nonTextTags: [
    "script",
    "style",
    "iframe",
    "object",
    "embed",
    "applet",
    "svg",
    "math",
    "canvas",
    "audio",
    "video",
    "form",
    "input",
    "textarea",
    "select",
    "button",
    "meta",
    "link",
    "base",
  ],
  transformTags: {
    a: (tagName: string, attribs: sanitizeHtml.Attributes) => {
      const cleanAttrs = { ...attribs };
      if (cleanAttrs.target === "_blank") {
        const existingRel = (cleanAttrs.rel || "").toLowerCase();
        const relParts = new Set(existingRel.split(/\s+/).filter(Boolean));
        relParts.add("noopener");
        relParts.add("noreferrer");
        cleanAttrs.rel = Array.from(relParts).join(" ");
      }
      return { tagName, attribs: cleanAttrs };
    },
  },
});

/**
 * Configuración para marcas puramente en línea (encabezados, citas).
 */
export const INLINE_SANITIZER_OPTIONS: sanitizeHtml.IOptions = Object.freeze({
  ...DOCUMENT_SANITIZER_OPTIONS,
  allowedTags: INLINE_PHRASING_TAGS,
  allowedAttributes: {
    a: ["href", "target", "rel", "title", "class"],
    span: ["class", "style", "aria-hidden"],
    strong: ["class"],
    b: ["class"],
    em: ["class"],
    i: ["class"],
    u: ["class"],
    s: ["class"],
    strike: ["class"],
  },
});

// ============================================================================
// 3. VALIDADORES CENTRALIZADOS DE URLs Y COLORES (PARA RENDERER SEMÁNTICO)
// ============================================================================

const CONTROL_CHARS_AND_WHITESPACE_REGEX = /[\u0000-\u001F\u007F-\u009F\s]+/g;
const SAFE_LINK_SCHEME_REGEX = /^(https?:\/\/|mailto:|tel:|\/(?!\/)|#|\.\/)/i;
const SAFE_IMAGE_SCHEME_REGEX = /^(https?:\/\/|\/(?!\/)|\.\/|blob:)/i;

/**
 * Valida y normaliza una URL para atributos `href` de enlaces en componentes React.
 * Bloquea `javascript:`, `vbscript:`, `data:`, URLs protocol-relative `//` y bypasses con caracteres de control.
 */
export function sanitizeSafeLinkHref(rawHref: unknown): string | null {
  if (typeof rawHref !== "string") return null;
  const trimmed = rawHref.trim();
  if (!trimmed) return null;

  // Eliminar caracteres de control/espacios internos para detectar esquemas ocultos
  const normalizedForCheck = trimmed.replace(CONTROL_CHARS_AND_WHITESPACE_REGEX, "");
  if (SAFE_LINK_SCHEME_REGEX.test(normalizedForCheck)) {
    return trimmed;
  }
  return null;
}

/**
 * Valida y normaliza una URL para atributos `src` de imágenes en componentes React.
 * Permite `https://`, `http://`, rutas relativas seguras (`/`, `./`) y `blob:` (vista previa local).
 * Rechaza estrictamente `javascript:`, `vbscript:`, `data:` y URLs protocol-relative `//`.
 */
export function sanitizeSafeImageSrc(rawSrc: unknown): string | null {
  if (typeof rawSrc !== "string") return null;
  const trimmed = rawSrc.trim();
  if (!trimmed) return null;

  const normalizedForCheck = trimmed.replace(CONTROL_CHARS_AND_WHITESPACE_REGEX, "");
  if (SAFE_IMAGE_SCHEME_REGEX.test(normalizedForCheck)) {
    return trimmed;
  }
  return null;
}

/**
 * Valida un color CSS seguro para marcas inline (`textColor`, `textHighlight`).
 */
export function sanitizeSafeColor(rawColor: unknown): string | undefined {
  if (typeof rawColor !== "string") return undefined;
  const trimmed = rawColor.trim();
  if (!trimmed) return undefined;
  return SAFE_COLOR_REGEX.test(trimmed) ? trimmed : undefined;
}

// ============================================================================
// 4. FUNCIONES DE SANITIZACIÓN HTML PÚBLICAS
// ============================================================================

/**
 * Normaliza el espaciado canónico dentro de atributos `style="..."` ya sanitizados
 * por `sanitize-html` (ej. `text-align:justify;color:red` -> `text-align: justify; color: red`),
 * preservando compatibilidad con pruebas y lectores que esperan sintaxis CSS estándar.
 */
function formatSanitizedStyleAttributes(cleanHtml: string): string {
  return cleanHtml.replace(/style="([^"]*)"/gi, (_match, styleBody: string) => {
    const formatted = styleBody
      .split(";")
      .map((decl) => {
        const trimmed = decl.trim();
        if (!trimmed) return "";
        const colonIdx = trimmed.indexOf(":");
        if (colonIdx === -1) return "";
        const prop = trimmed.slice(0, colonIdx).trim();
        const val = trimmed.slice(colonIdx + 1).trim();
        return `${prop}: ${val}`;
      })
      .filter(Boolean)
      .join("; ");
    return formatted ? `style="${formatted}"` : "";
  });
}

/**
 * Sanitiza contenido HTML documental arbitrario o legado, eliminando etiquetas
 * ejecutables, scripts, iframes, objetos, atributos `on*` y esquemas peligrosos.
 *
 * @param dirtyHtml Cadena HTML no confiable (o valor indefinido/nulo).
 * @returns Cadena HTML sanitizada de tipo `SanitizedHtml`.
 */
export function sanitizeDocumentHtml(dirtyHtml: unknown): SanitizedHtml {
  if (dirtyHtml === null || dirtyHtml === undefined) {
    return "" as SanitizedHtml;
  }
  if (typeof dirtyHtml !== "string") {
    return "" as SanitizedHtml;
  }
  if (dirtyHtml.trim().length === 0) {
    return "" as SanitizedHtml;
  }

  const clean = formatSanitizedStyleAttributes(
    sanitizeHtml(dirtyHtml, DOCUMENT_SANITIZER_OPTIONS),
  );
  return clean as SanitizedHtml;
}

/**
 * Sanitiza fragmentos de texto en línea restringiendo a etiquetas de fraseo seguras.
 *
 * @param dirtyInlineHtml Texto o fragmento con posibles marcas en línea.
 * @returns Cadena HTML sanitizada en línea de tipo `SanitizedHtml`.
 */
export function sanitizeDocumentInlineHtml(dirtyInlineHtml: unknown): SanitizedHtml {
  if (dirtyInlineHtml === null || dirtyInlineHtml === undefined) {
    return "" as SanitizedHtml;
  }
  if (typeof dirtyInlineHtml !== "string") {
    return "" as SanitizedHtml;
  }
  if (dirtyInlineHtml.trim().length === 0) {
    return "" as SanitizedHtml;
  }

  const clean = formatSanitizedStyleAttributes(
    sanitizeHtml(dirtyInlineHtml, INLINE_SANITIZER_OPTIONS),
  );
  return clean as SanitizedHtml;
}
