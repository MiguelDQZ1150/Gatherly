# Gatherly

Gatherly es una aplicación web progresiva (PWA) para facilitar la comunicación y la gestión de comunidades residenciales.

## Tecnologías

- **Angular y TypeScript:** interfaz adaptable e interactividad de la PWA.
- **Node.js y TypeScript:** servidor y lógica de negocio.
- **Supabase y PostgreSQL:** servicios de datos y persistencia.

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
- `supabase/`: migraciones y esquema PostgreSQL.
- `scripts/`: herramientas auxiliares del proyecto.
