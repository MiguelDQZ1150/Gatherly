# 3. Descripción de Módulos

A continuación se describen todas las pantallas y módulos reales de Gatherly, organizados por área y rol.

---

## 3.1 Pantallas de Inicio y Navegación General

### Barra superior (`AppBar`) y navegación móvil
Presente en `/inicio` y `/porteria`:
- **Logotipo Gatherly:** enlaza a `/`.
- **Botón de notificaciones (campana):** abre **Mi perfil** para revisar tus notificaciones (en `/inicio`, los roles no porteros muestran además un aviso flotante indicando que las notificaciones están en el perfil).
- **Chip de perfil (avatar, nombre y rol):** abre **Mi perfil** (`/perfil`).
- **Botón Salir:** cierra la sesión actual.
- **Barra inferior móvil (`<= 700 px`):** visible en las pantallas internas (excepto login, recuperación, restablecimiento, sin acceso y panel de portería), con 5 accesos rápidos según tu rol.

### Inicio principal (`/inicio`) — Administrador, Residente y Mantenimiento
- **Banner de bienvenida:** saludo personalizado con tu primer nombre y descripción según tu rol.
- **Tarjetas de resumen (solo Residente):**
  1. **Mi apartamento:** muestra la primera torre y apartamento vinculados (o *"Sin apartamento vinculado"*).
  2. **Visitas:** cantidad de solicitudes pendientes por autorizar.
  3. **Correspondencia:** cantidad de paquetes pendientes por recoger.
- **Accesos principales:**
  - **Administrador:** `Usuarios`, `Viviendas`, `Mantenimiento`, `Reservas`, `Visitas` (lleva al historial) y `Comunidad`.
  - **Residente:** `Visitas` (accesos y correspondencia), `Mi apartamento`, `Reservas`, `Comunidad` y `Servicios` *(muestra aviso de que se habilitará en un paso futuro)*.
  - **Mantenimiento:** `Mis trabajos`, `Novedades` (abre directamente el formulario de reporte) y `Comunidad`.
- **Tarjeta destacada inferior:** **Últimos avisos** (abre **Comunidad**).

### Panel de portería (`/porteria`) — Portero
- **Banner de bienvenida:** saludo con el título *Panel de portería*.
- **Accesos de portería (4 tarjetas):** `Visitas`, `Correspondencia`, `Historial de visitas` y `Comunidad`.

---

## 3.2 Mi perfil (`/perfil`) — Todos los roles
- **Cabecera:** botón **Notificaciones** con contador de mensajes sin leer.
- **Tarjeta de identidad:** avatar con iniciales, nombre visible y etiqueta de rol.
- **Menú lateral con 4 secciones + Cerrar sesión:**
  1. **Resumen:** muestra correo, teléfono, rol y la lista de **Vinculación residencial** (torre, apartamento y relación `propietario`/`inquilino`).
  2. **Editar información:** formulario para cambiar **Nombre completo** y **Teléfono** (el correo es de solo lectura).
  3. **Notificaciones:** listado de avisos recibidos (visitas, correspondencia, reservas, comunicados, novedades) con estado **Nueva** y botón **Marcar leída**.
  4. **Cambiar contraseña:** formulario con **Nueva contraseña** (mín. 8 caracteres) y **Confirmar contraseña**.

---

## 3.3 Usuarios (`/usuarios`) — Solo Administrador
- **Botones de cabecera:** **Descargar plantilla** (`/plantillas/plantilla-usuarios.xlsx`), **Importar Excel** (`.xlsx`) y **Nuevo residente** / **Nuevo usuario operativo**.
- **Pestañas principales:**
  - **Residentes:** cuentas con rol `residente`.
  - **Personal operativo:** cuentas con rol `administrador`, `mantenimiento` o `portero`.
- **Panel de previsualización de importación (cuando se carga un Excel):** tabla con fila, nombre, correo, rol, estado y validación por fila (máximo **100 usuarios** por carga) + botón **Importar usuarios**.
- **Filtros de tabla:** búsqueda por nombre, correo, rol, identificación o teléfono; selector de **Rol**; selector de **Estado** (`Todos`, `Activo`, `Inactivo`).
- **Tabla de usuarios:** muestra Nombre completo, Identificación (tipo y número), Contacto, Correo, Rol, Estado (`Activo`/`Inactivo`) y acciones **Editar** y **Activar / Desactivar**.

---

## 3.4 Viviendas (`/viviendas`) — Solo Administrador

Al entrar a `/viviendas` ves un menú con 3 tarjetas:

1. **Importación manual:**
   - **Paso 01 — Torres:** campo *Nombre de la torre* y botón **Crear torre**.
   - **Paso 02 — Apartamentos:** selector de torre, campos **Código** y **Piso** (opcional) y botón **Crear apartamento**.
   - **Tabla de apartamentos de la torre seleccionada:** buscador por código o piso y acciones en línea **Editar** (código y piso) y **Borrar** (con confirmación).
2. **Importación masiva:**
   - **Paso 01 — Plantilla Excel:** enlace de descarga de `/templates/viviendas.xlsx` (hoja `Viviendas`, columnas `Nombre de torre` o `Código de torre` y `Código de apartamento`).
   - **Paso 02 — Cargar viviendas:** selector `.xlsx` (máx. **5 MB** y **5000 filas**), vista previa de las primeras 5 filas y botón **Importar viviendas**.
3. **Asociar residentes:**
   - Filtros por **Torre** y buscador por apartamento, residente o identificación.
   - Tabla paginada (15 apartamentos por página) con residente asignado, identificación, contacto, vínculo (`Inquilino` / `Propietario residente`), estado (`Asignado` / `Disponible`) y botones **Historial** y **Finalizar**.
   - Botón superior **Asociar residente**: abre modal para elegir torre, apartamento disponible, buscar residente (solo seleccionables quienes tengan perfil completo: identificación y teléfono) y definir vínculo (`Inquilino` o `Propietario residente`).

---

## 3.5 Comunidad (`/comunidad`) — Todos los roles

Consta de dos pestañas superiores:

1. **Comunicados oficiales:**
   - Tarjetas de comunicados publicados por administración con fecha, título, contenido, audiencia (rol y torre) y autor.
   - Estado **Nuevo** con botón **Marcar como leído** (o indicador **Leído**).
   - **Solo Administrador:** botón **+ Nuevo comunicado**, más botones **Editar** (crea nueva versión) y **Archivar** en cada comunicado.
2. **Novedades (Tablón de la comunidad):**
   - **Compositor de publicación:** selector de tipo (`📣 Novedad`, `❓ Pregunta`, `🎉 Actividad`, `💡 Recomendación`), **Título**, **Mensaje**, adjuntar hasta **2 fotos** (JPG, PNG o WebP; se optimizan a WebP y duran **30 días**) y botón **Publicar**.
   - **Listado de novedades:** muestra autor, fecha, etiqueta de tipo, fotos adjuntas en miniatura (clicables), 4 botones de reacción (`👍 Me gusta`, `❤️ Me encanta`, `😂 Me divierte`, `😡 Enojo`), lista de comentarios con formulario **Responder**, botón **Archivar** publicación (autor o administrador) y botón `×` para quitar comentarios (autor o administrador).

---

## 3.6 Reservas (`/reservas`) — Administrador y Residente

### Vista para Administrador (3 pestañas)
1. **Espacios:** formulario para agregar o editar espacios comunes (**Nombre**, **Capacidad máxima** opcional, **Reglas o información** opcional) y lista de espacios con estado `Disponible`/`Desactivado` y botones **Editar** y **Activar / Desactivar**.
2. **Solicitudes:** listado de todas las reservas (pendientes primero) con espacio, fecha/horario, solicitante, apartamento, asistentes y motivo. Botones **Aprobar** y **Rechazar** (con modal de motivo obligatorio) para solicitudes pendientes, y **Cancelar reserva** para aprobadas o solicitadas futuras.
3. **Reserva comunitaria:** formulario para programar actividades de toda la comunidad en un espacio activo, con panel lateral en vivo de **Disponibilidad** del día seleccionado. Queda aprobada inmediatamente y notifica a residentes activos.

### Vista para Residente
1. **Solicitar un espacio:** formulario con **Espacio**, **Apartamento**, **Fecha** (desde hoy en adelante), **Asistentes** (opcional) y horario **Desde / Hasta**, acompañado del panel de **Disponibilidad** que muestra franjas en estado `Ocupado` o `En revisión` y valida en tiempo real si el horario elegido está disponible.
2. **Mis solicitudes y eventos comunitarios:** listado de las reservas solicitadas por el usuario y las reservas comunitarias creadas por administración, con estado (`Pendiente`, `Aprobada`, `Rechazada`, `Cancelada`, `Finalizada`) y botón **Cancelar reserva** cuando aún no ha comenzado.

---

## 3.7 Mantenimiento (`/mantenimiento`) — Administrador y Mantenimiento

- **Tarjetas de conteo superior:** `Por iniciar`, `En ejecución`, `Por verificar`, `Cerrados`.
- **Filtros:** buscador de texto (descripción, ubicación, residente o técnico) y filtro por estado (`Todos los estados`, `Por iniciar`, `En ejecución`, `Por verificar`, `Cerrados`). Paginación de 15 registros.
- **Tabla de trabajos:** muestra categoría, descripción, ubicación (zona común o torre/apartamento), fotografías de reporte, responsable/reportante, fecha programada, estado, bitácora desplegable y acciones según el rol y estado:
  - **Administrador:** botón superior **+ Crear trabajo** (crea y asigna de inmediato); en reportes sin asignar (`Sin asignar`) muestra **Cerrar sin técnico** y **Asignar**; en asignados/en ejecución muestra **Reasignar** (permite cambiar técnico si no hay bitácora, o reprogramar fecha); en `Por verificar` muestra **Devolver** y **Verificar**.
  - **Mantenimiento:** botón superior **+ Reportar novedad** (exige al menos 1 foto, hasta 3); en trabajos asignados/en ejecución muestra **+ Avance** (bitácora: `Diagnóstico`, `Actividad realizada`, `Impedimento`, `Resultado`, materiales y hasta 3 fotos) y **Enviar** (habilitado cuando ya existe al menos 1 avance registrado).

---

## 3.8 Módulos de Portería y Control de Visitas

### Visitas (`/visitas`) — Solo Portero
- **Paso 01 — Nueva solicitud:** campos **Nombre del visitante**, **Número de identificación**, **Torre / bloque** y **Apartamento** (solo aparecen apartamentos con residentes activos vinculados). Botón **Enviar solicitud al residente**.
- **Paso 02 — Solicitudes recientes:** últimas 40 solicitudes creadas por ese portero con badge de estado (`Esperando al residente`, `Autorizada`, `Denegada`, `Dentro del conjunto`, `Salió`) y botones contextuales:
  - **Registrar llamada** (si aún no hay decisión): abre modal con los residentes del apartamento y sus teléfonos para registrar si autoriza o deniega (con motivo).
  - **Registrar ingreso** (cuando está `Autorizada` y aún no ingresa).
  - **Registrar salida** (cuando ya registró ingreso y aún no sale).

### Correspondencia (`/correspondencia`) — Solo Portero
- **Paso 01 — Registrar paquete:** campos **Nombre del destinatario**, **Descripción del paquete**, **Torre / bloque** y **Apartamento**. Notifica a los residentes del apartamento.
- **Paso 02 — Paquetes recibidos:** muestra contador de pendientes y últimos 80 paquetes con estado (`Pendiente` / `Entregado`):
  - En pendientes: botón **Registrar entrega**, que abre un modal con **Nombre de quien recibe**, **Número de identificación** y recuadro táctil/mouse de **Firma digital** (`Limpiar firma` / `Confirmar entrega`).
  - En entregados: muestra datos del receptor y botón **Ver firma de entrega** para visualizar el comprobante con la imagen de la firma.

### Historial de visitas (`/historial-visitas`) — Portero y Administrador
- Tabla con hasta los últimos **300 registros** de visitas del conjunto.
- **Filtros:** buscador (visitante, identificación, torre, apartamento, quien registró o decidió), selector de **Estado** (`Pendiente autorización`, `Autorizada`, `Denegada`, `Ingreso registrado`, `Salida registrada`), rango de fechas **Desde / Hasta** y botón **Limpiar filtros**.
- Muestra visitante, destino, solicitud y estado, autorización (decisión, quién decidió y motivo), ingreso/salida (horas y porteros responsables) y quién registró la solicitud.

---

## 3.9 Módulos exclusivos de Residente

### Accesos (`/accesos`)
Pantalla puente con 2 tarjetas y contadores en vivo:
- **Solicitudes de visitas** (abre `/accesos/visitas`) con cantidad de pendientes.
- **Correspondencia** (abre `/accesos/correspondencia`) con cantidad de paquetes por recoger.

### Visitas por autorizar (`/accesos/visitas`)
Lista las visitas pendientes dirigidas a tus apartamentos con nombre, identificación, torre/apartamento, fecha y portero solicitante. Incluye botones **Denegar** (solicita motivo obligatorio en modal) y **Autorizar ingreso**.

### Correspondencia (`/accesos/correspondencia`)
Lista los últimos 100 paquetes recibidos para tus apartamentos con remitente/destinatario, descripción, estado (`Pendiente de recoger` / `Entregado`), fechas y quien recibió o entregó.

### Mi apartamento (`/mi-apartamento`)
- **Resumen de vivienda:** muestra torre, apartamento, piso y tu relación (`Inquilino` o `Propietario residente`). Si tienes más de un apartamento vinculado, muestra un selector **Cambiar apartamento**.
- **Grupo familiar:** tabla con familiares registrados (nombre, identificación, correo), botón **+ Agregar familiar** y botón **Desvincular**.
- **Historial de mantenimiento:** lista los reportes e intervenciones técnicas asociadas a ese apartamento con estado, descripción, fechas, técnico asignado, resumen de cierre, fotografías y bitácora desplegable.

---

## 3.10 Sin acceso (`/sin-acceso`)
Vista informativa mostrada cuando un usuario autenticado no tiene asignado ninguno de los 4 roles soportados. Solo ofrece un botón para **Cerrar sesión**.
