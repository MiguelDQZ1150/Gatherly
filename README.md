# Gatherly

Gatherly es una aplicación web progresiva (PWA) para facilitar la comunicación y la gestión de comunidades residenciales.

## Tecnologías

- **Angular y TypeScript:** interfaz adaptable e interactividad de la PWA.
- **Node.js y TypeScript:** servidor y lógica de negocio.
- **Supabase y PostgreSQL:** servicios de datos y persistencia.

## Puesta en marcha

### Requisitos

- Node.js 22 o superior (`nvm use` toma la versión de `.nvmrc`). `@supabase/supabase-js` no funciona en Node 20.
- Docker, para la base de datos local.
- La CLI de Supabase se usa con `npx`; no hace falta instalarla.

### Base de datos local (recomendado para desarrollar)

```bash
npm install
npm run db:start                 # Supabase en Docker: aplica migraciones y supabase/seed.sql
node scripts/local-env.mjs       # crea .env con las claves locales
npm run dev:local                # API en :3000 y Angular en :4200 contra la base local
```

- Studio (explorador de la base): http://localhost:54323
- `npm run db:reset` borra la base local y la recrea desde cero (migraciones + seed).
- `npm run db:stop` detiene los contenedores.

Cuentas de prueba que crea `supabase/seed.sql` (solo existen en la base local):

| Correo | Rol |
|---|---|
| `administrador@gatherly.test` | Administrador |
| `residente@gatherly.test` | Residente |
| `portero@gatherly.test` | Portero |
| `mantenimiento@gatherly.test` | Mantenimiento |

Todas usan la contraseña local `Gatherly-Local-2026`.

### Base de datos del equipo (Supabase en la nube)

Copia `.env.example` como `.env`, rellena los datos del proyecto y ejecuta `npm run dev`. Angular usa `client/src/environments/environment.ts`, que apunta al proyecto del equipo.

Las migraciones nuevas se aplican con `npx supabase@3.6.0 db push` (requiere `supabase link` al proyecto). El seed nunca se aplica en remoto.

### Pruebas

```bash
npm test          # pruebas del servidor (Vitest) contra la base local
npm run typecheck # revisión de tipos del servidor
```

Las pruebas necesitan la base local con el seed (`npm run db:reset` si cambiaste datos de prueba). GitHub Actions las ejecuta en cada pull request (`.github/workflows/ci.yml`).

### Variables de entorno

| Variable | Para qué sirve |
|---|---|
| `PORT` | Puerto de la API (3000). |
| `CLIENT_ORIGIN` | Origen permitido por CORS (la URL de Angular). |
| `TRUST_PROXY` | Proxies delante del servidor, para leer la IP real en el límite de peticiones. |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | Proyecto de Supabase; la clave publicable valida sesiones. |
| `SUPABASE_SECRET_KEY` | Clave secreta: crear cuentas en Auth y gestionar fotos en Storage. Solo en el servidor. |
| `DATABASE_*` | Conexión directa a PostgreSQL que usa la API. |
| `DATABASE_SSL` | `require` en la nube, `disable` en la base local. |

### Seguridad de la base de datos

Todas las tablas de `public` tienen RLS activado y el rol `anon` no tiene permisos. La API Express accede como `postgres`; el navegador solo lee y escribe directamente `torres` y `apartamentos` (pantalla Viviendas), con políticas para el administrador. Toda tabla nueva debe activar RLS en su propia migración.

### Notificaciones del teléfono (Web Push)

En **Perfil → Notificaciones en este dispositivo**, cada usuario puede activar los
avisos o desactivarlos. El permiso se solicita solo al pulsar
«Activar notificaciones». En iPhone/iPad se debe abrir la app instalada en pantalla
de inicio. Al cerrar sesión se desvincula la suscripción de ese dispositivo.

Los avisos internos alimentan una cola privada por dispositivo: solicitudes y
decisiones de reservas, visitas, recepción y entrega de paquetes, comunicados y
asignaciones, revisión y cierre de mantenimiento. La cola conserva los destinatarios
de cada operación y no reenvía el historial al activar un teléfono nuevo.

Aplica `supabase/migrations/202612110001_web_push.sql` y ejecuta
`node scripts/configure-push.mjs` contra Supabase local. Para configurar la base
remota autorizada: `node scripts/configure-push.mjs --production --apply-migration`.
Este comando crea las claves VAPID y el secreto del despachador en Supabase Vault,
sin imprimirlos ni agregarlos al repositorio. Si ya existen, los conserva.
El backend los lee mediante su conexión PostgreSQL, sin exponerlos al cliente.

`pg_net` despierta el Web Service al crear avisos; `pg_cron` recupera cada minuto los
envíos pendientes si el servicio estaba dormido o hubo un fallo temporal. Solo se
llama al servidor cuando existen envíos pendientes. La recepción depende también
del permiso del navegador, la conectividad y los ajustes de notificaciones del sistema.

### Portada y rutas

La portada pública está en `/` y el acceso a cuentas en `/ingresar`. La portada incluye
el botón de instalación PWA y una guía para Android, iPhone/iPad y computador.
El botón abre la invitación nativa cuando el navegador la ofrece; en caso contrario,
muestra una guía según el dispositivo y permite copiar el enlace para abrirlo fuera
de navegadores integrados. La señal `appinstalled` se trata como una solicitud aceptada,
sin bloquear permanentemente el botón ni afirmar que Android terminó de instalar.
La app instalada abre `/ingresar` y recupera la sesión cuando existe. Las rutas privadas
siguen exigiendo sesión y permisos de rol.

El service worker se activa únicamente en builds de producción (`npm run build`). Para
instalar desde un dominio público se necesita HTTPS. En desarrollo (`npm run dev`) se
pueden probar la portada y la guía; la instalación depende de las opciones del navegador.
Se guardan en caché los recursos de la aplicación, sin almacenar respuestas de las API.
Consultar o modificar los datos requiere conexión a internet.

Cada vista tiene su propia URL (`/inicio`, `/reservas`, `/mantenimiento`, `/porteria`…). Puedes recargar la página, compartir el enlace o usar el botón Atrás. Si el rol no tiene permiso para una vista, la aplicación lo devuelve a su inicio. Cada vista se descarga en un fragmento aparte la primera vez que se abre (`@defer`).

### Despliegue en Render

El Web Service de Node sirve el build de Angular y las rutas `/admin-api` y `/api` en el mismo dominio. Express entrega `index.html` para la navegación de Angular, incluso al recargar una pantalla.

Si el despliegue actual es un Static Site, crea un Blueprint desde este repositorio con `render.yaml` para desplegar el Web Service `gatherly-web`. Completa `DATABASE_PASSWORD` y `SUPABASE_SECRET_KEY` directamente en Render. Usa la URL del Web Service para acceder a la aplicación y agrégala a las URL de redirección de Supabase Auth para habilitar la recuperación de contraseñas.

Si ya existe un Web Service, vincúlalo a `main`, deja el directorio raíz en blanco y usa los comandos y variables de `render.yaml`. Una vez desplegado, comprueba `/api/health` y `/api/health/database` en su URL pública.

## Paleta de colores

| Color | Uso | Hexadecimal |
|---|---|---|
| Azul marino oscuro | Texto principal y logotipo | `#03173C` |
| Azul corporativo | Encabezados, navegación y sidebar | `#012B6E` |
| Azul intenso | Botones y elementos destacados | `#004FB2` |
| Azul brillante | Acciones y elementos interactivos | `#0378E3` |
| Azul claro | Degradados y elementos gráficos | `#2B8AED` |
| Verde esmeralda | Estados positivos y acentos | `#36C68E` |
| Turquesa | Degradados y elementos secundarios | `#0B9A99` |
| Azul cielo | Detalles visuales | `#62A6F3` |
| Azul muy suave | Fondos y resaltados | `#BAD8FC` |

## Estructura del proyecto

- `client/`: aplicación Angular, componentes, estilos, recursos e instalación PWA.
  - `client/src/app/pages/login/`: inicio de sesión.
  - `client/src/app/pages/password-recovery/`: solicitud de recuperación de contraseña.
  - `client/src/app/pages/password-reset/`: cambio de contraseña desde el enlace de recuperación.
  - `client/src/app/pages/home/`: inicio principal según el rol.
  - `client/src/app/pages/porter-home/`: inicio del rol Portero con visitas, correspondencia e historial.
  - `client/src/app/pages/access-denied/`: vista para roles sin home habilitado.
  - `client/src/app/shared/auth-layout/`: diseño compartido para las pantallas de acceso.
  - `client/public/images/`: imágenes del proyecto, incluido el logo oficial Gatherly.
- `server/`: API y lógica de negocio del servidor Node.js.
  - `server/src/app.ts`: aplicación Express (seguridad, límites y módulos).
  - `server/src/http.ts`: sesión, roles y manejo de errores compartidos por los módulos.
  - `server/src/routes/`: un módulo por área (usuarios, visitas, reservas...).
  - `server/test/`: pruebas automáticas.
- `supabase/`: migraciones, `seed.sql` con datos de prueba y configuración local (`config.jsonc`).
- `scripts/`: herramientas auxiliares del proyecto.
