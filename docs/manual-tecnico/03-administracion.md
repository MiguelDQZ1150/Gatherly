# 3. Administración del Sistema

Este documento detalla las tareas operativas y de mantenimiento deducidas del código fuente de Gatherly, la auditoría y monitoreo disponibles, y las precauciones recomendadas para operación en producción.

---

## 3.1 Tareas operativas por área funcional

### 1. Gestión de usuarios, roles y acceso (`/usuarios`, `server/src/routes/users.ts`)
- **Creación individual (`POST /admin-api/users`):**
  - Requiere `SUPABASE_SECRET_KEY` configurada (`authAdmin`).
  - Crea primero la cuenta en Supabase Auth (`email_confirm: true`, inicialmente baneada `'876000h'` hasta completar la transacción en `public.usuarios`), inserta el perfil con `tipo_identificacion`, `numero_identificacion` y `telefono`, sincroniza `raw_app_meta_data.rol`, `raw_user_meta_data.nombre` y `banned_until = null` (si `activo = true`), y registra auditoría.
- **Importación masiva desde Excel (`POST /admin-api/users/import`):**
  - El cliente valida archivos `.xlsx` con columnas obligatorias `nombre`, `correo`, `contrasena`, `rol`, `activo` y máximo **100 filas**.
  - Las cuentas importadas quedan sin `tipo_identificacion`, `numero_identificacion` ni `telefono` (`null`), por lo que deberán completarse desde `Editar` antes de vincular a un residente con un apartamento.
  - Procesa cada fila con `SAVEPOINT` para no abortar el lote completo por errores puntuales y retorna el detalle de `created` y `rejected`.
- **Edición y activación/desactivación (`PATCH /admin-api/users/:id`):**
  - Emplea **bloqueo optimista con `xmin`** (`version`): si otro administrador modificó el registro entretanto, rechaza con `409`.
  - **Protección del último administrador:** mediante `pg_advisory_xact_lock(174502, 1)`, impide desactivar o cambiar el rol del último administrador activo vinculado a Auth (`409`).
  - **Protección de vínculos residenciales:** impide cambiar el rol de un `residente` a otro rol mientras tenga `ocupaciones` o `titularidades` vigentes (`vigencia @> current_date`).
  - **Revocación inmediata de sesión:** al desactivar una cuenta (`activo = false`) o cambiarle el rol, elimina todas sus sesiones en `auth.sessions`; al desactivar también marca `revocada_en = now()` en `public.sesiones` y fija `banned_until = now() + interval '100 years'`.

### 2. Gestión de viviendas y ocupaciones (`/viviendas`, `housing.service.ts` y `server/src/routes/housing.ts`)
- **Catálogo de torres y apartamentos:** se gestiona directamente vía PostgREST (`torres`, `apartamentos`) o mediante la función RPC `public.importar_viviendas(filas)` (hasta 5000 filas por carga en hoja `Viviendas`, `.xlsx` máximo 5 MB).
- **Vinculación de residentes (`POST /admin-api/housing/apartments/:apartmentId/resident`):**
  - Exige que el residente esté activo y tenga **perfil completo** (`tipo_identificacion`, `numero_identificacion` y `telefono` no nulos).
  - Un apartamento solo admite **una ocupación vigente** (`ocupaciones_sin_solapamiento` con GIST). Si se vincula como `propietario`, también registra `titularidades` vigentes si no existe otro propietario vigente distinto.
- **Finalización de ocupación (`POST /admin-api/housing/apartments/:apartmentId/end-occupancy`):**
  - Cierra la vigencia con `current_date` dejando `motivo_fin` y `finalizada_por` para preservar el historial consultable en `GET /apartments/:apartmentId/history`.
  - **Regla de corrección en el mismo día:** si la ocupación inició hoy (`lower(vigencia) >= current_date`), PostgreSQL no admite rangos vacíos `[hoy, hoy)`; por ello el endpoint **elimina** la fila de `ocupaciones` (y de `titularidades` si se marcó `finalizarTitularidad`) registrando la acción `corregir_ocupacion` en `auditoria`.

### 3. Gestión de espacios comunes y reservas (`/reservas`, `server/src/routes/reservations.ts`)
- **Espacios comunes:** el administrador crea y edita espacios (`nombre`, `capacidad`, `reglas`) y los activa o desactiva (`activo`). Desactivar un espacio conserva su historial e impide nuevas solicitudes o aprobaciones sobre él.
- **Nota sobre configuración avanzada de horarios/reglas:** las columnas `horarios_espacio`, `antelacion_minima`, `anticipacion_maxima` y `plazo_cancelacion` existen en el esquema SQL pero **no cuentan con gestión en API ni interfaz** (`[Pendiente / No encontrado en código]`).
- **Reservas comunitarias y decisiones:**
  - El administrador puede aprobar o rechazar (motivo obligatorio) solicitudes `solicitada`, cancelar cualquier reserva `solicitada`/`aprobada` antes de su hora de inicio, o crear **reservas comunitarias** (`alcance = 'comunidad'`, `apartamento_id = null`) que quedan aprobadas al instante y notifican a todos los residentes activos.
  - La transición automática de reservas aprobadas al estado `finalizada` tras cumplir su horario no tiene job automático en el backend (`[Pendiente / No encontrado en código]`).

### 4. Mantenimiento y catálogos (`/mantenimiento`, `server/src/routes/maintenance.ts`)
- **Categorías (`public.categorias_novedad`):** `GET /admin-api/maintenance/lookups` inserta automáticamente `'Mantenimiento general'` si no existe y consulta las categorías activas (`activa = true`). No existe pantalla ni endpoint CRUD para crear/editar categorías o `prioridades_novedad` desde la app (`[Pendiente / No encontrado en código]`), por lo que nuevas categorías o prioridades deben gestionarse directamente en PostgreSQL/Supabase Studio.
- **Operación administrativa:** el administrador puede crear tareas directamente (`asignada`), asignar reportes hechos por técnicos (`reportada` -> `asignada`), cerrar reportes sin intervención técnica (`reportada` -> `cerrada` con notificación al reportante), reasignar/reprogramar tareas (cambio de técnico bloqueado si ya existe al menos un registro en `bitacora_mantenimiento`), y verificar o devolver trabajos en `pendiente_verificacion`.

### 5. Moderación de comunidad (`/comunidad`, `server/src/routes/community.ts`)
- **Comunicados oficiales:** solo el administrador crea, edita (genera nueva versión en `versiones_comunicado` con control de concurrencia por `version`) o archiva comunicados. Puede segmentar por `audienciaRol` y `audienciaTorreId`.
- **Foro de novedades:** el administrador puede archivar cualquier publicación y eliminar cualquier comentario (además de cada autor sobre los suyos).

### 6. Tareas programadas y colas
- **Purga automática de fotos de Comunidad (`server/src/index.ts` y `services/community-photo-cleanup.ts`):**
  - Se ejecuta al iniciar el servidor Express y periódicamente mediante `setInterval` cada **6 horas** (`6 * 60 * 60 * 1000` ms, con `.unref()`).
  - Selecciona hasta 500 registros de `public.fotos_publicacion_comunidad` con `expira_en <= now()`, elimina los objetos físicos del bucket `gatherly-community` vía `supabaseAdmin.storage.from('gatherly-community').remove(paths)` y luego borra las filas en PostgreSQL.
  - Requiere que `SUPABASE_SECRET_KEY` esté definida; de lo contrario retorna sin hacer cambios.
- **Otras tareas programadas o colas de mensajería (BullMQ, cron externo, etc.):** `[Pendiente / No encontrado en código]`.

---

## 3.2 Logs, monitoreo, métricas y auditoría

### Endpoints de monitoreo (Health Checks)
| Endpoint | Respuesta exitosa | Respuesta de fallo | Uso |
|---|---|---|---|
| `GET /api/health` | `200 OK` `{"status":"ok","app":"gatherly"}` | — | Usado por Render (`healthCheckPath` en `render.yaml`) para comprobar disponibilidad del proceso Node. |
| `GET /api/health/database` | `200 OK` `{"status":"connected","provider":"supabase-postgresql-local" \| "supabase-postgresql-remote"}` | `503` `{"status":"unavailable"}` | Verifica conectividad real ejecutando `SELECT 1` sobre `pg.Pool`. |

### Logs de consola en el servidor
No hay librería de logging estructurado (Winston/Pino) ni integraciones APM externas (`[Pendiente / No encontrado en código]`). El servidor escribe a `stdout`/`stderr`:
- Inicio: `Gatherly API escuchando en http://localhost:${env.PORT}` (`index.ts`).
- Configuración inválida al arrancar: `Configuración inválida:` + detalles de Zod (`config/env.ts`).
- Pool PostgreSQL: `Error en pool PostgreSQL: <mensaje>` (`config/database.ts`).
- Fallo de salud DB: `Comprobación de PostgreSQL fallida: <código>` (`app.ts`).
- Errores de módulo no traducidos: `Error en el módulo <nombre>:` (`http.ts`).
- Errores HTTP 500 no controlados: `Error no controlado:` (`app.ts`).
- Fallo de purga de fotos: `No se pudieron purgar las fotos vencidas de Comunidad.` (`index.ts`).

### Auditoría en base de datos (`public.auditoria` y `public.historial_novedades`)
Cada operación crítica escribe un registro inmutable en `public.auditoria` (`actor_id`, `entidad`, `registro_id`, `accion`, `detalle` JSONB, `registrada_en`). **No existe pantalla ni API para consultarla** (`[Pendiente / No encontrado en código]`); debe consultarse directamente mediante SQL en Supabase Studio (`http://localhost:54323` en local o el Dashboard de Supabase en la nube).

| Entidad (`entidad`) | Acciones registradas (`accion`) |
|---|---|
| `usuarios` | `crear`, `importar`, `modificar`, `actualizar_perfil` |
| `ocupaciones` | `vincular_residente`, `finalizar_ocupacion`, `corregir_ocupacion` |
| `comunicados` | `publicar`, `editar`, `archivar` |
| `publicaciones_comunidad` | `publicar`, `archivar` |
| `comentarios_comunidad` | `comentar`, `eliminar` |
| `espacios_comunes` | `crear`, `editar` |
| `reservas` | `solicitar`, `crear_reserva_comunitaria`, `aprobada`, `rechazada`, `cancelar` |
| `visitas` | `solicitar_autorizacion`, `registrar_decision_llamada`, `responder_solicitud`, `registrar_ingreso`, `registrar_salida` |
| `correspondencias` | `recibir`, `entregar` |
| `integrantes_familia` | `vincular_familiar`, `desvincular_familiar` |
| `novedades` | `crear_asignacion_mantenimiento`, `reportar_mantenimiento`, `asignar_reporte_mantenimiento`, `cerrar_sin_mantenimiento`, `reasignar_mantenimiento`, `reprogramar_mantenimiento` |
| `asignaciones_mantenimiento` | `verificar_trabajo`, `devolver_trabajo` |

Adicionalmente, `public.historial_novedades` registra cada transición de estado de mantenimiento con `estado_anterior`, `estado_nuevo`, `responsable_id` y `observaciones`.

---

## 3.3 Buenas prácticas y precauciones en producción

1. **Nunca exponer `SUPABASE_SECRET_KEY` ni ejecutar `seed.sql` en producción:**
   - `SUPABASE_SECRET_KEY` omite RLS y controla Auth Admin y Storage privado. Debe vivir únicamente en las variables de entorno del servidor (Render / `.env` ignorado por Git).
   - `supabase/seed.sql` crea cuentas de prueba con contraseña conocida (`Gatherly-Local-2026`); solo debe ejecutarse en Docker local (`db reset`).
2. **Seguridad y RLS en nuevas migraciones:**
   - Según `202612100001_activar_rls.sql`, toda tabla nueva creada en `public` hereda `REVOKE ALL` para `anon` y sin permisos de escritura para `authenticated`, pero debe activar `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` explícitamente en su propia migración.
3. **Sincronización de roles entre `public.usuarios` y `auth.users`:**
   - El servidor autoriza mediante `public.usuarios.rol`, mientras que el cliente Angular y las políticas RLS de `torres`/`apartamentos` leen `app_metadata.rol` del JWT. Si modificas un rol manualmente en BD, hazlo sobre `public.usuarios` para que dispare el trigger `usuarios_sincronizar_rol_auth`; ten presente que el usuario afectado deberá refrescar su sesión/JWT (o se le deben revocar las sesiones en `auth.sessions` como hace `PATCH /admin-api/users/:id`).
4. **Inconsistencia menor detectada en `telefono` (`profile.ts` vs `users.ts`):**
   - `users.ts` lee y escribe `telefono` en `public.usuarios.telefono`.
   - `profile.ts` lee y actualiza `telefono` únicamente en `auth.users.raw_user_meta_data->>'telefono'`, sin sincronizar `public.usuarios.telefono`. Si editas datos desde `Mi perfil`, el teléfono visible para portería en llamadas o en `Usuarios` no se actualiza automáticamente hasta que lo edite el administrador en `/usuarios`.
5. **Creación masiva y límites de instancia gratuita:**
   - La importación masiva de usuarios (`/admin-api/users/import`) llama secuencialmente a `authAdmin.createUser` por cada fila (máximo 100 por petición). En entornos con latencia o plan gratuito de Render, evita lotes repetidos simultáneos.
6. **Cuentas huérfanas en Supabase Auth:**
   - Si falla el `INSERT` en `public.usuarios` tras crear el usuario en GoTrue, el backend intenta borrar la cuenta en Auth (`authAdmin.deleteUser`). Si esa limpieza falla, devuelve `503` indicando que quedó una cuenta deshabilitada pendiente de revisión manual en Supabase Auth.
7. **Configuración de `TRUST_PROXY` y CORS:**
   - Detrás de Render o cualquier balanceador inverso, mantén `TRUST_PROXY=1` (o el número real de saltos de proxy) para que `express-rate-limit` identifique la IP real del cliente y no bloquee a todos los usuarios bajo la IP del proxy.
