# Historial de Cambios — Manual Visual del DocumentEditor

Este archivo registra las actualizaciones incrementales del manual visual de usuario (`docs/user-guides/document-editor/`). Cada vez que una nueva fase modifique herramientas del editor o su interfaz en el CMS de Noticias, actualiza primero los capítulos y capturas afectadas y añade una entrada al principio de este historial.

---

## [Fase 6] — 2026-12-03

### Añadido
- Creación de la estructura modular y evolutiva del manual visual en `docs/user-guides/document-editor/`.
- Portada y entrada principal ([README.md](./README.md)) e índice navegable maestro ([index.md](./index.md)).
- Guía breve de mantenimiento documental ([GUIDE_MAINTENANCE.md](./GUIDE_MAINTENANCE.md)) y generador PDF ([scripts/build-pdf.mjs](./scripts/build-pdf.mjs)).
- 11 capítulos operativos completos basados exclusivamente en las funcionalidades verificadas en navegador:
  1. [Capítulo 1 — Introducción al DocumentEditor](./chapters/01-introduccion.md)
  2. [Capítulo 2 — Conociendo la interfaz](./chapters/02-interfaz.md)
  3. [Capítulo 3 — Escritura y formato de texto](./chapters/03-texto-y-formato.md)
  4. [Capítulo 4 — Imágenes editoriales](./chapters/04-imagenes.md)
  5. [Capítulo 5 — Galerías](./chapters/05-galerias.md)
  6. [Capítulo 6 — Columnas editoriales](./chapters/06-columnas.md)
  7. [Capítulo 7 — Videos multiplataforma](./chapters/07-videos.md)
  8. [Capítulo 8 — Guardado y recuperación](./chapters/08-guardado-y-recuperacion.md)
  9. [Capítulo 9 — Vista previa y publicación](./chapters/09-vista-previa-y-publicacion.md)
  10. [Capítulo 10 — Problemas frecuentes](./chapters/10-problemas-frecuentes.md)
  11. [Capítulo 11 — Buenas prácticas editoriales](./chapters/11-buenas-practicas.md)
- Conjunto completo de capturas reales obtenidas en Google Chrome sobre Gestión360 (`assets/cap01-*` a `assets/cap09-*`).
- Versión PDF compilada ([Manual-Usuario-DocumentEditor.pdf](./Manual-Usuario-DocumentEditor.pdf)).

### Funcionalidades cubiertas
- Estado del DocumentEditor consolidado tras las fases 5.3 (ergonomía y accesibilidad táctil), 5.4 / 5.4.1 / 5.4.2 (ajuste independiente de texto alrededor de imágenes y persistencia End-to-End) y 5.5 / 5.5.1 / 5.5.2 (bloque editorial de video multiplataforma para YouTube, TikTok, Instagram y Facebook con validación, seguridad sandbox/CSP, fallback y entidades HTML).
