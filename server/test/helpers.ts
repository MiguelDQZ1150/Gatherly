import request from 'supertest';
import { app } from '../src/app.js';
import { env } from '../src/config/env.js';

export type Rol = 'administrador' | 'residente' | 'portero' | 'mantenimiento';

// Contraseña de las cuentas que crea supabase/seed.sql en la base local.
const password = process.env.GATHERLY_TEST_PASSWORD ?? 'Gatherly-Local-2026';
const tokens = new Map<Rol, string>();

export async function token(rol: Rol): Promise<string> {
  const cached = tokens.get(rol);
  if (cached) return cached;
  const response = await fetch(`${env.SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: `${rol}@gatherly.test`, password }),
  });
  const body = await response.json() as { access_token?: string };
  if (!body.access_token) throw new Error(`No se pudo iniciar sesión como ${rol}. ¿Ejecutaste supabase db reset?`);
  tokens.set(rol, body.access_token);
  return body.access_token;
}

export const api = () => request(app);

export async function as(rol: Rol) {
  const bearer = `Bearer ${await token(rol)}`;
  return {
    get: (path: string) => api().get(path).set('Authorization', bearer),
    post: (path: string, body?: object) => api().post(path).set('Authorization', bearer).send(body ?? {}),
    put: (path: string, body?: object) => api().put(path).set('Authorization', bearer).send(body ?? {}),
    patch: (path: string, body?: object) => api().patch(path).set('Authorization', bearer).send(body ?? {}),
  };
}

// Petición directa a la API REST de Supabase, como lo haría cualquiera con la clave pública.
export function rest(path: string, init: RequestInit = {}, bearer?: string) {
  return fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: env.SUPABASE_PUBLISHABLE_KEY,
      'Content-Type': 'application/json',
      ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
      ...init.headers,
    },
  });
}
