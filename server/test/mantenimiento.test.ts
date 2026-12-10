import { beforeAll, describe, expect, it } from 'vitest';
import { as } from './helpers.js';
import { idDe, novedadReportada, segundoTecnico } from './fixtures.js';

let tecnicoUno: string;
let tecnicoDos: string;

beforeAll(async () => {
  tecnicoUno = await idDe('mantenimiento@gatherly.test');
  tecnicoDos = await segundoTecnico();
});

async function asignada(descripcion: string, tecnicoId: string): Promise<string> {
  const id = await novedadReportada(descripcion);
  const res = await (await as('administrador')).post(`/admin-api/maintenance/tasks/${id}/assign`, { tecnicoId, programadaEn: null });
  expect(res.status).toBe(201);
  return id;
}

describe('CU-026: cerrar novedad sin mantenimiento', () => {
  it('cierra un reporte sin asignar y no permite repetirlo', async () => {
    const id = await novedadReportada('Bombillo que ya funciona');
    const admin = await as('administrador');
    expect((await admin.post(`/admin-api/maintenance/tasks/${id}/close`, { observaciones: 'x' })).status).toBe(400);
    const res = await admin.post(`/admin-api/maintenance/tasks/${id}/close`, { observaciones: 'Se revisó y no requiere técnico.' });
    expect(res.status).toBe(200);
    expect((await admin.post(`/admin-api/maintenance/tasks/${id}/close`, { observaciones: 'Otra vez el cierre.' })).status).toBe(409);
  });

  it('no cierra un reporte ya asignado', async () => {
    const id = await asignada('Puerta descolgada', tecnicoUno);
    const res = await (await as('administrador')).post(`/admin-api/maintenance/tasks/${id}/close`, { observaciones: 'Intento de cierre.' });
    expect(res.status).toBe(409);
  });

  it('solo administración cierra reportes', async () => {
    const id = await novedadReportada('Reporte para permisos');
    const res = await (await as('mantenimiento')).post(`/admin-api/maintenance/tasks/${id}/close`, { observaciones: 'No debería poder.' });
    expect(res.status).toBe(403);
  });
});

describe('CU-048: reasignar o reprogramar', () => {
  it('reasigna un trabajo sin avances a otro técnico', async () => {
    const id = await asignada('Gotera en pasillo', tecnicoUno);
    const res = await (await as('administrador')).put(`/admin-api/maintenance/tasks/${id}/assignment`, { tecnicoId: tecnicoDos, programadaEn: null, motivo: 'Cambio de turno del técnico.' });
    expect(res.status).toBe(200);
    const misTrabajos = await (await as('mantenimiento')).get('/admin-api/maintenance/tasks');
    expect(misTrabajos.body.some((t: { novedad_id: string }) => t.novedad_id === id)).toBe(false);
  });

  it('con avances solo permite reprogramar', async () => {
    const id = await asignada('Reja oxidada', tecnicoUno);
    const tecnico = await as('mantenimiento');
    const tarea = (await tecnico.get('/admin-api/maintenance/tasks')).body.find((t: { novedad_id: string }) => t.novedad_id === id);
    const avance = await tecnico.post(`/admin-api/maintenance/assignments/${tarea.asignacion_id}/log`, { tipo: 'diagnostico', descripcion: 'Requiere lijado y pintura.', materiales: null, fotos: [] });
    expect(avance.status).toBeLessThan(300);

    const admin = await as('administrador');
    const cambio = await admin.put(`/admin-api/maintenance/tasks/${id}/assignment`, { tecnicoId: tecnicoDos, programadaEn: null, motivo: 'Intento de reasignar.' });
    expect(cambio.status).toBe(409);
    const fecha = new Date(Date.now() + 2 * 86_400_000).toISOString();
    const reprogramar = await admin.put(`/admin-api/maintenance/tasks/${id}/assignment`, { tecnicoId: tecnicoUno, programadaEn: fecha, motivo: 'Lluvia prevista mañana.' });
    expect(reprogramar.status).toBe(200);
  });

  it('no reasigna un reporte sin asignación', async () => {
    const id = await novedadReportada('Reporte sin asignar');
    const res = await (await as('administrador')).put(`/admin-api/maintenance/tasks/${id}/assignment`, { tecnicoId: tecnicoDos, programadaEn: null, motivo: 'No hay asignación.' });
    expect(res.status).toBe(404);
  });
});
