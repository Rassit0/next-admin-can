# Capítulo 8 — Guardado y recuperación

En Gestión360, una noticia administra por separado sus **Metadatos** (*Información General*) y su **Cuerpo editorial** (*Contenido del Artículo*). Entender los indicadores de guardado garantiza que nunca pierdas trabajo redactado ni dejes cambios sin publicar.

---

## Creación frente a Edición

- **Al crear una noticia nueva (`/admin/web/news/new`):** todos los datos iniciales (Título, Extracto, Categoría, Estado, Portada y cuerpo del DocumentEditor) se envían juntos al pulsar el botón azul **Crear Noticia**. Si prefieres abandonar sin crear nada, pulsa **Cancelar**.
- **Al editar una noticia existente (`/admin/web/news/[id]/edit`):** cuentas con botones diferenciados para no sobrescribir innecesariamente secciones intactas:
  - En *Información General*: **Descartar cambios** y **Guardar cambios**.
  - En *Contenido del Artículo*: **Descartar cambios** y **Guardar contenido**.
  - **Botón combinado `Guardar todo`:** aparece en color verde automáticamente cuando modificaste **ambas cosas** a la vez (por ejemplo el Extracto o Estado y además un párrafo o video). Permite guardar ambos bloques en un solo clic.

---

## Estados de guardado visibles en pantalla

Observa dos zonas clave para saber si tu trabajo está sincronizado con el servidor:

1. **En la barra superior de acciones:**
   - **`✓ Guardado`:** los últimos cambios enviados ya se almacenaron correctamente en la base de datos.
   - **`● Cambios sin guardar`:** hiciste modificaciones locales que aún no enviaste al servidor. Habilita los botones **Guardar contenido**, **Guardar cambios** o **Guardar todo**.
   - **`◌ Guardando...`:** envío en curso; espera a que finalice antes de cerrar la pestaña.
   - **`⚠ No se pudo guardar`:** ocurrió un fallo de red o validación al guardar; mantén la pestaña abierta, revisa tu conexión y vuelve a pulsar el botón de guardado.
2. **En la barra inferior del DocumentEditor:**
   - Punto verde **`Guardado sincronizado`** cuando el contenido coincide con el último guardado.
   - Punto ámbar **`Borrador con cambios`** mientras hay ediciones locales pendientes dentro del lienzo.

![Indicador de cambios pendientes y botón Guardar todo activos](../assets/cap08-guardado/27-estados-guardado-cambios-pendientes.png)
*Figura 8.1 — Estado «● Cambios sin guardar» en el encabezado de Contenido del Artículo, habilitando «Descartar cambios», «Guardar todo» y «Guardar contenido».*

![Barra inferior mostrando estado Guardado sincronizado tras guardar](../assets/cap08-guardado/28-estados-guardado-sincronizado.png)
*Figura 8.2 — Barra de estado inferior del editor mostrando punto verde «Guardado sincronizado» junto al conteo actualizado del artículo.*

---

## Salida accidental y confirmación de descarte

- El formulario vigila los cambios locales pendientes en ambas secciones:
  - Si pulsas **Volver a noticias** o **Cancelar** habiendo cambios sin guardar, se abre un **diálogo modal de confirmación** advirtiendo sobre las modificaciones pendientes antes de abandonar la página.
  - De igual forma, pulsar **Descartar cambios** solicita confirmación antes de restaurar la última versión guardada en el servidor.

> [!IMPORTANT]
> El DocumentEditor guarda en base de datos **únicamente cuando pulsas Guardar contenido, Guardar cambios, Guardar todo o Crear Noticia** (no realiza autoguardado silencioso periódico al servidor mientras escribes). Si cierras bruscamente la pestaña del navegador antes de guardar, los cambios desde el último guardado no quedarán en el servidor.

---

## Reabrir y recuperar una noticia guardada

1. Entra al listado **Noticias** (`/admin/web/news`).
2. Localiza el artículo y selecciona la opción para editar.
3. Al cargarse `/admin/web/news/[id]/edit`, el editor reconstruye automáticamente todo el contenido guardado:
   - Párrafos, encabezados, citas, colores y enlaces.
   - Imágenes individuales con su ancho, proporción, alineación y ajuste (`Rodear` / `Debajo`).
   - Galerías completas en su distribución (`Cuadrícula` / `Mosaico` / `Tira`).
   - Columnas editoriales y videos multiplataforma con sus pies exactos (incluyendo comillas, tildes y emojis).
4. En modo edición, la tarjeta *Información General* aparece inicialmente compactada para dejar mayor espacio al editor; haz clic sobre su encabezado cuando necesites desplegarla.

![Reapertura íntegra de una noticia previamente guardada con sus bloques reconstruidos](../assets/cap08-guardado/29-reapertura-noticia-guardada.png)
*Figura 8.3 — Noticia recuperada tras salir del editor y volver a abrirla: todos los bloques multimedia, pies de video y controles vuelven intactos.*

---

**Anterior:** [Capítulo 7 — Videos multiplataforma](./07-videos.md) · **Siguiente:** [Capítulo 9 — Vista previa y publicación](./09-vista-previa-y-publicacion.md)
