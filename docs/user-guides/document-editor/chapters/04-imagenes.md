# Capítulo 4 — Imágenes editoriales

El DocumentEditor permite incorporar fotografías dentro del cuerpo de la noticia con control independiente de alineación, ancho, comportamiento del texto alrededor, encuadre y pies de imagen.

---

## Formatos y límites de subida

- **Formatos admitidos:** únicamente **JPEG**, **PNG** y **WebP**.
- **Tamaño máximo por archivo:** **10 MB**.
- Si intentas subir otro formato o un archivo que supere el tamaño máximo, el editor rechaza el archivo de inmediato mostrando un aviso explicativo sin bloquear el artículo.

---

## Insertar una imagen

1. Coloca el cursor en el lugar del texto donde deseas añadir la fotografía.
2. En la cinta superior, puedes usar cualquiera de estas dos vías:
   - Pestaña **Insertar** → botón **Imagen** (`Cargar fotografía o ilustración (JPEG, PNG, WebP)`).
   - Pestaña **Inicio** → icono **Insertar imagen**.
3. Selecciona la imagen desde tu equipo. Durante la carga verás el indicador de progreso dentro del bloque hasta que aparezca la notificación *«Imagen subida correctamente»*.

---

## Seleccionar y editar una imagen

Al hacer clic sobre cualquier fotografía del lienzo se activa su marco azul y aparece la **barra contextual de herramientas de imagen** justo arriba del bloque:

![Imagen seleccionada mostrando su barra contextual completa](../assets/cap04-imagenes/10-imagen-barra-herramientas.png)
*Figura 4.1 — Fotografía seleccionada dentro del documento con su barra flotante superior y el tirador de movimiento en la esquina superior izquierda.*

---

## Redimensionamiento

Puedes ajustar el ancho de la fotografía dentro del artículo de tres formas:

- **Presets rápidos:** `25%`, `50%`, `75%` o `100%`.
- **Ajuste fino (`-` / `+`):** reduce o aumenta el ancho en incrementos del **5%**.
- **Arrastre o teclado en manija lateral:** arrastra el punto circular en la esquina inferior derecha de la imagen (o usa flechas `←` / `→` con teclado). Cuando el tamaño no coincide con los presets aparece un indicador numérico libre (ej. `45%`).

![Imagen redimensionada al 50% con barra de tamaño activa](../assets/cap04-imagenes/13-imagen-redimensionamiento.png)
*Figura 4.2 — Fotografía ajustada al preset 50% manteniendo la barra de herramientas visible para ajustes finos.*

---

## Alineación y ajuste del texto alrededor (`Rodear` vs. `Debajo`)

La barra superior distingue de forma independiente **dónde se ubica la imagen** y **cómo se comporta el texto posterior**:

1. **Alineación:** **Alinear a la izquierda**, **Centrar**, **Alinear a la derecha** o **Ancho completo**.
2. **Ajuste del texto (disponible al alinear a la izquierda o derecha):**
   - **Rodear:** el texto siguiente fluye al costado libre de la fotografía (estilo revista o periódico).
   - **Debajo:** conserva la alineación visual de la imagen (por ejemplo a la izquierda en ancho 50%), pero fuerza que todo el contenido siguiente comience debajo sin rodearla.

![Imagen alineada a la izquierda con ajuste Rodear](../assets/cap04-imagenes/11-imagen-ajuste-texto-rodear.png)
*Figura 4.3 — Imagen al 50% alineada a la izquierda con «Rodear» activado: el texto y la cita continúan en el espacio lateral derecho.*

![Imagen alineada a la izquierda con ajuste Debajo](../assets/cap04-imagenes/12-imagen-ajuste-texto-debajo.png)
*Figura 4.4 — Misma fotografía al 50% alineada a la izquierda al cambiar el ajuste a «Debajo»: el texto desciende automáticamente bajo la imagen.*

---

## Texto alternativo (`Alt`), pie de foto y encuadre

- **Texto alternativo (`T` / botón `Alt`):** añade una descripción accesible para lectores de pantalla y motores de búsqueda.
- **Pie de foto (`figcaption`):** haz clic en el botón de pie de foto en la barra (o toca/haz doble clic debajo de la imagen) para escribir una leyenda visible bajo la fotografía y confírmala con el icono de verificación (`✓`).
- **Encuadre y bordes:** abre el panel flotante desde el icono de recorte para elegir:
  - **Esquinas:** `Recto`, `Suave`, `Editorial` o `Amplio`.
  - **Proporción del marco:** `Original` (`auto`), `16/9`, `4/3`, `1/1` o `3/4`.
  - **Ajuste en el marco** (cuando usas una proporción fija): **Cubrir** (rellena el marco recortando excedentes) o **Contener** (muestra la foto completa).
  - **Punto focal** (en modo *Cubrir*): activa **Arrastrar foto**, elige un preset rápido (`Centro`, `Arriba`, `Abajo`, `Izquierda`, `Derecha`) o mueve los deslizadores **Horizontal** y **Vertical**, y confirma con **Listo** (o vuelve atrás con **Restablecer encuadre**).

![Panel flotante de Encuadre y bordes sobre una imagen editorial](../assets/cap04-imagenes/14-imagen-encuadre-borde-focal.png)
*Figura 4.5 — Panel «Encuadre y bordes de imagen» abierto con selector de proporción (16/9), ajuste Cubrir/Contener y controles de punto focal.*

---

## Mover, reemplazar, eliminar y errores de carga

- **Mover de posición:** usa los botones **Subir** (`↑`) / **Bajar** (`↓`) de la barra, o arrastra desde la manija superior izquierda (`✥`).
- **Reemplazar archivo:** el icono de recambio sustituye la fotografía desde tu computadora **conservando el pie de foto, Alt, tamaño y alineación previos**.
- **Eliminar (icono de papelera):** retira la imagen del cuerpo de la noticia. Pulsa `Esc` o **×** para simplemente deseleccionarla.
- **Estados de carga y error:** mientras sube una foto verás la opción **Cancelar subida**; si ocurre un corte de red o falla el servidor, el bloque muestra *«Error al subir la imagen»* con los botones **Reintentar** o **Eliminar** sin dañar el texto redactado.

---

**Anterior:** [Capítulo 3 — Escritura y formato de texto](./03-texto-y-formato.md) · **Siguiente:** [Capítulo 5 — Galerías](./05-galerias.md)
