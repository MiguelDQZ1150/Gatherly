import { describe, expect, it } from 'vitest';
import { api, rest, token } from './helpers.js';

describe('API REST de Supabase (RLS)', () => {
  it('sin sesión no se puede leer usuarios', async () => {
    const res = await rest('usuarios?select=correo,rol');
    expect(res.status).toBe(401);
  });

  it('sin sesión no se puede cambiar un rol', async () => {
    const res = await rest('usuarios?id=eq.-1', { method: 'PATCH', body: JSON.stringify({ rol: 'administrador' }) });
    expect(res.status).toBe(401);
  });

  it('un residente no ve la tabla usuarios', async () => {
    const res = await rest('usuarios?select=id', {}, await token('residente'));
    expect(await res.json()).toEqual([]);
  });

  it('un residente no puede cambiar roles', async () => {
    const res = await rest('usuarios?id=eq.-1', { method: 'PATCH', body: JSON.stringify({ rol: 'administrador' }) }, await token('residente'));
    expect(res.status).toBe(403);
  });

  it('el administrador sí lee torres (pantalla Viviendas)', async () => {
    const res = await rest('torres?select=id', {}, await token('administrador'));
    expect(res.status).toBe(200);
  });

  it('un residente no puede crear torres', async () => {
    const res = await rest('torres', { method: 'POST', body: JSON.stringify({ codigo: 'NO-PERMITIDA' }) }, await token('residente'));
    expect(res.status).toBe(403);
  });
});

describe('servidor Express', () => {
  it('responde con encabezados de seguridad', async () => {
    const res = await api().get('/api/health');
    expect(res.status).toBe(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('rechaza cuerpos demasiado grandes con JSON', async () => {
    const res = await api().post('/admin-api/visits/requests').send({ relleno: 'a'.repeat(200_000) });
    expect(res.status).toBe(413);
    expect(res.body.message).toMatch(/demasiado grandes/);
  });

  it('responde 404 en JSON para rutas inexistentes', async () => {
    const res = await api().get('/admin-api/no-existe');
    expect(res.status).toBe(404);
    expect(res.body.message).toBeDefined();
  });

  it('la base de datos está conectada', async () => {
    const res = await api().get('/api/health/database');
    expect(res.body.status).toBe('connected');
  });
});
