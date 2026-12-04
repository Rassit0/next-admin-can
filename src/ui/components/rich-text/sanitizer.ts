export const INLINE_ALLOWED_TAGS = new Set([
  "b",
  "strong",
  "i",
  "em",
  "u",
  "s",
  "span",
  "a",
  "br",
]);

const DANGEROUS_BLOCK_TAGS_REGEX =
  /<(script|style|iframe|object|embed|svg|textarea|select|button|form)[^>]*>[\s\S]*?<\/\1>/gi;

const DANGEROUS_SELF_CLOSING_REGEX =
  /<(script|style|iframe|object|embed|svg|img|input|meta|link)[^>]*\/?>/gi;

const SAFE_COLOR_REGEX =
  /^(#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|rgb\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*\)|rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*(?:0|1|0?\.\d+)\s*\)|hsl\(\s*\d+\s*,\s*[\d.]+%?\s*,\s*[\d.]+%?\s*\)|[a-z]{3,20})$/i;

const SAFE_URL_REGEX = /^(https?:\/\/|mailto:|tel:|\/|#)/i;

/**
 * Sanitiza estilos inline permitiendo únicamente propiedades de presentación seguras:
 * color, background-color y text-decoration.
 */
function sanitizeStyleAttribute(styleValue: string): string {
  const declarations = styleValue.split(";");
  const safeDeclarations: string[] = [];

  for (const decl of declarations) {
    const colonIdx = decl.indexOf(":");
    if (colonIdx === -1) continue;

    const prop = decl.slice(0, colonIdx).trim().toLowerCase();
    const val = decl.slice(colonIdx + 1).trim();

    // Bloquear inyecciones como url(), expression(), javascript: o caracteres peligrosos
    if (/url\(|expression\(|javascript:|['"<>]/i.test(val)) {
      continue;
    }

    if (prop === "color" && SAFE_COLOR_REGEX.test(val)) {
      safeDeclarations.push(`color: ${val}`);
    } else if (prop === "background-color" && SAFE_COLOR_REGEX.test(val)) {
      safeDeclarations.push(`background-color: ${val}`);
    } else if (
      prop === "text-decoration" &&
      /^(underline|line-through|none)$/i.test(val)
    ) {
      safeDeclarations.push(`text-decoration: ${val}`);
    }
  }

  return safeDeclarations.join("; ");
}

/**
 * Sanitiza los atributos de una etiqueta permitida.
 */
function sanitizeAttributes(tagName: string, rawAttrs: string): string {
  // Regex para extraer atributos: name="value" o name='value' o name=value
  const attrRegex =
    /([a-zA-Z0-9-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  const safeAttrs: string[] = [];
  let isTargetBlank = false;
  let hasRel = false;

  let match: RegExpExecArray | null;
  while ((match = attrRegex.exec(rawAttrs)) !== null) {
    const attrName = match[1].toLowerCase();
    const attrVal = match[2] ?? match[3] ?? match[4] ?? "";

    // Bloquear cualquier manejador de eventos on*
    if (attrName.startsWith("on")) {
      continue;
    }

    if (tagName === "a") {
      if (attrName === "href") {
        if (SAFE_URL_REGEX.test(attrVal.trim())) {
          safeAttrs.push(`href="${attrVal.replace(/"/g, "&quot;")}"`);
        }
      } else if (attrName === "target") {
        const cleanTarget = attrVal.trim().toLowerCase();
        if (cleanTarget === "_blank" || cleanTarget === "_self") {
          safeAttrs.push(`target="${cleanTarget}"`);
          if (cleanTarget === "_blank") {
            isTargetBlank = true;
          }
        }
      } else if (attrName === "rel") {
        safeAttrs.push(`rel="noopener noreferrer"`);
        hasRel = true;
      }
    }

    if (attrName === "style") {
      const cleanStyle = sanitizeStyleAttribute(attrVal);
      if (cleanStyle) {
        safeAttrs.push(`style="${cleanStyle}"`);
      }
    }
  }

  if (tagName === "a" && isTargetBlank && !hasRel) {
    safeAttrs.push(`rel="noopener noreferrer"`);
  }

  return safeAttrs.length > 0 ? " " + safeAttrs.join(" ") : "";
}

/**
 * Sanitiza contenido HTML para permitir exclusivamente marcas de fraseo inline
 * seguras (strong, b, em, i, u, s, span, a, br), protegiendo encabezados y citas
 * contra scripts, atributos de eventos y elementos de bloque no permitidos.
 */
export function sanitizeInlineHtml(html: string): string {
  if (!html || typeof html !== "string") return "";

  // 1. Eliminar etiquetas con contenido intrínsecamente peligroso (<script>, <style>, <iframe>, etc.)
  let sanitized = html.replace(DANGEROUS_BLOCK_TAGS_REGEX, "");
  sanitized = sanitized.replace(DANGEROUS_SELF_CLOSING_REGEX, "");

  // 2. Procesar etiquetas HTML restantes
  const tagRegex = /<\/?([a-zA-Z0-9-]+)([^>]*)>/g;

  sanitized = sanitized.replace(tagRegex, (fullMatch, rawTagName, rawAttrs) => {
    const tagName = rawTagName.toLowerCase();

    // Si es <br>
    if (tagName === "br") {
      return "<br>";
    }

    // Si es una etiqueta permitida
    if (INLINE_ALLOWED_TAGS.has(tagName)) {
      const isClosing = fullMatch.startsWith("</");
      if (isClosing) {
        return `</${tagName}>`;
      }
      const cleanAttrs = sanitizeAttributes(tagName, rawAttrs);
      return `<${tagName}${cleanAttrs}>`;
    }

    // Para cualquier otra etiqueta (ej: <p>, <div>, <h1>, etc.), despojar la etiqueta preservando su texto
    return "";
  });

  return sanitized;
}
