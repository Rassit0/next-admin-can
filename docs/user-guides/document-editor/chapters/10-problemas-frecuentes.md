# Capítulo 10 — Problemas frecuentes

En esta sección encontrarás soluciones directas a los inconvenientes reales que pueden presentarse al redactar y publicar noticias con el **DocumentEditor**.

---

## 1. Una imagen no termina de cargar o muestra «Error al subir la imagen»

**Causa habitual:** archivo mayor al límite permitido (**10 MB** dentro del editor; **20 MB** en portada), formato distinto a **JPEG / PNG / WebP**, o interrupción momentánea de red mientras subía.

**Solución:**
1. Si aún está girando la barra de carga sin avanzar, pulsa **Cancelar subida**.
2. Comprueba que la foto pese menos de **10 MB** y esté guardada como `.jpg`, `.jpeg`, `.png` o `.webp` (convierte capturas pesadas `.bmp` o `.heic` antes de subirlas).
3. Si aparece el recuadro de error dentro del bloque, haz clic en **Reintentar** o **Eliminar** y vuelve a cargarla. El texto de tu noticia no se pierde.

---

## 2. La galería no me deja subir más fotos o descartó algunas al seleccionar varias

**Causa habitual:** cada galería admite un máximo estricto de **20 imágenes** (`20/20`), y si eliges más archivos que los espacios libres restantes, el editor carga solo hasta llegar a 20.

**Solución:**
- Verifica el contador `X/20` en la barra superior de la galería.
- Si necesitas mostrar más de 20 fotografías en un mismo reportaje, divide el material en **dos galerías editoriales separadas** por un párrafo o subtítulo temático.

---

## 3. Un video muestra cargando mucho tiempo o aparece en blanco / negro

**Causa habitual:** bloqueo de scripts o rastreadores en el navegador/red corporativa, lentitud momentánea del proveedor o video **eliminado / privado** en la red social original.

**Solución:**
1. En el editor, espera **8 segundos**: el bloque mostrará automáticamente la pantalla alternativa con **Reintentar**, **Cambiar enlace** y **Abrir en `<Plataforma>`**.
2. Usa **Abrir en `<Plataforma>`** (`↗`) para comprobar si el video sigue activo y es **público** en YouTube, TikTok, Instagram o Facebook.
3. Recuerda: en **TikTok**, un video borrado o privado se muestra dentro del reproductor como un recuadro negro sin aviso interno; tanto en Vista previa como en el portal público el lector verá debajo el enlace **`Ver video en TikTok ↗`**, o bien puedes pulsar **Cambiar enlace** en el editor para sustituirlo por otra publicación válida.

---

## 4. El editor rechaza el enlace de video que pegué

**Causa habitual:** pegaste un enlace acortado (`vm.tiktok.com`, `tiktok.com/t/`, `fb.watch`, `/share/...`), una Historia de Instagram (`/stories/`), un carrusel de fotos de TikTok (`/photo/`), un perfil sin video o código HTML (`<iframe>` / `<blockquote>`).

**Solución:**
1. Abre la publicación en tu navegador web desde el enlace que tienes.
2. Copia la URL completa que aparece en la barra de direcciones tras cargar la página (por ejemplo `https://www.tiktok.com/@usuario/video/123...`, `https://www.instagram.com/reel/CODIGO/`, `https://www.facebook.com/.../videos/123...` o `https://youtu.be/...`).
3. Pega esa URL limpia en el cuadro **URL del video** del editor.

---

## 5. El botón «Guardar contenido» o «Guardar cambios» aparece deshabilitado

**Causa habitual:** en modo edición, los botones de guardado únicamente se habilitan en la sección que sufrió modificaciones (`Información General` por un lado y `Contenido del Artículo` por el otro). Además, permanecen bloqueados mientras exista alguna imagen subiéndose (`uploadingCount > 0`).

**Solución:**
1. Si modificaste el **Título, Extracto, Categoría, Estado o Portada**, pulsa **Guardar cambios** dentro de *Información General* (no *Guardar contenido*).
2. Si modificaste texto, fotos, galerías, columnas o videos, pulsa **Guardar contenido** arriba del DocumentEditor.
3. Si modificaste ambos, utiliza el botón verde **Guardar todo**.
4. Si ves el botón diciendo **Subiendo...**, espera unos segundos a que terminen todas las imágenes pendientes.

---

## 6. Las columnas o imágenes rodeadas de texto no se ven igual en el celular que en mi monitor

**Causa habitual:** comportamiento responsive diseñado para mantener la lectura legible en pantallas estrechas. En teléfonos móviles (`390px`), las columnas se apilan una debajo de otra y las imágenes con texto rodeado pasan a ocupar un flujo seguro.

**Solución:**
1. Abre **Vista previa** y selecciona **Móvil (390px)** en la barra superior.
2. Si deseas que una imagen alineada a la izquierda o derecha **tampoco sea rodeada en escritorio**, selecciónala y cambia su opción de flujo de **Rodear** a **Debajo**.

---

## 7. Cerré la página o actualicé sin querer: ¿cómo recupero mi noticia?

**Comportamiento real del sistema:** el servidor conserva intacta **la última versión que guardaste explícitamente** mediante **Crear Noticia**, **Guardar contenido**, **Guardar cambios** o **Guardar todo**.

**Cómo recuperarla:**
1. Vuelve a **Noticias** en el panel de Gestión360.
2. Abre nuevamente tu noticia en modo edición; todos los bloques guardados (texto, imágenes, galerías, columnas y videos) se restaurarán automáticamente.
3. *Nota importante:* cualquier línea escrita después del último guardado sin confirmar no queda almacenada si forzaste el cierre de la pestaña. Por ello el editor muestra confirmación modal al intentar retroceder o descartar mientras existan cambios pendientes.

---

**Anterior:** [Capítulo 9 — Vista previa y publicación](./09-vista-previa-y-publicacion.md) · **Siguiente:** [Capítulo 11 — Buenas prácticas editoriales](./11-buenas-practicas.md)
