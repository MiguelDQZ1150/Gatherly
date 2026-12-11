# 1. Arquitectura del Sistema

## 1.1 Propósito general

**Gatherly** es una Aplicación Web Progresiva (PWA) orientada a la gestión operativa y comunicación interna de conjuntos residenciales (en el layout de acceso figura la referencia de marca `BALCONES DE ANDALUCÍA I`). Centraliza en una sola plataforma web y móvil:

- Administración de cuentas de usuario y roles operativos/residenciales.
- Gestión del inventario de torres, apartamentos, ocupaciones vigentes, titularidades e historial.
- Control de acceso de visitantes (solicitud en portería, autorización por app o llamada, registro de ingreso/salida e historial).
- Recepción y entrega de correspondencia con firma digital manuscrita en pantalla.
- Solicitud, aprobación, rechazo, cancelación y reservas comunitarias de espacios comunes.
- Reporte de novedades de mantenimiento, asignación técnica, bitácora fotográfica y verificación de cierre.
- Comunicados oficiales segmentados por rol/torre, tablón de publicaciones comunitarias con fotos/reacciones/comentarios y notificaciones internas.

---

## 1.2 Stack tecnológico detectado

### Monorepo y entorno de ejecución
- **Gestor de workspaces:** npm workspaces (`client`, `server`) definido en `package.json`.
- **Runtime:** Node.js `>= 22` (`.nvmrc` fijado en `22`).
- **Lenguaje principal:** TypeScript `~5.9.2` tanto en cliente como en servidor.
- **Ejecución concurrente en desarrollo:** `concurrently ^9.2.1`.

### Frontend (`client/`)
- **Framework:** Angular `^20.3.0` (componentes `standalone`, Signals, control flow `@if`/`@for`/`@switch`, carga diferida por vista con `@defer (on immediate)`).
- **PWA / Service Worker:** `@angular/service-worker ^20.3.0` (`client/ngsw-config.json` y `client/public/manifest.webmanifest`).
- **Cliente BaaS / Auth:** `@supabase/supabase-js ^2.57.0`.
- **Lectura de archivos Excel en navegador:** `read-excel-file ^6.0.3` (para importar usuarios y viviendas `.xlsx`).
- **Tipografía:** `@fontsource-variable/inter ^5.3.1`.
- **Estilos:** CSS nativo con design tokens (`client/src/styles/tokens.css`, `base.css`, `components.css`, `auth.css`).

### Backend (`server/`)
- **Framework HTTP:** Express `^5.1.0`.
- **Validación de esquemas:** Zod `^4.1.5`.
- **Cliente PostgreSQL:** `pg ^8.23.1` (pool directo con TLS).
- **Cliente Supabase (Auth + Storage):** `@supabase/supabase-js ^2.57.0`.
- **Seguridad HTTP:** `helmet ^8.3.1`, `cors ^2.8.5`, `express-rate-limit ^8.7.6`.
- **Configuración:** `dotenv ^16.6.1`.
- **Desarrollo y compilación:** `tsx ^4.20.5`, `tsc`.
- **Pruebas:** `vitest ^3.2.7` y `supertest ^7.3.2`.

### Base de datos y servicios externos (`supabase/`)
- **Motor:** PostgreSQL 17 (configuración local en `supabase/config.jsonc` con `major_version: 17`) con extensión `btree_gist`.
- **Plataforma:** Supabase (Auth / GoTrue, PostgREST `/rest/v1`, Storage para buckets privados, Studio en local).
- **Despliegue configurado:** Render Web Service (`render.yaml`).
- **CI:** GitHub Actions (`.github/workflows/ci.yml`).

---

## 1.3 Diagrama general de arquitectura

```mermaid
flowchart LR
    User["Navegador / PWA (Angular 20)"]
    Auth["Supabase Auth (GoTrue)"]
    PostgREST["Supabase PostgREST + RPC"]
    API["API Express 5 (/admin-api, /api)"]
    Storage["Supabase Storage (Buckets privados)"]
    PG[("PostgreSQL 17 (public + auth + storage)")]

    User -- "Login, recuperación, sesión JWT" --> Auth
    User -- "CRUD torres/apartamentos y RPC importar_viviendas (RLS)" --> PostgREST
    User -- "Bearer JWT (/admin-api/*)" --> API
    User -- "En producción: sirve static dist/client/browser" --> API
    API -- "supabase.auth.getUser(token) + auth.admin" --> Auth
    API -- "Upload, Signed URLs, Remove" --> Storage
    API -- "pg.Pool como postgres (BYPASSRLS)" --> PG
    PostgREST --> PG
    Auth --> PG
    Storage --> PG
```

---

## 1.4 Arquitectura del Backend (`server/`)

El servidor sigue una arquitectura modular por dominio funcional sobre Express 5, sin ORM: utiliza consultas SQL parametrizadas con `pg.Pool` y transacciones explícitas (`BEGIN`/`COMMIT`/`ROLLBACK` y `SAVEPOINT` en importación masiva).

### Estructura de carpetas y archivos
- `server/src/index.ts`: punto de entrada. Inicia el servidor HTTP en `env.PORT` y programa la purga periódica de fotos expiradas de Comunidad (`setInterval` cada 6 horas + ejecución inicial al arranque).
- `server/src/app.ts`: configura `helmet` (con CSP para `connectSrc` y `imgSrc` hacia `SUPABASE_URL`), `cors`, `rateLimit` (300 peticiones/minuto en `/admin-api`, desactivado cuando `NODE_ENV === 'test'`), parseadores JSON diferenciados (`7mb` para rutas con fotos/firmas/importación y `100kb` para el resto), montaje de rutas, endpoints de salud `/api/health` y `/api/health/database`, servicio estático del build de Angular cuando `NODE_ENV === 'production'`, y manejadores globales `404` y de errores.
- `server/src/http.ts`: utilidades transversales:
  - `Problem`: clase de error controlado con `status` HTTP y mensaje legible para el usuario.
  - `requireSession({ roles, forbidden })`: middleware que fija `Cache-Control: private, no-store`, extrae el token `Bearer` del header `Authorization`, lo valida con `supabase.auth.getUser(token)`, consulta el perfil activo en `public.usuarios` por `auth_user_id` y verifica pertenencia a `roles`. Inyecta `res.locals.profile` y `res.locals.authId`.
  - `moduleErrors(...)`: fábrica de middlewares de error por módulo que traduce `Problem`, `z.ZodError`, códigos PostgreSQL específicos y errores no controlados.
- `server/src/config/`:
  - `env.ts`: carga `../.env` y valida todas las variables con `zod`. Aborta el arranque si falta alguna variable requerida.
  - `database.ts`: instancia `pg.Pool` (`max: 10`, `connectionTimeoutMillis: 8000`, `idleTimeoutMillis: 30000`) con soporte TLS (`DATABASE_SSL=require` usando `DATABASE_SSL_CA_PATH` o verificación estándar, y `disable` para Docker local).
  - `supabase.ts`: exporta `supabase` (clave publicable) y `supabaseAdmin` (clave secreta `SUPABASE_SECRET_KEY`, opcional en tipado pero necesaria para crear cuentas Auth y operar buckets privados).
- `server/src/services/community-photo-cleanup.ts`: servicio `purgeExpiredCommunityPhotos()` que elimina del bucket `gatherly-community` y de `public.fotos_publicacion_comunidad` lotes de hasta 500 registros cuya columna `expira_en <= now()`.
- `server/src/routes/`: un archivo `Router` por dominio:
  - `users.ts` (`/admin-api/users`)
  - `housing.ts` (`/admin-api/housing`)
  - `community.ts` (`/admin-api/community`)
  - `reservations.ts` (`/admin-api/reservations`)
  - `visits.ts` (`/admin-api/visits`)
  - `correspondence.ts` (`/admin-api/correspondence`)
  - `maintenance.ts` (`/admin-api/maintenance`)
  - `profile.ts` (`/admin-api/profile`)
  - `resident.ts` (`/admin-api/resident`)

### Catálogo completo de endpoints HTTP

#### Salud y estáticos
| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| `GET` | `/api/health` | Público | Verifica que el proceso Express responde (`{ status: 'ok', app: 'gatherly' }`). |
| `GET` | `/api/health/database` | Público | Ejecuta `SELECT 1` contra PostgreSQL. Retorna `200` (`supabase-postgresql-local` o `supabase-postgresql-remote`) o `503`. |
| `GET` | `/docs` / `/docs/*` | Público | Sirve el sitio estático de documentación generado por VitePress (`docs/.vitepress/dist`) con redirección `301` hacia `/docs/` y política CSP específica para Mermaid/scripts de VitePress. |
| `GET` | `/{*path}` | Público (prod) | Sirve archivos de `client/dist/client/browser` y `index.html` para rutas SPA sin extensión. |

#### Usuarios (`/admin-api/users` — Límite body `7mb`)
| Método | Ruta | Roles | Descripción |
|---|---|---|---|
| `GET` | `/` | `administrador` | Lista todos los registros de `public.usuarios` incluyendo `xmin::text as version`. |
| `POST` | `/` | `administrador` | Crea cuenta en Supabase Auth (`authAdmin.createUser`), inserta en `public.usuarios`, sincroniza metadatos/ban y registra auditoría. |
| `POST` | `/import` | `administrador` | Importa lote de 1 a 100 usuarios con `SAVEPOINT` por fila; retorna `{ created, rejected }`. |
| `PATCH` | `/:id` | `administrador` | Actualiza datos, rol y estado `activo` validando concurrencia optimista (`version === xmin`), regla de último admin activo, no cambio de rol si hay ocupaciones/titularidades vigentes, y revoca sesiones al desactivar o cambiar rol. |

#### Viviendas (`/admin-api/housing` — Límite body `100kb`)
| Método | Ruta | Roles | Descripción |
|---|---|---|---|
| `GET` | `/residents` | `administrador` | Lista usuarios activos con rol `residente` e indicador `perfil_completo`. |
| `GET` | `/associations` | `administrador` | Consulta ocupaciones vigentes (`vigencia @> current_date`) de una torre (`?towerId=`). |
| `POST` | `/apartments/:apartmentId/resident` | `administrador` | Vincula un residente activo con perfil completo como `inquilino` o `propietario` (si es propietario crea también registro en `titularidades` si no hay conflicto). |
| `POST` | `/apartments/:apartmentId/end-occupancy` | `administrador` | Finaliza ocupación vigente (`motivo` min 3 chars, opcional `finalizarTitularidad`). Si inició hoy (`lower(vigencia) >= current_date`), elimina el registro como corrección; si es anterior, cierra el rango `daterange`. |
| `GET` | `/apartments/:apartmentId/history` | `administrador` | Devuelve historial unificado de `ocupaciones` y `titularidades` del apartamento. |

> **Acceso directo Supabase desde Frontend (`HousingService`):** La creación/consulta de `torres`, creación/consulta/edición/borrado de `apartamentos` y la importación masiva (`rpc('importar_viviendas')`) se ejecutan directamente desde el navegador contra PostgREST bajo políticas RLS para `authenticated` con `app_metadata.rol = 'administrador'`.

#### Comunidad (`/admin-api/community` — Límite body `7mb`)
| Método | Ruta | Roles | Descripción |
|---|---|---|---|
| `GET` | `/towers` | `administrador` | Lista torres para segmentar audiencia de comunicados. |
| `GET` | `/announcements` | Todos | Lista comunicados publicados no archivados filtrados por audiencia (`audiencia_rol` y `audiencia_torre_id`), con marca `leido`. |
| `POST` | `/announcements` | `administrador` | Publica comunicado versión 1, crea notificaciones para destinatarios aplicables y registra auditoría. |
| `PATCH` | `/announcements/:id` | `administrador` | Crea nueva versión en `versiones_comunicado` validando `version` actual y no archivado. |
| `POST` | `/announcements/:id/archive` | `administrador` | Archiva comunicado (`archivado_en = now()`). |
| `POST` | `/announcements/:id/read` | Todos | Registra lectura en `lecturas_comunicado` sobre la versión vigente. |
| `GET` | `/posts` | Todos | Lista últimas 100 publicaciones activas con comentarios, reacciones agregadas, reacción propia y fotos con URLs firmadas (vigencia máx. 300 s). |
| `POST` | `/posts` | Todos | Crea publicación (`general`, `pregunta`, `actividad`, `recomendacion`) con hasta 2 fotos JPG/PNG/WebP (máx. 2 MB c/u) subidas al bucket `gatherly-community` con expiración a 30 días. |
| `PUT` | `/posts/:id/reaction` | Todos | Inserta, actualiza o elimina (`reaccion: null`) la reacción del usuario (`enojo`, `me_gusta`, `me_divierte`, `me_encanta`). |
| `POST` | `/posts/:id/comments` | Todos | Agrega comentario en publicación activa. |
| `POST` | `/posts/:id/archive` | Autor o `administrador` | Archiva lógicamente la publicación. |
| `DELETE` | `/posts/:postId/comments/:commentId` | Autor o `administrador` | Marca comentario como eliminado (`eliminado_en`). |

#### Reservas (`/admin-api/reservations` — Límite body `100kb`)
| Método | Ruta | Roles | Descripción |
|---|---|---|---|
| `GET` | `/spaces` | `administrador`, `residente` | Lista espacios comunes (admin ve todos; residente solo `activo = true`). |
| `POST` | `/spaces` | `administrador` | Crea espacio común (`permite_pendientes_coincidentes = false`). |
| `PATCH` | `/spaces/:id` | `administrador` | Actualiza nombre, capacidad, reglas y estado `activo`. |
| `GET` | `/apartments` | `residente` | Lista apartamentos vinculados al residente (por ocupación o titularidad vigente). |
| `GET` | `/availability` | `administrador`, `residente` | Consulta franjas en estado `solicitada` o `aprobada` para `?espacioId=&fecha=YYYY-MM-DD` (zona horaria `America/Bogota`). |
| `GET` | `/requests` | `administrador`, `residente` | Lista hasta 250 reservas (admin ve todas; residente ve las propias y las de `alcance = 'comunidad'`). |
| `POST` | `/requests` | `residente` | Solicita reserva futura para un apartamento propio verificando capacidad y solapamiento. Notifica a administradores activos. |
| `POST` | `/community-bookings` | `administrador` | Crea reserva de `alcance = 'comunidad'` aprobada automáticamente y notifica a residentes activos. |
| `PUT` | `/requests/:id/decision` | `administrador` | Aprueba o rechaza (motivo obligatorio) una solicitud en estado `solicitada`. Notifica al solicitante. |
| `PUT` | `/requests/:id/cancel` | `administrador` o solicitante | Cancela una reserva en estado `solicitada` o `aprobada` antes de su inicio (`lower(horario) > now()`). |

#### Visitas (`/admin-api/visits` — Límite body `100kb`)
| Método | Ruta | Roles | Descripción |
|---|---|---|---|
| `GET` | `/destinations` | `portero` | Lista apartamentos que tienen al menos un residente con ocupación vigente y cuenta activa. |
| `GET` | `/requests` | `portero` | Lista las últimas 40 visitas registradas por el portero actual. |
| `GET` | `/history` | `portero`, `administrador` | Historial general (últimas 300 visitas) con datos de decisión, ingreso y salida. |
| `POST` | `/requests` | `portero` | Crea visita en estado `pendiente_autorizacion` y notifica a los residentes ocupantes del apartamento. |
| `GET` | `/requests/:id/residents` | `portero` | Lista residentes del apartamento destino con su teléfono para contactarlos por llamada. |
| `PUT` | `/requests/:id/phone-decision` | `portero` | Registra autorización o denegación recibida por canal `llamada` en `consultas_visita`, `decisiones_visita` y `visitas`. |
| `POST` | `/requests/:id/entry` | `portero` | Registra ingreso (`estado = 'en_curso'`) solo si `decision = 'autorizada'` y sin ingreso previo. |
| `POST` | `/requests/:id/exit` | `portero` | Registra salida (`estado = 'finalizada'`) si ya hubo ingreso y no hay salida previa. |

#### Correspondencia (`/admin-api/correspondence` — Límite body `7mb`)
| Método | Ruta | Roles | Descripción |
|---|---|---|---|
| `GET` | `/destinations` | `portero` | Lista apartamentos con residente ocupante activo. |
| `GET` | `/items` | `portero` | Lista últimos 80 registros recibidos por el portero o pendientes de entrega con apartamento asignado. |
| `GET` | `/items/:id/receipt` | `portero` | Devuelve receptor, identificación, fecha y `firma_digital` (data URL PNG) de una entrega realizada por ese portero. |
| `POST` | `/items` | `portero` | Registra paquete en `pendiente_entrega` y notifica a residentes ocupantes del apartamento. |
| `PUT` | `/items/:id/delivery` | `portero` | Registra entrega con nombre, identificación y firma PNG base64 (`max 400000` chars). |

#### Mantenimiento (`/admin-api/maintenance` — Límite body `7mb`)
| Método | Ruta | Roles | Descripción |
|---|---|---|---|
| `GET` | `/tasks` | `administrador`, `mantenimiento` | Admin ve todas las novedades/tareas; técnico solo las asignadas a su `id`. Firma URLs de fotos del bucket `img_mantenimiento` por 3600 s. |
| `GET` | `/lookups` | `administrador`, `mantenimiento` | Garantiza la existencia de la categoría `'Mantenimiento general'` y retorna categorías activas, técnicos activos (solo para admin) y apartamentos. |
| `POST` | `/tasks` | `administrador` | Crea novedad ya en estado `asignada`, intervención y asignación al técnico; sube hasta 3 fotos WebP (máx. 1 MB c/u). |
| `POST` | `/reports` | `mantenimiento` | Crea reporte de novedad en estado `reportada` (requiere 1 a 3 fotos WebP). |
| `POST` | `/tasks/:id/assign` | `administrador` | Asigna reporte en estado `reportada` creando `intervenciones` y `asignaciones_mantenimiento`. |
| `POST` | `/assignments/:id/log` | `mantenimiento` | Registra entrada en `bitacora_mantenimiento` (`diagnostico`, `actividad`, `impedimento`, `resultado`) y hasta 3 fotos WebP; si es el primer avance, pasa la novedad a `en_proceso`. |
| `POST` | `/assignments/:id/submit` | `mantenimiento` | Envía trabajo a `pendiente_verificacion` (exige al menos 1 registro en bitácora). |
| `POST` | `/assignments/:id/review` | `administrador` | `aprobar` cierra la intervención y novedad (`cerrada`); `devolver` limpia `finalizada_en` y devuelve a `en_proceso`. |
| `POST` | `/tasks/:id/close` | `administrador` | Cierra reporte sin asignar (`estado = 'reportada'`) sin intervención técnica y notifica a quien reportó. |
| `PUT` | `/tasks/:id/assignment` | `administrador` | Reasigna técnico (solo si no hay entradas en `bitacora_mantenimiento`) o reprograma `programada_en` con motivo y notificaciones. |

#### Perfil y Notificaciones (`/admin-api/profile` — Límite body `100kb`)
| Método | Ruta | Roles | Descripción |
|---|---|---|---|
| `GET` | `/` | Todos | Retorna perfil del usuario (`public.usuarios` + `telefono` desde `auth.users.raw_user_meta_data`) y sus residencias vigentes. |
| `PATCH` | `/` | Todos | Actualiza `nombre` en `public.usuarios` y `nombre`/`telefono` en `auth.users.raw_user_meta_data` + auditoría. |
| `GET` | `/notifications` | Todos | Lista hasta 100 notificaciones del usuario ordenadas de más reciente a más antigua. |
| `PUT` | `/notifications/:id/read` | Todos | Marca notificación como leída (`leida_en = now()`). |

#### Residente (`/admin-api/resident` — Límite body `100kb`)
| Método | Ruta | Roles | Descripción |
|---|---|---|---|
| `GET` | `/apartments` | `residente` | Lista apartamentos vinculados al residente por ocupación o titularidad vigente. |
| `GET` | `/apartments/:apartmentId/maintenance` | `residente` | Historial de novedades/intervenciones de mantenimiento (`requiere_mantenimiento = true`) del apartamento vinculado, con bitácora y fotos firmadas. |
| `GET` | `/apartments/:apartmentId/family` | `residente` | Lista integrantes activos del grupo familiar del apartamento. |
| `POST` | `/apartments/:apartmentId/family` | `residente` | Agrega un integrante a `integrantes_familia` (validando identificación única vigente por apartamento). |
| `DELETE` | `/apartments/:apartmentId/family/:memberId` | `residente` | Desvincula lógicamente al integrante (`desvinculado_en = now()`). |
| `GET` | `/visits/pending` | `residente` | Lista visitas pendientes de autorización (`decision_id is null`) para sus apartamentos. |
| `GET` | `/correspondence` | `residente` | Lista correspondencia (últimos 100 registros) de sus apartamentos. |
| `PUT` | `/visits/:visitId/decision` | `residente` | Autoriza o deniega (motivo obligatorio) una visita por canal `gatherly`, marca notificaciones de esa visita como leídas y notifica al portero. |

---

## 1.5 Arquitectura del Frontend (`client/`)

El cliente es una SPA/PWA en **Angular 20.3** sin `Angular Router`: la navegación se gestiona de forma centralizada en `AppComponent` (`client/src/app/app.component.ts`) mediante un mapa de rutas (`PAGE_PATHS`), control de roles por vista (`PAGE_ROLES`) e integración directa con `window.history.pushState` / `replaceState` y el evento `popstate`.

### Organización de capas y carpetas
- `client/src/main.ts`: inicializa `AppComponent` y registra el Service Worker (`ngsw-worker.js`) cuando `!location.hostname.includes('localhost')`. Captura fallos de arranque mostrando un mensaje de error en el DOM.
- `client/src/app/app.component.ts` y `.html`:
  - Mantiene la vista actual (`page`), el perfil autenticado (`profile`) y la intención directa hacia reportar novedad (`maintenanceReportOnOpen`).
  - Carga cada página bajo demanda mediante `@defer (on immediate)` para dividir los bundles por vista.
  - Renderiza la barra inferior fija móvil (`.app-bottom-nav`) en pantallas `<= 700px` para roles distintos de acceso/login/porter-home.
- `client/src/app/auth.service.ts` y `supabase-client.ts`:
  - Singleton de Supabase client (`SUPABASE_CLIENT` `InjectionToken`) configurado con `environment.supabaseUrl` y `environment.supabasePublishableKey`.
  - Mapea `User` de Supabase Auth a `GatherlyProfile` extrayendo `rol` de `user.app_metadata.rol` y `nombre` de `user.user_metadata.nombre`.
  - Gestiona `signIn`, `sendRecovery`, `updatePassword`, `listenForRecovery` (`PASSWORD_RECOVERY`) y `signOut`.
- `client/src/app/pages/`: cada módulo posee su componente de vista (y subcomponentes), archivo CSS local y un servicio inyectable (`*.service.ts`) que realiza peticiones `fetch` contra `${environment.apiUrl}/admin-api/...` con token Bearer de `auth.getSession()` y `AbortSignal.timeout(25000)` (`65000` ms + 1 reintento en GET para `UsersService`).
- `client/src/app/shared/`:
  - `ui/`: kit de componentes reutilizables exportados en `UI` (`AppBarComponent`, `PageHeaderComponent`, `PanelComponent`, `ModalComponent`, `NavCardComponent`, `ListItemComponent`, `StatCardComponent`, `StatusBadgeComponent`, `WorkLogComponent`, `PhotoGridComponent`, `PaginationComponent`, `DateTimePipe`, `AlertComponent`, `EmptyStateComponent`, `LoadingComponent`, `ToastComponent`, etc.).
  - `auth-layout/`, `brand/`, `icon/`, `maintenance-status.ts`.
- `client/src/styles/`: hojas globales `tokens.css` (paleta azul/esmeralda/turquesa, tipografía Inter, espaciado), `base.css`, `components.css`, `auth.css`.

### Mapa de rutas del cliente (`PAGE_PATHS` y `PAGE_ROLES`)
| URL | Vista (`GatherlyPage`) | Roles permitidos | Componente |
|---|---|---|---|
| `/` | `login` | Público | `LoginComponent` |
| `/recuperar-contrasena` | `recovery` | Público | `PasswordRecoveryComponent` |
| `/restablecer-contrasena` | `reset` | Público (evento `PASSWORD_RECOVERY`) | `PasswordResetComponent` |
| `/inicio` | `home` | `administrador`, `residente`, `mantenimiento` | `HomeComponent` |
| `/porteria` | `porter-home` | `portero` | `PorterHomeComponent` |
| `/usuarios` | `users` | `administrador` | `UsersComponent` |
| `/viviendas` | `housing` | `administrador` | `HousingMenuComponent` |
| `/comunidad` | `community` | Todos autenticados | `CommunityComponent` |
| `/reservas` | `reservations` | `administrador`, `residente` | `ReservationsComponent` |
| `/mantenimiento` | `maintenance` | `administrador`, `mantenimiento` | `MaintenanceComponent` |
| `/visitas` | `visits` | `portero` | `VisitsComponent` |
| `/correspondencia` | `correspondence` | `portero` | `CorrespondenceComponent` |
| `/historial-visitas` | `visit-history` | `portero`, `administrador` | `VisitHistoryComponent` |
| `/perfil` | `profile` | Todos autenticados | `ProfileComponent` |
| `/accesos` | `resident-access` | `residente` | `ResidentAccessComponent` |
| `/accesos/visitas` | `resident-visits` | `residente` | `ResidentVisitsComponent` |
| `/accesos/correspondencia` | `resident-correspondence` | `residente` | `ResidentCorrespondenceComponent` |
| `/mi-apartamento` | `resident-apartment` | `residente` | `ResidentApartmentComponent` |
| `/sin-acceso` | `access-denied` | Usuario autenticado sin rol válido | `AccessDeniedComponent` |

---

## 1.6 Modelo de datos y relaciones principales

El esquema PostgreSQL definido en `supabase/migrations/` contiene **7 tipos ENUM**, **38 tablas en `public`**, **2 funciones PL/pgSQL**, **1 trigger** y **2 buckets privados en `storage.buckets`**.

### Tipos ENUM (`public`)
| Tipo | Valores |
|---|---|
| `rol_usuario` | `'administrador'`, `'residente'`, `'mantenimiento'`, `'portero'` |
| `tipo_ocupacion` | `'propietario'`, `'inquilino'` |
| `canal_visita` | `'llamada'`, `'gatherly'` |
| `decision_visita` | `'autorizada'`, `'denegada'` |
| `estado_novedad` | `'reportada'`, `'en_revision'`, `'pendiente_informacion'`, `'asignada'`, `'en_proceso'`, `'pendiente'`, `'pendiente_verificacion'`, `'cerrada'` |
| `estado_reserva` | `'solicitada'`, `'aprobada'`, `'rechazada'`, `'cancelada'`, `'finalizada'` |
| `decision_reserva` | `'aprobada'`, `'rechazada'` |

### Diagrama Entidad-Relación de entidades principales

```mermaid
erDiagram
    usuarios ||--o{ ocupaciones : ocupa
    usuarios ||--o{ titularidades : posee
    torres ||--o{ apartamentos : contiene
    apartamentos ||--o{ ocupaciones : tiene
    apartamentos ||--o{ titularidades : tiene
    apartamentos ||--o{ integrantes_familia : agrupa
    apartamentos ||--o{ visitas : recibe
    visitas ||--o{ consultas_visita : genera
    consultas_visita ||--o| decisiones_visita : resuelve
    apartamentos ||--o{ correspondencias : recibe
    espacios_comunes ||--o{ reservas : agenda
    apartamentos ||--o{ reservas : solicita
    categorias_novedad ||--o{ novedades : clasifica
    novedades ||--o| intervenciones : origina
    intervenciones ||--o| asignaciones_mantenimiento : asigna
    asignaciones_mantenimiento ||--o{ bitacora_mantenimiento : registra
    bitacora_mantenimiento ||--o{ evidencias_mantenimiento : adjunta
    novedades ||--o{ evidencias_novedades : adjunta
    comunicados ||--o{ versiones_comunicado : versiona
    publicaciones_comunidad ||--o{ comentarios_comunidad : recibe
    publicaciones_comunidad ||--o{ fotos_publicacion_comunidad : adjunta
    publicaciones_comunidad ||--o{ reacciones_comunidad : recibe
```

### Inventario completo de tablas en `public`

#### Núcleo de usuarios, autenticación y auditoría
| Tabla | Columnas clave | Uso real en el código |
|---|---|---|
| `usuarios` | `id`, `auth_user_id` (FK a `auth.users` `ON DELETE CASCADE`), `nombre`, `correo` (único case-insensitive), `tipo_identificacion` (`cc`/`ce`/`pasaporte`/`otro`), `numero_identificacion` (único por tipo), `telefono`, `rol`, `activo`, `contrasena_hash` (legacy nullable) | Tabla central de perfiles Gatherly. |
| `sesiones` | `id`, `usuario_id`, `token_hash`, `creada_en`, `ultima_actividad_en`, `expira_en`, `revocada_en` | Al desactivar un usuario en `users.ts`, se actualiza `revocada_en = now()`; la autenticación activa usa `auth.sessions`. |
| `notificaciones` | `id`, `destinatario_id`, `tipo`, `mensaje`, FKs exclusivas (`num_nonnulls <= 1` entre `correspondencia_id`, `reserva_id`, `comunicado_id`, `novedad_id`, `visita_id`, `cambio_inquilino_id`), `creada_en`, `leida_en` | Creada automáticamente por eventos en comunidad, reservas, visitas, correspondencia y mantenimiento; leída en `profile.ts`. |
| `auditoria` | `id`, `actor_id`, `entidad`, `registro_id`, `accion`, `detalle` (`jsonb`), `registrada_en` | Escrita en los 9 módulos de rutas. Sin interfaz ni endpoint de consulta (`[Pendiente / No encontrado en código]`). |
| `recuperaciones_contrasena` | `id`, `usuario_id`, `token_hash`, `expira_en`, `utilizada_en` | `[Pendiente / No encontrado en código]` — la recuperación usa Supabase Auth. |

#### Inmuebles y residentes
| Tabla | Columnas clave | Reglas / Constraints destacados |
|---|---|---|
| `torres` | `id`, `codigo` (único, trim, no vacío), `nombre` | Acceso directo PostgREST con RLS para admin. |
| `apartamentos` | `id`, `torre_id`, `codigo` (único por `torre_id`), `piso` | Acceso directo PostgREST con RLS para admin. |
| `titularidades` | `id`, `apartamento_id`, `propietario_id`, `vigencia` (`daterange`), `registrada_por`, `motivo_fin` | Exclusión GIST `titularidades_sin_solapamiento` por `(apartamento_id, vigencia)`. |
| `ocupaciones` | `id`, `apartamento_id`, `ocupante_id`, `tipo` (`propietario`/`inquilino`), `vigencia` (`daterange`), `registrada_por`, `finalizada_por`, `motivo_fin` | Exclusión GIST `ocupaciones_sin_solapamiento` por `(apartamento_id, vigencia)`. |
| `integrantes_familia` | `id`, `apartamento_id`, `residente_id`, `nombre`, `identificacion`, `correo`, `desvinculado_por`, `desvinculado_en` | Índice único parcial `integrantes_familia_identificacion_vigente` cuando `desvinculado_en IS NULL`. |
| `importaciones_inmuebles`, `filas_importacion_inmuebles` | `id`, `archivo_origen`, `estado`, `resumen`, `numero_fila`, `datos`, `errores` | `[Pendiente / No encontrado en código]` — la carga masiva actual usa la función RPC `importar_viviendas(jsonb)`. |
| `solicitudes_cambio_inquilino` | `id`, `apartamento_id`, `solicitante_id`, `fecha_efectiva`, `estado` | `[Pendiente / No encontrado en código]` — el cambio de ocupante lo realiza el admin directamente con `end-occupancy`. |

#### Control de acceso y correspondencia
| Tabla | Columnas clave | Reglas / Uso |
|---|---|---|
| `visitas` | `id`, `apartamento_id`, `visitante_nombre`, `identificacion`, `requiere_autorizacion`, `registrada_por`, `decision_id`, `decision`, `ingreso_en`, `ingreso_por`, `salida_en`, `salida_por`, `estado` | CHECK impide `ingreso_en` si `decision = 'denegada'` o si falta autorización; impide `salida_en` sin `ingreso_en`. |
| `consultas_visita` | `id`, `visita_id`, `residente_id`, `portero_id`, `canal` (`llamada`/`gatherly`) | Registra cada consulta canalizada. |
| `decisiones_visita` | `id`, `visita_id`, `consulta_id` (UNIQUE), `residente_id`, `canal`, `decision`, `registrada_por`, `motivo` | CHECK: si `canal = 'gatherly'`, `registrada_por = residente_id`; si `decision = 'denegada'`, `motivo` obligatorio. |
| `correspondencias` | `id`, `apartamento_id`, `destinatario_nombre`, `descripcion`, `foto_clave` (sin uso en rutas), `recibida_por`, `recibida_en`, `entregada_por`, `entregada_en`, `receptor_nombre`, `receptor_identificacion`, `firma_digital`, `estado` | CHECK: `receptor_identificacion` y `firma_digital` deben estar ambos presentes o ambos nulos. |
| `destinatarios_correspondencia` | `correspondencia_id`, `usuario_id`, `autorizada_por` | `[Pendiente / No encontrado en código]` — no se consulta ni escribe en rutas. |

#### Mantenimiento y novedades
| Tabla | Columnas clave | Reglas / Uso |
|---|---|---|
| `categorias_novedad` | `id`, `nombre` (UNIQUE), `activa` | `maintenance.ts` asegura la categoría `'Mantenimiento general'`. |
| `prioridades_novedad` | `id`, `nombre`, `orden`, `activa` | Leída con `LEFT JOIN` en `maintenance.ts`; sin CRUD ni UI (`[Pendiente / No encontrado en código]`). |
| `novedades` | `id`, `reportada_por`, `apartamento_id`, `categoria_id`, `prioridad_id`, `descripcion`, `ubicacion`, `requiere_mantenimiento`, `estado`, `intervencion_origen_id` | Estados manejados en flujo: `reportada`, `asignada`, `en_proceso`, `pendiente_verificacion`, `cerrada`. |
| `historial_novedades` | `id`, `novedad_id`, `responsable_id`, `estado_anterior`, `estado_nuevo`, `observaciones`, `registrado_en` | Escrita en cada transición de estado; sin endpoint de lectura (`[Pendiente / No encontrado en código]`). |
| `intervenciones` | `id`, `novedad_id` (UNIQUE), `apartamento_id`, `creada_por`, `iniciada_en`, `verificada_por`, `cerrada_en`, `resumen_consultable` | CHECK: al cerrar con `apartamento_id` no nulo, `resumen_consultable` es obligatorio. |
| `asignaciones_mantenimiento` | `id`, `intervencion_id` (UNIQUE vía índice `asignacion_vigente_unica`), `tecnico_id`, `asignada_por`, `programada_en`, `finalizada_en`, `motivo` | Garantiza una única asignación activa por intervención. |
| `bitacora_mantenimiento` | `id`, `asignacion_id`, `tecnico_id`, `tipo` (`acceso`/`diagnostico`/`actividad`/`impedimento`/`resultado`), `descripcion`, `materiales`, ... | El endpoint acepta `diagnostico`, `actividad`, `impedimento`, `resultado`. |
| `evidencias_novedades` | `id`, `novedad_id`, `cargada_por`, `clave_archivo` | Almacena rutas en el bucket `img_mantenimiento`. |
| `evidencias_mantenimiento` | `id`, `bitacora_id`, `clave_archivo`, `etapa` (`antes`/`durante`/`despues`) | El endpoint inserta siempre con `etapa = 'durante'`. |

#### Comunidad y reservas
| Tabla | Columnas clave | Reglas / Uso |
|---|---|---|
| `comunicados` | `id`, `creado_por`, `publicado_en`, `archivado_en`, `archivado_por`, `audiencia_torre_id`, `audiencia_rol` | Segmentación por rol y torre. |
| `versiones_comunicado` | `(comunicado_id, version)`, `titulo`, `contenido`, `editado_por` | Versionamiento incremental al editar comunicados. |
| `lecturas_comunicado` | `(comunicado_id, version, usuario_id)`, `leido_en` | Control de lectura por versión. |
| `adjuntos_comunicado` | `id`, `comunicado_id`, `version`, `clave_archivo` | `[Pendiente / No encontrado en código]` — no implementada en `community.ts`. |
| `publicaciones_comunidad` | `id`, `autor_id`, `tipo` (`general`/`pregunta`/`actividad`/`recomendacion`), `titulo`, `contenido`, `publicada_en`, `archivada_en` | Foro del conjunto con índice parcial activo. |
| `comentarios_comunidad` | `id`, `publicacion_id`, `autor_id`, `contenido`, `eliminado_en` | Borrado lógico por autor o administrador. |
| `fotos_publicacion_comunidad` | `id`, `publicacion_id`, `ruta`, `cargada_en`, `expira_en` (default `+30 days`) | Purgadas automáticamente al vencer por `community-photo-cleanup.ts`. |
| `reacciones_comunidad` | `(publicacion_id, usuario_id)`, `tipo` (`enojo`/`me_gusta`/`me_divierte`/`me_encanta`) | Máximo una reacción por usuario y publicación. |
| `espacios_comunes` | `id`, `nombre` (UNIQUE), `activo`, `capacidad`, `antelacion_minima`, `anticipacion_maxima`, `plazo_cancelacion`, `permite_pendientes_coincidentes`, `reglas` | Las columnas `antelacion_minima`, `anticipacion_maxima` y `plazo_cancelacion` existen en BD pero no se configuran ni validan en `reservations.ts` (`[Pendiente / No encontrado en código]`). |
| `horarios_espacio` | `(espacio_id, dia_iso, abre)`, `cierra` | `[Pendiente / No encontrado en código]` — sin gestión ni validación de franjas horarias por día. |
| `reservas` | `id`, `espacio_id`, `apartamento_id` (nullable), `alcance` (`apartamento`/`comunidad`), `motivo_reserva`, `solicitante_id`, `horario` (`tstzrange`), `asistentes`, `estado`, `decision`, `motivo_decision`, `motivo_cancelacion` | Exclusión GIST `reservas_sin_solapamiento_aprobadas` impide dos reservas `aprobada` solapadas en el mismo espacio. |

### Funciones, triggers y buckets de Storage
1. **`public.importar_viviendas(filas jsonb)`** (`SECURITY INVOKER`): valida que `auth.jwt() -> 'app_metadata' ->> 'rol' = 'administrador'`, acepta de 1 a 5000 filas, inserta torres y apartamentos ignorando conflictos (`ON CONFLICT DO NOTHING`) y retorna `{ torres, apartamentos, omitidos }`.
2. **`public.sincronizar_rol_auth()` + trigger `usuarios_sincronizar_rol_auth`**: `AFTER INSERT OR UPDATE OF rol, auth_user_id ON public.usuarios` (`SECURITY DEFINER`). Sincroniza automáticamente `auth.users.raw_app_meta_data.rol` con `public.usuarios.rol`.
3. **Bucket `gatherly-community`**: privado, límite `2097152` bytes (2 MB), MIME permitidos `image/jpeg`, `image/png`, `image/webp`. URLs firmadas por hasta 300 s.
4. **Bucket `img_mantenimiento`**: privado, límite `1048576` bytes (1 MB), MIME permitido `image/webp`. URLs firmadas por 3600 s.

---

## 1.7 Flujos críticos e integraciones

### Flujo de autenticación y autorización

```mermaid
sequenceDiagram
    participant C as Cliente Angular
    participant SA as Supabase Auth
    participant API as Express API (/admin-api)
    participant DB as PostgreSQL

    C->>SA: signInWithPassword(email, password)
    SA-->>C: Session (JWT con app_metadata.rol) + User
    C->>API: HTTP Request + Header Authorization Bearer JWT
    API->>SA: supabase.auth.getUser(token)
    SA-->>API: auth.user.id válido
    API->>DB: SELECT id, nombre, rol FROM public.usuarios WHERE auth_user_id=$1 AND activo
    DB-->>API: Perfil activo
    API->>API: Verifica rol permitido en ruta
    API-->>C: Respuesta JSON (Cache-Control: private, no-store)
```

### Flujo de autorización y control de visitas

```mermaid
stateDiagram-v2
    [*] --> pendiente_autorizacion: Portero registra solicitud (notifica residentes)
    pendiente_autorizacion --> autorizada: Residente autoriza en app / Portero registra llamada
    pendiente_autorizacion --> denegada: Residente deniega con motivo (app o llamada)
    autorizada --> en_curso: Portero registra ingreso
    en_curso --> finalizada: Portero registra salida
```

---

## 1.8 Seguridad implementada

1. **Row Level Security (RLS) total (`202612100001_activar_rls.sql`):**
   - Todas las tablas de `public` tienen `ENABLE ROW LEVEL SECURITY`.
   - El rol `anon` tiene `REVOKE ALL` sobre tablas y secuencias de `public` (también en `ALTER DEFAULT PRIVILEGES`).
   - El rol `authenticated` solo posee permisos de lectura/escritura sobre `public.torres` y `public.apartamentos` bajo políticas RLS que exigen `auth.jwt() -> 'app_metadata' ->> 'rol' = 'administrador'`, y `EXECUTE` sobre `importar_viviendas(jsonb)`.
   - El servidor Express se conecta con el usuario `postgres` (`BYPASSRLS`) y aplica validación de sesión y roles por código en cada módulo.
2. **Gestión de cuentas y sesiones:**
   - Las contraseñas solo se almacenan y gestionan en Supabase Auth (`auth.users`); las nuevas cuentas no duplican hashes en `public.usuarios`.
   - Al desactivar un usuario, se fija `banned_until = now() + interval '100 years'`, se eliminan sus sesiones en `auth.sessions` y se marcan `revocada_en = now()` en `public.sesiones`. Al cambiar el rol, también se eliminan sus sesiones activas en `auth.sessions`.
   - Impide desactivar o quitar el rol al último administrador activo usando `pg_advisory_xact_lock(174502, 1)`.
3. **Seguridad HTTP en Express (`app.ts`):**
   - `app.disable('x-powered-by')` y `helmet` con `Content-Security-Policy` restringida a `'self'` y origen de `SUPABASE_URL`.
   - `cors` restringido a `env.CLIENT_ORIGIN` y `https://gatherly-cilg.onrender.com`.
   - `express-rate-limit`: máximo 300 solicitudes por minuto por IP en `/admin-api`.
   - Límites de cuerpo JSON (`100kb` general, `7mb` para rutas con imágenes/firmas/lotes).
4. **Validación de entrada y archivos:**
   - Validación estricta con Zod en todas las rutas.
   - Validación binaria de cabeceras (magic bytes) para imágenes: JPG (`FF D8 FF`), PNG (`89 50 4E 47`) y WebP (`RIFF...WEBP`).
   - Almacenamiento privado en Supabase Storage servido exclusivamente mediante URLs firmadas temporales.
   - Conexión a PostgreSQL remoto con TLS verificando certificado (`server/certs/prod-ca-2021.crt` o CA del sistema).
