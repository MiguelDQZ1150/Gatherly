# 4. Procedimientos de Uso

Guías prácticas paso a paso para realizar las tareas del día a día en Gatherly según tu rol.

---

## 4.1 Procedimientos generales (Todos los usuarios)

### A. Actualizar tu información personal y revisar notificaciones
1. En el panel principal (`/inicio` o `/porteria`), haz clic en tu **nombre/avatar** o en el icono de **campana** en la barra superior.
2. En **Mi perfil**, elige en el menú:
   - **Editar información:** actualiza tu **Nombre completo** (mín. 2 caracteres) o **Teléfono**, y pulsa **Guardar cambios**. *(El correo electrónico no puede cambiarse desde esta pantalla).*
   - **Notificaciones:** revisa los avisos pendientes y haz clic en **Marcar leída** para quitar el indicador `Nueva`.
   - **Cambiar contraseña:** escribe tu nueva contraseña (mín. 8 caracteres), confírmala y pulsa **Actualizar contraseña**.

### B. Leer comunicados y participar en Comunidad
1. Entra al módulo **Comunidad** (`/comunidad`).
2. En la pestaña **Comunicados oficiales**:
   - Lee los mensajes publicados para tu rol o torre.
   - Haz clic en **Marcar como leído** en los avisos con etiqueta `Nuevo`.
3. En la pestaña **Novedades**:
   - **Para publicar:** selecciona un tipo (`Novedad`, `Pregunta`, `Actividad` o `Recomendación`), escribe **Título** y **Mensaje**, opcionalmente adjunta hasta **2 fotos** (JPG, PNG o WebP), y pulsa **Publicar**.
   - **Para interactuar:** pulsa cualquiera de los 4 botones de reacción (`👍`, `❤️`, `😂`, `😡`), vuelve a pulsarlo si deseas retirar tu reacción, o escribe un comentario en el recuadro inferior y pulsa **Responder**.
   - **Para retirar contenido propio:** pulsa **Archivar** en tu publicación o `×` en tu comentario y confirma.

---

## 4.2 Procedimientos para Administrador

### A. Crear un usuario individual o editarlo
1. Entra a **Usuarios** (`/usuarios`).
2. Selecciona la pestaña **Residentes** o **Personal operativo** según el perfil que vas a crear.
3. Pulsa **+ Nuevo residente** (o **+ Nuevo usuario operativo**).
4. Completa todos los campos obligatorios:
   - **Nombre completo**, **Tipo de identificación** (`Cédula de ciudadanía`, `Cédula de extranjería`, `Pasaporte`, `Otro`), **Número de identificación**, **Número de contacto** (7 a 25 caracteres con dígitos, espacios o `+ ( ) . -`), **Rol**, **Correo electrónico** y **Contraseña inicial** (8 a 72 caracteres).
   - Verifica la casilla **Cuenta activa** y pulsa **Guardar**.
5. **Para editar o desactivar:** localiza la cuenta usando el buscador o filtros de rol/estado y pulsa **Editar** (el correo no es editable) o **Activar / Desactivar** y confirma.
   - *Aviso:* No puedes desactivar ni quitar el rol al último administrador activo, ni cambiar de rol a un residente mientras tenga una ocupación o titularidad vigente.

### B. Importar usuarios masivamente desde Excel
1. En **Usuarios**, haz clic en **Descargar plantilla** (`plantilla-usuarios.xlsx`).
2. Llena las columnas exactas requeridas: `nombre`, `correo`, `contrasena`, `rol` (`administrador`, `residente`, `mantenimiento`, `portero`) y `activo` (`si`/`no` o `activo`/`inactivo`). Máximo **100 usuarios** por archivo.
3. Pulsa **Importar Excel** y selecciona tu archivo `.xlsx`.
4. Revisa la tabla de previsualización: las filas sin errores mostrarán el estado `Lista`.
5. Pulsa **Importar usuarios**. Al finalizar verás el resumen de creados y el detalle de filas rechazadas (si existieran).
   - *Importante:* las cuentas importadas desde Excel no incluyen identificación ni teléfono; deberás completarlos mediante **Editar** antes de asociar un residente a un apartamento.

### C. Crear torres y apartamentos (Manual y Masivo)
**Opción 1 — Importación manual:**
1. Entra a **Viviendas → Importación manual**.
2. En **01 Torres**, escribe el nombre o código de la torre (ej. `TORRE 1`) y pulsa **Crear torre**.
3. En **02 Apartamentos**, selecciona la torre, escribe **Código** (ej. `101`) y opcionalmente **Piso**, y pulsa **Crear apartamento**.
4. En la tabla inferior puedes usar **Editar** para corregir código/piso o **Borrar** (solo si el apartamento no tiene registros asociados).

**Opción 2 — Importación masiva:**
1. Entra a **Viviendas → Importación masiva**.
2. Descarga la plantilla (`viviendas.xlsx`) y llena la hoja **`Viviendas`** con las columnas `Nombre de torre` (o `Código de torre`) y `Código de apartamento` (entre 1 y 5000 filas, máx. 5 MB).
3. Pulsa **Elegir archivo Excel (.xlsx)**, verifica la vista previa y haz clic en **Importar viviendas**. Las viviendas ya existentes se omiten automáticamente sin duplicarse.

### D. Asociar un residente a un apartamento y finalizar ocupaciones
1. Entra a **Viviendas → Asociar residentes**.
2. Pulsa **+ Asociar residente**.
3. En el modal:
   - Elige **Torre o bloque** y **Apartamento** (solo aparecen apartamentos disponibles).
   - Busca y selecciona la cuenta del residente. *(Si muestra `Completar datos`, el residente no se puede seleccionar hasta registrarle identificación y teléfono en Usuarios).*
   - Elige **Tipo de vínculo**: `Inquilino` o `Propietario residente`.
   - Pulsa **Confirmar asociación**.
4. **Para finalizar una ocupación:** en la tabla principal, pulsa **Finalizar** junto al apartamento, escribe el **Motivo** (mín. 3 caracteres) y, si aplica a un propietario que vendió el inmueble, marca **También deja de ser propietario**. Pulsa **Finalizar ocupación**.
   - *Resultado:* el apartamento pasa a `Disponible` y la ocupación queda guardada en **Historial** (si se había creado ese mismo día, se corrige eliminándola).

### E. Publicar, editar o archivar comunicados oficiales
1. Entra a **Comunidad** en la pestaña **Comunicados oficiales**.
2. Pulsa **+ Nuevo comunicado**.
3. Completa **Título**, **Contenido** y opcionalmente segmenta **Destinatarios** (por rol) y **Torre**.
4. Pulsa **Publicar comunicado**. Se enviará notificación a los usuarios aplicables.
5. Usa **Editar** para publicar una nueva versión o **Archivar** para retirarlo del tablero activo conservando historial.

### F. Configurar espacios comunes, decidir solicitudes y crear reservas comunitarias
1. Entra a **Reservas** (`/reservas`).
2. **Pestaña Espacios:** crea o edita espacios (**Nombre**, **Capacidad máxima**, **Reglas**) o usa **Desactivar / Activar**.
3. **Pestaña Solicitudes:** revisa solicitudes `Pendiente`. Pulsa **Aprobar** para confirmar inmediatamente, o **Rechazar** (deberás escribir un motivo para el residente). También puedes pulsar **Cancelar reserva** antes del inicio de una reserva aprobada o pendiente.
4. **Pestaña Reserva comunitaria:** elige un espacio activo, fecha, horario **Desde / Hasta**, asistentes (opcional) y **Motivo**, verifica en el panel lateral que el horario esté disponible y pulsa **Confirmar reserva comunitaria**.

### G. Gestionar trabajos de mantenimiento
1. Entra a **Mantenimiento** (`/mantenimiento`).
2. **Crear y asignar trabajo directo:** pulsa **+ Crear trabajo**, selecciona categoría, tipo de espacio (`Área común` o `Apartamento`), descripción, ubicación, hasta 3 fotos (opcional), técnico y fecha programada (opcional), y pulsa **Crear y asignar**.
3. **Atender reporte de un técnico (`Sin asignar`):**
   - Pulsa **Asignar**, selecciona técnico y fecha programada opcional, y confirma.
   - O pulsa **Cerrar sin técnico**, explica el motivo (mín. 5 caracteres) y pulsa **Cerrar reporte**.
4. **Reasignar o reprogramar:** en trabajos `Por iniciar` o `En ejecución`, pulsa **Reasignar**, cambia técnico (solo permitido si la bitácora aún tiene 0 registros) o fecha programada, escribe el motivo y guarda.
5. **Control de calidad (`Por verificar`):** revisa la bitácora y fotos desplegables. Pulsa **Verificar** (con observación) para cerrar el trabajo, o **Devolver** indicando qué debe corregirse.

---

## 4.3 Procedimientos para Portero

### A. Registrar una visita y controlar ingreso/salida
1. En **Panel de portería**, abre **Visitas** (`/visitas`).
2. En **01 Nueva solicitud**, completa **Nombre del visitante**, **Número de identificación**, **Torre / bloque** y **Apartamento**, y pulsa **Enviar solicitud al residente**.
   - *Resultado:* el residente recibe notificación en Gatherly y la visita queda en `Esperando al residente`.
3. **Si el residente responde por la app:** actualiza la lista (botón **Actualizar**) y verás el estado `Autorizada` o `Denegada`.
4. **Si llamas al residente por teléfono:** pulsa **Registrar llamada** en la fila de la visita, elige con qué residente hablaste (verás su teléfono), marca **Autoriza el ingreso** o **No autoriza** (motivo obligatorio si deniega) y pulsa **Guardar respuesta**.
5. **Registrar ingreso:** cuando la visita esté `Autorizada`, pulsa **Registrar ingreso** (cambia a `Dentro del conjunto`).
6. **Registrar salida:** cuando el visitante abandone el conjunto, pulsa **Registrar salida** (cambia a `Salió`).

### B. Recibir y entregar correspondencia con firma digital
1. Abre **Correspondencia** (`/correspondencia`).
2. **Para recibir:** en **01 Registrar paquete**, escribe **Nombre del destinatario**, **Descripción del paquete**, selecciona **Torre / bloque** y **Apartamento**, y pulsa **Registrar correspondencia**. Se notificará a los residentes activos.
3. **Para entregar:** en **02 Paquetes recibidos**, localiza el paquete `Pendiente` y pulsa **Registrar entrega**.
4. En el modal:
   - Ingresa **Nombre de quien recibe** y **Número de identificación**.
   - Pide a la persona firmar dentro del recuadro con dedo, lápiz o mouse (usa **Limpiar firma** si desea repetirla).
   - Pulsa **Confirmar entrega**.
5. Para consultar el comprobante después, pulsa **Ver firma de entrega** en el registro entregado.

### C. Consultar el historial de visitas
1. Abre **Historial de visitas** (`/historial-visitas`) desde el panel de portería o administrador.
2. Usa el buscador, el filtro **Estado** o el rango de fechas **Desde / Hasta** para localizar registros específicos (hasta los últimos 300).

---

## 4.4 Procedimientos para Residente

### A. Autorizar o denegar una visita pendiente
1. Desde **Inicio**, pulsa la tarjeta **Visitas** (o entra a `/accesos/visitas`).
2. Revisa los datos del visitante (nombre, identificación, apartamento y portero).
3. Pulsa **Autorizar ingreso** para permitir la entrada, o **Denegar** (escribe brevemente el motivo y pulsa **Confirmar rechazo**).

### B. Consultar paquetes en portería
1. Desde **Inicio → Visitas → Correspondencia** (`/accesos/correspondencia`), revisa tus paquetes pendientes de recoger y el detalle de paquetes ya entregados (fecha y receptor).

### C. Administrar grupo familiar y revisar mantenimiento del apartamento
1. Entra a **Mi apartamento** (`/mi-apartamento`).
2. Si tienes más de una vivienda asociada, selecciona cuál deseas consultar en **Cambiar apartamento**.
3. **Agregar familiar:** pulsa **+ Agregar familiar**, ingresa **Nombre completo**, **Número de identificación** y **Correo electrónico**, y pulsa **Agregar al grupo familiar**.
4. **Desvincular familiar:** pulsa **Desvincular** junto al integrante y confirma.
5. **Revisar mantenimiento:** desplázate a **Historial de mantenimiento** para ver el estado, resumen, fotos y bitácora desplegable de las intervenciones del apartamento.

### D. Solicitar o cancelar una reserva de espacio común
1. Entra a **Reservas** (`/reservas`).
2. Selecciona **Espacio**, **Apartamento**, **Fecha** (futura o actual según hora), **Asistentes** (opcional) y horario **Desde / Hasta**.
3. Revisa el recuadro de **Disponibilidad**: la alerta inferior confirmará en verde si el horario está disponible para solicitar.
4. Pulsa **Solicitar reserva**. La reserva quedará en estado `Pendiente` hasta que administración la apruebe.
5. **Para cancelar:** en **Mis solicitudes y eventos comunitarios**, pulsa **Cancelar reserva** (solo disponible antes de la hora de inicio en solicitudes `Pendiente` o `Aprobada`), escribe el motivo y pulsa **Confirmar cancelación**.

---

## 4.5 Procedimientos para Personal de Mantenimiento

### A. Reportar una novedad encontrada
1. En **Inicio**, pulsa la tarjeta **Novedades** (o dentro de **Mantenimiento** pulsa **+ Reportar novedad**).
2. Elige **Categoría** y **Tipo de espacio** (`Área común` o `Apartamento`; si es apartamento selecciona torre y apartamento).
3. Completa **¿Qué encontraste?** y **Ubicación**.
4. Adjunta entre **1 y 3 fotografías** (obligatorio al menos una; se convierten automáticamente a WebP).
5. Pulsa **Enviar reporte**. Administración recibirá el caso en estado `Sin asignar`.

### B. Registrar avances en bitácora y enviar trabajo a verificación
1. Entra a **Mantenimiento** (`/mantenimiento`) o **Mis trabajos**.
2. En el trabajo asignado (`Por iniciar` o `En ejecución`), pulsa **+ Avance**.
3. Selecciona el **Tipo de registro** (`Diagnóstico`, `Actividad realizada`, `Impedimento` o `Resultado`), describe el detalle, añade **Materiales utilizados** (opcional) y hasta **3 fotografías** (opcional), y pulsa **Guardar en bitácora**.
   - *Nota:* El primer avance cambia automáticamente el estado del trabajo a `En ejecución`.
4. Cuando hayas finalizado el trabajo (y tengas al menos un registro en la bitácora), pulsa **Enviar**, escribe el **Resumen del trabajo realizado** (mín. 5 caracteres) y pulsa **Enviar a administración**.
   - El trabajo pasará a estado `Por verificar`. Si administración lo devuelve para ajustes, volverá a `En ejecución` para continuar registrando avances.
