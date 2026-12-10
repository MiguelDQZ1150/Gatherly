import { afterAll, describe, expect, it } from 'vitest';
import { database } from '../src/config/database.js';
import { as } from './helpers.js';

describe('reglas de negocio', () => {
  afterAll(async () => {
    // Si una regla fallara, la cuenta de administrador no debe quedar inutilizada.
    await database.query("update public.usuarios set activo=true, rol='administrador' where correo='administrador@gatherly.test'");
  });

  it('no se puede desactivar al último administrador', async () => {
    const admin = await as('administrador');
    const lista = await admin.get('/admin-api/users');
    const yo = lista.body.find((u: { correo: string }) => u.correo === 'administrador@gatherly.test');
    const res = await admin.patch(`/admin-api/users/${yo.id}`, {
      nombre: yo.nombre, rol: 'administrador', activo: false,
      tipo_identificacion: yo.tipo_identificacion, numero_identificacion: yo.numero_identificacion,
      telefono: yo.telefono, version: yo.version,
    });
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/al menos un administrador/);
  });

  it('valida los datos al registrar una visita', async () => {
    const res = await (await as('portero')).post('/admin-api/visits/requests', { nombreVisitante: 'A', identificacion: '1', apartamentoId: 'x' });
    expect(res.status).toBe(400);
  });

  it('un residente no puede publicar comunicados', async () => {
    const res = await (await as('residente')).post('/admin-api/community/announcements', { titulo: 'Prueba', contenido: 'No debería publicarse' });
    expect(res.status).toBe(403);
  });

  it('el portero no puede gestionar usuarios', async () => {
    const res = await (await as('portero')).post('/admin-api/users', {});
    expect(res.status).toBe(403);
  });
});
