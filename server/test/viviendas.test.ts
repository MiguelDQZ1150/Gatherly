import { describe, expect, it } from 'vitest';
import { as } from './helpers.js';
import { ocupacionAntigua } from './fixtures.js';

describe('CU-013 y CU-046: finalizar ocupación e historial', () => {
  it('finaliza la ocupación, la deja en el historial y permite un nuevo vínculo', async () => {
    const { apartamentoId, residenteId } = await ocupacionAntigua();
    const admin = await as('administrador');

    expect((await admin.post(`/admin-api/housing/apartments/${apartamentoId}/end-occupancy`, {})).status).toBe(400);
    const fin = await admin.post(`/admin-api/housing/apartments/${apartamentoId}/end-occupancy`, { motivo: 'Terminó el contrato de arriendo.' });
    expect(fin.status).toBe(200);
    expect(fin.body.eliminada).toBe(false);

    const historial = await admin.get(`/admin-api/housing/apartments/${apartamentoId}/history`);
    const anterior = historial.body.find((h: { registro: string; vigente: boolean }) => h.registro === 'ocupacion' && !h.vigente);
    expect(anterior.motivo_fin).toBe('Terminó el contrato de arriendo.');
    expect(anterior.finalizada_por).toBe('Administrador Gatherly');

    expect((await admin.post(`/admin-api/housing/apartments/${apartamentoId}/end-occupancy`, { motivo: 'Otra vez.' })).status).toBe(404);
    const nuevo = await admin.post(`/admin-api/housing/apartments/${apartamentoId}/resident`, { residenteId, relacion: 'inquilino' });
    expect(nuevo.status).toBe(201);
  });

  it('una ocupación registrada hoy se corrige eliminándola', async () => {
    const { apartamentoId } = await ocupacionAntigua();
    const admin = await as('administrador');
    await admin.post(`/admin-api/housing/apartments/${apartamentoId}/end-occupancy`, { motivo: 'Fin del contrato.' });
    const { residenteId } = await ocupacionAntigua();
    await admin.post(`/admin-api/housing/apartments/${apartamentoId}/end-occupancy`, { motivo: 'Fin del contrato.' });
    await admin.post(`/admin-api/housing/apartments/${apartamentoId}/resident`, { residenteId, relacion: 'inquilino' });
    const correccion = await admin.post(`/admin-api/housing/apartments/${apartamentoId}/end-occupancy`, { motivo: 'Se vinculó por error.' });
    expect(correccion.status).toBe(200);
    expect(correccion.body.eliminada).toBe(true);
  });

  it('solo el administrador finaliza ocupaciones', async () => {
    const { apartamentoId } = await ocupacionAntigua();
    expect((await (await as('portero')).post(`/admin-api/housing/apartments/${apartamentoId}/end-occupancy`, { motivo: 'No debería.' })).status).toBe(403);
  });
});
