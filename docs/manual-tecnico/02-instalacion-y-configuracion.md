# 2. Instalación y Configuración

## 2.1 Requisitos previos del entorno

| Requisito | Versión / Especificación | Motivo detectado en el código |
|---|---|---|
| **Node.js** | `>= 22` (`.nvmrc` = `22`) | Exigido en `package.json` (`"engines": { "node": ">=22" }`) y `README.md` (`@supabase/supabase-js` no funciona en Node 20). |
| **npm** | Incluido con Node.js 22 | Gestión de workspaces (`client`, `server`) y ejecución de scripts raíz. |
| **Docker** | Docker Desktop / Docker Engine | Necesario para levantar el stack local de Supabase (`npm run db:start`). |
| **Supabase CLI** | `supabase@3.6.0` (vía `npx`) | No requiere instalación global; los scripts ejecutan `npx supabase@3.6.0`. |
| **Git** | Cualquier versión reciente | Control de versiones y clonado del repositorio. |

---

## 2.2 Puesta en marcha en entorno local (Docker + Supabase local)

Es el entorno recomendado para desarrollo y para ejecutar la suite de pruebas automática.

1. **Instalar dependencias del monorepo (raíz, `client` y `server`):**
   ```bash
   npm install
   ```
2. **Iniciar Supabase local en Docker:**
   ```bash
   npm run db:start
   ```
   Este comando levanta los servicios definidos en `supabase/config.jsonc` (`project_id: "Gatherly"`), aplica todas las migraciones de `supabase/migrations/` y ejecuta `supabase/seed.sql`.
   - API local de Supabase: `http://127.0.0.1:54321`
   - PostgreSQL 17 local: `127.0.0.1:54322` (base `postgres`, usuario/clave `postgres`)
   - Supabase Studio: `http://localhost:54323`
   - Servidor SMTP de pruebas (correos de recuperación): `http://localhost:54324`

3. **Generar el archivo `.env` automáticamente para local:**
   ```bash
   node scripts/local-env.mjs
   ```
   > Si `.env` ya existe y deseas sobrescribirlo, usa `node scripts/local-env.mjs --force`.

4. **Levantar Backend y Frontend en modo local:**
   ```bash
   npm run dev:local
   ```
   - API Express: `http://localhost:3000`
   - Cliente Angular: `http://localhost:4200` (usa `client/src/environments/environment.local.ts` y `client/proxy.conf.json`, que reenvía `/admin-api/**` hacia `http://127.0.0.1:3000`).

### Cuentas locales creadas por `supabase/seed.sql`
Todas usan la contraseña **`Gatherly-Local-2026`** y solo existen en el entorno local:

| Correo | Rol |
|---|---|
| `administrador@gatherly.test` | `administrador` |
| `residente@gatherly.test` | `residente` |
| `portero@gatherly.test` | `portero` |
| `mantenimiento@gatherly.test` | `mantenimiento` |

---

## 2.3 Puesta en marcha contra Supabase en la nube

1. **Instalar dependencias:**
   ```bash
   npm install
   ```
2. **Crear `.env` en la raíz a partir de `.env.example`:**
   ```bash
   cp .env.example .env
   ```
   Completa las credenciales de tu proyecto Supabase remoto (`SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `DATABASE_HOST`, `DATABASE_PASSWORD`, etc.).
3. **Verificar certificado SSL de PostgreSQL:**
   `.env.example` referencia `DATABASE_SSL_CA_PATH=./certs/prod-ca-2021.crt` (relativo a `server/`, donde existe `server/certs/prod-ca-2021.crt`; `server/src/config/database.ts` también resuelve rutas relativas a la raíz como `./server/certs/prod-ca-2021.crt`).
4. **Aplicar migraciones al proyecto remoto (si corresponde):**
   ```bash
   npx supabase@3.6.0 link --project-ref <tu-project-ref>
   npx supabase@3.6.0 db push
   ```
   > El archivo `supabase/seed.sql` **nunca** debe ejecutarse en remoto.
   > El repositorio incluye también `scripts/apply-schema.mjs`, un script auxiliar para aplicar únicamente la migración inicial `202612020001_gatherly_schema.sql` en una base vacía, aunque para todas las migraciones posteriores debe usarse `supabase db push`.
5. **Iniciar en desarrollo contra remoto:**
   ```bash
   npm run dev
   ```
   `npm run dev` ejecuta Angular sin `--configuration local`, por lo que usa `client/src/environments/environment.ts`.

---

## 2.4 Despliegue en producción (Render) y CI/CD

### Despliegue en Render (`render.yaml`)
El repositorio define un servicio web unificado (`gatherly-web`, plan `free`, rama `main`):
- **Build command:** `npm ci --include=dev && npm run build` (compila `server/dist` y `client/dist/client/browser`).
- **Start command:** `npm start` (ejecuta `node dist/index.js` en `server/`).
- **Health check:** `/api/health`.
- Cuando `NODE_ENV=production`, Express sirve el build estático de Angular junto con `/admin-api` y `/api` en el mismo dominio, entregando `index.html` para soportar recargas en rutas SPA.

> [!NOTE]
> **Observación detectada en el código sobre URLs de Render:**
> - `render.yaml` configura `CLIENT_ORIGIN=https://gatherly-cilg.onrender.com` (y `app.ts` lo incluye en la lista blanca de CORS).
> - `client/src/environments/environment.ts` tiene configurado `apiUrl: 'https://gatherly-web-xm0r.onrender.com'`.
> Si despliegas en una nueva URL pública, actualiza `CLIENT_ORIGIN` en Render, `environment.ts` (o sirve cliente y API desde el mismo origen) y añade la URL pública a las **Redirect URLs** de Supabase Auth para que funcione la recuperación de contraseña.

### Integración Continua (`.github/workflows/ci.yml`)
Se ejecuta automáticamente en cada `pull_request` y `push` a `main`:
1. Configura Node.js según `.nvmrc` (`22`).
2. `npm ci`
3. `npm run typecheck`
4. `npm run build`
5. `npx --yes supabase@3.6.0 start`
6. `node scripts/local-env.mjs`
7. `npm test`
8. `npx --yes supabase@3.6.0 stop --no-backup`

---

## 2.5 Tabla completa de Variables de Entorno

### Variables del servidor (`.env` en la raíz, leídas por `server/src/config/env.ts`)

| Variable | Uso / Módulo | Obligatoria | Valor por defecto / Ejemplo |
|---|---|---|---|
| `PORT` | Puerto HTTP de Express (`server/src/index.ts`). | No (default `3000`) | `3000` |
| `NODE_ENV` | Modo de ejecución (`development`, `production`, `test`). Desactiva rate limit en `test`; sirve estáticos en `production`. | No (default `development`) | `development` / `production` |
| `CLIENT_ORIGIN` | Origen permitido por CORS en `app.ts`. | No (default `http://localhost:4200`) | `http://localhost:4200` / `https://gatherly-cilg.onrender.com` |
| `TRUST_PROXY` | Cantidad de proxies delante de Express para leer IP real en `rateLimit`. | No (default `0`) | `0` (local) / `1` (Render) |
| `SUPABASE_URL` | URL del proyecto Supabase (Auth, Storage, CSP en `helmet`). | **Sí** | `https://tu-proyecto.supabase.co` / `http://127.0.0.1:54321` |
| `SUPABASE_PUBLISHABLE_KEY` | Clave pública/anon para validar sesiones (`supabase.auth.getUser`). | **Sí** | `sb_publishable_...` |
| `SUPABASE_SECRET_KEY` | Clave secreta (`service_role`) usada en `users.ts`, `community.ts`, `maintenance.ts`, `resident.ts` y limpieza de fotos para crear cuentas y firmar/subir/borrar objetos en Storage. Solo servidor. | Opcional en schema Zod, **indispensable en operación** | `sb_secret_...` |
| `SUPABASE_JWKS_URL` | URL JWKS de Supabase Auth (definida en `.env.example`, `local-env.mjs` y `env.ts`, sin uso activo en rutas al validarse con `getUser`). | No | `https://tu-proyecto.supabase.co/auth/v1/.well-known/jwks.json` |
| `DATABASE_HOST` | Host de PostgreSQL (`pg.Pool`). | **Sí** | `127.0.0.1` / `aws-2-us-east-1.pooler.supabase.com` |
| `DATABASE_PORT` | Puerto de PostgreSQL. | No (default `5432`) | `54322` (local) / `5432` (nube) |
| `DATABASE_NAME` | Nombre de la base de datos PostgreSQL. | No (default `postgres`) | `postgres` |
| `DATABASE_USER` | Usuario de conexión a PostgreSQL (`postgres` con `BYPASSRLS`). | No (default `postgres`) | `postgres` / `postgres.<project-ref>` |
| `DATABASE_PASSWORD` | Contraseña de PostgreSQL. | **Sí** | `postgres` (local) |
| `DATABASE_SSL` | Modo SSL (`require` o `disable`). `disable` solo para Docker local. | No (default `require`) | `disable` (local) / `require` (nube) |
| `DATABASE_SSL_CA_PATH` | Ruta al certificado CA de Supabase para validar TLS. | No | `./certs/prod-ca-2021.crt` o `./server/certs/prod-ca-2021.crt` |
| `GATHERLY_TEST_PASSWORD` | Contraseña usada por `server/test/helpers.ts` para autenticar cuentas `@gatherly.test`. | No (solo tests) | `Gatherly-Local-2026` |

### Configuración del cliente Angular (`client/src/environments/`)
El cliente no lee `.env`; utiliza archivos TypeScript reemplazados en tiempo de compilación (`client/angular.json`):
- **`environment.ts` (por defecto / producción):**
  - `production`: `false` (en el archivo actual)
  - `apiUrl`: `'https://gatherly-web-xm0r.onrender.com'`
  - `supabaseUrl`: `'https://glovphhyrbdneoewdotc.supabase.co'`
  - `supabasePublishableKey`: clave publicable de Supabase
- **`environment.local.ts` (configuración `local`):**
  - `production`: `false`
  - `apiUrl`: `''` (usa ruta relativa resuelta por `proxy.conf.json` hacia `http://127.0.0.1:3000`)
  - `supabaseUrl`: `'http://127.0.0.1:54321'`
  - `supabasePublishableKey`: clave publicable local de Supabase CLI

---

## 2.6 Comandos útiles

| Comando | Ubicación | Descripción |
|---|---|---|
| `npm install` | Raíz | Instala dependencias de la raíz, `client` y `server`. |
| `npm run db:start` | Raíz | Inicia contenedores locales de Supabase, aplica migraciones y `seed.sql`. |
| `npm run db:reset` | Raíz | Borra y recrea desde cero la base local (migraciones + `seed.sql`). |
| `npm run db:stop` | Raíz | Detiene los contenedores locales de Supabase. |
| `node scripts/local-env.mjs` | Raíz | Genera `.env` con las claves y puertos actuales de Supabase local (`--force` para sobrescribir). |
| `npm run dev:local` | Raíz | Levanta API (`:3000`) y Angular (`:4200` con `environment.local.ts`). |
| `npm run dev` | Raíz | Levanta API (`:3000`) y Angular (`:4200` con `environment.ts`). |
| `npm run build` | Raíz | Compila backend TypeScript (`server/dist`), bundle de producción Angular (`client/dist/client/browser`) y sitio estático VitePress (`docs/.vitepress/dist`). |
| `npm run docs:dev` | Raíz | Levanta el servidor local de VitePress con recarga en caliente en `/docs/`. |
| `npm run docs:build` | Raíz | Genera únicamente el sitio estático de documentación en `docs/.vitepress/dist`. |
| `npm run docs:preview` | Raíz | Previsualiza localmente el build estático de VitePress. |
| `npm start` | Raíz | Ejecuta `server/dist/index.js` en producción. |
| `npm test` | Raíz | Ejecuta pruebas de integración del servidor con Vitest en serie contra la base local (`fileParallelism: false`). |
| `npm run typecheck` | Raíz | Ejecuta `tsc --noEmit` en el servidor. |
| `npm --workspace client run start:local` | Raíz | Inicia solo el cliente Angular en configuración local. |
| `npm --workspace server run dev` | Raíz | Inicia solo el servidor API con recarga automática (`tsx watch`). |
| `node scripts/apply-schema.mjs` | Raíz | Script puntual para aplicar `202612020001_gatherly_schema.sql` en una BD vacía sin tablas previas. |
| **Linting** | — | `[Pendiente / No encontrado en código]` — no hay script de ESLint/Prettier configurado en `package.json`. |
