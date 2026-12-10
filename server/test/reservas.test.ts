import { beforeAll, describe, expect, it } from 'vitest';
import { as } from './helpers.js';
import { apartamentoConResidente } from './fixtures.js';

let espacioId: string;
let apartamentoId: string;
let dia = 3;

// Cada solicitud usa un día distinto para no cruzarse con las anteriores.
function franja() {
  const inicio = new Date();
  inicio.setDate(inicio.getDate() + dia++);
  inicio.setHours(10, 0, 0, 0);
  const fin = new Date(inicio.getTime() + 60 * 60 * 1000);
  return { iniciaEn: inicio.toISOString(), terminaEn: fin.toISOString() };
}

async function solicitar(): Promise<string> {
  const res = await (await as('residente')).post('/admin-api/reservations/requests', { espacioId, apartamentoId, asistentes: null, ...franja() });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body.id;
}

beforeAll(async () => {
  ({ apartamentoId } = await apartamentoConResidente());
  const admin = await as('administrador');
  const espacios = await admin.get('/admin-api/reservations/spaces');
  const existente = espacios.body.find((e: { nombre: string }) => e.nombre === 'Salón de pruebas');
  espacioId = existente?.id ?? (await admin.post('/admin-api/reservations/spaces', { nombre: 'Salón de pruebas', capacidad: 30, reglas: null })).body.id;
  // Las pruebas pueden repetirse sobre la misma base: empieza tras las solicitudes ya existentes.
  dia = 3 + Math.floor(Date.now() / 1000) % 300;
});

describe('CU-039: cancelar reserva', () => {
  it('el residente cancela su solicitud con motivo', async () => {
    const id = await solicitar();
    const residente = await as('residente');
    expect((await residente.put(`/admin-api/reservations/requests/${id}/cancel`, {})).status).toBe(400);
    const res = await residente.put(`/admin-api/reservations/requests/${id}/cancel`, { motivo: 'Cambié de planes.' });
    expect(res.status).toBe(200);
    expect(res.body.estado).toBe('cancelada');
    expect((await residente.put(`/admin-api/reservations/requests/${id}/cancel`, { motivo: 'Otra vez.' })).status).toBe(409);
  });

  it('el administrador cancela una reserva aprobada y avisa al residente', async () => {
    const id = await solicitar();
    const admin = await as('administrador');
    expect((await admin.put(`/admin-api/reservations/requests/${id}/decision`, { decision: 'aprobada' })).status).toBe(200);
    const res = await admin.put(`/admin-api/reservations/requests/${id}/cancel`, { motivo: 'Mantenimiento del salón.' });
    expect(res.status).toBe(200);
    const avisos = await (await as('residente')).get('/admin-api/profile/notifications');
    expect(JSON.stringify(avisos.body)).toContain('Mantenimiento del salón.');
  });

  it('una reserva rechazada no se puede cancelar', async () => {
    const id = await solicitar();
    const admin = await as('administrador');
    await admin.put(`/admin-api/reservations/requests/${id}/decision`, { decision: 'rechazada', motivo: 'Fecha no disponible.' });
    expect((await admin.put(`/admin-api/reservations/requests/${id}/cancel`, { motivo: 'Intento.' })).status).toBe(409);
  });

  it('portería no cancela reservas', async () => {
    const id = await solicitar();
    expect((await (await as('portero')).put(`/admin-api/reservations/requests/${id}/cancel`, { motivo: 'No debería.' })).status).toBe(403);
  });
});
