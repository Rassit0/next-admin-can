# Guía de Mantenimiento Evolutivo del Manual

Este manual utiliza **Markdown modular** organizado por capítulos independientes y carpetas numeradas de capturas reales (`assets/`). La versión PDF (`Manual-Usuario-DocumentEditor.pdf`) es un artefacto derivado generado automáticamente desde los archivos Markdown.

---

## Principios para futuras fases del DocumentEditor

1. **No duplicar información ni reescribir capítulos no afectados:** si se modifica una única herramienta (por ejemplo, galerías o videos), edita exclusivamente el capítulo correspondiente.
2. **El Markdown es la fuente de verdad:** actualiza siempre los archivos `.md` y las imágenes en `assets/` antes de regenerar el PDF.
3. **Solo capturas reales:** reemplaza las capturas desactualizadas ejecutando Gestión360 en Chrome real. Evita esquemas artificiales o mockups.
4. **Nombres de controles exactos:** verifica en la interfaz real (o en el componente correspondiente) que el texto de botones, pestañas, alertas y límites coincida literalmente con la aplicación.
5. **Documentar limitaciones reales:** si una función tiene restricciones técnicas o de plataformas externas, explícalas claramente en su capítulo y en el Capítulo 10 (*Problemas frecuentes*).

---

## Cómo actualizar una función existente

1. Identifica el capítulo afectado dentro de `chapters/` (ej. `chapters/04-imagenes.md`).
2. Si cambió la apariencia visual de la interfaz, sobrescribe únicamente los PNG afectados en la carpeta `assets/capXX-.../` correspondiente manteniendo el nombre del archivo cuando cumpla la misma función.
3. Si añadiste una nueva captura:
   - Utiliza nomenclatura secuencial descriptiva (`NN-nombre-descriptivo.png`).
   - Enlázala desde el capítulo con ruta relativa (`../assets/capXX-.../NN-nombre.png`) y añádele numeración de figura + pie descriptivo.
   - Regístrala en `index.md` dentro del listado de figuras.
4. Registra los cambios en la parte superior de `CHANGELOG.md` indicando el número de fase y la fecha.
5. Regenera `Manual-Usuario-DocumentEditor.pdf` siguiendo las instrucciones de la sección final.

---

## Cómo incorporar un nuevo capítulo

1. Crea `chapters/12-nombre-tema.md` siguiendo la estructura estándar del manual:
   - Objetivo del bloque o herramienta.
   - Cuándo utilizarlo.
   - Pasos numerados de uso.
   - Capturas reales numeradas con pie descriptivo.
   - Consejos y limitaciones conocidas.
2. Crea la carpeta `assets/cap12-nombre-tema/` para sus capturas.
3. Agrega el nuevo capítulo a:
   - `README.md` (tabla de contenidos rápida).
   - `index.md` (índice detallado y catálogo de figuras).
   - `scripts/build-pdf.mjs` en el arreglo `CHAPTER_FILES` en el orden de lectura deseado.
4. Regenera el PDF y comprueba todos los enlaces internos.

---

## Regeneración de la versión PDF

El repositorio incluye un generador autónomo sin dependencias npm adicionales (`scripts/build-pdf.mjs`), que convierte el índice y todos los capítulos Markdown en HTML estilizado e imprime el PDF con Chromium/Playwright.

```powershell
# Desde la raíz de next-admin-can (requiere Chromium/Playwright disponible en caché local o global)
node docs/user-guides/document-editor/scripts/build-pdf.mjs
```

> **Nota:** Si el entorno de CI/desarrollo instala Playwright en `node_modules` o en la caché `_npx` de npm, el script lo detecta automáticamente. Al terminar, abre `Manual-Usuario-DocumentEditor.pdf` para verificar portada, saltos de página, legibilidad de capturas y enlaces internos.
