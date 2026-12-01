# Catálogo Técnico de Componentes Reutilizables — Frontend Gestión360 (`next-admin-can`)

> **Documento vivo de arquitectura y reutilización.**  
> Última actualización basada en auditoría directa del código fuente en `src/`. Todas las rutas, interfaces, props y conteos de consumidores descritos corresponden a implementaciones verificadas en el repositorio.

---

## Índice

1. [Introducción](#1-introducción)
2. [Arquitectura general](#2-arquitectura-general)
3. [Componentes globales](#3-componentes-globales)
4. [Componentes compartidos por dominio](#4-componentes-compartidos-por-dominio)
5. [Componentes especializados y legado](#5-componentes-especializados-y-legado)
6. [Hooks, utilidades e infraestructura compartida](#6-hooks-utilidades-e-infraestructura-compartida)
7. [Infraestructura de edición y contenido](#7-infraestructura-de-edición-y-contenido)
8. [Nuevo componente `ImageLightbox`](#8-nuevo-componente-imagelightbox)
9. [Guía para futuras implementaciones](#9-guía-para-futuras-implementaciones)
10. [Mantenimiento del catálogo](#10-mantenimiento-del-catálogo)

---

## 1. Introducción

### Propósito del documento
Este catálogo centraliza los componentes, hooks, proveedores, adaptadores y utilidades reutilizables del frontend de **Gestión360 (`next-admin-can`)**. Sirve como referencia rápida tanto para desarrolladores como para agentes de programación antes de diseñar o crear nuevas piezas de interfaz o lógica transversal.

### Alcance de la auditoría
Se auditaron exhaustivamente las capas transversales del repositorio (`src/ui/`, `src/shared/`, `src/hooks/`, `src/utils/`, `src/lib/`, `src/common/`, `src/components/`, `src/config/`, `src/modules/portal/shared/` y los módulos editoriales de `src/modules/cms/news/` y `src/app/(web)/present/[slug]/`).  
No se inventariaron páginas individuales ni subcomponentes internos específicos de formularios de negocio de cada módulo en `src/modules/*`.

### Convenciones de clasificación

| Categoría | Criterio de clasificación |
| --- | --- |
| **Global** | Reutilizable en prácticamente cualquier módulo del sistema; API desacoplada de dominios concretos. |
| **Compartido por dominio** | Reutilizable en múltiples pantallas o submódulos de un mismo dominio (panel administrativo, tablas/listados, portal público, contenido editorial). |
| **Infraestructura** | Hooks, proveedores React, helpers de permisos, adaptadores HTTP, sanitizadores y utilidades transversales. |
| **Especializado** | Diseñado para un caso de uso concreto; puede servir de referencia pero no debe importarse en otros módulos sin adaptación. |
| **Experimental o legado** | Presente por retrocompatibilidad o duplicación histórica; no recomendado para nuevos desarrollos. |

---

## 2. Arquitectura general

### Organización de carpetas en `src/`

```text
src/
├── ui/                         # Sistema UI transversal (barrel principal: src/ui/index.ts)
│   ├── components/
│   │   ├── image-lightbox/     # Visualizador ampliado reutilizable (Global)
│   │   ├── document-editor/    # Editor documental TipTap + Normalizador + DocumentRenderer
│   │   ├── rich-text/          # Editor rich-text ligero + RichTextContent (inline/legacy)
│   │   ├── file-uploader/      # Selector drag & drop de archivos
│   │   ├── filters/            # Filtros sincronizados con URL searchParams
│   │   ├── pagination/         # Paginación y selector de límite por página (URL)
│   │   ├── table/              # Cabeceras ordenables (URL)
│   │   ├── table-actions/      # Acciones de fila con control RBAC
│   │   ├── page/               # HeaderPage, Breadcrumb, ErrorPage, ModuleGuard
│   │   ├── navigation/         # TabsRouteNavigation, IconRegistry, helpers URL/grupos
│   │   ├── sidebar/            # Sidebar colapsable con persistencia de preferencias
│   │   ├── header/             # Header administrativo, ThemeButton, UserAccountDropdown
│   │   ├── bottom-navbar/      # Navegación móvil inferior + hoja deslizable (MoreMenu)
│   │   ├── footer/             # GlobalFooter
│   │   ├── button-back/        # Botón de retorno
│   │   ├── button-redirection/ # Botones de navegación (ButtonAdd, ButtonEdit, ButtonRedirect)
│   │   └── InfoTooltip.tsx     # Tooltip informativo accesible
├── shared/                     # Providers globales y helpers RBAC/contexto de usuario
├── hooks/                      # Hooks globales (useStorage)
├── utils/                      # Adaptador HTTP (CANApiAdapter), handleServerAction, resolvePageData, fechas, constantes
├── lib/                        # Utilidades base (cn, current-institution)
├── common/                     # Dropzone de imagen acoplado a useStorage (uso puntual)
├── components/ui/              # Botón estilo shadcn/cva aislado (ver sección Legado)
└── modules/                    # Módulos funcionales por dominio (cms, portal, students, players, etc.)
```

### Convenciones de exportación e integración
- **UI base:** `@heroui/react` + `@heroui/styles` + Tailwind CSS v4 + tokens semánticos CSS en `src/app/globals.css` (`--surface`, `--surface-secondary`, `--foreground`, `--border`, `--field-background`, etc.) con soporte para `.dark` / `[data-theme="dark"]`.
- **Iconografía:** conviven `lucide-react` (predominante en módulos nuevos, editoriales y portal) y `@hugeicons/react` (predominante en panel administrativo y tablas).
- **Barrel principal:** `@/ui` (`src/ui/index.ts`) re-exporta la mayoría de los componentes administrativos, `rich-text` e `image-lightbox`. `document-editor` se importa desde `@/ui/components/document-editor` (y sus sub-barrels `renderer`, `normalizers`, `utils`).
- **Patrón URL-driven en listados:** `Filters`, `SectionFilters`, `DateRangeFilter`, `StatusFilter`, `PaginationSection`, `PerPage` y `SortableColumnHeader` sincronizan su estado mediante `next/navigation` (`useSearchParams` / `router.replace`) para integrarse directamente con Server Components.

---

## 3. Componentes globales

### 3.1. `ImageLightbox` y `useImageLightbox`
- **Categoría:** Global
- **Ruta:** `src/ui/components/image-lightbox/` (re-exportado desde `src/ui/index.ts`)
- **Responsabilidad:** Visualizador ampliado de imágenes (imagen individual o colecciones ordenadas) desacoplado de cualquier módulo de negocio.
- **Documentación completa:** ver [Sección 8 — Nuevo componente `ImageLightbox`](#8-nuevo-componente-imagelightbox).

---

### 3.2. `FileUploader`
- **Categoría:** Global
- **Ruta:** `src/ui/components/file-uploader/FileUploader.tsx`
- **Responsabilidad:** Selector interactivo de archivos con drag & drop, validación de límite de archivos y tamaño máximo, y vista de lista con eliminación individual.
- **Problema que resuelve:** Evita reimplementar zonas de carga de archivos en formularios de distintos módulos sin acoplar el componente al servicio de subida.
- **Funcionalidades principales:** Selección múltiple o simple, drag & drop, validación por `maxFiles` y `maxSizeMB`, listado de archivos seleccionados con botón de borrado.
- **API pública (`FileUploaderProps`):**
  ```ts
  export interface FileUploaderProps {
    files: File[];
    onFilesChange: (files: File[]) => void;
    maxFiles?: number;        // default: 5
    accept?: string;          // default: "image/jpeg, image/png, image/webp, application/pdf"
    maxSizeMB?: number;       // default: 20
    className?: string;
  }
  ```
- **Dependencias importantes:** `@heroui/react` (`Button`), `@hugeicons/react`, `clsx`.
- **Consumidores actuales:** 11 archivos (incluyendo formularios de CMS, pagos, transacciones y perfiles).
- **Ejemplo de uso:**
  ```tsx
  import { FileUploader } from "@/ui/components/file-uploader/FileUploader";

  <FileUploader
    files={files}
    onFilesChange={setFiles}
    maxFiles={3}
    accept="image/jpeg, image/png, image/webp"
    maxSizeMB={5}
  />
  ```
- **Limitaciones:** No ejecuta el upload HTTP ni muestra barras de progreso; la subida corresponde al consumidor (por ejemplo con `useStorage` o Server Actions).
- **Recomendación:** **Reutilizar** como selector de archivos estándar en formularios.

---

### 3.3. `InfoTooltip`
- **Categoría:** Global
- **Ruta:** `src/ui/components/InfoTooltip.tsx` (re-exportado en `@/ui`)
- **Responsabilidad:** Botón discreto de ayuda contextual que despliega una explicación breve mediante Tooltip.
- **Problema que resuelve:** Homogeneiza la ayuda inline en campos, métricas y cabeceras.
- **API pública:** `{ text: string }`.
- **Dependencias importantes:** `@heroui/react` (`Tooltip`).
- **Consumidores actuales:** 32 archivos en múltiples módulos.
- **Ejemplo de uso:**
  ```tsx
  import { InfoTooltip } from "@/ui";

  <div className="flex items-center gap-1.5">
    <span>Saldo pendiente</span>
    <InfoTooltip text="Incluye únicamente cargos vencidos y vigentes." />
  </div>
  ```
- **Limitaciones:** Solo acepta texto plano (`string`); no admite contenido JSX complejo ni posición configurable.
- **Recomendación:** **Reutilizar** para aclaraciones breves en etiquetas y métricas.

---

### 3.4. `ErrorPage`
- **Categoría:** Global
- **Ruta:** `src/ui/components/page/error/ErrorPage.tsx` (re-exportado en `@/ui`)
- **Responsabilidad:** Pantalla estandarizada de error (permisos 403, recurso no encontrado o fallo de carga) con acción de retorno opcional.
- **Problema que resuelve:** Evita vistas de error inconsistentes en rutas administrativas y fronteras `error.tsx`.
- **API pública:** `{ message: string; path?: { href: string; label: string } }`.
- **Dependencias importantes:** `next/link`, `@heroui/react`.
- **Consumidores actuales:** 91 archivos (páginas, `ModuleGuard` y error boundaries).
- **Ejemplo de uso:**
  ```tsx
  import { ErrorPage } from "@/ui";

  <ErrorPage
    message="No se pudo cargar el expediente."
    path={{ href: "/admin/students", label: "Volver a Estudiantes" }}
  />
  ```
- **Limitaciones:** Orientado a errores de pantalla completa, no a errores inline dentro de formularios.
- **Recomendación:** **Reutilizar** en todas las rutas y guardas de error.

---

### 3.5. `HeaderPage` y `BreadcrumbList`
- **Categoría:** Global
- **Ruta:** `src/ui/components/page/header/Header.tsx` (re-exportado en `@/ui`)
- **Responsabilidad:** Cabecera estandarizada de página con migas de pan (`BreadcrumbItem[]`), título, descripción, botón de retorno opcional y slot de acciones.
- **Problema que resuelve:** Mantiene consistencia tipográfica, responsive y de navegación en todas las vistas internas.
- **API pública:**
  ```ts
  export interface BreadcrumbItem {
    label: string;
    href?: string;
  }
  // Props:
  // title: string | React.ReactNode
  // description?: string | React.ReactNode
  // action?: React.ReactNode
  // children?: React.ReactNode
  // urlBase?: string
  // breadcrumb?: BreadcrumbItem[]
  // showButtonBack?: boolean (default: true)
  ```
- **Dependencias importantes:** `ButtonBack`, `BreadcrumbList`.
- **Consumidores actuales:** Amplio uso en páginas de `/admin/**`.
- **Ejemplo de uso:**
  ```tsx
  import { HeaderPage, ButtonAdd } from "@/ui";

  <HeaderPage
    title="Noticias"
    description="Gestión editorial del portal institucional"
    breadcrumb={[{ label: "Web", href: "/admin/web" }, { label: "Noticias" }]}
    action={<ButtonAdd href="/admin/web/news/new" label="Nueva noticia" />}
  />
  ```
- **Limitaciones:** Estilo visual pensado para el panel administrativo; no aplica al diseño del portal público.
- **Recomendación:** **Reutilizar** en toda vista del panel administrativo.

---

### 3.6. Botones de navegación (`ButtonBack`, `ButtonAdd`, `ButtonEdit`, `ButtonRedirect`)
- **Categoría:** Global
- **Rutas:**
  - `src/ui/components/button-back/ButtonBack.tsx`
  - `src/ui/components/button-redirection/ButtonAdd.tsx`
  - `src/ui/components/button-redirection/ButtonEdit.tsx`
  - `src/ui/components/button-redirection/ButtonRedirect.tsx`
  - Todos re-exportados en `@/ui`.
- **Responsabilidad:** Botones estandarizados de navegación con estilos HeroUI y transición de rutas Next.js.
- **API pública verificada:**
  - `ButtonBack()`: sin props, retrocede en historial.
  - `ButtonAdd({ href: string; label?: string })` (default `"Agregar"`).
  - `ButtonEdit({ href: string })`.
  - `ButtonRedirect({ href, label, variant, ... })`.
- **Consumidores actuales:** `ButtonEdit` (16), `ButtonAdd` (13), `ButtonBack` (4), `ButtonRedirect` (4).
- **Recomendación:** **Reutilizar** para acciones estándar de navegación CRUD.

---

## 4. Componentes compartidos por dominio

### 4.1. Dominio: Tablas, Filtros y Paginación (Panel Administrativo)

| Componente | Ruta | API verificada | Uso real | Responsabilidad |
| --- | --- | --- | --- | --- |
| **`SectionFilters`** | `src/ui/components/filters/SectionFilters.tsx` | `{ actions?, children?, showSearch?, searchPlaceholder? }` | 56 archivos | Barra compuesta con `Filters` + `PerPage` + acciones derechas. |
| **`Filters`** | `src/ui/components/filters/Filters.tsx` | `{ showSearch?: boolean; searchPlaceholder?: string; children? }` | 24 archivos | Búsqueda con debounce (`300ms`) sincronizada con `?search=` y reset de `page=1`. |
| **`DateRangeFilter`** | `src/ui/components/filters/DateRangeFilter.tsx` | `{ startKey?: string; endKey?: string }` (defaults `"start"`, `"end"`) | 9 archivos | Selector de rango de fechas HeroUI + presets sincronizado con URL. |
| **`StatusFilter`** | `src/ui/components/filters/StatusFilter.tsx` | `{ options: { id: string; name: string }[]; defaultSelected?; label?; className? }` | 5 archivos | Select de estado sincronizado con `?status=`. |
| **`TabsTypeFilter`** | `src/ui/components/filters/TabsTypeFilter.tsx` | `{ paths: { ... }[] }` | 12 archivos | Pestañas de filtrado por ruta/tipo. |
| **`SortableColumnHeader`** | `src/ui/components/table/SortableColumnHeader.tsx` | `{ children: ReactNode; id: string; className? }` | 32 archivos | Encabezado ordenable sincronizado con `?sortField=` y `?orderBy=asc\|desc`. |
| **`TableActions`** | `src/ui/components/table-actions/TableActions.tsx` | `{ actions: ActionDef[]; mode?: "responsive" \| "dropdown" \| "buttons" }` | 7 archivos | Acciones de fila filtradas automáticamente por `usePermissions()` (RBAC). |
| **`PaginationSection`** | `src/ui/components/pagination/Pagination.tsx` | `{ totalPages: number; itemsPerPage: number; totalItems: number }` | 8 archivos | Paginación sincronizada con `?page=` y conteo de elementos. |
| **`PerPage`** | `src/ui/components/pagination/PerPage.tsx` | Sin props (lee/escribe `?limit=` / `?perPage=`) | 3 archivos (+ vía `SectionFilters`) | Selector de elementos por página. |

- **Dependencias importantes:** `next/navigation`, `@heroui/react`, `use-debounce`, `@internationalized/date`, `PermissionsProvider` (`TableActions`).
- **Limitaciones:** Acoplados a URL `searchParams` de Next.js; no usar en modales o subtablas puramente locales en memoria sin adaptar.
- **Ejemplo de uso (`TableActions`):**
  ```tsx
  import { TableActions, type ActionDef } from "@/ui";
  import { Edit02Icon, Delete02Icon } from "@hugeicons/core-free-icons";

  const actions: ActionDef[] = [
    { key: "edit", label: "Editar", icon: Edit02Icon, href: `/admin/web/news/${id}/edit`, permission: "NEWS_UPDATE" },
    { key: "delete", label: "Eliminar", icon: Delete02Icon, danger: true, onPress: handleDelete, permission: "NEWS_DELETE" },
  ];

  <TableActions actions={actions} mode="responsive" />
  ```

---

### 4.2. Dominio: Shell, Navegación y Seguridad Administrativa

- **`ModuleGuard`** (`src/ui/components/page/error/ModuleGuard.tsx`, 12 archivos) — **Server Component** asíncrono.
  - **API:** `{ moduleId: string; childRouteId?: string; children: ReactNode }`.
  - **Responsabilidad:** Verifica permisos del usuario autenticado en el servidor (`getCurrentUserPermissions` + `hasModuleAccess`) y renderiza `ErrorPage` 403 si no tiene acceso.
- **`TabsRouteNavigation`** (`src/ui/components/navigation/TabsRouteNavigation.tsx`, 16 archivos) — Navegación por pestañas sincronizada con subrutas (`{ routes: { value: string; title: ReactNode }[]; defaultRoute?; basePath?; variant?: "primary" | "secondary" }`).
- **`Sidebar` y `SidebarContentArea`** (`src/ui/components/sidebar/`, 17 archivos) — Navegación lateral colapsable con estado persistido (`useSidebarPrefs.ts`).
- **`Header`**, **`ThemeButton`**, **`UserAccountDropdown`** (`src/ui/components/header/`) — Barra superior administrativa con cambio de tema claro/oscuro y menú de cuenta.
- **`BottonNavBar` y `MoreMenu`** (`src/ui/components/bottom-navbar/`, 5 archivos) — Navegación móvil inferior con gestos táctiles (`sheet-gesture.ts`) y hoja deslizable.
- **`GlobalFooter`** (`src/ui/components/footer/GlobalFooter.tsx`, 7 archivos) — Pie de página institucional con versión (`src/config/version.ts`).

---

### 4.3. Dominio: Portal Público (`src/modules/portal/shared/components/`)
Componentes compartidos entre las rutas públicas del portal (`/` y `/present`, `/schools`, `/teams`, `/institution`, `/contact`):
- **`SiteHeader`** (`site-header.tsx`) y **`SiteFooter`** (`site-footer.tsx`): cabecera y pie del portal público.
- **`ContactSecretaryModal`** (`contact-secretary-modal.tsx`): modal de contacto rápido con secretaría del club.
- **Animaciones/microinteracciones de portal:** `CountUp`, `Magnetic`, `TiltCard`, `Typewriter` (dependen de `framer-motion`; orientados a marketing/portal, no recomendados para vistas densas de administración).

---

## 5. Componentes especializados y legado

| Elemento | Ruta | Categoría | Notas y recomendación |
| --- | --- | --- | --- |
| **`NewsEditorForm`** | `src/modules/cms/news/components/puck/NewsEditorForm.tsx` | Especializado | Orquesta formulario de noticia, sesiones de carga `uploadSessionId`, `DocumentEditor`, validación previa al guardado y `NewsPreview`. No reutilizar fuera de Noticias. |
| **`NewsPreview`** | `src/modules/cms/news/components/puck/NewsPreview.tsx` | Especializado | Overlay de vista previa responsive (escritorio/tablet/móvil) que envuelve `NewsDetail` con `isPreview={true}` y cierre por `Escape`. |
| **`NewsDetail`** | `src/app/(web)/present/[slug]/news-detail.tsx` | Especializado | Renderizado editorial completo de noticia (portada, metadatos, tiempo de lectura, `DocumentRenderer`, compartir, relacionadas e `ImageLightbox`). |
| **`ImageUploaderDropzone`** | `src/common/components/form/ImageUploaderDropzone.tsx` | Especializado / uso puntual (1 archivo) | Acoplado directamente a `useStorage()`. Preferir `FileUploader` para formularios nuevos o desacoplar el handler de upload antes de extenderlo. |
| **`shared-blocks.tsx` / `config.client.tsx` / `config.server.tsx`** | `src/modules/cms/news/components/puck/` | Experimental o legado | Capa de compatibilidad Puck v1 mantenida como respaldo mientras `DocumentRenderer` consolida el renderizado unificado. No usar en nuevos módulos. |
| **`NewsDetailClient`** | `src/app/(web)/present/[slug]/news-detail-client.tsx` | Experimental o legado | Variante cliente antigua basada únicamente en HTML crudo; reemplazada en la práctica por `NewsDetail` + `DocumentRenderer`. Revisar para retiro futuro. |
| **`Button` (shadcn/cva)** | `src/components/ui/button.tsx` | Experimental o legado | Botón aislado fuera de `src/ui/` que duplica la base de `@heroui/react` (`Button`). No utilizar en pantallas nuevas que ya usen HeroUI. |
| **`CANApi.adapter copy.ts`** | `src/utils/api/CANApi.adapter copy.ts` | Experimental o legado | Copia duplicada histórica junto a `CANApi.adapter.ts`. Candidato a eliminación tras verificar que no tiene importaciones activas. |
| **Duplicación `Crest` y `ParticlesBackground`** | `src/ui/components/crest.tsx` vs `src/modules/portal/shared/components/crest.tsx`; `src/ui/components/particles-background/` vs `src/modules/portal/home/components/particles-background.tsx` | Requiere consolidación | Existen dos implementaciones paralelas de ambos componentes visuales; conviene unificarlas en una sola fuente cuando se refactorice el portal. |

---

## 6. Hooks, utilidades e infraestructura compartida

### 6.1. Hooks y Proveedores React
- **`useImageLightbox`** (`src/ui/components/image-lightbox/useImageLightbox.ts`, **Infraestructura / Global**) — Gestiona apertura de imagen individual (`openImage`) o colección (`openGallery`) para `<ImageLightbox />`.
- **`useStorage`** (`src/hooks/useStorage.ts`, **Infraestructura**, 4 archivos) — Sube y elimina adjuntos mediante Server Actions de `modules/storage/actions/upload`. Retorna `{ uploadFiles, deleteFile, isUploading, error }`.
- **`PermissionsProvider` y `usePermissions`** (`src/shared/providers/PermissionsProvider.tsx`, **Infraestructura**, 14 archivos) — Expone el arreglo de permisos RBAC del usuario en Client Components.
- **`Providers` y `QueryProvider`** (`src/shared/providers/Providers.tsx`, `QueryProvider.tsx`, **Infraestructura**) — Composición raíz de React Query (`@tanstack/react-query`), `next-themes`, sesión y toast (`sonner`).

### 6.2. Helpers de Permisos y Contexto Servidor
- **`src/shared/helpers/permissions.ts`** (**Infraestructura**): `hasRequiredPermissions`, `getAllowedChildRoutes`, `getFirstAllowedChildRoute`, `filterNavigation`.
- **`src/shared/helpers/server-permissions.ts`** (**Infraestructura**): `getCurrentUserPermissions` (Server Components / Server Actions).
- **`src/shared/helpers/server-context.ts`** (**Infraestructura**): `getCurrentPerson`, `getCurrentUserContext` (tipado: `AuthIdentity`, `CurrentPerson`, `CurrentUserContext`).

### 6.3. Utilidades HTTP, Server Actions y Helpers Transversales
- **`CANApiAdapter` y `api`** (`src/utils/api/CANApi.adapter.ts`, `src/utils/api.ts`, `src/utils/api/errors/ApiError.ts`, **Infraestructura**) — Cliente HTTP centralizado con inyección de JWT, normalización de errores (`ApiError`) y soporte Server/Client.
- **`handleServerAction`** (`src/utils/handleServerAction.ts`, **Infraestructura**, **342 archivos**) — Wrapper estándar para Server Actions; captura `ApiError`, gestiona expiración `401` (distinguiendo Server Action vs Server Component) y devuelve `ServiceResponse<T>`.
- **`resolvePageData`** (`src/utils/resolvePageData.ts`, **Infraestructura**, **56 archivos**) — Resuelve en paralelo múltiples `ServiceResponse` dentro de Server Components, redirige a `/login?expired=true` en `401` y propaga errores al `error.tsx` cercano.
- **`cn`** (`src/lib/utils.ts`, **Infraestructura**) — Fusión segura de clases Tailwind (`clsx` + `tailwind-merge`).
- **`resolveTransactionDate`** (`src/utils/date.ts`, **Infraestructura**) — Normalización consistente de fechas de transacciones con `@internationalized/date`.
- **`getSafeRedirectUrl`** (`src/utils/safeRedirect.ts`, **Infraestructura**) — Valida redirecciones internas evitando *open redirects*.
- **`PER_PAGE`, `PERMISSIONS`, `formatCurrency`, `STAFF_ROLES_TRANSLATOR`** (`src/utils/constants.ts`, **Infraestructura**) — Constantes y formateadores compartidos.

---

## 7. Infraestructura de edición y contenido

Gestión360 cuenta con una arquitectura documental modular ubicada en `src/ui/components/document-editor/` (además de un editor inline ligero en `src/ui/components/rich-text/`).

```text
[Autoría]                              [Persistencia / Adaptación]          [Normalización y Renderizado]
DocumentEditor (TipTap)                document-news-adapter.ts             normalizeDocumentSource()
 ├─ DocumentTopRibbon                  (AST DocumentJSON <-> Puck v1)  --->  └─ NormalizedDocumentTree
 ├─ DocumentBubbleToolbar                                                         │
 ├─ DocumentImageView (float/block)                                               ▼
 ├─ EditorialColumnsView (2/3 cols)                                         DocumentRenderer (SSR/CSR)
 └─ EditorialGalleryView                                                     ├─ DocumentNodeRenderer
     ├─ Grid 2/3/4, Mosaic (4 vars), Strip                                   ├─ DocumentInlineRenderer
     └─ Encuadre individual (fit, X%, Y%)                                    └─ Integración con ImageLightbox
```

### Piezas principales y fronteras de responsabilidad

| Abstracción | Ruta | Categoría | Responsabilidad y restricciones |
| --- | --- | --- | --- |
| **`DocumentEditor`** | `src/ui/components/document-editor/DocumentEditor.tsx` | Compartido por dominio (Editorial) | Editor documental estructurado basado en TipTap con perfiles (`profiles.ts`), upload de imágenes, columnas editoriales y galerías nativas (máx. 20 imágenes). Expone `DocumentEditorRef` (`getJSON`, `getHTML`, `getEditorInstance`). |
| **`DocumentRenderer`** | `src/ui/components/document-editor/renderer/DocumentRenderer.tsx` | Compartido por dominio (Editorial) | Renderizador React puro e isomórfico (SSR y CSR), sin dependencia de TipTap ni Puck. Recibe `tree` o `source` y callbacks desacoplados `onImageClick` y `onGalleryImageClick`. |
| **`normalizeDocumentSource`** | `src/ui/components/document-editor/normalizers/document-normalizer.ts` | Infraestructura | Normalizador puro que transforma `DocumentJSON`, bloques Puck v1, objetos `News` o HTML legado a `NormalizedDocumentTree` canónico. |
| **`document-sanitizer.ts`** | `src/ui/components/document-editor/utils/document-sanitizer.ts` | Infraestructura | Frontera obligatoria de mitigación XSS (`sanitizeDocumentHtml`, `sanitizeDocumentInlineHtml`, `sanitizeSafeImageSrc`, `sanitizeSafeLinkHref`, `sanitizeSafeColor`). |
| **`gallery-layout.ts`** | `src/ui/components/document-editor/utils/gallery-layout.ts` | Infraestructura (Editorial) | Motor compartido de clases CSS para Grid 2/3/4, Strip y las 4 variantes de Mosaic (`featured-left`, `featured-right`, `featured-top`, `editorial-bento`), además de serialización compatible con backend (`serializeMosaicColumns`). |
| **`gallery-image-presentation.ts`** | `src/ui/components/document-editor/utils/gallery-image-presentation.ts` | Infraestructura (Editorial) | Abstracción única de encuadre individual (`fit: "cover" \| "contain"`, `positionX: 0..100`, `positionY: 0..100`), serialización hacia `size`/`alignment`/`verticalAlignment` y evaluación inteligente al reemplazar archivos. |
| **`document-news-adapter.ts`** | `src/modules/cms/news/adapters/document-news-adapter.ts` | Especializado (CMS Noticias) | Traduce `DocumentJSON` ↔ contrato estructurado del backend de Noticias (`structuredContent`, `assetIds`, `derivedPlainText`). |
| **`RichTextEditor` y `RichTextContent`** | `src/ui/components/rich-text/` | Compartido por dominio | Editor rich-text ligero sin bloques complejos (perfiles `compact`, `basic`, `news`, `document`) y sanitizador inline (`sanitizer.ts`). **Frontera:** no mezclar ni acoplar con `document-editor`. |

---

## 8. Nuevo componente `ImageLightbox`

### Responsabilidad y ubicación
- **Ubicación:** `src/ui/components/image-lightbox/`
  - `types.ts` — Contratos tipados (`LightboxImageItem`, `ImageLightboxProps`, `UseImageLightboxReturn`).
  - `useImageLightbox.ts` — Hook `useImageLightbox()` y funciones puras de normalización y navegación (`normalizeLightboxImages`, `resolveInitialLightboxIndex`, `getNextLightboxIndex`).
  - `ImageLightbox.tsx` — Componente modal accesible renderizado mediante React Portal (`z-[200]`).
  - `index.ts` — Exportaciones públicas (también re-exportadas desde `src/ui/index.ts`).
- **Independencia:** Cero dependencias de `DocumentEditor`, TipTap, Puck, `NewsPreview`, `NewsDetail` ni modelos del CMS.

### API pública verificada

```ts
export interface LightboxImageItem {
  id?: string;
  src: string;
  alt?: string;
  caption?: string;
  unoptimized?: boolean;
}

export interface ImageLightboxProps {
  isOpen: boolean;
  onClose: () => void;
  image?: LightboxImageItem | null;
  images?: readonly LightboxImageItem[];
  initialIndex?: number;
  initialImageId?: string;
  activeIndex?: number;
  onIndexChange?: (index: number, item: LightboxImageItem) => void;
  loop?: boolean;                  // default: true
  closeOnBackdropClick?: boolean;  // default: true
  closeOnEscape?: boolean;         // default: true
  unoptimized?: boolean;           // override opcional (por defecto auto-detectado)
  sizes?: string;                  // default: "(max-width: 640px) 86vw, (max-width: 1280px) 82vw, 1024px"
  ariaLabel?: string;              // default: "Visualizador de imágenes"
  closeAriaLabel?: string;         // default: "Cerrar visualizador"
  className?: string;
}
```

### Capacidades incluidas y estrategia `next/image`
- **Renderizado optimizado con `next/image`:** utiliza `<Image fill priority sizes="..." className="object-contain" />` dentro de un contenedor responsivo controlado (`w-[86vw] sm:w-[82vw] max-w-5xl h-[68vh] sm:h-[76vh]`), aprovechando formatos modernos y tamaños responsivos sobre todos los dominios autorizados en `next.config.ts` (`pub-*.r2.dev`, `localhost:3001`, `lh3.googleusercontent.com`, `images.unsplash.com` y rutas relativas) sin ampliar dominios indiscriminadamente.
- **Uso selectivo de `unoptimized` (`shouldUseUnoptimizedImage`):** se desactiva la optimización **únicamente** cuando es técnicamente incompatible (previsualizaciones en memoria `blob:`/`data:`, URLs firmadas con tokens temporales en query string, o si el consumidor pasa `unoptimized={true}` explícitamente).
- **Presentación:** overlay oscuro semitransparente, imagen centrada con `object-fit: contain` (muestra siempre la foto completa sin recortes ni deformaciones, aun si la miniatura usaba `cover`), transiciones respetuosas con `prefers-reduced-motion`.
- **Controles:** botón cerrar (`Esc`), anterior (`←`), siguiente (`→`), contador `N / M` (solo visible cuando hay más de una imagen), pie de foto (`caption`), indicador de carga y estado de error con reintento.
- **Accesibilidad y ergonomía:** `role="dialog"` + `aria-modal="true"`, trampa de foco (`Tab`/`Shift+Tab`), restauración del foco al elemento activador al cerrar, bloqueo/restauración limpia de scroll del `body`, listener `Escape` en fase de captura (evita cerrar modales padres como `NewsPreview`), cierre por clic en fondo exterior sin cerrar al pulsar sobre la imagen, navegación circular y gestos táctiles horizontales (swipe) en móvil.

### Ejemplos reales de uso

#### Caso 1: Imagen individual (ej. foto de perfil o credencial)
```tsx
"use client";
import { useState } from "react";
import { ImageLightbox } from "@/ui";

export function MemberAvatarPreview({ photoUrl, fullName }: { photoUrl: string; fullName: string }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={`Ampliar foto de ${fullName}`}>
        <img src={photoUrl} alt={fullName} className="h-16 w-16 rounded-full object-cover" />
      </button>

      <ImageLightbox
        isOpen={open}
        onClose={() => setOpen(false)}
        image={{ src: photoUrl, alt: fullName, caption: fullName }}
      />
    </>
  );
}
```

#### Caso 2: Colección de imágenes con el hook `useImageLightbox`
```tsx
"use client";
import { ImageLightbox, useImageLightbox, type LightboxImageItem } from "@/ui";

export function EvidenceGallery({ photos }: { photos: LightboxImageItem[] }) {
  const lightbox = useImageLightbox();

  return (
    <>
      <div className="grid grid-cols-3 gap-3">
        {photos.map((photo, index) => (
          <img
            key={photo.id ?? photo.src}
            src={photo.src}
            alt={photo.alt ?? ""}
            onClick={() => lightbox.openGallery(photos, index)}
            className="aspect-square w-full cursor-pointer rounded-lg object-cover"
          />
        ))}
      </div>

      <ImageLightbox {...lightbox.lightboxProps} />
    </>
  );
}
```

#### Caso 3: Integración con `DocumentRenderer` (CMS Noticias / Portal Público)
```tsx
"use client";
import { DocumentRenderer } from "@/ui/components/document-editor/renderer";
import { ImageLightbox, useImageLightbox } from "@/ui/components/image-lightbox";

export function ArticleContent({ tree }: { tree: NormalizedDocumentTree }) {
  const lightbox = useImageLightbox();

  return (
    <>
      <DocumentRenderer
        tree={tree}
        onImageClick={(src, alt, caption) =>
          lightbox.openImage({ src, alt, caption })
        }
        onGalleryImageClick={({ images, index }) =>
          lightbox.openGallery(images, index)
        }
      />
      <ImageLightbox {...lightbox.lightboxProps} />
    </>
  );
}
```

### Integración inicial y limitaciones
- **Integrado en:** `NewsDetail` (`src/app/(web)/present/[slug]/news-detail.tsx`), que alimenta tanto el **Portal Público** (`/present/[slug]`) como **NewsPreview** (`src/modules/cms/news/components/puck/NewsPreview.tsx`). Cubre portada, imágenes individuales del cuerpo y todas las galerías editoriales (Grid 2/3/4, Mosaic en sus 4 variantes y Strip) manteniendo colecciones estrictamente independientes cuando existen varias galerías en una misma noticia.
- **Limitaciones conocidas:** No incluye zoom/pinch-to-zoom avanzado, rotación ni descarga directa en esta fase; está diseñado para visualizar imágenes completas de forma ligera y extensible sin dependencias externas adicionales.

---

## 9. Guía para futuras implementaciones

Antes de crear un nuevo componente o abstracción en `next-admin-can`, seguir siempre este orden:

1. **Consultar este catálogo** (`REUSABLE_COMPONENTS.md`) para identificar si ya existe una solución global, compartida o de infraestructura.
2. **Buscar en el código fuente** (`src/ui/`, `src/shared/`, `src/utils/`, `src/hooks/`) para confirmar la API exacta y sus consumidores reales.
3. **Evaluar extensión frente a duplicación:** si un componente existente resuelve el 80%+ del problema y la extensión mantiene su responsabilidad limpia, extenderlo mediante props opcionales retrocompatibles.
4. **Respetar fronteras de dominio:** no acoplar componentes de `src/ui/` a modelos de negocio específicos (por ejemplo, `INews`, `Student`, `Player`). Pasar datos planos o callbacks.
5. **No promover artificialmente componentes especializados:** si un componente depende fuertemente de un módulo, dejarlo dentro de `src/modules/<modulo>/components/`.
6. **Crear una nueva abstracción transversal únicamente cuando exista una responsabilidad clara** (como `ImageLightbox`) y exportarla desde su barrel correspondiente.

---

## 10. Mantenimiento del catálogo

`REUSABLE_COMPONENTS.md` es documentación viva y debe mantenerse sincronizada con el código real.

### Cuándo actualizar este archivo
Evaluar y actualizar el catálogo cuando una tarea o PR:
- Cree un nuevo componente global o una nueva infraestructura transversal en `src/ui/`, `src/shared/`, `src/hooks/` o `src/utils/`.
- Modifique de forma relevante la API pública (props, parámetros o firma) de un componente documentado.
- Consolide o elimine componentes duplicados o legados listados en la Sección 5.
- Mueva un componente reutilizable a una nueva ubicación.

### Cuándo NO es necesario actualizarlo
- Ajustes internos de estilo, refactorizaciones privadas que no alteran la API pública o cambios dentro de páginas/componentes específicos de un único módulo de negocio.
