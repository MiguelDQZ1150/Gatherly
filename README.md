# Gatherly

Aplicación PWA con frontend Angular y API Node.js/TypeScript. La base del proyecto Supabase remoto **DbGatherly** provee PostgreSQL; Supabase también puede proveer Auth y Storage.

## Paleta de colores Gatherly

| Color | Uso | Hexadecimal |
|---|---|---|
| Azul marino oscuro | Color principal del texto y logotipo | `#03173C` |
| Azul corporativo | Encabezados, navegación y sidebar | `#012B6E` |
| Azul intenso | Botones y elementos destacados | `#004FB2` |
| Azul brillante | Acciones y elementos interactivos | `#0378E3` |
| Azul claro | Degradados y elementos gráficos | `#2B8AED` |
| Verde esmeralda | Estados positivos y acentos | `#36C68E` |
| Turquesa | Degradados y elementos secundarios | `#0B9A99` |
| Azul cielo | Detalles visuales | `#62A6F3` |
| Azul muy suave | Fondos y resaltados | `#BAD8FC` |

Usa estos colores como referencia visual en la interfaz de Gatherly.

## Requisitos

- Node.js 20.19+ (recomendado LTS) y npm.
- Proyecto Supabase para conectar la base de datos.

## Desarrollo con Supabase remoto

La base de datos vive en Supabase remoto. No instales ni ejecutes PostgreSQL localmente. Solo Angular y el servidor Node.js corren en tu equipo durante el desarrollo. El backend se conecta por TLS directamente a PostgreSQL remoto mediante `pg`; la configuración está en `DATABASE_*` dentro de `.env`. La URL y clave publishable se conservan para servicios de Supabase como Auth.

1. Copia `.env.example` a `.env`; completa URL y clave publishable del proyecto.
2. Ejecuta `npm install` en la raíz.
3. Ejecuta `npm run dev`. API local: `http://localhost:3000`; Angular local: `http://localhost:4200`; datos en Supabase remoto.

La API sirve `/api/health` y `/api/health/database` (este último realiza `SELECT 1` en PostgreSQL remoto). El PWA incluye manifest, service worker y recursos de instalación. En producción, compila con `npm run build` y configura el hosting para servir `client/dist/client/browser` y enrutar `/api` al servidor.

## Estructura

- `client/`: Angular, plantillas HTML, estilos y configuración PWA.
- `server/`: API Express, TypeScript y cliente Supabase en servidor.
- `server/src/config/env.ts`: validación de configuración del servidor.
- `client/src/environments/`: configuración pública de URL de API (sin secretos).

Completa en Supabase las tablas, políticas RLS y migraciones según las funciones de Gatherly. La conexión no crea tablas automáticamente.

## Base de datos Gatherly

El esquema funcional inicial está convertido a SQL PostgreSQL ejecutable en `supabase/migrations/202612020001_gatherly_schema.sql`, a partir del modelo dbdiagram. En el SQL Editor pega el contenido de ese archivo, no el archivo `.txt` de dbdiagram. Incluye enums, 33 tablas, constraints, índices y relaciones foráneas para usuarios/roles, inmuebles y ocupaciones, visitas, correspondencia, novedades y mantenimiento, comunicados, reservas, notificaciones y auditoría. También agrega restricciones de exclusión para evitar solapamientos de titularidades, ocupaciones y reservas aprobadas.

Para aplicarlo directamente en la base remota, abre el SQL Editor del proyecto Supabase, pega el contenido de la migración y ejecútalo. No hace falta instalar PostgreSQL local. También se puede usar Supabase CLI: vincula el proyecto con `supabase link --project-ref glovphhyrbdneoewdotc` y ejecuta `supabase db push` desde la raíz. La migración crea estructura, no datos iniciales.

El modelo define su propia tabla `usuarios`; todavía no está vinculada a `auth.users`. Como el backend conecta con el usuario PostgreSQL `postgres`, las consultas directas no se limitan por RLS como ocurre con la API y la clave publishable. Protege cada endpoint con autenticación y autorización en el servidor antes de habilitar operaciones de lectura o escritura. Mantén `DATABASE_PASSWORD` y `SUPABASE_SECRET_KEY` solo en el `.env` del servidor.

## Vistas de autenticación

Angular incluye vistas de inicio de sesión, solicitud de recuperación, cambio de contraseña desde el enlace enviado por correo y estado autenticado inicial. Se conectan con Supabase Auth usando la clave publishable en `client/src/environments/environment.ts`; no se compila ninguna clave secreta en el frontend. Para probar recuperación, agrega `http://localhost:4200` (y luego el dominio desplegado) a **Authentication → URL Configuration → Redirect URLs** en Supabase. Las cuentas de acceso deben existir en Supabase Auth.
