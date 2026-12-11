# 4. Recuperación ante Fallos

## 4.1 Manejo de errores en Backend y Frontend

### Arquitectura de errores en Backend (`server/src/http.ts` y `app.ts`)
El backend implementa un flujo uniforme en dos niveles:

1. **Nivel de módulo (`moduleErrors` en `server/src/http.ts`):**
   - **`Problem(status, message)`:** errores de negocio o permisos esperados. Devuelven exactamente su código HTTP y `{ "message": "..." }`.
   - **`z.ZodError`:** errores de validación de entrada. Devuelven `400 Bad Request` con mensaje contextual (en `users.ts` enumera los campos inválidos legibles; en los demás módulos usa el mensaje de validación del módulo).
   - **Traducción de errores PostgreSQL (`translate`):**
     - `23505` (`unique_violation`): en `users.ts`, `reservas`, `viviendas` y `resident.ts` se traduce a `409 Conflict` (ej. correo duplicado, identificación duplicada, espacio duplicado o familiar repetido).
     - `23P01` (`exclusion_violation`): en `housing.ts` y `reservations.ts` se traduce a `409 Conflict` (ocupación vigente superpuesta o reserva aprobada en horario solapado).
     - `23503` (`foreign_key_violation`): en `housing.ts` y `community.ts` se traduce a `409` o `400` según el contexto (ej. ocupación con registros asociados al intentar eliminarla el mismo día).
     - `42501` (`insufficient_privilege`): lanzado explícitamente por la función `importar_viviendas` si el JWT no corresponde a `administrador`.
   - **Fallback:** cualquier otro error inesperado queda registrado con `console.error("Error en el módulo <nombre>:", error)` y responde `500` o `503` con un mensaje genérico seguro sin exponer detalles internos.

2. **Nivel global de Express (`server/src/app.ts`):**
   - Rutas inexistentes bajo `/admin-api` o `/api`: `404` `{ "message": "Ruta no encontrada." }`.
   - JSON mal formado (`400`): `{ "message": "La solicitud no tiene un formato válido." }`.
   - Payload superior al límite (`413`, `>100kb` o `>7mb`): `{ "message": "El archivo o los datos enviados son demasiado grandes." }`.
   - Cualquier otro error `<500` o `>=500`: registra `Error no controlado:` en consola y responde `500` `{ "message": "Error interno del servidor." }`.

### Códigos de respuesta HTTP usados por la API
| Código | Significado en Gatherly | Causas típicas |
|---|---|---|
| `200` / `201` | Operación o creación exitosa | Respuesta normal de consulta, creación o actualización. |
| `400` | Datos de entrada inválidos | Fallo de Zod, archivo/foto con formato o magic bytes inválidos, fecha pasada o fin <= inicio, falta motivo de rechazo cuando es obligatorio. |
| `401` | No autenticado | Falta header `Authorization: Bearer ...` o token rechazado por `supabase.auth.getUser(token)`. |
| `403` | Sin permisos o cuenta inactiva | Rol no autorizado para la ruta, cuenta `activo = false` en `public.usuarios`, apartamento no vinculado al residente. |
| `404` | Recurso no encontrado | ID inexistente, comunicado archivado, espacio inactivo, solicitud ya respondida. |
| `409` | Conflicto de estado o concurrencia | `version` (`xmin` o versión de comunicado) desactualizada, último administrador activo, solapamiento de reserva/ocupación, visita ya decidida/ingresada, intento de reasignar técnico con bitácora iniciada. |
| `413` | Cuerpo demasiado grande | Petición superior a `100kb` (rutas estándar) o `7mb` (rutas con imágenes/firmas/lotes). |
| `422` | Regla de integridad previa | Residente sin `tipo_identificacion`, `numero_identificacion` o `telefono` al intentar vincularlo a un apartamento. |
| `429` | Límite de tasa superado | Más de 300 peticiones por minuto en `/admin-api` desde la misma IP. |
| `500` / `503` | Error interno o dependencia no disponible | Falla de PostgreSQL (`/api/health/database`), falta `SUPABASE_SECRET_KEY`, error en Supabase Storage o limpieza fallida de cuenta en Auth. |

### Manejo de errores y resiliencia en Frontend (`client/`)
- **Timeouts en llamadas HTTP:** todos los servicios (`CommunityService`, `CorrespondenceService`, `HousingService`, `MaintenanceService`, `ProfileService`, `ReservationsService`, `ResidentService`, `VisitsService`) aplican `AbortSignal.timeout(25000)` (25 segundos).
- **Reintento por "cold start" en `UsersService`:** aplica `AbortSignal.timeout(65000)` y en peticiones `GET` realiza 1 reintento tras `1000 ms` si ocurre `TimeoutError` o estado `502`/`503`/`504`, pensado para despertar la instancia gratuita de Render.
- **Compensación de subida de fotos en Backend:** si `POST /community/posts`, `POST /maintenance/tasks`, `POST /maintenance/reports` o `POST /maintenance/assignments/:id/log` suben imágenes a Storage pero falla la transacción SQL posterior, el servidor invoca `removeUploadedPhotos` / `removePhotos` para no dejar archivos huérfanos en el bucket.
- **Recuperación de interfaz:**
  - `main.ts` captura fallos al arrancar Angular y muestra una pantalla HTML estática con el error.
  - `app.component.html` incluye un estado `.app-recovery-state` ("Estamos recuperando Gatherly") si el estado de ruta/sesión quedara inconsistente, permitiendo regresar a inicio o login sin recargar toda la app.
  - Las pantallas principales muestran botones explícitos de `Reintentar` / `Actualizar` junto a los mensajes `app-alert` de error.

---

## 4.2 Puntos críticos de fallo detectados en el código

1. **Dependencia crítica de `SUPABASE_SECRET_KEY` en el servidor:**
   - Aunque `env.ts` la marca `.optional()` para permitir arranque mínimo, sin esta clave fallan con `503` la creación/importación de usuarios, la subida de fotos en Comunidad y Mantenimiento, la generación de URLs firmadas de imágenes y la purga automática de fotos vencidas.
2. **Inconsistencia parcial Auth vs PostgreSQL (`users.ts`):**
   - Si en `POST /users` o `POST /users/import` se crea el usuario en GoTrue (`authAdmin.createUser`), falla el `INSERT` en `public.usuarios`, y además falla `authAdmin.deleteUser`, la cuenta permanece deshabilitada (`ban_duration: '876000h'`) en `auth.users` sin perfil en `public.usuarios` (error `503`).
3. **Desincronización entre `environment.ts` y `render.yaml`:**
   - `environment.ts` apunta a `https://gatherly-web-xm0r.onrender.com`, mientras `render.yaml` define `CLIENT_ORIGIN=https://gatherly-cilg.onrender.com`. Si el frontend se sirve desde otro dominio no incluido en `cors({ origin: [env.CLIENT_ORIGIN, 'https://gatherly-cilg.onrender.com'] })`, el navegador bloqueará las peticiones por CORS.
4. **Caché de Service Worker en PWA (`ngsw-config.json`):**
   - En producción (cuando `hostname` no incluye `localhost`), `ngsw-worker.js` cachea assets (`prefetch`) y rutas `/api/**` (`freshness`, timeout 5s, maxAge 1h). Un despliegue nuevo mal propagado o sin recarga de worker puede servir scripts antiguos hasta que el SW actualice.
5. **Pool de conexiones PostgreSQL y certificados TLS (`database.ts`):**
   - Pool fijado en `max: 10` y `connectionTimeoutMillis: 8000`. Con `DATABASE_SSL=require`, si `DATABASE_SSL_CA_PATH` apunta a un archivo inexistente o vencido y el certificado del pooler de Supabase requiere esa CA, las conexiones fallarán al validar TLS.

---

## 4.3 Respaldos (backups) y restauración

### Qué existe en el repositorio
- **Entorno local:** `npm run db:reset` (`npx supabase@3.6.0 db reset`) borra la base local y la restaura ejecutando en orden todas las migraciones de `supabase/migrations/` y `supabase/seed.sql`.
- **Migración inicial remota:** `scripts/apply-schema.mjs` permite aplicar de forma transaccional `202612020001_gatherly_schema.sql` únicamente si ninguna de sus tablas existe aún en `public`.
- **Respaldos y restauración automáticos en producción (scripts de `pg_dump`/`pg_restore`, políticas de retención o respaldo de buckets de Storage):** `[Pendiente / No encontrado en código]`.

> [!IMPORTANT]
> Para entornos en producción en Supabase en la nube, los respaldos y restauración de base de datos y Storage deben gestionarse desde la consola de Supabase (Backups automáticos / Point-in-Time Recovery según plan) o ejecutando `pg_dump` / `pg_restore` externos contra la cadena de conexión administrativa. Nunca uses `db:reset` ni `seed.sql` en producción.

---

## 4.4 Diagnóstico y recuperación ante incidentes

### Escenario A: La API responde `503` en `/api/health/database` o falla al arrancar
1. **Revisar logs del servidor:** busca `Configuración inválida` (`env.ts`), `Error en pool PostgreSQL:` (`database.ts`) o `Comprobación de PostgreSQL fallida: <code >` (`app.ts`).
2. **Verificar variables y SSL:**
   - En local: confirma que Docker y Supabase estén corriendo (`npx supabase@3.6.0 status`) y que `DATABASE_SSL=disable` y `DATABASE_PORT=54322` en `.env`.
   - En nube/Render: verifica `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_USER`, `DATABASE_PASSWORD`, `DATABASE_SSL=require` y que exista `./server/certs/prod-ca-2021.crt` en la ruta configurada en `DATABASE_SSL_CA_PATH`.
3. **Verificar conectividad y migraciones:** valida que el proyecto Supabase remoto no esté pausado y que todas las migraciones estén aplicadas (`npx supabase@3.6.0 migration list`).

### Escenario B: Errores `401` / `403` inesperados o acceso denegado al iniciar sesión
1. **Usuario ve pantalla `/sin-acceso` (`Tu panel aún no está disponible`):**
   - Causa: el JWT de Supabase Auth no contiene `app_metadata.rol` válido (`administrador`, `residente`, `mantenimiento`, `portero`).
   - Recuperación: verifica en PostgreSQL que exista su fila en `public.usuarios` con `auth_user_id` vinculado, `activo = true` y `rol` válido. Si el trigger no corrió, actualiza el rol o ejecuta el `UPDATE auth.users` de `202612100002_sincronizar_rol_auth.sql` y pide al usuario cerrar sesión e ingresar de nuevo para renovar el JWT.
2. **Usuario recibe `403 Tu cuenta está inactiva o no tiene perfil Gatherly` en `/admin-api/*`:**
   - Causa: `public.usuarios.activo` es `false` o no existe registro con `auth_user_id = auth.uid()`.
   - Recuperación: reactiva la cuenta desde `/usuarios` (como administrador) o revisa en BD la vinculación `auth_user_id`.
3. **Administrador recibe `403` en pantalla Viviendas (`torres` / `apartamentos`):**
   - Causa: las políticas RLS leen `(SELECT auth.jwt()) -> 'app_metadata' ->> 'rol' = 'administrador'`. Si el JWT en el navegador fue emitido antes de asignarle el rol o faltan permisos RLS, el usuario debe cerrar sesión y volver a iniciar.

### Escenario C: Fallo en creación de usuarios o en carga/visualización de fotos
1. **Error `503` ("Falta configurar el servicio de cuentas" / "Configura SUPABASE_SECRET_KEY"):**
   - Verifica que `SUPABASE_SECRET_KEY` esté definida en `.env` o en las variables secretas de Render.
2. **Error `503 Registro incompleto. Revisa la cuenta deshabilitada en Supabase Auth`:**
   - Ingresa a Supabase Studio / Dashboard → **Authentication → Users**, localiza el correo creado en estado deshabilitado/baneado y elimínalo manualmente antes de reintentar la creación desde Gatherly.
3. **Las fotos de Comunidad o Mantenimiento no cargan:**
   - Confirma que existan los buckets privados `gatherly-community` (creado en migración `202612030005`) e `img_mantenimiento` (`202612090001`).
   - En Comunidad, recuerda que las URLs firmadas expiran en **300 segundos** (5 minutos) y las fotos se purgan permanentemente a los **30 días** de cargadas; recargar la vista genera nuevas URLs firmadas si no han vencido.

### Escenario D: Despliegue fallido en Render o recarga de ruta devuelve 404
1. **Build fallido:** verifica que la versión de Node en el entorno sea `>= 22` y que `npm ci --include=dev && npm run build` genere tanto `server/dist/index.js` como `client/dist/client/browser/index.html`.
2. **Error `404` al recargar `/inicio` o `/reservas` en producción:** verifica que `NODE_ENV=production` esté establecido en Render para que `app.ts` sirva `express.static` y el fallback `index.html`.
3. **Bloqueo CORS entre frontend y API:** comprueba que `CLIENT_ORIGIN` en el servidor coincida exactamente (esquema + dominio + puerto, sin barra final) con el origen desde donde se abre la app Angular, y que `client/src/environments/environment.ts` apunte al dominio correcto de la API.
4. **Caché vieja tras actualización:** si un usuario ve errores de assets tras un despliegue, solicita recarga forzada o anular el registro del Service Worker (`ngsw-worker.js`) desde herramientas del navegador.
