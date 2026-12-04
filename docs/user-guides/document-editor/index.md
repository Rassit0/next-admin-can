# Índice Maestro — Manual Visual del DocumentEditor

Regresar a [Portada (README)](./README.md) · Ver [Historial de cambios](./CHANGELOG.md) · Ver [Guía de mantenimiento](./GUIDE_MAINTENANCE.md)

---

## Índice por capítulos y secciones

### [Capítulo 1 — Introducción al DocumentEditor](./chapters/01-introduccion.md)
- Qué es el DocumentEditor y para qué sirve
- Diferencia entre el Editor y la Vista Previa
- Cómo acceder desde el CMS de Noticias
- Descripción general de la interfaz

### [Capítulo 2 — Conociendo la interfaz](./chapters/02-interfaz.md)
- La cinta superior de herramientas (`Inicio`, `Insertar`, `Disposición`, `Revisar`)
- Área de escritura, selección y barra de estado inferior
- Herramientas contextuales y selección de elementos
- Barra superior del artículo, Pantalla Completa y acciones globales

### [Capítulo 3 — Escritura y formato de texto](./chapters/03-texto-y-formato.md)
- Barra contextual flotante (`BubbleToolbar`)
- Títulos y encabezados (`Párrafo Normal`, `Título 1`–`6`)
- Negrita, cursiva, subrayado, tachado, colores y limpieza de formato
- Alineación, interlineado, espaciado de párrafo y sangrías
- Listas, citas en bloque (con autor opcional), separadores y enlaces
- Deshacer y Rehacer (`Ctrl+Z` / `Ctrl+Y`)

### [Capítulo 4 — Imágenes editoriales](./chapters/04-imagenes.md)
- Formatos admitidos (**JPEG**, **PNG**, **WebP**) y límite de **10 MB**
- Insertar, seleccionar y editar una imagen
- Redimensionamiento (`25%`, `50%`, `75%`, `100%`, ±5% y manija lateral)
- Alineación y ajuste del texto alrededor (**Rodear** vs. **Debajo**)
- Texto alternativo (`Alt`), pie de foto (`figcaption`) y panel **Encuadre y bordes**
- Mover, reemplazar, eliminar y manejo de errores de carga

### [Capítulo 5 — Galerías](./chapters/05-galerias.md)
- Límite de hasta **20 imágenes** por galería
- Inserción múltiple y subida con barra de progreso
- Distribuciones disponibles: **Cuadrícula** (`2`/`3`/`4` columnas), **Mosaico** (`Izq`/`Der`/`Sup`/`Bento`) y **Tira**
- Separación (**Comp**, **Med**, **Amp**)
- Reordenar, editar encuadre (`Cubrir`/`Contener` + punto focal), reemplazar o quitar fotos

### [Capítulo 6 — Columnas editoriales](./chapters/06-columnas.md)
- Composiciones (`50/50`, `60/40`, `40/60`, `33/33/33`)
- Insertar y editar contenido dentro de cada columna
- Barra contextual: cambiar 2/3 columnas, **Intercambiar**, reordenar, separar y **Desarmar columnas**
- Comportamiento responsive en móvil y recomendaciones de uso

### [Capítulo 7 — Videos multiplataforma](./chapters/07-videos.md)
- Proveedores admitidos (**YouTube**, **TikTok**, **Instagram**, **Facebook**)
- Detección automática y vista previa en el popover de inserción
- Validaciones y formatos de URL rechazados
- Tarjeta en el editor: reemplazar enlace (**Cambiar enlace**), caption, reordenar, abrir externo, eliminar
- Timeout a los 8 s, contenidos privados/eliminados y enlace visible `Ver video en <Plataforma> ↗`

### [Capítulo 8 — Guardado y recuperación](./chapters/08-guardado-y-recuperacion.md)
- Creación (**Crear Noticia**) vs. Edición (**Guardar contenido**, **Guardar cambios**, **Guardar todo**)
- Indicadores de estado (`✓ Guardado`, `● Cambios sin guardar`, `◌ Guardando...`, `⚠ No se pudo guardar`, `Guardado sincronizado`, `Borrador con cambios`)
- Salida accidental y confirmación modal de descarte
- Reabrir y recuperar íntegramente una noticia guardada

### [Capítulo 9 — Vista previa y publicación](./chapters/09-vista-previa-y-publicacion.md)
- Simulación de pantallas (**Escritorio 100%**, **Tablet 768px**, **Móvil 390px**)
- Lista de verificación visual por bloques antes de publicar
- Flujo completo de estados (**Borrador** → **Publicado** / **Archivado**)

### [Capítulo 10 — Problemas frecuentes](./chapters/10-problemas-frecuentes.md)
- Errores de carga de imágenes, cupo de galerías, embeds bloqueados o eliminados, enlaces rechazados, botones deshabilitados, apilamiento móvil y recuperación tras cierre

### [Capítulo 11 — Buenas prácticas editoriales](./chapters/11-buenas-practicas.md)
- Recomendaciones de estructura, accesibilidad, peso multimedia, curación y revisión previa

---

## Catálogo de capturas reales incluidas (32 figuras)

| Figura | Descripción | Archivo en `assets/` |
|---|---|---|
| **Figura 1.1** | Listado de Gestión de Noticias | [01-listado-cms-noticias.png](./assets/cap01-introduccion/01-listado-cms-noticias.png) |
| **Figura 1.2** | Pantalla general al crear noticia | [02-pantalla-general-editor.png](./assets/cap01-introduccion/02-pantalla-general-editor.png) |
| **Figura 2.1** | Ribbon — Pestaña Inicio | [03-ribbon-pestana-inicio.png](./assets/cap02-interfaz/03-ribbon-pestana-inicio.png) |
| **Figura 2.2** | Ribbon — Pestaña Insertar | [04-ribbon-pestana-insertar.png](./assets/cap02-interfaz/04-ribbon-pestana-insertar.png) |
| **Figura 2.3** | Ribbon — Pestaña Disposición | [05-ribbon-pestana-disposicion.png](./assets/cap02-interfaz/05-ribbon-pestana-disposicion.png) |
| **Figura 2.4** | Ribbon — Pestaña Revisar con métricas | [06-ribbon-pestana-revisar.png](./assets/cap02-interfaz/06-ribbon-pestana-revisar.png) |
| **Figura 2.5** | Área de escritura y barra de estado inferior | [07-area-escritura-seleccion.png](./assets/cap02-interfaz/07-area-escritura-seleccion.png) |
| **Figura 3.1** | Barra contextual flotante (`BubbleToolbar`) | [08-bubble-toolbar-flotante.png](./assets/cap03-texto-y-formato/08-bubble-toolbar-flotante.png) |
| **Figura 3.2** | Herramientas de formato de texto aplicadas | [09-herramientas-formato-texto.png](./assets/cap03-texto-y-formato/09-herramientas-formato-texto.png) |
| **Figura 4.1** | Barra de herramientas contextual de imagen | [10-imagen-barra-herramientas.png](./assets/cap04-imagenes/10-imagen-barra-herramientas.png) |
| **Figura 4.2** | Redimensionamiento de imagen al 50% | [13-imagen-redimensionamiento.png](./assets/cap04-imagenes/13-imagen-redimensionamiento.png) |
| **Figura 4.3** | Imagen alineada a izquierda con ajuste *Rodear* | [11-imagen-ajuste-texto-rodear.png](./assets/cap04-imagenes/11-imagen-ajuste-texto-rodear.png) |
| **Figura 4.4** | Imagen alineada a izquierda con ajuste *Debajo* | [12-imagen-ajuste-texto-debajo.png](./assets/cap04-imagenes/12-imagen-ajuste-texto-debajo.png) |
| **Figura 4.5** | Panel de *Encuadre y bordes de imagen* | [14-imagen-encuadre-borde-focal.png](./assets/cap04-imagenes/14-imagen-encuadre-borde-focal.png) |
| **Figura 5.1** | Galería en diseño *Cuadrícula* y barra de control | [15-galeria-cuadricula-controles.png](./assets/cap05-galerias/15-galeria-cuadricula-controles.png) |
| **Figura 5.2** | Galería en diseño *Mosaico* | [16-galeria-distribucion-mosaico.png](./assets/cap05-galerias/16-galeria-distribucion-mosaico.png) |
| **Figura 5.3** | Galería en diseño *Tira* deslizable | [17-galeria-distribucion-tira.png](./assets/cap05-galerias/17-galeria-distribucion-tira.png) |
| **Figura 6.1** | Popover de composición de columnas | [19-columnas-selector-popover.png](./assets/cap06-columnas/19-columnas-selector-popover.png) |
| **Figura 6.2** | Columnas editoriales 60/40 con barra de gestión | [18-columnas-editor-controles.png](./assets/cap06-columnas/18-columnas-editor-controles.png) |
| **Figura 7.1** | Popover de video con autodetección y vista previa | [20-video-popover-identificacion.png](./assets/cap07-videos/20-video-popover-identificacion.png) |
| **Figura 7.2** | Validación de enlace de video no admitido | [21-video-validacion-error.png](./assets/cap07-videos/21-video-validacion-error.png) |
| **Figura 7.3** | Video de YouTube en el editor | [22-video-youtube-editor.png](./assets/cap07-videos/22-video-youtube-editor.png) |
| **Figura 7.4** | Bloque vertical de TikTok embebido en el editor | [23-video-tiktok-editor.png](./assets/cap07-videos/23-video-tiktok-editor.png) |
| **Figura 7.5** | Publicación de video de Instagram en el editor | [24-video-instagram-editor.png](./assets/cap07-videos/24-video-instagram-editor.png) |
| **Figura 7.6** | Video público de Facebook en el editor | [25-video-facebook-editor.png](./assets/cap07-videos/25-video-facebook-editor.png) |
| **Figura 7.7** | Edición inline y reemplazo de URL de video | [26-video-edicion-reemplazo.png](./assets/cap07-videos/26-video-edicion-reemplazo.png) |
| **Figura 8.1** | Indicadores de *Cambios sin guardar* y *Guardar todo* | [27-estados-guardado-cambios-pendientes.png](./assets/cap08-guardado/27-estados-guardado-cambios-pendientes.png) |
| **Figura 8.2** | Barra inferior con estado *Guardado sincronizado* | [28-estados-guardado-sincronizado.png](./assets/cap08-guardado/28-estados-guardado-sincronizado.png) |
| **Figura 8.3** | Reapertura y recuperación de noticia guardada | [29-reapertura-noticia-guardada.png](./assets/cap08-guardado/29-reapertura-noticia-guardada.png) |
| **Figura 9.1** | Vista previa en Escritorio (`100%`) | [30-vista-previa-escritorio.png](./assets/cap09-vista-previa/30-vista-previa-escritorio.png) |
| **Figura 9.2** | Vista previa en Móvil (`390px`) | [31-vista-previa-movil.png](./assets/cap09-vista-previa/31-vista-previa-movil.png) |
| **Figura 9.3** | *Información General* y selector de Estado de publicación | [32-metadatos-estado-publicacion.png](./assets/cap09-vista-previa/32-metadatos-estado-publicacion.png) |
