/**
 * Generador autónomo de PDF para el Manual Visual de Usuario del DocumentEditor (Gestión360).
 *
 * Convierte el conjunto modular de capítulos Markdown (`chapters/*.md`) y sus capturas reales
 * (`assets/**`) en un documento PDF navegable con portada, tabla de contenidos e imágenes embebidas,
 * sin requerir dependencias externas adicionales en `package.json`.
 *
 * Uso:
 *   node docs/user-guides/document-editor/scripts/build-pdf.mjs
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GUIDE_ROOT = path.resolve(__dirname, "..");
const CHAPTERS_DIR = path.join(GUIDE_ROOT, "chapters");
const OUTPUT_PDF = path.join(GUIDE_ROOT, "Manual-Usuario-DocumentEditor.pdf");

const CHAPTER_FILES = [
  "01-introduccion.md",
  "02-interfaz.md",
  "03-texto-y-formato.md",
  "04-imagenes.md",
  "05-galerias.md",
  "06-columnas.md",
  "07-videos.md",
  "08-guardado-y-recuperacion.md",
  "09-vista-previa-y-publicacion.md",
  "10-problemas-frecuentes.md",
  "11-buenas-practicas.md",
];

function findPlaywright() {
  const require = createRequire(import.meta.url);
  const candidates = ["playwright", "playwright-core"];
  for (const name of candidates) {
    try {
      return require(name);
    } catch {
      // Continuar buscando
    }
  }

  // Fallback para cachés locales de npx en Windows/Linux/macOS
  const npxCacheRoot =
    process.platform === "win32"
      ? path.join(process.env.LOCALAPPDATA || "", "npm-cache", "_npx")
      : path.join(os.homedir(), ".npm", "_npx");

  if (fs.existsSync(npxCacheRoot)) {
    for (const entry of fs.readdirSync(npxCacheRoot)) {
      const candidate = path.join(npxCacheRoot, entry, "node_modules", "playwright");
      if (fs.existsSync(candidate)) {
        return require(candidate);
      }
    }
  }

  throw new Error(
    "No se encontró Playwright en node_modules ni en caché local. Instala playwright o ejecútalo con npx playwright.",
  );
}

function findChromeExecutable() {
  const candidates = [
    process.env.CHROME_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ].filter(Boolean);

  return candidates.find((p) => fs.existsSync(p));
}

function escapeHtml(text) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatInline(raw, baseDir) {
  let out = escapeHtml(raw);
  // Código inline
  out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
  // Enlaces Markdown [texto](href)
  out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, label, href) => {
    if (href.startsWith("./") && href.endsWith(".md")) {
      const slug = path.basename(href, ".md");
      return `<a href="#cap-${slug}">${label}</a>`;
    }
    if (href.startsWith("../")) {
      const absTarget = path.resolve(baseDir, href);
      return `<a href="${pathToFileURL(absTarget).href}">${label}</a>`;
    }
    return `<a href="${href}">${label}</a>`;
  });
  // Negrita y cursiva
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  return out;
}

function markdownToHtml(md, chapterDir) {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const out = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Bloques de código
    if (line.trim().startsWith("```")) {
      const codeLines = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(escapeHtml(lines[i]));
        i++;
      }
      out.push(`<pre><code>${codeLines.join("\n")}</code></pre>`);
      i++;
      continue;
    }

    // Separadores horizontales y navegación inferior de capítulos
    if (/^---+\s*$/.test(line)) {
      out.push("<hr />");
      i++;
      continue;
    }

    // Omitir barra de navegación inferior entre archivos dentro del PDF continuo
    if (/^\*\*(Anterior|Siguiente)/.test(line.trim())) {
      i++;
      continue;
    }

    // Encabezados
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(line);
    if (headingMatch) {
      const level = headingMatch[1].length;
      out.push(`<h${level}>${formatInline(headingMatch[2], chapterDir)}</h${level}>`);
      i++;
      continue;
    }

    // Imágenes con posible pie en cursiva inmediatamente debajo (*Figura ...*)
    const imgMatch = /^!\[([^\]]*)\]\(([^)]+)\)\s*$/.exec(line.trim());
    if (imgMatch) {
      const altText = imgMatch[1];
      const imgPath = path.resolve(chapterDir, imgMatch[2]);
      const imgSrc = pathToFileURL(imgPath).href;
      let captionHtml = "";
      if (i + 1 < lines.length && /^\*[^*].+\*\s*$/.test(lines[i + 1].trim())) {
        const capRaw = lines[i + 1].trim().slice(1, -1);
        captionHtml = `<figcaption>${formatInline(capRaw, chapterDir)}</figcaption>`;
        i++;
      }
      out.push(
        `<figure><img src="${imgSrc}" alt="${escapeHtml(altText)}" />${captionHtml}</figure>`,
      );
      i++;
      continue;
    }

    // Tablas Markdown
    if (line.trim().startsWith("|") && i + 1 < lines.length && /^\|[\s|:-]+\|\s*$/.test(lines[i + 1].trim())) {
      const parseRow = (rowStr) =>
        rowStr
          .trim()
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => formatInline(c.trim(), chapterDir));

      const headers = parseRow(line);
      i += 2; // saltar header y separador
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        rows.push(parseRow(lines[i]));
        i++;
      }
      out.push(
        `<table><thead><tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr></thead>` +
          `<tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`,
      );
      continue;
    }

    // Alertas GitHub o Blockquotes
    if (line.trim().startsWith(">")) {
      const quoteLines = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].replace(/^\s*>\s?/, ""));
        i++;
      }
      const first = quoteLines[0] || "";
      const alertMatch = /^\[!(TIP|IMPORTANT|NOTE|WARNING)\]\s*(.*)$/.exec(first.trim());
      if (alertMatch) {
        const kind = alertMatch[1].toLowerCase();
        const label =
          kind === "tip"
            ? "Consejo"
            : kind === "important"
              ? "Importante"
              : kind === "warning"
                ? "Advertencia"
                : "Nota";
        const body = [alertMatch[2], ...quoteLines.slice(1)]
          .filter(Boolean)
          .map((l) => formatInline(l, chapterDir))
          .join(" ");
        out.push(`<div class="callout callout-${kind}"><strong>${label}:</strong> ${body}</div>`);
      } else {
        out.push(
          `<blockquote>${quoteLines.map((l) => formatInline(l, chapterDir)).join(" ")}</blockquote>`,
        );
      }
      continue;
    }

    // Listas desordenadas o numeradas (con soporte básico de 1 nivel de sublistas)
    if (/^\s*(?:-|\*|\d+\.)\s+/.test(line)) {
      const isOrdered = /^\s*\d+\.\s+/.test(line);
      const tag = isOrdered ? "ol" : "ul";
      const items = [];
      while (i < lines.length && /^\s*(?:-|\*|\d+\.)\s+/.test(lines[i])) {
        const current = lines[i];
        const indent = current.search(/\S/);
        const content = current.replace(/^\s*(?:-|\*|\d+\.)\s+/, "");
        if (indent >= 2 && items.length > 0) {
          items[items.length - 1].sub.push(formatInline(content, chapterDir));
        } else {
          items.push({ text: formatInline(content, chapterDir), sub: [] });
        }
        i++;
      }
      const htmlItems = items
        .map((it) => {
          const subHtml = it.sub.length
            ? `<ul>${it.sub.map((s) => `<li>${s}</li>`).join("")}</ul>`
            : "";
          return `<li>${it.text}${subHtml}</li>`;
        })
        .join("");
      out.push(`<${tag}>${htmlItems}</${tag}>`);
      continue;
    }

    // Líneas vacías
    if (!line.trim()) {
      i++;
      continue;
    }

    // Párrafos
    const paraLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,4}|>|\||```|---|\s*(?:-|\*|\d+\.)\s|!\[)/.test(lines[i]) &&
      !/^\*\*(Anterior|Siguiente)/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    if (paraLines.length > 0) {
      out.push(`<p>${formatInline(paraLines.join(" "), chapterDir)}</p>`);
      continue;
    }

    // Salvaguarda: nunca quedar atrapado en una línea no reconocida
    out.push(`<p>${formatInline(line.trim(), chapterDir)}</p>`);
    i++;
  }

  return out.join("\n");
}

function buildHtmlDocument() {
  const tocEntries = [];
  const sectionsHtml = [];

  for (const filename of CHAPTER_FILES) {
    const filePath = path.join(CHAPTERS_DIR, filename);
    const md = fs.readFileSync(filePath, "utf8");
    const slug = path.basename(filename, ".md");
    const firstHeading = /^#\s+(.+)$/m.exec(md)?.[1]?.trim() || slug;
    tocEntries.push({ id: `cap-${slug}`, title: firstHeading });
    const body = markdownToHtml(md, CHAPTERS_DIR);
    sectionsHtml.push(`<section id="cap-${slug}" class="chapter">${body}</section>`);
  }

  const tocHtml = tocEntries
    .map((entry) => `<li><a href="#${entry.id}">${escapeHtml(entry.title)}</a></li>`)
    .join("\n");

  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Manual Visual de Usuario — DocumentEditor Gestión360</title>
  <style>
    @page {
      size: A4;
      margin: 20mm 16mm 20mm 16mm;
    }
    * { box-sizing: border-box; }
    body {
      font-family: "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, sans-serif;
      color: #0f172a;
      font-size: 10.5pt;
      line-height: 1.55;
      margin: 0;
    }
    .cover {
      min-height: 240mm;
      display: flex;
      flex-direction: column;
      justify-content: center;
      padding: 24mm 12mm;
      border: 1px solid #cbd5e1;
      border-radius: 14px;
      background: linear-gradient(155deg, #f8fafc 0%, #eff6ff 60%, #e0f2fe 100%);
      page-break-after: always;
    }
    .cover-badge {
      display: inline-block;
      align-self: flex-start;
      padding: 4px 12px;
      border-radius: 999px;
      background: #1d4ed8;
      color: #fff;
      font-size: 9pt;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      margin-bottom: 14px;
    }
    .cover h1 {
      font-size: 26pt;
      line-height: 1.18;
      margin: 0 0 10px 0;
      color: #0f172a;
      border: none;
    }
    .cover-subtitle {
      font-size: 13pt;
      color: #334155;
      margin: 0 0 28px 0;
    }
    .cover-meta {
      margin-top: 24px;
      padding-top: 16px;
      border-top: 1px solid #cbd5e1;
      font-size: 10pt;
      color: #475569;
    }
    .toc-page {
      page-break-after: always;
    }
    .toc-page h2 {
      border-bottom: 2px solid #1d4ed8;
      padding-bottom: 6px;
      margin-top: 0;
    }
    .toc-list {
      list-style: none;
      padding: 0;
      margin: 14px 0;
    }
    .toc-list li {
      padding: 6px 0;
      border-bottom: 1px dashed #e2e8f0;
      font-size: 11pt;
    }
    .toc-list a {
      color: #1e40af;
      text-decoration: none;
      font-weight: 600;
    }
    .chapter {
      page-break-before: always;
    }
    h1 {
      font-size: 18pt;
      color: #0f172a;
      border-bottom: 2px solid #1d4ed8;
      padding-bottom: 6px;
      margin: 0 0 12px 0;
    }
    h2 {
      font-size: 13pt;
      color: #1e3a8a;
      margin: 18px 0 8px 0;
      page-break-after: avoid;
    }
    h3 {
      font-size: 11pt;
      color: #334155;
      margin: 14px 0 6px 0;
      page-break-after: avoid;
    }
    p { margin: 6px 0 10px 0; }
    ul, ol { margin: 6px 0 10px 0; padding-left: 20px; }
    li { margin: 3px 0; }
    code {
      background: #f1f5f9;
      border: 1px solid #e2e8f0;
      border-radius: 4px;
      padding: 1px 4px;
      font-family: Consolas, "Courier New", monospace;
      font-size: 9pt;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 10px 0 14px 0;
      font-size: 9.2pt;
      break-inside: avoid;
    }
    th, td {
      border: 1px solid #cbd5e1;
      padding: 6px 8px;
      text-align: left;
      vertical-align: top;
    }
    th {
      background: #f1f5f9;
      color: #0f172a;
      font-weight: 700;
    }
    figure {
      margin: 12px auto 16px auto;
      padding: 8px;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      background: #f8fafc;
      text-align: center;
      break-inside: avoid;
    }
    figure img {
      max-width: 100%;
      max-height: 112mm;
      height: auto;
      border-radius: 4px;
      display: block;
      margin: 0 auto;
    }
    figcaption {
      margin-top: 6px;
      font-size: 8.8pt;
      color: #475569;
      font-style: italic;
    }
    .callout {
      padding: 9px 12px;
      border-left: 4px solid #2563eb;
      background: #eff6ff;
      border-radius: 6px;
      margin: 10px 0 14px 0;
      font-size: 9.8pt;
      break-inside: avoid;
    }
    .callout-important, .callout-warning {
      border-left-color: #d97706;
      background: #fffbeb;
    }
    hr {
      border: none;
      border-top: 1px solid #e2e8f0;
      margin: 12px 0;
    }
    a { color: #1d4ed8; }
  </style>
</head>
<body>
  <div class="cover">
    <span class="cover-badge">Gestión360 · Sistema de Gestión CAN</span>
    <h1>Manual Visual de Usuario del DocumentEditor</h1>
    <p class="cover-subtitle">Guía operativa completa para redactar, ilustrar, previsualizar y publicar noticias institucionales en el CMS de Gestión360.</p>
    <div class="cover-meta">
      <div><strong>Módulo:</strong> CMS de Noticias / DocumentEditor</div>
      <div><strong>Versión documental:</strong> Fase 6.1 (pulido visual; basada en funcionalidades verificadas hasta Fase 5.5.2)</div>
      <div><strong>Fecha de compilación:</strong> ${new Date().toISOString().slice(0, 10)}</div>
      <div><strong>Fuente editable:</strong> docs/user-guides/document-editor/chapters/</div>
    </div>
  </div>

  <div class="toc-page">
    <h2>Índice General</h2>
    <ul class="toc-list">
      ${tocHtml}
    </ul>
  </div>

  ${sectionsHtml.join("\n")}
</body>
</html>`;
}

async function main() {
  console.log("Compilando capítulos Markdown...");
  const { chromium } = findPlaywright();
  const html = buildHtmlDocument();
  const tmpHtml = path.join(os.tmpdir(), `gestion360-doc-editor-manual-${Date.now()}.html`);
  fs.writeFileSync(tmpHtml, html, "utf8");

  console.log("Lanzando Chromium para generar PDF...");
  const execPath = findChromeExecutable();
  const browser = await chromium.launch({
    ...(execPath ? { executablePath: execPath } : {}),
    headless: true,
    args: ["--no-sandbox", "--disable-gpu"],
  });

  try {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(tmpHtml).href, { waitUntil: "load" });
    await page.pdf({
      path: OUTPUT_PDF,
      format: "A4",
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate:
        '<div style="font-size:8px;color:#64748b;width:100%;padding:0 16mm;display:flex;justify-content:space-between;"><span>Gestión360 · Manual Visual del DocumentEditor</span><span>CMS de Noticias</span></div>',
      footerTemplate:
        '<div style="font-size:8px;color:#64748b;width:100%;padding:0 16mm;display:flex;justify-content:space-between;"><span>Club Atlético Nacional</span><span>Página <span class="pageNumber"></span> de <span class="totalPages"></span></span></div>',
      margin: {
        top: "20mm",
        right: "16mm",
        bottom: "20mm",
        left: "16mm",
      },
    });
    console.log(`PDF generado correctamente: ${OUTPUT_PDF}`);
  } finally {
    await browser.close();
    fs.rmSync(tmpHtml, { force: true });
  }
}

main().catch((err) => {
  console.error("Error al generar el PDF del manual:", err);
  process.exit(1);
});
