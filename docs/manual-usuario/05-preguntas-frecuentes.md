# 5. Preguntas Frecuentes (FAQ)

## Acceso y cuenta

**1. ¿Cómo puedo crear mi propia cuenta en Gatherly?**
No hay registro abierto para usuarios finales. Las cuentas las crea exclusivamente el **Administrador** del conjunto desde el módulo **Usuarios**.

**2. ¿Por qué me aparece la pantalla "Tu panel aún no está disponible" (`/sin-acceso`)?**
Significa que tu correo y contraseña existen, pero tu cuenta todavía no tiene un rol asignado válido (`administrador`, `residente`, `portero` o `mantenimiento`). Cierra sesión y solicita al administrador verificar tu perfil.

**3. ¿Puedo cambiar mi correo electrónico desde "Mi perfil"?**
No. El correo de acceso es de solo lectura tanto en **Mi perfil** como al editar en **Usuarios**.

**4. Si cambio mi teléfono en "Mi perfil", ¿se actualiza también para portería?**
En la implementación actual, **Mi perfil** actualiza el teléfono en los metadatos de tu cuenta de acceso, mientras que portería y el módulo **Usuarios** consultan el teléfono registrado por el administrador en tu ficha de usuario. Si necesitas actualizar tu número para llamadas de portería, solicita también al administrador actualizarlo en **Usuarios**.

---

## Viviendas, residentes y portería

**5. ¿Por qué no aparece un apartamento en los listados de Portería (Visitas o Correspondencia)?**
Portería solo muestra apartamentos que tienen al menos un **residente activo vinculado** actualmente. Si un apartamento está disponible o el residente fue desactivado, no aparecerá como destino hasta que el administrador lo asocie en **Viviendas → Asociar residentes**.

**6. ¿Por qué no puedo seleccionar a un residente al intentar asociarlo a un apartamento?**
Para vincular a un residente es obligatorio que su cuenta tenga registrados **tipo de identificación, número de identificación y teléfono**. Si falta alguno (por ejemplo, tras importarlo desde Excel), aparece con el aviso **Completar datos**; edítalo primero en **Usuarios**.

**7. ¿Qué pasa si finalizo una ocupación que registré hoy por error?**
Si la ocupación inició el mismo día de hoy, el sistema la corrige eliminándola por completo para no dejar un registro inválido en el historial. Si comenzó en una fecha anterior, se cierra con fecha de hoy y permanece visible en **Historial**.

**8. ¿Puede un portero registrar el ingreso de un visitante si el residente aún no responde?**
No. Todas las visitas registradas requieren autorización previa del residente (ya sea desde la app o registrada por el portero mediante **Registrar llamada**). Si fue denegada o sigue pendiente, el botón **Registrar ingreso** no estará disponible.

---

## Reservas y espacios comunes

**9. ¿Qué significa que mi solicitud quede en estado "Pendiente"?**
Al solicitar un espacio común como residente, la reserva queda en revisión. Solo queda confirmada cuando la administración la aprueba (en ese momento pasa a **Aprobada** y bloquea ese horario definitivamente).

**10. ¿Hasta cuándo puedo cancelar una reserva?**
Puedes cancelar una reserva en estado **Pendiente** o **Aprobada** en cualquier momento **antes de la hora programada de inicio**, ingresando obligatoriamente un motivo de cancelación.

**11. ¿Por qué aparecen eventos que no solicité en "Mis solicitudes y eventos comunitarios"?**
En esa lista también se muestran las **reservas comunitarias** programadas por la administración para todo el conjunto.

---

## Mantenimiento y Comunidad

**12. ¿Por qué el Administrador no puede reasignar un trabajo a otro técnico?**
Si el técnico actual ya registró al menos un avance en la bitácora, la asignación queda ligada a quien inició el trabajo; en ese caso el sistema solo permite **reprogramar la fecha**, no cambiar de técnico.

**13. ¿Puedo enviar un trabajo de mantenimiento a verificación sin registrar avances?**
No. El botón **Enviar** permanece deshabilitado hasta que registres al menos una entrada en la bitácora (`Diagnóstico`, `Actividad`, `Impedimento` o `Resultado`).

**14. ¿Cuánto tiempo duran las fotos publicadas en Comunidad?**
Las fotos adjuntas en el tablón de **Comunidad → Novedades** se conservan por **30 días** a partir de su publicación y luego se eliminan automáticamente, aunque el texto y los comentarios de la publicación permanecen.

**15. ¿Qué ocurre al hacer clic en la tarjeta "Servicios" del inicio de Residente?**
Esa funcionalidad aún no está implementada; al pulsarla aparece un aviso indicando que se habilitará en una versión futura.

---

## Límites técnicos y mensajes frecuentes

| Funcionalidad | Límite real en el código |
|---|---|
| **Importación masiva de usuarios (Excel)** | Archivo `.xlsx`, máximo **100 usuarios** por carga. Columnas obligatorias: `nombre`, `correo`, `contrasena`, `rol`, `activo`. |
| **Importación masiva de viviendas (Excel)** | Archivo `.xlsx`, máximo **5 MB** y de **1 a 5000 filas** en la hoja **`Viviendas`**. |
| **Fotos en Comunidad** | Máximo **2 fotos** por publicación; formatos JPG, PNG o WebP; imagen original máx. **12 MB** y optimizada máx. **2 MB**. |
| **Fotos en Mantenimiento** | Máximo **3 fotos** por reporte, creación o avance; se convierten a **WebP** de máximo **1 MB** cada una. Al reportar una novedad como técnico es obligatorio adjuntar al menos **1 foto**. |
| **Firma digital en Correspondencia** | Imagen PNG en base64 hasta 400.000 caracteres generada en el recuadro de firma. |
| **Historial de visitas** | Muestra hasta los últimos **300 registros** en `/historial-visitas`. |
| **Contraseñas** | Mínimo **8 caracteres** (máximo 72 al crear usuarios). |
| **Límite de peticiones** | Hasta **300 solicitudes por minuto** por dirección IP (`429 Demasiadas solicitudes...`). |
