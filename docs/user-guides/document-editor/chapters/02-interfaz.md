# Capítulo 2 — Conociendo la interfaz

El **DocumentEditor** organiza todas sus herramientas en cuatro zonas claras para que encuentres rápidamente cada función sin saturar la pantalla de redacción.

---

## 1. La cinta superior de herramientas (`Ribbon`)

La cinta permanece fija en la parte superior del editor incluso al desplazarte hacia abajo en artículos largos. A la derecha muestra la insignia **Lienzo Editorial Continuo** y a la izquierda cuatro pestañas:

- **Inicio:** acceso rápido a las acciones más frecuentes (`Deshacer` / `Rehacer`, selector de `Párrafo Normal` y `Título 1`–`6`, negrita, cursiva, subrayado, tachado, color de texto y resaltado, alineación, interlineado, espaciado, sangrías, listas, cita, separador, enlace, imagen, columnas, galería y video).
- **Insertar:** botones amplios y etiquetados dedicados a agregar elementos multimedia y de estructura (**Imagen**, **Galería**, **Video**, **Hipervínculo**, **Cita en bloque**, **Separador** y **Columnas**).
- **Disposición:** acceso directo a niveles de título (`T1` a `T6`), ajuste de sangrías izquierda/primera línea y el botón **Restablecer** para limpiar márgenes e interlineado de párrafo.
- **Revisar:** muestra en la propia barra las estadísticas en tiempo real (`palabras`, `caracteres` y tiempo aproximado en `min de lectura`) junto al botón **Limpiar formato** para la selección activa.

![Pestaña Inicio del Ribbon superior del DocumentEditor](../assets/cap02-interfaz/03-ribbon-pestana-inicio.png)
*Figura 2.1 — Cinta superior en la pestaña «Inicio» con controles de historial, tipografía, alineación, sangrías, listas e inserción rápida.*

![Pestaña Insertar del Ribbon superior](../assets/cap02-interfaz/04-ribbon-pestana-insertar.png)
*Figura 2.2 — Pestaña «Insertar» con accesos directos etiquetados para Imagen, Galería, Video, Hipervínculo, Cita en bloque, Separador y Columnas.*

![Pestaña Disposición del Ribbon superior](../assets/cap02-interfaz/05-ribbon-pestana-disposicion.png)
*Figura 2.3 — Pestaña «Disposición» orientada a jerarquía rápida de títulos, sangrías y restablecimiento de formato de párrafo.*

![Pestaña Revisar del Ribbon superior con métricas del documento](../assets/cap02-interfaz/06-ribbon-pestana-revisar.png)
*Figura 2.4 — Pestaña «Revisar» mostrando el conteo en vivo de palabras, caracteres, tiempo estimado de lectura y «Limpiar formato».*

---

## 2. Área de escritura y selección de texto

Debajo de la cinta se encuentra la mesa de trabajo gris suave con una hoja central blanca de ancho editorial equilibrado:

- Haz clic en cualquier parte de la hoja para situar el cursor y empezar a escribir.
- Al seleccionar una palabra o frase con el ratón o el teclado (`Shift + flechas`), el texto queda resaltado y habilita el formato puntual tanto desde la cinta como desde la barra flotante contextual (`BubbleToolbar`).
- Al pie del editor aparece la **barra de estado inferior** con:
  - Conteo vivo: `{N} palabras • {M} caracteres • ~{T} min de lectura`.
  - Indicador de sincronización: punto verde **`Guardado sincronizado`** o punto ámbar **`Borrador con cambios`**.
  - Etiqueta de modo: **`Lienzo Continuo`**.

![Área de escritura con párrafo seleccionado y barra de estado inferior](../assets/cap02-interfaz/07-area-escritura-seleccion.png)
*Figura 2.5 — Lienzo central de redacción con texto seleccionado y la barra de estado inferior mostrando conteo de palabras y estado de borrador.*

---

## 3. Herramientas contextuales y selección de elementos

Además del Ribbon fijo, cada objeto editorial complejo muestra su propia barra o marco cuando haces clic sobre él:

- **Texto seleccionado:** aparece la **barra contextual flotante (`BubbleToolbar`)** justo encima de la selección.
- **Imagen seleccionada:** aparece un borde azul/primario con la barra superior flotante de imagen (`Alineación`, `Ajuste del texto`, `Tamaño`, `Reordenar`, `Alt`, `Pie de foto`, `Encuadre`, `Reemplazar`, `Eliminar` y `Deseleccionar`) además de tiradores táctiles de movimiento y ancho.
- **Galería seleccionada o activa:** muestra su barra superior de diseño (`Cuadrícula`, `Mosaico`, `Tira`), columnas, separación, botón `Agregar` y el contador actual sobre el límite máximo (`X/20`).
- **Columnas activas:** cuando el cursor está dentro de una columna aparece la barra superior con selector `2` o `3` columnas, `Intercambiar`, flechas de columna, proporciones, separación, mover bloque y `Desarmar columnas`.
- **Bloque de video:** incluye cabecera propia con insignia de plataforma (`YouTube`, `TikTok`, `Instagram`, `Facebook`), botones para mover arriba/abajo, `Cambiar enlace`, abrir enlace externo, editar pie de video y eliminar.

---

## 4. Barra superior del artículo, Pantalla Completa y Guardado

Sobre el **DocumentEditor**, en la cabecera de **Contenido del Artículo**, encontrarás las acciones globales de la noticia:

| Control | Modo Creación | Modo Edición | Función |
|---|---|---|---|
| **Expandir / Contraer** (`Pantalla completa`) | Disponible | Disponible | Oculta el resto de la página para redactar a pantalla completa; arriba aparece el título editable y el botón **Metadatos**. |
| **Vista previa** | Disponible | Disponible | Abre la vista previa simulando Escritorio, Tablet y Móvil. |
| **Cancelar / Descartar cambios** | **Cancelar** | **Descartar cambios** | Cancela la creación o descarta cambios no guardados del contenido (con confirmación). |
| **Crear Noticia / Guardar contenido** | **Crear Noticia** | **Guardar contenido** | Guarda el artículo en el servidor. Solo se habilita en edición cuando hiciste cambios en el cuerpo. |
| **Guardar todo** | No aplica | Visible solo si cambiaron **ambos**: metadatos y contenido | Guarda en una sola operación tanto la **Información General** como el **Contenido del Artículo**. |
| **Indicador de estado** | — | `✓ Guardado`, `● Cambios sin guardar`, `◌ Guardando...`, `⚠ No se pudo guardar` | Muestra si el contenido de la noticia está sincronizado con el servidor. |

> [!TIP]
> Si trabajas en **Pantalla completa** y necesitas ajustar la categoría, portada o cambiar de `Borrador` a `Publicado`, no hace falta salir del modo inmersivo: pulsa el botón **Metadatos** en la barra superior de pantalla completa.

---

**Anterior:** [Capítulo 1 — Introducción al DocumentEditor](./01-introduccion.md) · **Siguiente:** [Capítulo 3 — Escritura y formato de texto](./03-texto-y-formato.md)
