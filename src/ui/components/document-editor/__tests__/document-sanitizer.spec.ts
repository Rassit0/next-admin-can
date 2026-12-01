/**
 * Suite de Pruebas de Seguridad XSS para Sanitizador Centralizado (Fase 4.4.2.1).
 *
 * Valida la mitigación de vectores de ataque XSS, neutralización de eventos on*,
 * rechazo de esquemas ejecutables (javascript, vbscript, data), evasiones con
 * entidades/namespaces/mayúsculas/HTML truncado, consistencia SSR y preservación
 * de elementos editoriales legítimos.
 */

import {
  sanitizeDocumentHtml,
  sanitizeDocumentInlineHtml,
  sanitizeSafeLinkHref,
  sanitizeSafeImageSrc,
  sanitizeSafeColor,
  isSanitizedHtml,
} from "../utils/document-sanitizer";

describe("Fase 4.4.2.1 — Sanitizador Centralizado de Contenido Documental", () => {
  describe("1. Neutralización de Vectores Críticos de Ejecución XSS", () => {
    it("elimina completamente etiquetas <script> y su contenido", () => {
      const payload = '<p>Párrafo antes</p><script>alert("XSS")</script><p>Párrafo después</p>';
      const sanitized = sanitizeDocumentHtml(payload);
      expect(sanitized).not.toContain("<script");
      expect(sanitized).not.toContain("alert");
      expect(sanitized).toContain("<p>Párrafo antes</p>");
      expect(sanitized).toContain("<p>Párrafo después</p>");
    });

    it("elimina manejadores de eventos onerror en imágenes", () => {
      const payload = '<img src="https://example.com/pic.jpg" onerror="alert(document.cookie)" />';
      const sanitized = sanitizeDocumentHtml(payload);
      expect(sanitized).not.toContain("onerror");
      expect(sanitized).not.toContain("alert");
      expect(sanitized).toContain('<img src="https://example.com/pic.jpg"');
    });

    it("elimina etiquetas <svg> y su evento onload", () => {
      const payload = '<svg onload="alert(1)"><circle cx="50" cy="50" r="40" /></svg>';
      const sanitized = sanitizeDocumentHtml(payload);
      expect(sanitized).not.toContain("<svg");
      expect(sanitized).not.toContain("onload");
      expect(sanitized).not.toContain("alert");
      expect(sanitized).toBe("");
    });

    it("neutraliza vectores con SVG namespaces y MathML", () => {
      const svgNs = '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><a xlink:href="javascript:alert(2)">x</a></svg>';
      const mathMl = '<math><mtext><script>alert(3)</script></mtext></math>';
      expect(sanitizeDocumentHtml(svgNs)).toBe("");
      expect(sanitizeDocumentHtml(mathMl)).toBe("");
    });

    it("rechaza y despoja protocolos javascript: en enlaces", () => {
      const payload = '<a href="javascript:alert(document.domain)">Haga clic aquí</a>';
      const sanitized = sanitizeDocumentHtml(payload);
      expect(sanitized).not.toContain("javascript:");
      expect(sanitized).not.toContain("alert");
      expect(sanitized).toContain("<a>Haga clic aquí</a>");
    });

    it("rechaza protocolos vbscript: en enlaces", () => {
      const payload = '<a href="vbscript:msgbox(1)">Ver documento</a>';
      const sanitized = sanitizeDocumentHtml(payload);
      expect(sanitized).not.toContain("vbscript:");
      expect(sanitized).not.toContain("msgbox");
      expect(sanitized).toContain("<a>Ver documento</a>");
    });

    it("rechaza URLs data: no autorizadas para scripts, HTML o SVG", () => {
      const htmlData = '<a href="data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==">Enlace datos</a>';
      const svgImgData = '<img src="data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+" alt="x" />';
      expect(sanitizeDocumentHtml(htmlData)).not.toContain("data:");
      expect(sanitizeDocumentHtml(htmlData)).toContain("<a>Enlace datos</a>");
      expect(sanitizeDocumentHtml(svgImgData)).not.toContain("data:");
    });

    it("elimina etiquetas <iframe> no permitidas", () => {
      const payload = '<iframe src="https://attacker.example.com/exploit.html"></iframe>';
      const sanitized = sanitizeDocumentHtml(payload);
      expect(sanitized).not.toContain("<iframe");
      expect(sanitized).not.toContain("attacker.example.com");
      expect(sanitized).toBe("");
    });

    it("elimina etiquetas <object> y <embed>", () => {
      const payload = `
        <div>
          <object data="malicious.swf" type="application/x-shockwave-flash"></object>
          <embed src="exploit.swf" type="application/x-shockwave-flash">
        </div>
      `;
      const sanitized = sanitizeDocumentHtml(payload);
      expect(sanitized).not.toContain("<object");
      expect(sanitized).not.toContain("<embed");
      expect(sanitized).not.toContain("malicious.swf");
      expect(sanitized).not.toContain("exploit.swf");
    });

    it("elimina cualquier manejador de eventos on* arbitrario (incluyendo mayúsculas y duplicados)", () => {
      const payload = `
        <div OnMouseOver="alert('hover')" ONCLICK="alert('click')" onfocus="alert('focus')">
          <p oncontextmenu="return false" onkeydown="alert('key')">Texto interactivo</p>
          <img src="https://example.com/a.jpg" onerror="1" OnErRoR="alert(2)" />
        </div>
      `;
      const sanitized = sanitizeDocumentHtml(payload);
      expect(sanitized.toLowerCase()).not.toContain("onmouseover");
      expect(sanitized.toLowerCase()).not.toContain("onclick");
      expect(sanitized.toLowerCase()).not.toContain("onfocus");
      expect(sanitized.toLowerCase()).not.toContain("oncontextmenu");
      expect(sanitized.toLowerCase()).not.toContain("onkeydown");
      expect(sanitized.toLowerCase()).not.toContain("onerror");
      expect(sanitized).not.toContain("alert");
      expect(sanitized).toContain("<p>Texto interactivo</p>");
    });

    it("resiste evasiones con entidades HTML, espacios, tabulaciones, mayúsculas mixtas y URLs protocol-relative", () => {
      const payloads = [
        '<ScRiPt>alert(1)</sCrIpT><p>OK</p>',
        '<a HrEf="JaVaScRiPt:alert(1)">Link1</a>',
        '<a href="&#106;&#97;&#118;&#97;&#115;&#99;&#114;&#105;&#112;&#116;:alert(1)">Link2</a>',
        '<a href="&#x6a;avascript:alert(1)">Link3</a>',
        '<a href="  \t javascript:alert(1)">Link4</a>',
        '<a href="java&#x09;script:alert(1)">Link5</a>',
        '<img src="//evil.example/track.png" alt="proto-rel" />',
      ];

      for (const p of payloads) {
        const clean = sanitizeDocumentHtml(p);
        expect(clean.toLowerCase()).not.toContain("javascript:");
        expect(clean.toLowerCase()).not.toContain("<script");
        expect(clean).not.toContain("alert(1)");
        expect(clean).not.toContain("//evil.example");
      }
    });

    it("elimina estilos con llamadas a expression() o url() con javascript", () => {
      const payload =
        '<p style="color: red; background-image: url(javascript:alert(1)); width: expression(alert(2)); text-align: center;">Texto estilizado</p>';
      const sanitized = sanitizeDocumentHtml(payload);
      expect(sanitized).not.toContain("javascript");
      expect(sanitized).not.toContain("expression");
      expect(sanitized).not.toContain("alert");
      expect(sanitized).toContain('style="color: red; text-align: center"');
    });
  });

  describe("2. Enlaces Externos y Políticas de Navegación Segura", () => {
    it("inyecta automáticamente rel='noopener noreferrer' en enlaces con target='_blank'", () => {
      const payload = '<a href="https://example.com/noticia" target="_blank">Enlace Externo</a>';
      const sanitized = sanitizeDocumentHtml(payload);
      expect(sanitized).toContain('target="_blank"');
      expect(sanitized).toContain('rel="noopener noreferrer"');
    });

    it("preserva atributos de rel existentes agregando noopener noreferrer si falta alguno", () => {
      const payload = '<a href="https://example.com" target="_blank" rel="external">Enlace</a>';
      const sanitized = sanitizeDocumentHtml(payload);
      expect(sanitized).toContain("external");
      expect(sanitized).toContain("noopener");
      expect(sanitized).toContain("noreferrer");
    });

    it("permite enlaces legítimos https:, http:, mailto: y tel:", () => {
      const payload = `
        <p>
          <a href="https://example.com">Web Segura</a>
          <a href="mailto:info@example.com">Correo</a>
          <a href="tel:+1234567890">Teléfono</a>
        </p>
      `;
      const sanitized = sanitizeDocumentHtml(payload);
      expect(sanitized).toContain('href="https://example.com"');
      expect(sanitized).toContain('href="mailto:info@example.com"');
      expect(sanitized).toContain('href="tel:+1234567890"');
    });
  });

  describe("3. Validadores Centralizados de URLs y Colores para Renderer Semántico", () => {
    it("sanitizeSafeLinkHref permite esquemas autorizados y rechaza esquemas ejecutables o evasivos", () => {
      expect(sanitizeSafeLinkHref("https://can.org/noticia")).toBe("https://can.org/noticia");
      expect(sanitizeSafeLinkHref("http://can.org")).toBe("http://can.org");
      expect(sanitizeSafeLinkHref("mailto:prensa@can.org")).toBe("mailto:prensa@can.org");
      expect(sanitizeSafeLinkHref("tel:+59170000000")).toBe("tel:+59170000000");
      expect(sanitizeSafeLinkHref("/present/mi-noticia")).toBe("/present/mi-noticia");
      expect(sanitizeSafeLinkHref("#seccion-1")).toBe("#seccion-1");

      expect(sanitizeSafeLinkHref("javascript:alert(1)")).toBeNull();
      expect(sanitizeSafeLinkHref("  \tJaVaScRiPt:alert(1)")).toBeNull();
      expect(sanitizeSafeLinkHref("vbscript:msgbox(1)")).toBeNull();
      expect(sanitizeSafeLinkHref("data:text/html,<script>alert(1)</script>")).toBeNull();
      expect(sanitizeSafeLinkHref("//evil.example/phish")).toBeNull();
      expect(sanitizeSafeLinkHref(null)).toBeNull();
    });

    it("sanitizeSafeImageSrc permite HTTPS, HTTP, rutas locales y blob:, rechazando protocolos peligrosos", () => {
      expect(sanitizeSafeImageSrc("https://cdn.can.org/foto.webp")).toBe("https://cdn.can.org/foto.webp");
      expect(sanitizeSafeImageSrc("/images/banner.png")).toBe("/images/banner.png");
      expect(sanitizeSafeImageSrc("blob:http://localhost:3000/abc-123")).toBe(
        "blob:http://localhost:3000/abc-123",
      );

      expect(sanitizeSafeImageSrc("javascript:alert(1)")).toBeNull();
      expect(sanitizeSafeImageSrc("vbscript:alert(1)")).toBeNull();
      expect(sanitizeSafeImageSrc("data:text/html;base64,PHNjcmlwdD4=")).toBeNull();
      expect(sanitizeSafeImageSrc("data:image/svg+xml,<svg onload=alert(1)>")).toBeNull();
      expect(sanitizeSafeImageSrc("//evil.example/x.png")).toBeNull();
    });

    it("sanitizeSafeColor acepta colores válidos y rechaza inyecciones CSS", () => {
      expect(sanitizeSafeColor("#00a868")).toBe("#00a868");
      expect(sanitizeSafeColor("rgb(10, 20, 30)")).toBe("rgb(10, 20, 30)");
      expect(sanitizeSafeColor("red")).toBe("red");
      expect(sanitizeSafeColor("red; background: url(javascript:alert(1))")).toBeUndefined();
      expect(sanitizeSafeColor("expression(alert(1))")).toBeUndefined();
    });
  });

  describe("4. Preservación de Estructura Editorial Legítima y Contenido Histórico", () => {
    it("conserva encabezados h1 a h6 y párrafos con clases legítimas", () => {
      const payload = `
        <h1 class="text-4xl font-bold">Título Principal</h1>
        <h2 class="text-2xl">Subtítulo</h2>
        <p class="leading-relaxed">Párrafo con <strong>negrita</strong> y <em>cursiva</em>.</p>
      `;
      const sanitized = sanitizeDocumentHtml(payload);
      expect(sanitized).toContain('<h1 class="text-4xl font-bold">Título Principal</h1>');
      expect(sanitized).toContain('<h2 class="text-2xl">Subtítulo</h2>');
      expect(sanitized).toContain('<p class="leading-relaxed">Párrafo con <strong>negrita</strong> y <em>cursiva</em>.</p>');
    });

    it("conserva listas ordenadas y desordenadas completas", () => {
      const payload = `
        <ul>
          <li>Primer elemento</li>
          <li>Segundo elemento</li>
        </ul>
        <ol start="3">
          <li>Tercer elemento</li>
        </ol>
      `;
      const sanitized = sanitizeDocumentHtml(payload);
      expect(sanitized).toContain("<ul>");
      expect(sanitized).toContain("<li>Primer elemento</li>");
      expect(sanitized).toContain('<ol start="3">');
    });

    it("conserva citas editoriales y autores con blockquote y cite", () => {
      const payload = `
        <blockquote class="italic border-l-4">
          <p>Declaración importante sobre el proyecto.</p>
          <cite>Autor de la Cita</cite>
        </blockquote>
      `;
      const sanitized = sanitizeDocumentHtml(payload);
      expect(sanitized).toContain('<blockquote class="italic border-l-4">');
      expect(sanitized).toContain("<p>Declaración importante sobre el proyecto.</p>");
      expect(sanitized).toContain("<cite>Autor de la Cita</cite>");
    });

    it("conserva imágenes con alt, caption y atributos de dimensiones", () => {
      const payload = `
        <figure class="my-6">
          <img src="https://example.com/assets/banner.png" alt="Banner oficial" width="800" height="400" loading="lazy" />
          <figcaption class="text-sm">Fotografía oficial del evento</figcaption>
        </figure>
      `;
      const sanitized = sanitizeDocumentHtml(payload);
      expect(sanitized).toContain('<figure class="my-6">');
      expect(sanitized).toContain('src="https://example.com/assets/banner.png"');
      expect(sanitized).toContain('alt="Banner oficial"');
      expect(sanitized).toContain('width="800"');
      expect(sanitized).toContain('height="400"');
      expect(sanitized).toContain('<figcaption class="text-sm">Fotografía oficial del evento</figcaption>');
    });

    it("conserva tablas editoriales históricas con filas y celdas", () => {
      const payload = `
        <table class="table-auto border">
          <thead>
            <tr>
              <th colspan="2">Encabezado</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Dato 1</td>
              <td>Dato 2</td>
            </tr>
          </tbody>
        </table>
      `;
      const sanitized = sanitizeDocumentHtml(payload);
      expect(sanitized).toContain("<table");
      expect(sanitized).toContain('<th colspan="2">Encabezado</th>');
      expect(sanitized).toContain("<td>Dato 1</td>");
    });

    it("conserva estructura de columnas editoriales con atributos data-* seguros", () => {
      const payload =
        '<div class="editorial-grid editorial-grid--2cols editorial-grid--60-40 editorial-grid--gap-medium" data-node="editorialColumns" data-columns="2" data-ratio="60-40" data-gap="medium"><div class="editorial-column" data-node="editorialColumn"><p>Col 1</p></div><div class="editorial-column" data-node="editorialColumn"><p>Col 2</p></div></div>';
      const sanitized = sanitizeDocumentHtml(payload);
      expect(sanitized).toContain('data-node="editorialColumns"');
      expect(sanitized).toContain('data-columns="2"');
      expect(sanitized).toContain('data-ratio="60-40"');
      expect(sanitized).toContain("<p>Col 1</p>");
      expect(sanitized).toContain("<p>Col 2</p>");
    });
  });

  describe("5. Manejo de Casos Extremos, HTML Truncado y Malformaciones", () => {
    it("balancea y cierra etiquetas abiertas, mal anidadas o truncadas de forma segura", () => {
      expect(sanitizeDocumentHtml("<p>Párrafo sin cerrar <b>negrita rota <i>cursiva")).toBe(
        "<p>Párrafo sin cerrar <b>negrita rota <i>cursiva</i></b></p>",
      );

      const truncatedScript = '<p>Seguro</p><script>alert(1)';
      const cleanTruncated = sanitizeDocumentHtml(truncatedScript);
      expect(cleanTruncated).not.toContain("<script");
      expect(cleanTruncated).not.toContain("alert");
      expect(cleanTruncated).toContain("<p>Seguro</p>");

      const malformedAttr = '<img src="https://example.com/a.jpg" onerror=alert(1';
      const cleanMalformed = sanitizeDocumentHtml(malformedAttr);
      expect(cleanMalformed).not.toContain("onerror");
      expect(cleanMalformed).not.toContain("alert");

      const misnested = '<b><i>Texto mal anidado</b></i>';
      const cleanMisnested = sanitizeDocumentHtml(misnested);
      expect(cleanMisnested).toContain("Texto mal anidado");
    });

    it("maneja de forma segura entradas nulas, indefinidas, vacías o de tipos no-string", () => {
      expect(sanitizeDocumentHtml(null)).toBe("");
      expect(sanitizeDocumentHtml(undefined)).toBe("");
      expect(sanitizeDocumentHtml("")).toBe("");
      expect(sanitizeDocumentHtml("   ")).toBe("");
      expect(sanitizeDocumentHtml(12345 as unknown as string)).toBe("");
      expect(sanitizeDocumentHtml({} as unknown as string)).toBe("");
    });

    it("opera de forma determinista y sin estado global mutable en entorno SSR (sin window)", () => {
      expect(typeof window).toBe("undefined");
      const input = '<p>SSR <strong>seguro</strong></p><script>alert(1)</script><a href="https://can.org" target="_blank">CAN</a>';
      const run1 = sanitizeDocumentHtml(input);
      const run2 = sanitizeDocumentHtml(input);
      expect(run1).toBe(run2);
      expect(run1).toBe('<p>SSR <strong>seguro</strong></p><a href="https://can.org" target="_blank" rel="noopener noreferrer">CAN</a>');
      expect(isSanitizedHtml(run1)).toBe(true);
    });
  });

  describe("6. Sanitización Específica para Marcas en Línea (sanitizeDocumentInlineHtml)", () => {
    it("restringe etiquetas a marcas de fraseo y despoja bloques estructurales", () => {
      const payload = '<div><h1>Título bloque</h1><p>Texto con <strong>negrita</strong> y <a href="https://can.org">enlace</a></p></div>';
      const inlineSanitized = sanitizeDocumentInlineHtml(payload);
      expect(inlineSanitized).not.toContain("<div");
      expect(inlineSanitized).not.toContain("<h1");
      expect(inlineSanitized).not.toContain("<p");
      expect(inlineSanitized).toContain("Título bloque");
      expect(inlineSanitized).toContain("<strong>negrita</strong>");
      expect(inlineSanitized).toContain('<a href="https://can.org">enlace</a>');
    });

    it("neutraliza scripts inyectados en texto en línea", () => {
      const payload = 'Encabezado con script <script>alert(1)</script> y <em>énfasis</em>';
      const inlineSanitized = sanitizeDocumentInlineHtml(payload);
      expect(inlineSanitized).not.toContain("<script");
      expect(inlineSanitized).not.toContain("alert");
      expect(inlineSanitized).toContain("<em>énfasis</em>");
    });
  });
});
