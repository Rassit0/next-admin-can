/**
 * Normalizador centralizado de HTML pegado desde Microsoft Word, Google Docs
 * y páginas web externas para el motor TipTap de Gestión360.
 *
 * Fase 3B — Pegado Inteligente:
 * - Limpieza de metadatos, comentarios condicionales, etiquetas Office (<o:p>, <xml>, <style>) y estilos mso-*.
 * - Reconstrucción semántica de listas de Word (viñetas, numeradas, alfabéticas, romanas y multinivel) en <ul>, <ol>, <li>.
 * - Eliminación de pseudoviñetas y numeraciones literales de Word.
 * - Normalización de wrappers de Google Docs (b[id^="docs-internal-guid"] con font-weight:normal y spans con estilos inline).
 * - Normalización de &nbsp;, caracteres Unicode NBSP (\u00A0) y tabulaciones (mso-tab-count) conservando NBSP tipográficos (ej. número + unidad).
 * - Salida estrictamente compatible con el contrato de sanitización del backend (structured-content.validator.ts).
 */

type ListKind = "ul" | "ol";

interface DetectedListItem {
  listId: string | null;
  level: number;
  listType: ListKind;
  alignment: string | null;
  nodes: Node[];
}

const VALID_ALIGNMENTS = new Set(["left", "center", "right", "justify"]);

const BLOCK_TAGS = new Set([
  "P",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "UL",
  "OL",
  "LI",
  "BLOCKQUOTE",
  "DIV",
  "SECTION",
  "ARTICLE",
  "HEADER",
  "FOOTER",
  "MAIN",
  "ASIDE",
  "PRE",
  "TABLE",
  "TBODY",
  "THEAD",
  "TFOOT",
  "TR",
  "TD",
  "TH",
]);

const FORBIDDEN_ELEMENTS_SELECTOR =
  "script, style, xml, meta, link, title, head, iframe, frame, frameset, object, embed, applet, form, input, button, select, textarea, svg, math, noscript, template";

// Unidades y símbolos que deben conservar un espacio no separable (NBSP) junto a un número
const UNIT_AFTER_NUMBER_REGEX =
  /(\d)\u00A0(%|°|€|\$|£|¥|km\b|m\b|cm\b|mm\b|kg\b|g\b|mg\b|l\b|ml\b|h\b|min\b|s\b|ms\b|gb\b|mb\b|kb\b|tb\b|hz\b|khz\b|mhz\b|ghz\b|bs\.?\b|usd\b|eur\b|[a-zA-Z]{1,3}\b)/gi;

const PREFIX_BEFORE_NUMBER_REGEX =
  /(\b(?:Bs\.?|USD|US\$|EUR|S\/\.?|N\.?º|Nro\.?|Art\.?|Cap\.?|Fig\.?|pág\.?|págs\.?)|[$€£¥§#])\u00A0(\d)/gi;

const NBSP_PLACEHOLDER = "\uE000";

/**
 * Paso 1: Preprocesamiento de la cadena HTML cruda antes de construir el DOM.
 * Extrae marcadores de listas de Word encerrados en comentarios condicionales
 * para que puedan analizarse semánticamente y luego eliminarse sin dejar pseudoviñetas.
 */
function preprocessRawClipboardHtml(rawHtml: string): string {
  if (!rawHtml || typeof rawHtml !== "string") {
    return "";
  }

  let html = rawHtml;

  // Extraer contenido entre <!--StartFragment--> y <!--EndFragment--> si existe
  const startFragIdx = html.indexOf("<!--StartFragment-->");
  const endFragIdx = html.indexOf("<!--EndFragment-->");
  if (startFragIdx !== -1 && endFragIdx !== -1 && endFragIdx > startFragIdx) {
    html = html.slice(
      startFragIdx + "<!--StartFragment-->".length,
      endFragIdx,
    );
  }

  // 1. Convertir bloques condicionales de listas de Word en un span marcador identificable:
  // Forma A: <!--[if !supportLists]--> ... <!--[endif]-->
  html = html.replace(
    /<!--\s*\[if !supportLists\]\s*-->([\s\S]*?)<!--\s*\[endif\]\s*-->/gi,
    '<span data-word-list-marker="true">$1</span>',
  );

  // Forma B: <!--[if !supportLists]> ... <![endif]-->
  html = html.replace(
    /<!--\s*\[if !supportLists\]>([\s\S]*?)<!\[endif\]\s*-->/gi,
    '<span data-word-list-marker="true">$1</span>',
  );

  // Forma C: <![if !supportLists]> ... <![endif]> (downlevel-revealed)
  html = html.replace(
    /<!\[if !supportLists\]>([\s\S]*?)<!\[endif\]>/gi,
    '<span data-word-list-marker="true">$1</span>',
  );

  // 2. Eliminar bloques condicionales de tabulaciones o párrafos vacíos de Office
  html = html.replace(
    /<!--\s*\[if !supportTab\]\s*-->([\s\S]*?)<!--\s*\[endif\]\s*-->/gi,
    " ",
  );
  html = html.replace(
    /<!--\s*\[if !supportEmptyParas\]\s*-->([\s\S]*?)<!--\s*\[endif\]\s*-->/gi,
    "",
  );

  // 3. Eliminar bloques <style>, <xml>, <script>, <head> que Word inserta al inicio del fragmento
  html = html.replace(/<head\b[^>]*>[\s\S]*?<\/head>/gi, "");
  html = html.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "");
  html = html.replace(/<xml\b[^>]*>[\s\S]*?<\/xml>/gi, "");
  html = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
  html = html.replace(/<(?:meta|link)\b[^>]*\/?>/gi, "");

  // 4. Eliminar etiquetas vacías <o:p></o:p> o <o:p>&nbsp;</o:p>, y desenvolver <o:p> con contenido
  html = html.replace(/<o:p\b[^>]*>\s*(?:&nbsp;|\u00A0)?\s*<\/o:p>/gi, "");
  html = html.replace(/<\/?o:p\b[^>]*>/gi, "");

  // 5. Eliminar otras etiquetas con namespace de Microsoft Office (<w:*>, <v:*>, <m:*>, <st1:*>)
  html = html.replace(/<\/?(?:o|w|v|m|st1):[a-z0-9_-]+\b[^>]*>/gi, "");

  // 6. Eliminar comentarios condicionales restantes y declaraciones <![endif]>
  html = html.replace(/<!--[\s\S]*?-->/g, "");
  html = html.replace(/<!\[if\b[^\]]*\]>/gi, "");
  html = html.replace(/<!\[endif\]>/gi, "");

  return html;
}

/**
 * Clasifica si un texto marcador de lista de Word corresponde a lista ordenada ('ol')
 * o lista con viñetas ('ul').
 */
function classifyMarkerText(rawMarker: string, fontFamily = ""): ListKind {
  const cleaned = rawMarker.replace(/[\u00A0\s]+/g, " ").trim();
  if (!cleaned) {
    return "ul";
  }

  // Si la fuente es Symbol o Wingdings, siempre es viñeta
  if (/symbol|wingdings|webdings/i.test(fontFamily)) {
    return "ul";
  }

  // En Word, la letra 'o' minúscula sola (normalmente en Courier New) sin punto ni paréntesis es viñeta circular hueca de nivel 2
  if (cleaned === "o" || cleaned === "O") {
    return "ul";
  }

  // Numeración arábiga: "1.", "1)", "(1)", "1.1.", "01."
  if (/^\(?\d+(?:\.\d+)*[\.\)\-]?$/.test(cleaned)) {
    return "ol";
  }

  // Numeración romana con punto o paréntesis: "i.", "ii.", "iii.", "iv.", "I.", "II)", "(iii)"
  if (
    /^\(?(?:i|ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii)[\.\)]$/i.test(cleaned)
  ) {
    return "ol";
  }

  // Numeración alfabética con punto o paréntesis: "a.", "b)", "(c)", "A.", "B)"
  if (/^\(?[a-zA-Z][\.\)]$/.test(cleaned)) {
    return "ol";
  }

  return "ul";
}

/**
 * Convierte una medida CSS (pt, px, in, cm, em, rem) a puntos (pt) aproximados
 * para inferir niveles de anidamiento en elementos que ya son listas de Word.
 */
function parseCssLengthToPt(rawValue: string): number | null {
  if (!rawValue) return null;
  const match = rawValue
    .trim()
    .match(/^(-?\d+(?:\.\d+)?)\s*(pt|px|in|cm|mm|em|rem)?$/i);
  if (!match) return null;

  const num = parseFloat(match[1]);
  if (Number.isNaN(num)) return null;

  const unit = (match[2] || "pt").toLowerCase();
  switch (unit) {
    case "pt":
      return num;
    case "px":
      return num * 0.75;
    case "in":
      return num * 72;
    case "cm":
      return num * 28.3465;
    case "mm":
      return num * 2.83465;
    case "em":
    case "rem":
      return num * 12;
    default:
      return num;
  }
}

/**
 * Extrae una propiedad de un string `style` CSS (incluyendo propiedades `mso-*` que el DOM puede ignorar en `el.style`).
 */
function extractStyleProperty(styleAttr: string, propName: string): string {
  if (!styleAttr) return "";
  const escaped = propName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`(?:^|;)\\s*${escaped}\\s*:\\s*([^;]+)`, "i");
  const match = styleAttr.match(regex);
  return match ? match[1].trim() : "";
}

/**
 * Determina si un texto al inicio de un párrafo de lista de Word tiene una pseudoviñeta
 * o numeración literal y devuelve la información del marcador y la longitud a recortar.
 */
function matchLeadingPseudoMarker(text: string): {
  listType: ListKind;
  matchedLength: number;
  markerToken: string;
} | null {
  if (!text) return null;

  // 1. Viñetas simbólicas o glifos Private Use Area de Wingdings/Symbol (\uF000-\uF0FF)
  // Nota: Se excluye el símbolo jurídico '§' para no convertir párrafos estatutarios ("§ 12...") en listas.
  const bulletMatch = text.match(
    /^[\s\u00A0]*([•·◦▪▫■□▸▹►➢➤¤\uF000-\uF0FF]|o(?=[\u00A0\t ]{2,}))[\s\u00A0\t]+/,
  );
  if (bulletMatch) {
    return {
      listType: "ul",
      matchedLength: bulletMatch[0].length,
      markerToken: bulletMatch[1],
    };
  }

  // 2. Numeración romana con punto o paréntesis seguida de espacios/NBSP/tab
  const romanMatch = text.match(
    /^[\s\u00A0]*(\(?(?:i|ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii)[\.\)])[\s\u00A0\t]+/i,
  );
  if (romanMatch) {
    return {
      listType: "ol",
      matchedLength: romanMatch[0].length,
      markerToken: romanMatch[1],
    };
  }

  // 3. Numeración arábiga con punto o paréntesis seguida de espacios/NBSP/tab: "1. ", "2) ", "(1) "
  const numberMatch = text.match(
    /^[\s\u00A0]*(\(?\d+(?:\.\d+)*[\.\)])[\s\u00A0\t]+/,
  );
  if (numberMatch) {
    return {
      listType: "ol",
      matchedLength: numberMatch[0].length,
      markerToken: numberMatch[1],
    };
  }

  // 4. Numeración alfabética con punto o paréntesis seguida de espacios/NBSP/tab: "a. ", "b) ", "A. "
  const alphaMatch = text.match(
    /^[\s\u00A0]*(\(?[a-zA-Z][\.\)])[\s\u00A0\t]+/,
  );
  if (alphaMatch) {
    return {
      listType: "ol",
      matchedLength: alphaMatch[0].length,
      markerToken: alphaMatch[1],
    };
  }

  return null;
}

/**
 * Elimina un prefijo de longitud `charsToStrip` de los primeros nodos de texto de un contenedor DOM
 * sin destruir las etiquetas de formato inline posteriores (<strong>, <em>, <a>, etc.).
 */
function stripLeadingCharactersFromDom(
  container: HTMLElement,
  charsToStrip: number,
): void {
  let remaining = charsToStrip;

  const walker = container.ownerDocument.createTreeWalker(
    container,
    NodeFilter.SHOW_TEXT,
  );

  const nodesToRemove: Node[] = [];
  let currentNode = walker.nextNode() as Text | null;

  while (currentNode && remaining > 0) {
    const val = currentNode.nodeValue || "";
    if (val.length <= remaining) {
      remaining -= val.length;
      currentNode.nodeValue = "";
      nodesToRemove.push(currentNode);
    } else {
      currentNode.nodeValue = val.slice(remaining);
      remaining = 0;
    }
    currentNode = walker.nextNode() as Text | null;
  }

  for (const node of nodesToRemove) {
    const parent = node.parentNode;
    node.parentNode?.removeChild(node);
    // Si el span contenedor quedó vacío tras quitar el marcador, limpiarlo
    if (
      parent &&
      parent !== container &&
      parent.nodeName === "SPAN" &&
      (parent.textContent || "").trim() === "" &&
      parent.childNodes.length === 0
    ) {
      parent.parentNode?.removeChild(parent);
    }
  }
}

/**
 * Analiza un elemento `<p>` o `<div>` para determinar si es un elemento de lista de Word.
 * Si lo es, extrae su nivel (`level`), su tipo (`ul` | `ol`), limpia los marcadores/pseudoviñetas
 * y devuelve un `DetectedListItem`. Si no hay evidencia suficiente de lista, devuelve `null`.
 */
function detectAndExtractWordListItem(
  el: HTMLElement,
  listTypeMemory: Map<string, ListKind>,
): DetectedListItem | null {
  const tagName = el.tagName.toUpperCase();
  if (tagName !== "P" && tagName !== "DIV") {
    return null;
  }

  const classAttr = el.getAttribute("class") || "";
  const styleAttr = el.getAttribute("style") || "";

  const isMsoListClass = /\bMsoList(?:Paragraph|Bullet|Number)\w*\b/i.test(
    classAttr,
  );
  const msoListValue = extractStyleProperty(styleAttr, "mso-list");
  const hasMsoListStyle =
    Boolean(msoListValue) && !/^none$/i.test(msoListValue);

  // Buscar spans marcadores explícitos de listas de Word
  const markerSpans: HTMLElement[] = [];
  const allSpans = Array.from(el.querySelectorAll("span"));
  for (const span of allSpans) {
    const spanStyle = span.getAttribute("style") || "";
    if (
      span.getAttribute("data-word-list-marker") === "true" ||
      /mso-list\s*:\s*Ignore/i.test(spanStyle)
    ) {
      // Evitar duplicar si un span está dentro de otro ya capturado
      if (!markerSpans.some((parentSpan) => parentSpan.contains(span))) {
        markerSpans.push(span);
      }
    }
  }

  // Verificar si el primer span es un glifo de Symbol / Wingdings típico de viñeta de Word
  let leadingSymbolSpan: HTMLElement | null = null;
  if (markerSpans.length === 0 && el.firstElementChild?.tagName === "SPAN") {
    const firstSpan = el.firstElementChild as HTMLElement;
    const firstSpanStyle = firstSpan.getAttribute("style") || "";
    const firstSpanFont = extractStyleProperty(firstSpanStyle, "font-family");
    const firstSpanText = (firstSpan.textContent || "").trim();
    if (
      /symbol|wingdings|webdings/i.test(firstSpanFont) &&
      firstSpanText.length > 0 &&
      firstSpanText.length <= 4
    ) {
      leadingSymbolSpan = firstSpan;
    }
  }

  // Verificar si es un párrafo de Word (con huella Mso* o estilo mso-*) que comienza con pseudoviñeta literal
  const hasWordFootprint =
    isMsoListClass ||
    hasMsoListStyle ||
    /\bMsoNormal\b/i.test(classAttr) ||
    /\bmso-/i.test(styleAttr);

  const rawTextContent = el.textContent || "";
  const pseudoMatch = hasWordFootprint
    ? matchLeadingPseudoMarker(rawTextContent)
    : null;

  // Verificar si existe evidencia real de que este bloque es un ítem de lista
  const hasListEvidence =
    isMsoListClass ||
    hasMsoListStyle ||
    markerSpans.length > 0 ||
    leadingSymbolSpan !== null ||
    (isMsoListClass && pseudoMatch !== null) ||
    (hasWordFootprint &&
      pseudoMatch !== null &&
      /^[•·◦▪▫■□▸▹►➢➤\uF000-\uF0FF]/.test(pseudoMatch.markerToken));

  if (!hasListEvidence) {
    return null;
  }

  // 1. Determinar ID de lista y nivel (level 1..6)
  let explicitListId: string | null = null;
  let level: number | null = null;

  if (hasMsoListStyle) {
    const listIdMatch = msoListValue.match(/\bl(\d+)\b/i);
    const lfoMatch = msoListValue.match(/\blfo(\d+)\b/i);
    if (listIdMatch) {
      explicitListId = `l${listIdMatch[1]}`;
    } else if (lfoMatch) {
      explicitListId = `lfo${lfoMatch[1]}`;
    }
    const levelMatch = msoListValue.match(/\blevel(\d+)\b/i);
    if (levelMatch) {
      level = Math.max(1, Math.min(6, parseInt(levelMatch[1], 10)));
    }
  }

  const listId = explicitListId || "default";

  // Si no hay levelN explícito en mso-list, inferir del margin-left (solo porque ya sabemos que es lista)
  if (level === null) {
    const marginLeftRaw =
      extractStyleProperty(styleAttr, "margin-left") ||
      extractStyleProperty(styleAttr, "mso-para-margin-left");
    const marginPt = parseCssLengthToPt(marginLeftRaw);
    if (marginPt !== null && marginPt > 0) {
      // En Word, cada nivel suele incrementar 36pt (0.5in) o 18pt-36pt
      if (marginPt <= 42) {
        level = 1;
      } else if (marginPt <= 78) {
        level = 2;
      } else if (marginPt <= 114) {
        level = 3;
      } else {
        level = Math.max(1, Math.min(6, Math.round(marginPt / 36)));
      }
    } else {
      level = 1;
    }
  }

  const memoryKey = `${listId}:level${level}`;

  // 2. Determinar el tipo de lista ('ul' | 'ol') y limpiar los marcadores del DOM
  let detectedType: ListKind | null = null;

  if (/MsoListNumber/i.test(classAttr)) {
    detectedType = "ol";
  } else if (/MsoListBullet/i.test(classAttr)) {
    detectedType = "ul";
  }

  const workClone = el.cloneNode(true) as HTMLElement;

  // Extraer texto e información de fuente de los spans marcadores en el clon y eliminarlos
  let explicitMarkerRemoved = false;
  const cloneMarkerSpans = Array.from(
    workClone.querySelectorAll(
      'span[data-word-list-marker="true"], span[style*="mso-list"]',
    ),
  ) as HTMLElement[];

  for (const span of cloneMarkerSpans) {
    const spanStyle = span.getAttribute("style") || "";
    if (
      span.getAttribute("data-word-list-marker") === "true" ||
      /mso-list\s*:\s*Ignore/i.test(spanStyle)
    ) {
      const markerText = span.textContent || "";
      const fontFamily = extractStyleProperty(spanStyle, "font-family");
      if (detectedType === null && markerText.trim().length > 0) {
        detectedType = classifyMarkerText(markerText, fontFamily);
      }
      span.parentNode?.removeChild(span);
      explicitMarkerRemoved = true;
    }
  }

  // Si había un leadingSymbolSpan (Symbol/Wingdings), eliminarlo también del clon
  if (
    !explicitMarkerRemoved &&
    workClone.firstElementChild?.tagName === "SPAN"
  ) {
    const firstSpan = workClone.firstElementChild as HTMLElement;
    const firstSpanStyle = firstSpan.getAttribute("style") || "";
    const firstSpanFont = extractStyleProperty(firstSpanStyle, "font-family");
    const firstSpanText = (firstSpan.textContent || "").trim();
    if (
      /symbol|wingdings|webdings/i.test(firstSpanFont) &&
      firstSpanText.length > 0 &&
      firstSpanText.length <= 4
    ) {
      detectedType = "ul";
      firstSpan.parentNode?.removeChild(firstSpan);
      explicitMarkerRemoved = true;
      // Si el siguiente nodo es un span espaciador solo con &nbsp;, eliminarlo
      if (
        workClone.firstElementChild?.tagName === "SPAN" &&
        /^[\s\u00A0]+$/.test(workClone.firstElementChild.textContent || "")
      ) {
        workClone.firstElementChild.parentNode?.removeChild(
          workClone.firstElementChild,
        );
      }
    }
  }

  const remainingText = workClone.textContent || "";
  if (!explicitMarkerRemoved) {
    // Solo recurrir a la heurística textual matchLeadingPseudoMarker cuando NO se encontró
    // un span marcador estructural explícito de Word
    const remainingPseudo = matchLeadingPseudoMarker(remainingText);
    if (remainingPseudo) {
      if (detectedType === null) {
        detectedType = remainingPseudo.listType;
      }
      stripLeadingCharactersFromDom(workClone, remainingPseudo.matchedLength);
    } else {
      const leadingWsMatch = remainingText.match(/^[\s\u00A0\t]+/);
      if (leadingWsMatch) {
        stripLeadingCharactersFromDom(workClone, leadingWsMatch[0].length);
      }
    }
  } else {
    // Ya se eliminó el marcador estructural explícito: solo limpiar espacios/NBSP residuales iniciales
    // preservando íntegramente contenidos legítimos como "A. García", "I. Encuentro" o "1. Objetivos"
    const leadingWsMatch = remainingText.match(/^[\s\u00A0\t]+/);
    if (leadingWsMatch) {
      stripLeadingCharactersFromDom(workClone, leadingWsMatch[0].length);
    }
  }

  // Resolver tipo final usando la memoria de la secuencia (listId + level) si no hubo marcador explícito
  let finalType: ListKind;
  if (detectedType !== null) {
    finalType = detectedType;
    listTypeMemory.set(memoryKey, finalType);
  } else if (listTypeMemory.has(memoryKey)) {
    finalType = listTypeMemory.get(memoryKey)!;
  } else {
    finalType = "ul";
    listTypeMemory.set(memoryKey, finalType);
  }

  // Extraer alineación si existe
  const alignStyle = (
    extractStyleProperty(styleAttr, "text-align") ||
    el.getAttribute("align") ||
    ""
  ).toLowerCase();
  const alignment = VALID_ALIGNMENTS.has(alignStyle) ? alignStyle : null;

  return {
    listId: explicitListId,
    level,
    listType: finalType,
    alignment,
    nodes: Array.from(workClone.childNodes),
  };
}

/**
 * Construye una jerarquía HTML semántica y bien anidada (`<ul>`, `<ol>`, `<li>`)
 * a partir de una secuencia consecutiva de `DetectedListItem`.
 * Garantiza que:
 * - Toda sublista (`<ul>` / `<ol>`) esté siempre dentro de un `<li>` padre.
 * - Dos elementos consecutivos con el mismo nivel original de Word (`sourceLevel`) sean siempre hermanos,
 *   incluso cuando existan saltos de nivel huérfanos (ej. nivel 1 -> nivel 3 -> nivel 3).
 * - Dos listas consecutivas con distinto `listId` explícito (`l0` vs `l1`) se separen en listas independientes.
 */
function buildSemanticListTree(
  doc: Document,
  items: DetectedListItem[],
): HTMLElement[] {
  if (items.length === 0) return [];

  const rootLists: HTMLElement[] = [];

  interface StackLevel {
    listEl: HTMLUListElement | HTMLOListElement;
    listType: ListKind;
    listId: string | null;
    sourceLevel: number;
    lastLi: HTMLLIElement | null;
  }

  const stack: StackLevel[] = [];

  for (const item of items) {
    // 1. Si cambia explícitamente la identidad de la lista de Word (ej. l0 -> l1),
    // cerrar por completo la lista activa (incluso si terminó en un subnivel) para iniciar una nueva lista raíz
    if (
      stack.length > 0 &&
      stack[0].listId !== null &&
      item.listId !== null &&
      stack[0].listId !== item.listId
    ) {
      stack.length = 0;
    }

    // 2. Cerrar niveles más profundos cuyo nivel original de Word (sourceLevel) sea mayor al nivel del ítem actual
    while (
      stack.length > 0 &&
      stack[stack.length - 1].sourceLevel > item.level
    ) {
      stack.pop();
    }

    // 3. Si el tope de la pila corresponde al mismo nivel original (sourceLevel === item.level)
    // pero cambió el tipo de lista (ul <-> ol), cerrar ese nivel para abrir una lista hermana del nuevo tipo
    if (
      stack.length > 0 &&
      stack[stack.length - 1].sourceLevel === item.level &&
      stack[stack.length - 1].listType !== item.listType
    ) {
      stack.pop();
    }

    // 4. Si la pila quedó vacía o el ítem actual tiene un nivel original más profundo que el tope de la pila,
    // abrir exactamente un nuevo nivel semántico registrando su `sourceLevel: item.level`
    if (
      stack.length === 0 ||
      stack[stack.length - 1].sourceLevel < item.level
    ) {
      const newListEl = doc.createElement(item.listType);
      if (stack.length === 0) {
        rootLists.push(newListEl);
      } else {
        const parentFrame = stack[stack.length - 1];
        if (!parentFrame.lastLi) {
          const fallbackLi = doc.createElement("li");
          parentFrame.listEl.appendChild(fallbackLi);
          parentFrame.lastLi = fallbackLi;
        }
        parentFrame.lastLi.appendChild(newListEl);
      }
      stack.push({
        listEl: newListEl,
        listType: item.listType,
        listId: item.listId ?? stack[0]?.listId ?? null,
        sourceLevel: item.level,
        lastLi: null,
      });
    }

    // 5. Crear el <li> en el nivel activo y agregar sus nodos hijos
    const currentFrame = stack[stack.length - 1];
    const li = doc.createElement("li");
    if (item.alignment && item.alignment !== "left") {
      li.setAttribute("style", `text-align: ${item.alignment}`);
    }
    for (const child of item.nodes) {
      li.appendChild(child);
    }
    currentFrame.listEl.appendChild(li);
    currentFrame.lastLi = li;
  }

  return rootLists;
}

/**
 * Recorre los contenedores de bloques del documento para transformar secuencias
 * consecutivas de párrafos de lista de Word en árboles `<ul>` / `<ol>` / `<li>`.
 */
function reconstructWordListsInContainer(
  container: HTMLElement,
  listTypeMemory: Map<string, ListKind>,
): void {
  const doc = container.ownerDocument;
  const children = Array.from(container.childNodes);

  let pendingItems: DetectedListItem[] = [];
  let pendingDomElements: HTMLElement[] = [];

  const flushPendingList = () => {
    if (pendingItems.length === 0 || pendingDomElements.length === 0) {
      pendingItems = [];
      pendingDomElements = [];
      return;
    }

    const firstEl = pendingDomElements[0];
    const builtLists = buildSemanticListTree(doc, pendingItems);

    for (const listEl of builtLists) {
      container.insertBefore(listEl, firstEl);
    }
    for (const oldEl of pendingDomElements) {
      if (oldEl.parentNode === container) {
        container.removeChild(oldEl);
      }
    }

    pendingItems = [];
    pendingDomElements = [];
  };

  for (const node of children) {
    // Si es un nodo de texto puramente en blanco entre párrafos de lista de Word, ignorarlo sin romper la secuencia
    if (node.nodeType === Node.TEXT_NODE) {
      if ((node.nodeValue || "").trim() === "") {
        continue;
      }
      flushPendingList();
      continue;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) {
      continue;
    }

    const el = node as HTMLElement;
    const detected = detectAndExtractWordListItem(el, listTypeMemory);

    if (detected) {
      pendingItems.push(detected);
      pendingDomElements.push(el);
    } else {
      flushPendingList();
      // Si es un contenedor estructural (div, blockquote, section, article), procesar recursivamente
      if (
        el.tagName === "DIV" ||
        el.tagName === "BLOCKQUOTE" ||
        el.tagName === "SECTION" ||
        el.tagName === "ARTICLE"
      ) {
        reconstructWordListsInContainer(el, listTypeMemory);
      }
    }
  }

  flushPendingList();
}

/**
 * Repara listas `<ul>` o `<ol>` mal anidadas (como las que exporta Google Docs
 * cuando coloca un `<ul>` o `<ol>` como hijo directo de otro `<ul>` o `<ol>` en vez de dentro del `<li>` anterior).
 */
function repairMalformedHtmlLists(root: HTMLElement): void {
  const doc = root.ownerDocument;
  const lists = Array.from(root.querySelectorAll("ul, ol"));

  for (const list of lists) {
    const children = Array.from(list.childNodes);
    let lastLi: HTMLLIElement | null = null;

    for (const child of children) {
      if (child.nodeType === Node.TEXT_NODE) {
        if ((child.nodeValue || "").trim() === "") {
          list.removeChild(child);
        } else {
          const wrapperLi = doc.createElement("li");
          list.insertBefore(wrapperLi, child);
          wrapperLi.appendChild(child);
          lastLi = wrapperLi;
        }
        continue;
      }

      if (child.nodeType !== Node.ELEMENT_NODE) {
        list.removeChild(child);
        continue;
      }

      const childEl = child as HTMLElement;
      const tag = childEl.tagName.toUpperCase();

      if (tag === "LI") {
        lastLi = childEl as HTMLLIElement;
      } else if (tag === "UL" || tag === "OL") {
        if (!lastLi) {
          lastLi = doc.createElement("li");
          list.insertBefore(lastLi, childEl);
        }
        lastLi.appendChild(childEl);
      } else {
        // Cualquier otro elemento hijo directo de <ul>/<ol> se envuelve en <li>
        const wrapperLi = doc.createElement("li");
        list.insertBefore(wrapperLi, childEl);
        wrapperLi.appendChild(childEl);
        lastLi = wrapperLi;
      }
    }
  }
}

/**
 * Extrae las marcas semánticas inline (strong, em, u, s) expresadas mediante CSS inline
 * en elementos <span>, <font>, <b>, <i> de Google Docs, Word o páginas web.
 */
function extractInlineMarksFromStyle(
  el: HTMLElement,
): Array<"strong" | "em" | "u" | "s"> {
  const styleAttr = el.getAttribute("style") || "";
  if (!styleAttr) return [];

  const marks: Array<"strong" | "em" | "u" | "s"> = [];

  const fontWeight = extractStyleProperty(styleAttr, "font-weight").toLowerCase();
  if (fontWeight) {
    const numericWeight = parseInt(fontWeight, 10);
    if (
      fontWeight === "bold" ||
      fontWeight === "bolder" ||
      (!Number.isNaN(numericWeight) && numericWeight >= 600)
    ) {
      marks.push("strong");
    }
  }

  const fontStyle = extractStyleProperty(styleAttr, "font-style").toLowerCase();
  if (fontStyle === "italic" || fontStyle === "oblique") {
    marks.push("em");
  }

  const textDecoration = (
    extractStyleProperty(styleAttr, "text-decoration") +
    " " +
    extractStyleProperty(styleAttr, "text-decoration-line")
  ).toLowerCase();

  if (textDecoration.includes("underline")) {
    // En Google Docs, los enlaces <a> suelen tener un <span> hijo con color:#1155cc y text-decoration:underline automático
    const isInsideLink = Boolean(el.closest("a[href]"));
    const colorProp = extractStyleProperty(styleAttr, "color").toLowerCase();
    const isDefaultDocsLinkSpan =
      isInsideLink &&
      (colorProp === "#1155cc" ||
        colorProp.replace(/\s+/g, "") === "rgb(17,85,204)");

    if (!isDefaultDocsLinkSpan) {
      marks.push("u");
    }
  }

  if (
    textDecoration.includes("line-through") ||
    textDecoration.includes("strikethrough")
  ) {
    marks.push("s");
  }

  return marks;
}

/**
 * Reemplaza un elemento en el DOM por sus hijos (opcionalmente envueltos en marcas semánticas).
 */
function unwrapElementWithMarks(
  el: HTMLElement,
  marks: Array<"strong" | "em" | "u" | "s"> = [],
): void {
  const doc = el.ownerDocument;
  const parent = el.parentNode;
  if (!parent) return;

  if (marks.length === 0) {
    while (el.firstChild) {
      parent.insertBefore(el.firstChild, el);
    }
    parent.removeChild(el);
    return;
  }

  // Construir cadena de envoltorios semánticos (ej. <strong><em>...</em></strong>)
  const outerWrapper = doc.createElement(marks[0]);
  let currentInner: HTMLElement = outerWrapper;

  for (let i = 1; i < marks.length; i++) {
    const nextWrapper = doc.createElement(marks[i]);
    currentInner.appendChild(nextWrapper);
    currentInner = nextWrapper;
  }

  while (el.firstChild) {
    currentInner.appendChild(el.firstChild);
  }

  parent.insertBefore(outerWrapper, el);
  parent.removeChild(el);
}

/**
 * Valida y normaliza un atributo `href` de enlace según los esquemas permitidos por el backend.
 */
function sanitizeLinkHref(rawHref: string | null): string | null {
  if (!rawHref) return null;
  const trimmed = rawHref.trim();
  if (!trimmed) return null;

  // Bloquear esquemas peligrosos
  if (/^(?:javascript|vbscript|data|file):/i.test(trimmed)) {
    return null;
  }

  // Permitir http, https, mailto, tel, rutas relativas o anclas
  if (/^(?:https?:\/\/|mailto:|tel:|\/|#)/i.test(trimmed)) {
    return trimmed;
  }

  return null;
}

/**
 * Normaliza los espacios especiales, secuencias de `&nbsp;` (`\u00A0`) y tabulaciones
 * dentro de los nodos de texto, conservando los NBSP tipográficos (ej. entre números y unidades).
 */
function normalizeTextNodeWhitespace(text: string): string {
  if (!text) return "";

  let result = text;

  // 1. Convertir saltos de línea de código fuente HTML y tabulaciones en un espacio simple
  result = result.replace(/[\r\n\t]+/g, " ");

  // 2. Proteger NBSP tipográficos legítimos (ej. "100 km", "25 %", "Bs. 50", "Art. 5")
  result = result.replace(
    UNIT_AFTER_NUMBER_REGEX,
    `$1${NBSP_PLACEHOLDER}$2`,
  );
  result = result.replace(
    PREFIX_BEFORE_NUMBER_REGEX,
    `$1${NBSP_PLACEHOLDER}$2`,
  );

  // 3. Colapsar secuencias de 2 o más espacios donde intervenga al menos un NBSP (\u00A0)
  // (evita desbordamientos horizontales en móviles por espaciado artificial de Word)
  result = result.replace(
    /(?:\u00A0[\u00A0 ]+| [\u00A0]+[\u00A0 ]*)/g,
    " ",
  );

  // 4. Convertir NBSP individuales restantes (que no son número+unidad) en espacio normal
  result = result.replace(/\u00A0/g, " ");

  // 5. Colapsar múltiples espacios normales consecutivos en uno solo
  result = result.replace(/ {2,}/g, " ");

  // 6. Restaurar los NBSP tipográficos protegidos
  result = result.replace(new RegExp(NBSP_PLACEHOLDER, "g"), "\u00A0");

  return result;
}

/**
 * Recorre los bloques finales para recortar únicamente los espacios sobrantes al inicio
 * del primer nodo de texto y al final del último nodo de texto de cada bloque,
 * sin eliminar jamás los espacios de separación entre nodos inline hermanos.
 */
function trimBlockBoundaries(root: HTMLElement): void {
  // 1. Eliminar nodos de texto puramente en blanco que sean hijos directos de contenedores de bloques
  const blockContainers = [
    root,
    ...Array.from(root.querySelectorAll("ul, ol, blockquote")),
  ];
  for (const container of blockContainers) {
    for (const child of Array.from(container.childNodes)) {
      if (
        child.nodeType === Node.TEXT_NODE &&
        /^[ \t\r\n]*$/.test(child.nodeValue || "")
      ) {
        container.removeChild(child);
      }
    }
  }

  // 2. Recortar bordes de bloques con contenido inline
  const blocks = Array.from(
    root.querySelectorAll("p, h1, h2, h3, h4, h5, h6, li"),
  );

  for (const block of blocks) {
    // Eliminar nodos de texto vacíos o solo espacios al inicio del bloque
    while (
      block.firstChild &&
      block.firstChild.nodeType === Node.TEXT_NODE &&
      /^[ \t\r\n]*$/.test(block.firstChild.nodeValue || "")
    ) {
      block.removeChild(block.firstChild);
    }

    // Primer nodo de texto del bloque (si no hay un <br> antes)
    let firstChild: Node | null = block.firstChild;
    while (
      firstChild &&
      firstChild.nodeType === Node.ELEMENT_NODE &&
      firstChild.nodeName !== "BR" &&
      firstChild.nodeName !== "UL" &&
      firstChild.nodeName !== "OL" &&
      firstChild.firstChild
    ) {
      firstChild = firstChild.firstChild;
    }
    if (firstChild && firstChild.nodeType === Node.TEXT_NODE) {
      firstChild.nodeValue = (firstChild.nodeValue || "").replace(/^[ \t\r\n]+/, "");
    }

    // Si es un <li> que contiene una sublista <ul>/<ol>, recortar el nodo de texto previo a la sublista
    if (block.tagName === "LI") {
      for (const child of Array.from(block.childNodes)) {
        if (
          child.nodeType === Node.ELEMENT_NODE &&
          (child.nodeName === "UL" || child.nodeName === "OL")
        ) {
          let prev = child.previousSibling;
          while (
            prev &&
            prev.nodeType === Node.TEXT_NODE &&
            /^[ \t\r\n]*$/.test(prev.nodeValue || "")
          ) {
            const toRemove = prev;
            prev = prev.previousSibling;
            block.removeChild(toRemove);
          }
          if (prev && prev.nodeType === Node.TEXT_NODE) {
            prev.nodeValue = (prev.nodeValue || "").replace(/[ \t\r\n]+$/, "");
          }
        }
      }
    }

    // Eliminar nodos de texto vacíos o solo espacios al final del bloque
    while (
      block.lastChild &&
      block.lastChild.nodeType === Node.TEXT_NODE &&
      /^[ \t\r\n]*$/.test(block.lastChild.nodeValue || "")
    ) {
      block.removeChild(block.lastChild);
    }

    // Último nodo de texto del bloque (si no hay un <br> ni sublista <ul>/<ol> después)
    let lastChild: Node | null = block.lastChild;
    while (
      lastChild &&
      lastChild.nodeType === Node.ELEMENT_NODE &&
      lastChild.nodeName !== "BR" &&
      lastChild.nodeName !== "UL" &&
      lastChild.nodeName !== "OL" &&
      lastChild.lastChild
    ) {
      lastChild = lastChild.lastChild;
    }
    if (lastChild && lastChild.nodeType === Node.TEXT_NODE) {
      lastChild.nodeValue = (lastChild.nodeValue || "").replace(/[ \t\r\n]+$/, "");
    }
  }
}

/**
 * Normaliza los elementos del DOM (en profundidad, de adentro hacia afuera),
 * preservando formato editorial útil y eliminando estilos innecesarios y etiquetas no permitidas.
 */
function normalizeDomElementsBottomUp(root: HTMLElement): void {
  const doc = root.ownerDocument;

  // 1. Eliminar todos los elementos prohibidos o peligrosos
  const forbidden = Array.from(
    root.querySelectorAll(FORBIDDEN_ELEMENTS_SELECTOR),
  );
  for (const el of forbidden) {
    el.parentNode?.removeChild(el);
  }

  // 2. Reemplazar spans de tabulación de Word (`mso-tab-count`) y marcadores residuales
  const allSpans = Array.from(root.querySelectorAll("span"));
  for (const span of allSpans) {
    const styleAttr = span.getAttribute("style") || "";
    if (span.getAttribute("data-word-list-marker") === "true") {
      span.parentNode?.removeChild(span);
      continue;
    }
    if (/mso-tab-count\s*:/i.test(styleAttr)) {
      const spaceNode = doc.createTextNode(" ");
      span.parentNode?.replaceChild(spaceNode, span);
    }
  }

  // 3. Procesar todos los elementos en orden post-order (hijos antes que padres)
  const elements = Array.from(root.querySelectorAll("*")).reverse() as HTMLElement[];

  for (const el of elements) {
    if (!el.parentNode) continue;

    const tag = el.tagName.toUpperCase();
    const styleAttr = el.getAttribute("style") || "";
    const idAttr = el.getAttribute("id") || "";
    const classAttr = el.getAttribute("class") || "";

    // 3.1. Caso especial Google Docs: <b id="docs-internal-guid-..." style="font-weight:normal">
    if (tag === "B" || tag === "STRONG") {
      const fw = extractStyleProperty(styleAttr, "font-weight").toLowerCase();
      const isNormalWeight = fw === "normal" || fw === "400" || fw === "lighter";
      const isDocsWrapper = idAttr.startsWith("docs-internal-guid-");

      if (isNormalWeight || (isDocsWrapper && fw !== "bold" && fw !== "700")) {
        const otherMarks = extractInlineMarksFromStyle(el).filter(
          (m) => m !== "strong",
        );
        unwrapElementWithMarks(el, otherMarks);
        continue;
      }

      // Convertir <b> legítimo en <strong> y preservar cualquier marca adicional de su style
      const extraMarks = extractInlineMarksFromStyle(el).filter(
        (m) => m !== "strong",
      );
      unwrapElementWithMarks(el, ["strong", ...extraMarks]);
      continue;
    }

    // 3.2. Etiquetas <i> / <em>
    if (tag === "I" || tag === "EM") {
      const fs = extractStyleProperty(styleAttr, "font-style").toLowerCase();
      if (fs === "normal") {
        const otherMarks = extractInlineMarksFromStyle(el).filter(
          (m) => m !== "em",
        );
        unwrapElementWithMarks(el, otherMarks);
        continue;
      }
      const extraMarks = extractInlineMarksFromStyle(el).filter(
        (m) => m !== "em",
      );
      unwrapElementWithMarks(el, ["em", ...extraMarks]);
      continue;
    }

    // 3.3. Etiquetas <u> / <ins>
    if (tag === "U" || tag === "INS") {
      const extraMarks = extractInlineMarksFromStyle(el).filter(
        (m) => m !== "u",
      );
      unwrapElementWithMarks(el, ["u", ...extraMarks]);
      continue;
    }

    // 3.4. Etiquetas <s> / <strike> / <del>
    if (tag === "S" || tag === "STRIKE" || tag === "DEL") {
      const extraMarks = extractInlineMarksFromStyle(el).filter(
        (m) => m !== "s",
      );
      unwrapElementWithMarks(el, ["s", ...extraMarks]);
      continue;
    }

    // 3.5. Etiquetas <span>, <font>, <mark>, <sub>, <sup>, <code>, <small>, <big>
    if (
      tag === "SPAN" ||
      tag === "FONT" ||
      tag === "MARK" ||
      tag === "SUB" ||
      tag === "SUP" ||
      tag === "CODE" ||
      tag === "SMALL" ||
      tag === "BIG" ||
      tag === "ABBR" ||
      tag === "CITE" ||
      tag === "Q"
    ) {
      const marks = extractInlineMarksFromStyle(el);
      unwrapElementWithMarks(el, marks);
      continue;
    }

    // 3.6. Enlaces <a>
    if (tag === "A") {
      const safeHref = sanitizeLinkHref(el.getAttribute("href"));
      if (!safeHref) {
        unwrapElementWithMarks(el, extractInlineMarksFromStyle(el));
        continue;
      }

      const target = el.getAttribute("target");
      // Limpiar todos los atributos del enlace antes de reasignar solo los permitidos
      for (const attr of Array.from(el.attributes)) {
        el.removeAttribute(attr.name);
      }
      el.setAttribute("href", safeHref);
      if (target === "_blank") {
        el.setAttribute("target", "_blank");
        el.setAttribute("rel", "noopener noreferrer");
      }
      continue;
    }

    // 3.7. Saltos de línea <br>
    if (tag === "BR") {
      for (const attr of Array.from(el.attributes)) {
        el.removeAttribute(attr.name);
      }
      continue;
    }

    // 3.8. Párrafos y encabezados de Word con clase MsoHeading / MsoTitle / MsoQuote
    if (tag === "P" || /^H[1-6]$/.test(tag) || tag === "BLOCKQUOTE") {
      // Detectar si un <p> de Word tiene estilo de cita o encabezado por su clase Mso*
      let targetTag = tag;
      if (tag === "P") {
        const headingClassMatch = classAttr.match(/\bMsoHeading(\d)\b/i);
        if (headingClassMatch) {
          const lvl = Math.max(1, Math.min(6, parseInt(headingClassMatch[1], 10)));
          targetTag = `H${lvl}`;
        } else if (/\bMsoTitle\b/i.test(classAttr)) {
          targetTag = "H1";
        } else if (/\bMsoSubtitle\b/i.test(classAttr)) {
          targetTag = "H2";
        } else if (/\bMso(?:Intense)?Quote\b/i.test(classAttr)) {
          targetTag = "BLOCKQUOTE";
        }
      }

      const alignRaw = (
        extractStyleProperty(styleAttr, "text-align") ||
        el.getAttribute("align") ||
        ""
      ).toLowerCase();
      const validAlign = VALID_ALIGNMENTS.has(alignRaw) ? alignRaw : null;

      // Extraer marcas inline si el párrafo entero de Word tenía font-weight:bold o font-style:italic en el <p>
      const blockInlineMarks =
        targetTag === "P" ? extractInlineMarksFromStyle(el) : [];

      let targetEl = el;
      if (targetTag !== tag) {
        const replacement = doc.createElement(targetTag.toLowerCase());
        if (targetTag === "BLOCKQUOTE") {
          const innerP = doc.createElement("p");
          while (el.firstChild) {
            innerP.appendChild(el.firstChild);
          }
          if (validAlign && validAlign !== "left") {
            innerP.setAttribute("style", `text-align: ${validAlign}`);
          }
          replacement.appendChild(innerP);
        } else {
          while (el.firstChild) {
            replacement.appendChild(el.firstChild);
          }
        }
        el.parentNode.replaceChild(replacement, el);
        targetEl = replacement;
      } else {
        // Limpiar todos los atributos (class="MsoNormal", style="mso-*", id, lang, etc.)
        for (const attr of Array.from(targetEl.attributes)) {
          targetEl.removeAttribute(attr.name);
        }
      }

      if (
        blockInlineMarks.length > 0 &&
        targetEl.childNodes.length > 0 &&
        targetTag === "P"
      ) {
        const outerMark = doc.createElement(blockInlineMarks[0]);
        let currMark = outerMark;
        for (let i = 1; i < blockInlineMarks.length; i++) {
          const nextMark = doc.createElement(blockInlineMarks[i]);
          currMark.appendChild(nextMark);
          currMark = nextMark;
        }
        while (targetEl.firstChild) {
          currMark.appendChild(targetEl.firstChild);
        }
        targetEl.appendChild(outerMark);
      }

      if (validAlign && validAlign !== "left" && targetTag !== "BLOCKQUOTE") {
        targetEl.setAttribute("style", `text-align: ${validAlign}`);
      }
      continue;
    }

    // 3.9. Elementos de lista <ul>, <ol>, <li>
    if (tag === "UL" || tag === "OL") {
      for (const attr of Array.from(el.attributes)) {
        el.removeAttribute(attr.name);
      }
      continue;
    }

    if (tag === "LI") {
      const alignRaw = (
        extractStyleProperty(styleAttr, "text-align") ||
        el.getAttribute("align") ||
        ""
      ).toLowerCase();
      const validAlign = VALID_ALIGNMENTS.has(alignRaw) ? alignRaw : null;

      for (const attr of Array.from(el.attributes)) {
        el.removeAttribute(attr.name);
      }

      // Si Google Docs o Word envolvió el contenido de un <li> en un único <p>, desenvolver el <p>
      // para evitar márgenes dobles dentro de listas simples, conservando sublistas <ul>/<ol>
      const elementChildren = Array.from(el.children);
      if (
        elementChildren.length >= 1 &&
        elementChildren.every(
          (child) =>
            child.tagName === "P" ||
            child.tagName === "UL" ||
            child.tagName === "OL",
        )
      ) {
        const pChildren = elementChildren.filter((c) => c.tagName === "P");
        if (pChildren.length === 1) {
          const singleP = pChildren[0] as HTMLElement;
          const pAlign = extractStyleProperty(
            singleP.getAttribute("style") || "",
            "text-align",
          ).toLowerCase();
          if (!validAlign && VALID_ALIGNMENTS.has(pAlign) && pAlign !== "left") {
            el.setAttribute("style", `text-align: ${pAlign}`);
          }
          unwrapElementWithMarks(singleP, []);
        }
      }

      if (validAlign && validAlign !== "left" && !el.hasAttribute("style")) {
        el.setAttribute("style", `text-align: ${validAlign}`);
      }
      continue;
    }

    // 3.10. Contenedores genéricos (<div>, <section>, <article>, <header>, <footer>, <main>, <pre>, etc.)
    if (
      tag === "DIV" ||
      tag === "SECTION" ||
      tag === "ARTICLE" ||
      tag === "HEADER" ||
      tag === "FOOTER" ||
      tag === "MAIN" ||
      tag === "ASIDE" ||
      tag === "PRE"
    ) {
      const hasBlockChildren = Array.from(el.children).some((child) =>
        BLOCK_TAGS.has(child.tagName.toUpperCase()),
      );

      if (hasBlockChildren) {
        // Es un wrapper alrededor de bloques: desenvolverlo
        unwrapElementWithMarks(el, []);
      } else {
        // Es un bloque de texto representado con <div>: convertirlo en <p>
        const alignRaw = (
          extractStyleProperty(styleAttr, "text-align") ||
          el.getAttribute("align") ||
          ""
        ).toLowerCase();
        const validAlign = VALID_ALIGNMENTS.has(alignRaw) ? alignRaw : null;

        const p = doc.createElement("p");
        if (validAlign && validAlign !== "left") {
          p.setAttribute("style", `text-align: ${validAlign}`);
        }
        while (el.firstChild) {
          p.appendChild(el.firstChild);
        }
        el.parentNode.replaceChild(p, el);
      }
      continue;
    }

    // 3.11. Cualquier otra etiqueta no admitida en esta fase (<table>, <hr>, <img>, etc.):
    // Si es <hr> o <img> vacío, eliminarlo; si tiene texto (ej. celdas de tabla), desenvolver para no perder contenido
    if (tag === "HR" || tag === "IMG") {
      el.parentNode.removeChild(el);
      continue;
    }

    unwrapElementWithMarks(el, []);
  }
}

/**
 * Elimina párrafos vacíos artificiales generados por Word o Google Docs
 * (ej. `<p></p>`, `<p>&nbsp;</p>`) cuando son meros separadores entre bloques,
 * y fusiona marcas adyacentes idénticas.
 */
function cleanupEmptyBlocksAndNormalizeWhitespace(root: HTMLElement): void {
  const doc = root.ownerDocument;

  // 0. Limpiar nodos de texto que son únicamente saltos de línea/indentación del código fuente HTML
  // en los bordes internos de elementos inline (ej. entre <a> y <span>) o cuando el hermano adyacente ya tiene espacio
  const preWalker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const indentationNodesToRemove: Text[] = [];
  let preNode = preWalker.nextNode() as Text | null;
  while (preNode) {
    const val = preNode.nodeValue || "";
    if (/^[\r\n]+[ \t\r\n]*$/.test(val)) {
      const prev = preNode.previousSibling;
      const next = preNode.nextSibling;
      const prevEndsWithSpace =
        !prev || /[ \t\u00A0\r\n]$/.test(prev.textContent || "");
      const nextStartsWithSpace =
        !next || /^[ \t\u00A0\r\n]/.test(next.textContent || "");

      if (prevEndsWithSpace || nextStartsWithSpace) {
        indentationNodesToRemove.push(preNode);
      }
    }
    preNode = preWalker.nextNode() as Text | null;
  }
  for (const node of indentationNodesToRemove) {
    node.parentNode?.removeChild(node);
  }

  // Fusionar nodos de texto adyacentes que quedaron tras desenvolver spans
  root.normalize();

  // 1. Normalizar espacios y NBSP en todos los nodos de texto
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let textNode = walker.nextNode() as Text | null;
  while (textNode) {
    textNode.nodeValue = normalizeTextNodeWhitespace(textNode.nodeValue || "");
    textNode = walker.nextNode() as Text | null;
  }

  // 2. Recortar espacios iniciales/finales en los bordes de cada bloque
  trimBlockBoundaries(root);

  // 3. Eliminar elementos inline vacíos (<strong></strong>, <em></em>, <u></u>, <s></s>, <a></a>)
  const inlineEls = Array.from(
    root.querySelectorAll("strong, em, u, s, a"),
  ).reverse();
  for (const inlineEl of inlineEls) {
    if (
      (inlineEl.textContent || "") === "" &&
      inlineEl.querySelectorAll("br").length === 0
    ) {
      inlineEl.parentNode?.removeChild(inlineEl);
    }
  }

  // 4. Re-normalizar nodos de texto por si se eliminaron elementos inline vacíos y volver a recortar bordes
  root.normalize();
  const secondWalker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let secondTextNode = secondWalker.nextNode() as Text | null;
  while (secondTextNode) {
    secondTextNode.nodeValue = normalizeTextNodeWhitespace(
      secondTextNode.nodeValue || "",
    );
    secondTextNode = secondWalker.nextNode() as Text | null;
  }
  trimBlockBoundaries(root);

  // 5. Eliminar párrafos completamente vacíos o que solo contenían espacios/NBSP de plantilla de Word
  const paragraphs = Array.from(root.querySelectorAll("p"));
  if (paragraphs.length > 1 || root.children.length > 1) {
    for (const p of paragraphs) {
      const hasText = (p.textContent || "").trim().length > 0;
      const hasBr = p.querySelector("br") !== null;
      if (!hasText && !hasBr) {
        p.parentNode?.removeChild(p);
      }
    }
  }
}

/**
 * Función principal para transformar HTML pegado desde el portapapeles
 * antes de ser procesado por el parser de ProseMirror / TipTap.
 */
export function transformPastedHTML(rawHtml: string): string {
  if (!rawHtml || typeof rawHtml !== "string") {
    return "";
  }

  const preprocessed = preprocessRawClipboardHtml(rawHtml);
  if (!preprocessed.trim()) {
    return "";
  }

  if (typeof DOMParser === "undefined") {
    return preprocessed;
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(preprocessed, "text/html");
  const body = doc.body;
  if (!body) {
    return "";
  }

  // 1. Desenvolver de forma temprana cualquier wrapper raíz de Google Docs (<b id="docs-internal-guid-...">)
  // que envuelva bloques (<p>, <ul>, <ol>, <h1>-<h6>) para que los bloques queden al nivel de body
  const docsGuidWrappers = Array.from(
    body.querySelectorAll('[id^="docs-internal-guid-"]'),
  ) as HTMLElement[];
  for (const wrapper of docsGuidWrappers) {
    const tag = wrapper.tagName.toUpperCase();
    if (tag === "B" || tag === "STRONG" || tag === "SPAN" || tag === "DIV") {
      const hasBlockDescendants = Array.from(wrapper.children).some((child) =>
        BLOCK_TAGS.has(child.tagName.toUpperCase()),
      );
      const fw = extractStyleProperty(
        wrapper.getAttribute("style") || "",
        "font-weight",
      ).toLowerCase();
      if (hasBlockDescendants || fw === "normal" || fw === "400" || tag === "SPAN") {
        unwrapElementWithMarks(wrapper, []);
      }
    }
  }

  // 2. Reconstruir listas de Word (<p class="MsoListParagraph" style="mso-list:...">) en <ul>, <ol>, <li>
  const listTypeMemory = new Map<string, ListKind>();
  reconstructWordListsInContainer(body, listTypeMemory);

  // 3. Normalizar elementos, marcas inline de <span style="...">, encabezados, citas, enlaces y alineaciones
  normalizeDomElementsBottomUp(body);

  // 4. Reparar listas HTML mal anidadas (ej. <ul> hijo directo de <ul> en Google Docs)
  repairMalformedHtmlLists(body);

  // 5. Normalizar espacios especiales (&nbsp;, \u00A0, tabs) y limpiar bloques vacíos residuales
  cleanupEmptyBlocksAndNormalizeWhitespace(body);

  return body.innerHTML.trim();
}
