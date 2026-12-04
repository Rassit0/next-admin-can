# Capítulo 7 — Videos multiplataforma

El DocumentEditor permite incrustar videos directamente en las noticias mediante su enlace público original, sin necesidad de copiar códigos HTML ni etiquetas `<iframe>`. Un único bloque unificado gestiona automáticamente cuatro plataformas sociales.

---

## Proveedores admitidos y formatos de enlace

| Plataforma | Proporción por defecto | Formatos de URL admitidos | Ejemplos no admitidos |
|---|---|---|---|
| **YouTube** | Horizontal `16:9` | `youtube.com/watch?v=...`, `youtu.be/...`, `youtube.com/shorts/...`, `youtube.com/live/...` | Canales o listas sin ID de video |
| **TikTok** | Vertical `9:16` | `tiktok.com/@usuario/video/ID`, `m.tiktok.com/v/ID.html` | Enlaces cortos `vm.tiktok.com`, `/t/...`, carruseles `/photo/`, perfiles `@usuario` |
| **Instagram** | Vertical (`Reel 9:16` o `4:5`) | `instagram.com/reel/CODIGO/`, `instagram.com/p/CODIGO/` | Historias (`/stories/`), enlaces temporales `/share/`, perfiles |
| **Facebook** | Horizontal `16:9` | `facebook.com/<pagina>/videos/ID`, `facebook.com/watch/?v=ID`, `facebook.com/reel/ID`, `fb.com/...` | Acortadores `fb.watch`, enlaces `/share/v/`, páginas sin video |

---

## Cómo insertar un video

1. Posiciona el cursor en el lugar del artículo donde aparecerá el video.
2. En el Ribbon superior, elige una de estas dos opciones:
   - Pestaña **Insertar** → botón **Video**.
   - Pestaña **Inicio** → icono de cámara **Insertar video**.
3. En el formulario emergente, pega el enlace completo en **URL del video**.
4. **Detección automática y vista previa:** al pegar una URL válida, el editor identifica la plataforma al instante (`TikTok`, `YouTube`, `Instagram` o `Facebook`) y muestra una vista previa embebida dentro del mismo cuadro antes de confirmar.
5. *(Opcional)* Completa el campo **Pie editorial del video (opcional)** (máximo 300 caracteres) para describir el clip.
6. Pulsa **Insertar video**.

![Popover de inserción de video detectando TikTok y mostrando vista previa](../assets/cap07-videos/20-video-popover-identificacion.png)
*Figura 7.1 — Ventana de inserción con detección automática de TikTok, vista previa oficial embebida en tiempo real y campo opcional de pie de video.*

---

## Validaciones al pegar un enlace

Por seguridad editorial y compatibilidad de publicación:

- Si pegas un enlace acortado (`vm.tiktok.com`, `fb.watch`, `/share/`), un tipo de contenido no embebible (Historias de Instagram o carrusel de fotos en TikTok), o código HTML crudo (`<iframe>` o `<blockquote>`), el editor bloquea la inserción y muestra un mensaje explicativo debajo del campo de URL indicando cómo obtener el enlace válido.

![Error de validación al intentar insertar un enlace corto de TikTok no canónico](../assets/cap07-videos/21-video-validacion-error.png)
*Figura 7.2 — Validación preventiva en el formulario cuando se pega un enlace acortado (vm.tiktok.com) en lugar de la URL canónica del video.*

---

## Previsualización de los cuatro proveedores en el editor

Cada plataforma conserva la orientación adecuada para su formato y un encabezado con su insignia identificadora:

![Video de YouTube insertado dentro del DocumentEditor](../assets/cap07-videos/22-video-youtube-editor.png)
*Figura 7.3 — Bloque editorial mostrando un video de YouTube en formato horizontal 16:9.*

![Video vertical de TikTok insertado dentro del DocumentEditor](../assets/cap07-videos/23-video-tiktok-editor.png)
*Figura 7.4 — Bloque editorial de TikTok adaptado automáticamente a formato vertical 9:16 mostrando la tarjeta oficial embebida de TikTok.*

![Publicación de video de Instagram insertada en el DocumentEditor](../assets/cap07-videos/24-video-instagram-editor.png)
*Figura 7.5 — Embed oficial de Instagram integrado en el lienzo editorial conservando su marco vertical limpio.*

![Video público de Facebook insertado en el DocumentEditor](../assets/cap07-videos/25-video-facebook-editor.png)
*Figura 7.6 — Video público de Facebook renderizado con controles de reproducción nativos dentro de la tarjeta.*

---

## Gestión del video insertado (reemplazar, caption, reordenar y eliminar)

En la parte superior e inferior de cada tarjeta de video cuentas con controles directos:

1. **Cambiar enlace:** pulsa **Cambiar enlace** en la cabecera del video para abrir el editor inline, pegar una URL nueva (incluso de **otro proveedor distinto**, por ejemplo cambiar de YouTube a TikTok) y pulsar **Guardar**.
2. **Pie de video (Caption):** haz clic en *«Añadir pie de video (opcional)...»* (o sobre el texto ya existente) bajo la tarjeta, escribe la descripción y presiona `Enter` o pulsa el icono `✓` (`Esc` cancela).
3. **Reordenar:** usa las flechas **Subir (`↑`)** y **Bajar (`↓`)** en la esquina superior derecha de la tarjeta.
4. **Abrir externamente (`↗`):** abre la publicación original en una pestaña nueva en la plataforma correspondiente.
5. **Eliminar (icono de papelera):** retira el bloque de video del artículo.

![Edición inline del enlace de un bloque de video existente](../assets/cap07-videos/26-video-edicion-reemplazo.png)
*Figura 7.7 — Formulario inline activado al pulsar «Cambiar enlace», permitiendo sustituir la URL o cambiar de plataforma sin borrar el bloque ni su pie.*

---

## Contenidos privados, eliminados o restringidos y errores de carga

- **Políticas de las plataformas:** YouTube, TikTok, Instagram y Facebook únicamente permiten reproducir publicaciones **públicas** que admitan inserción externa. Ningún editor puede reproducir dentro de la web un video eliminado o privado por su autor.
- **Cómo se ve un video no disponible:**
  - En YouTube, Instagram y Facebook la propia plataforma suele mostrar su aviso dentro del marco.
  - En **TikTok**, cuando un video fue eliminado o restringido, el reproductor externo suele quedar como un recuadro negro vacío sin texto interno.
- **Respaldo automático ante espera agotada y lector público:**
  - Si dentro del editor un reproductor tarda más de **8 segundos** sin responder (por bloqueo de red o extensiones de privacidad), la tarjeta sustituye el indicador de carga por los botones **Reintentar**, **Cambiar enlace** y **Abrir en `<Plataforma>`**.
  - En **Vista previa** y en el **Portal Público**, cada video muestra discretamente debajo del marco y del pie el enlace **`¿Problemas para reproducir? Ver video en <Plataforma> ↗`** para que el lector pueda abrir siempre la publicación original en su navegador.

---

**Anterior:** [Capítulo 6 — Columnas editoriales](./06-columnas.md) · **Siguiente:** [Capítulo 8 — Guardado y recuperación](./08-guardado-y-recuperacion.md)
