import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import { env } from './env.js';

// PostgreSQL remoto de Supabase. La conexión TLS se mantiene validando el certificado.
const configuredCa = env.DATABASE_SSL_CA_PATH
  ? [resolve(process.cwd(), env.DATABASE_SSL_CA_PATH), resolve(process.cwd(), '..', env.DATABASE_SSL_CA_PATH)].find(existsSync)
  : undefined;
const ssl = configuredCa
  ? { ca: readFileSync(configuredCa, 'utf8'), rejectUnauthorized: true }
  : { rejectUnauthorized: true };

export const database = new Pool({
  host: env.DATABASE_HOST,
  port: env.DATABASE_PORT,
  database: env.DATABASE_NAME,
  user: env.DATABASE_USER,
  password: env.DATABASE_PASSWORD,
  ssl,
  max: 10,
  connectionTimeoutMillis: 8000,
  idleTimeoutMillis: 30000,
});

database.on('error', (error) => console.error('Error en pool PostgreSQL:', error.message));
