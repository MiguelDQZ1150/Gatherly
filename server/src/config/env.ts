import { resolve } from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

// Workspace scripts run from /server, while the ignored .env lives in the repository root.
dotenv.config({ path: resolve(process.cwd(), '../.env') });

const schema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  CLIENT_ORIGIN: z.string().url().default('http://localhost:4200'),
  SUPABASE_URL: z.string().url(),
  SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  SUPABASE_SECRET_KEY: z.string().optional(),
  SUPABASE_JWKS_URL: z.string().url().optional(),
  DATABASE_HOST: z.string().min(1),
  DATABASE_PORT: z.coerce.number().int().positive().default(5432),
  DATABASE_NAME: z.string().min(1).default('postgres'),
  DATABASE_USER: z.string().min(1).default('postgres'),
  DATABASE_PASSWORD: z.string().min(1),
  DATABASE_SSL_CA_PATH: z.string().optional(),
  DATABASE_SSL: z.enum(['require', 'disable']).default('require'),
  // Saltos de proxy de confianza (para la IP real en el límite de peticiones). 0 = sin proxy.
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Configuración inválida:', parsed.error.flatten().fieldErrors);
  throw new Error('Completa las variables requeridas en .env');
}
export const env = parsed.data;
