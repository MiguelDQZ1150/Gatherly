# 2. Acceso al Sistema

## 2.1 Cómo ingresar a Gatherly

1. Abre el navegador web e ingresa a la URL principal de Gatherly (`/`):
   - En entorno local de desarrollo: `http://localhost:4200` (o `http://localhost:3000` si usas producción unificada).
   - En producción: la URL pública asignada a tu conjunto (por ejemplo la instancia desplegada en Render).
2. Verás la pantalla de **Iniciar sesión** con el logotipo de Gatherly y el panel informativo del conjunto.

> **Importante sobre el registro:** Gatherly no tiene registro abierto al público. Tu cuenta y contraseña inicial son creadas previamente por el **Administrador** desde el módulo **Usuarios**.

---

## 2.2 Iniciar sesión

1. En **Correo electrónico**, escribe tu correo registrado (por ejemplo `nombre@correo.com`).
2. En **Contraseña**, escribe tu contraseña. Puedes pulsar el icono del ojo (`◎` / `◉`) para mostrar u ocultar los caracteres mientras escribes.
3. Pulsa **Ingresar** (el botón cambia a **Ingresando…** mientras valida tus credenciales).
4. Según tu rol, ingresarás automáticamente a:
   - `/inicio` si eres **Administrador**, **Residente** o **Mantenimiento**.
   - `/porteria` si eres **Portero**.
   - `/sin-acceso` si tu cuenta no tiene aún un rol válido habilitado.

---

## 2.3 Recuperar y restablecer contraseña

Si olvidaste tu contraseña:

1. En la pantalla de inicio de sesión, haz clic en **¿Olvidaste tu contraseña?** (ruta `/recuperar-contrasena`).
2. Escribe el **Correo electrónico** asociado a tu cuenta.
3. Pulsa **Enviar enlace de recuperación →**.
   - Aparecerá el mensaje: *"Si el correo está registrado, recibirás un enlace para crear una nueva contraseña."*
4. Abre el correo recibido y haz clic en el enlace de recuperación. Esto abrirá automáticamente la pantalla **Restablecer contraseña** (`/restablecer-contrasena`).
5. Ingresa tu **Nueva contraseña** (mínimo **8 caracteres**) y confírmala en **Confirmar contraseña**.
6. Pulsa **Actualizar contraseña**.
7. Cuando la actualización termine con éxito, la sesión temporal de recuperación se cerrará y volverás a **Iniciar sesión** para entrar con tu nueva clave.

> También puedes cambiar tu contraseña cuando ya estás dentro del sistema desde **Mi perfil → Cambiar contraseña** (`/perfil`).

---

## 2.4 Cerrar sesión

Puedes cerrar tu sesión en cualquier momento de dos formas:
- Desde la barra superior del panel principal (`/inicio` o `/porteria`), pulsando el botón **Salir**.
- Dentro de **Mi perfil** (`/perfil`), en la opción **Cerrar sesión** del menú lateral.

---

## 2.5 Qué hacer si tienes problemas de acceso

| Situación / Mensaje en pantalla | Causa probable | Qué hacer |
|---|---|---|
| *"Ingresa tu correo y contraseña para continuar."* | Dejaste el correo o la contraseña vacíos. | Completa ambos campos y vuelve a pulsar **Ingresar**. |
| *"No pudimos iniciar sesión. Revisa tus datos o solicita recuperar tu contraseña."* | Correo mal escrito, contraseña incorrecta o cuenta desactivada/bloqueada. | Verifica tus datos, usa **¿Olvidaste tu contraseña?** o confirma con administración que tu cuenta esté activa. |
| *"No pudimos conectar con Supabase. Revisa tu conexión e inténtalo de nuevo."* | Sin conexión a internet o el servicio no responde. | Revisa tu red e inténtalo nuevamente en unos segundos. |
| Pantalla **Tu panel aún no está disponible** (`/sin-acceso`) | Tu cuenta existe en autenticación pero no tiene un rol asignado válido (`administrador`, `residente`, `mantenimiento`, `portero`). | Pulsa **Cerrar sesión** y solicita al administrador revisar tu perfil en **Usuarios**. |
| *"Tu cuenta está inactiva o no tiene perfil Gatherly."* (al cargar módulos) | Tu cuenta fue desactivada o desvinculada mientras tenías sesión abierta. | Contacta al administrador del conjunto para reactivar tu acceso. |
| *"Sesión expirada. Inicia sesión nuevamente."* / *"Tu sesión terminó..."* | El token de sesión venció o fue revocado tras un cambio de rol/contraseña. | Cierra sesión (o recarga la página) e inicia sesión nuevamente. |
| *"No se pudo actualizar la contraseña. Solicita un enlace nuevo..."* | El enlace de recuperación expiró o ya fue utilizado. | Regresa a **¿Olvidaste tu contraseña?** y solicita un nuevo correo. |
| Ayuda directa | Necesitas soporte administrativo | En la parte inferior de la pantalla de acceso está el enlace **¿Necesitas ayuda?** (`administracion@balconesdeandalucia.co`). |
