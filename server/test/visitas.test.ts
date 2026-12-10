import { beforeAll, describe, expect, it } from 'vitest';
import { as } from './helpers.js';
import { apartamentoConResidente } from './fixtures.js';

let apartamentoId: string;
let residenteId: string;

async function nuevaVisita(nombre: string): Promise<string> {
  const res = await (await as('portero')).post('/admin-api/visits/requests', { nombreVisitante: nombre, identificacion: '1234567', apartamentoId });
  expect(res.status).toBe(201);
  return res.body.id;
}

beforeAll(async () => {
  ({ apartamentoId, residenteId } = await apartamentoConResidente());
});

describe('CU-016 y CU-017: autorización por llamada, ingreso y salida', () => {
  it('no deja ingresar sin autorización', async () => {
    const id = await nuevaVisita('Visita sin respuesta');
    const res = await (await as('portero')).post(`/admin-api/visits/requests/${id}/entry`);
    expect(res.status).toBe(409);
  });

  it('completa el ciclo: llamada, ingreso, salida e historial', async () => {
    const portero = await as('portero');
    const id = await nuevaVisita('Visita por llamada');

    const residentes = await portero.get(`/admin-api/visits/requests/${id}/residents`);
    expect(residentes.body.map((r: { id: string }) => r.id)).toContain(residenteId);

    const sinMotivo = await portero.put(`/admin-api/visits/requests/${id}/phone-decision`, { residenteId, decision: 'denegada' });
    expect(sinMotivo.status).toBe(400);

    const decision = await portero.put(`/admin-api/visits/requests/${id}/phone-decision`, { residenteId, decision: 'autorizada' });
    expect(decision.status).toBe(200);
    const repetida = await portero.put(`/admin-api/visits/requests/${id}/phone-decision`, { residenteId, decision: 'autorizada' });
    expect(repetida.status).toBe(409);

    expect((await portero.post(`/admin-api/visits/requests/${id}/exit`)).status).toBe(409);
    const ingreso = await portero.post(`/admin-api/visits/requests/${id}/entry`);
    expect(ingreso.status).toBe(200);
    expect(ingreso.body.estado).toBe('en_curso');
    expect((await portero.post(`/admin-api/visits/requests/${id}/entry`)).status).toBe(409);

    const salida = await portero.post(`/admin-api/visits/requests/${id}/exit`);
    expect(salida.status).toBe(200);
    expect(salida.body.estado).toBe('finalizada');

    const historial = await (await as('administrador')).get('/admin-api/visits/history');
    const fila = historial.body.find((v: { id: string }) => v.id === id);
    expect(fila.ingreso_registrado_por).toBe('Portero Gatherly');
    expect(fila.salida_en).toBeTruthy();
  });

  it('una visita denegada desde la app no puede ingresar', async () => {
    const id = await nuevaVisita('Visita denegada');
    const residente = await as('residente');
    const decision = await residente.put(`/admin-api/resident/visits/${id}/decision`, { decision: 'denegada', motivo: 'No la espero' });
    expect(decision.status).toBe(200);
    expect((await (await as('portero')).post(`/admin-api/visits/requests/${id}/entry`)).status).toBe(409);
  });

  it('rechaza a un residente que no vive en el apartamento', async () => {
    const id = await nuevaVisita('Visita con residente ajeno');
    const res = await (await as('portero')).put(`/admin-api/visits/requests/${id}/phone-decision`, { residenteId: '999999', decision: 'autorizada' });
    expect(res.status).toBe(400);
  });

  it('solo portería registra ingresos', async () => {
    const id = await nuevaVisita('Visita para permisos');
    expect((await (await as('administrador')).post(`/admin-api/visits/requests/${id}/entry`)).status).toBe(403);
  });
});
