# Capítulo 1 — Introducción al DocumentEditor

## Qué es el DocumentEditor

El **DocumentEditor** es el editor documental continuo incorporado en el CMS de Noticias de **Gestión360**. Su diseño emula una hoja de trabajo tipo procesador de textos donde redactas y das formato a las noticias combinando texto enriquecido, fotografías editoriales, galerías de imágenes, composiciones en columnas y videos embebidos de redes sociales.

A diferencia de los editores fragmentados por bloques independientes, aquí redactas de forma continua sobre un **Lienzo Editorial Continuo** que calcula estadísticas de lectura en tiempo real y conserva la fidelidad visual entre la edición, la vista previa y el portal público del club.

---

## Para qué sirve

Desde el DocumentEditor puedes preparar artículos informativos completos:

- Escribir crónicas, comunicados oficiales, convocatorias y resúmenes de competencia.
- Jerarquizar el contenido mediante títulos (`Título 1` a `Título 6`), citas textuales destacadas, listas y separadores horizontales.
- Subir fotografías de partidos o premiaciones, ajustar su tamaño, elegir su proporción y decidir si el texto las rodea o comienza debajo.
- Armar galerías de hasta 20 fotografías en formato cuadrícula, mosaico o tira deslizable.
- Estructurar información comparativa o secundaria en composiciones de 2 o 3 columnas.
- Incrustar videos públicos de **YouTube**, **TikTok**, **Instagram** y **Facebook** pegando directamente su enlace original.

---

## Diferencia entre el Editor y la Vista Previa

Aunque ambos muestran el artículo con alto realismo visual, cumplen roles distintos:

| Aspecto | En el Editor (`DocumentEditor`) | En `Vista previa` |
|---|---|---|
| **Propósito** | Redactar, subir archivos, dar formato y reordenar bloques. | Revisar exactamente cómo verán los lectores la noticia antes o después de publicarla. |
| **Controles visibles** | Muestra la cinta superior (`Inicio`, `Insertar`, `Disposición`, `Revisar`), marcos de selección, barras contextuales y botones de edición. | Oculta las herramientas de edición y muestra la presentación final del portal público. |
| **Simulación de pantallas** | Se adapta al ancho de tu navegador de trabajo. | Permite alternar entre **Escritorio (100%)**, **Tablet (768px)** y **Móvil (390px)**. |
| **Estado de guardado** | Indica `Borrador con cambios` o `Guardado sincronizado` en la barra inferior, junto con el estado en acciones (`● Cambios sin guardar` / `✓ Guardado`). | Advierte si existen `Cambios sin guardar` pendientes antes de cerrar la vista previa. |

---

## Cómo acceder desde el CMS de Noticias

Sigue estos pasos para abrir el editor desde el panel administrativo:

1. Inicia sesión en **Gestión360**.
2. En el menú lateral izquierdo, haz clic en **Noticias** (sección web, ruta `/admin/web/news`).
3. En la pantalla **Gestión de Noticias** verás el resumen de artículos (**Publicados**, **Borradores**, **Archivados**), la tabla de noticias existentes y los botones **Categorías** y **Agregar Noticia**.
4. Para redactar un artículo desde cero, pulsa **Agregar Noticia**.
5. Para modificar un artículo existente, búscalo en la tabla y usa su acción de edición para abrir **Editar Noticia**.

![Listado de Gestión de Noticias en el CMS de Gestión360](../assets/cap01-introduccion/01-listado-cms-noticias.png)
*Figura 1.1 — Pantalla principal de Gestión de Noticias desde donde se crean noticias nuevas con «Agregar Noticia» o se reabren artículos existentes.*

---

## Descripción general de la interfaz

Al ingresar a **Crear Nueva Noticia** (o **Editar Noticia**), la pantalla se divide en dos grandes áreas de trabajo:

1. **Información General (Metadatos):** tarjeta colapsable en la parte superior que agrupa el **Título**, **Extracto (Resumen)**, **Categoría**, **Autor**, **Estado** (`Borrador`, `Publicado` o `Archivado`), **Fecha de Publicación (Opcional)** e **Imagen de Portada** (`Max 1 archivos. Hasta 20MB c/u.`).
2. **Contenido del Artículo (`DocumentEditor`):** sección principal debajo de metadatos que contiene los botones superiores de acción (`Pantalla completa`, `Vista previa`, `Cancelar` / `Descartar cambios`, `Crear Noticia` / `Guardar contenido`), la cinta de herramientas fija, el lienzo central de escritura y la barra de estado inferior.

![Pantalla general de creación de noticias con Información General y DocumentEditor](../assets/cap01-introduccion/02-pantalla-general-editor.png)
*Figura 1.2 — Vista general al abrir una noticia nueva: arriba la sección colapsable «Información General» y debajo el encabezado de «Contenido del Artículo».*

---

**Siguiente capítulo:** [Capítulo 2 — Conociendo la interfaz](./02-interfaz.md)
