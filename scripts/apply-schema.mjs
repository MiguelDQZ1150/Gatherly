import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import pg from 'pg';

const { Pool } = pg;
const sql = await readFile('supabase/migrations/202612020001_gatherly_schema.sql', 'utf8');
const expectedTables = [...sql.matchAll(/^CREATE TABLE\s+(\w+)/gm)].map((match) => match[1]);
const ssl = process.env.DATABASE_SSL_CA_PATH
  ? { ca: await readFile(process.env.DATABASE_SSL_CA_PATH, 'utf8'), rejectUnauthorized: true }
  : { rejectUnauthorized: true };
const pool = new Pool({
  host: process.env.DATABASE_HOST,
  port: Number(process.env.DATABASE_PORT ?? 5432),
  database: process.env.DATABASE_NAME ?? 'postgres',
  user: process.env.DATABASE_USER ?? 'postgres',
  password: process.env.DATABASE_PASSWORD,
  ssl,
  connectionTimeoutMillis: 10000,
});

const client = await pool.connect();
try {
  const existing = await client.query(
    'SELECT table_name FROM information_schema.tables WHERE table_schema = $1 AND table_name = ANY($2::text[])',
    ['public', expectedTables],
  );
  if (existing.rowCount) {
    throw new Error(`Ya existen tablas del esquema en public: ${existing.rows.map((row) => row.table_name).join(', ')}. No se aplicó la migración.`);
  }

  await client.query('BEGIN');
  await client.query(sql);
  await client.query('COMMIT');

  const created = await client.query(
    'SELECT count(*)::int AS total FROM information_schema.tables WHERE table_schema = $1 AND table_name = ANY($2::text[])',
    ['public', expectedTables],
  );
  console.log(`Esquema aplicado en Supabase remoto: ${created.rows[0].total}/${expectedTables.length} tablas.`);
} catch (error) {
  await client.query('ROLLBACK').catch(() => {});
  console.error('No se pudo aplicar la migración:', error.message);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
