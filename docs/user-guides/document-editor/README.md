# Manual Visual de Usuario — DocumentEditor (Gestión360)

> **Sistema:** Gestión360 — Club Atlético Nacional (CAN)  
> **Módulo:** CMS de Noticias / DocumentEditor  
> **Versión del manual:** Fase 6.1 (pulido visual de capturas; documenta funcionalidades consolidadas hasta la Fase 5.5.2)  
> **Público objetivo:** Editores, redactores, comunicadores y administradores del CMS de Noticias.

---

## Acerca de este manual

Esta guía práctica explica paso a paso cómo redactar, dar formato, ilustrar y publicar noticias institucionales usando el **DocumentEditor** de Gestión360, sin entrar en tecnicismos de programación. Todas las instrucciones, nombres de botones y capturas corresponden a la interfaz real verificada de la aplicación.

- **¿Prefieres consultarlo en un solo documento imprimible?** Abre la versión derivada en PDF: [Manual-Usuario-DocumentEditor.pdf](./Manual-Usuario-DocumentEditor.pdf).
- **¿Buscas un tema o figura específica?** Consulta el [Índice Maestro Navegable](./index.md).
- **¿El editor incorpora nuevas funciones en el futuro?** Consulta [GUIDE_MAINTENANCE.md](./GUIDE_MAINTENANCE.md) y [CHANGELOG.md](./CHANGELOG.md).

---

## Tabla de contenidos rápida

| Capítulo | Tema | Archivo |
|---|---|---|
| **Capítulo 1** | Introducción al DocumentEditor y acceso desde CMS Noticias | [01-introduccion.md](./chapters/01-introduccion.md) |
| **Capítulo 2** | Conociendo la interfaz (`Ribbon`, barras contextuales y estado) | [02-interfaz.md](./chapters/02-interfaz.md) |
| **Capítulo 3** | Escritura y formato de texto (`BubbleToolbar`, títulos, listas, citas) | [03-texto-y-formato.md](./chapters/03-texto-y-formato.md) |
| **Capítulo 4** | Imágenes editoriales (subida, tamaño, *Rodear* vs. *Debajo*, encuadre) | [04-imagenes.md](./chapters/04-imagenes.md) |
| **Capítulo 5** | Galerías (hasta 20 fotos, Cuadrícula, Mosaico y Tira) | [05-galerias.md](./chapters/05-galerias.md) |
| **Capítulo 6** | Columnas editoriales (2 y 3 columnas, proporciones, responsive) | [06-columnas.md](./chapters/06-columnas.md) |
| **Capítulo 7** | Videos multiplataforma (YouTube, TikTok, Instagram y Facebook) | [07-videos.md](./chapters/07-videos.md) |
| **Capítulo 8** | Guardado, estados de sincronización y recuperación | [08-guardado-y-recuperacion.md](./chapters/08-guardado-y-recuperacion.md) |
| **Capítulo 9** | Vista previa multidispositivo y flujo hacia la publicación | [09-vista-previa-y-publicacion.md](./chapters/09-vista-previa-y-publicacion.md) |
| **Capítulo 10** | Problemas frecuentes y soluciones verificadas | [10-problemas-frecuentes.md](./chapters/10-problemas-frecuentes.md) |
| **Capítulo 11** | Buenas prácticas editoriales para el portal CAN | [11-buenas-practicas.md](./chapters/11-buenas-practicas.md) |

---

## Flujo editorial resumido en 6 pasos

1. Ingresa en **Noticias → Agregar Noticia** (o **Editar** en un artículo existente).
2. Completa los metadatos básicos en **Información General** (`Título`, `Extracto`, `Categoría` y `Portada`).
3. Redacta y maqueta el cuerpo en el **Lienzo Editorial Continuo** combinando texto, imágenes, galerías, columnas y videos.
4. Pulsa **Vista previa** y valida el resultado en **Escritorio (100%)**, **Tablet (768px)** y **Móvil (390px)**.
5. Cambia el **Estado** de `Borrador` a **`Publicado`** cuando el artículo esté aprobado.
6. Confirma con **Crear Noticia**, **Guardar contenido**, **Guardar cambios** o **Guardar todo** hasta ver **`✓ Guardado`**.

---

## Estructura de carpetas de este manual

```text
docs/user-guides/document-editor/
├── README.md                          # Portada y guía de entrada
├── index.md                           # Índice maestro y catálogo completo de figuras
├── CHANGELOG.md                       # Registro histórico de actualizaciones del manual
├── GUIDE_MAINTENANCE.md               # Instrucciones para mantener el manual en futuras fases
├── Manual-Usuario-DocumentEditor.pdf  # Versión PDF compilada lista para distribuir
├── scripts/build-pdf.mjs              # Generador automático de PDF a partir de los Markdown
├── assets/                            # Capturas reales organizadas por capítulo (cap01–cap09)
└── chapters/                          # Capítulos independientes en Markdown (01–11)
```
