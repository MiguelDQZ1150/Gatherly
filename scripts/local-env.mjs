// Genera .env para trabajar contra el Supabase local (npx supabase start).
// Uso: node scripts/local-env.mjs [--force]
import { execFileSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';

const target = new URL('../.env', import.meta.url);
if (existsSync(target) && !process.argv.includes('--force')) {
  console.error('.env ya existe. Usa --force para reemplazarlo.');
  process.exit(1);
}

const output = execFileSync(process.platform === 'win32' ? 'npx.cmd' : 'npx',
  ['--yes', 'supabase@3.6.0', 'status', '-o', 'env'],
  { encoding: 'utf8', shell: process.platform === 'win32' });
const status = Object.fromEntries(output.split('\n')
  .map(line => line.match(/^([A-Z0-9_]+)="?(.*?)"?$/))
  .filter(Boolean)
  .map(match => [match[1], match[2]]));
if (!status.API_URL || !status.PUBLISHABLE_KEY) {
  console.error('No se pudo leer el estado de Supabase. ¿Ejecutaste npm run db:start?');
  process.exit(1);
}

writeFileSync(target, `# Supabase LOCAL (Docker), generado por scripts/local-env.mjs. No se sube a git.
PORT=3000
NODE_ENV=development
CLIENT_ORIGIN=http://localhost:4200
SUPABASE_URL=${status.API_URL}
SUPABASE_PUBLISHABLE_KEY=${status.PUBLISHABLE_KEY}
SUPABASE_SECRET_KEY=${status.SECRET_KEY}
SUPABASE_JWKS_URL=${status.API_URL}/auth/v1/.well-known/jwks.json
DATABASE_HOST=127.0.0.1
DATABASE_PORT=54322
DATABASE_NAME=postgres
DATABASE_USER=postgres
DATABASE_PASSWORD=postgres
DATABASE_SSL=disable
`);
console.log('.env creado para el Supabase local.');
