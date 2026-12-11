import { describe, expect, it } from 'vitest';
import { api, as, type Rol } from './helpers.js';

const roles: Rol[] = ['administrador', 'residente', 'portero', 'mantenimiento'];

// Código HTTP esperado por rol: [administrador, residente, portero, mantenimiento].
const matriz: Record<string, [number, number, number, number]> = {
  '/admin-api/push/config': [200, 200, 200, 200],
  '/admin-api/profile/notifications/unread-count': [200, 200, 200, 200],
  '/admin-api/users': [200, 403, 403, 403],
  '/admin-api/housing/residents': [200, 403, 403, 403],
  '/admin-api/community/towers': [200, 403, 403, 403],
  '/admin-api/community/announcements': [200, 200, 200, 200],
  '/admin-api/community/posts': [200, 200, 200, 200],
  '/admin-api/reservations/spaces': [200, 200, 403, 403],
  '/admin-api/reservations/apartments': [403, 200, 403, 403],
  '/admin-api/reservations/requests': [200, 200, 403, 403],
  '/admin-api/visits/destinations': [403, 403, 200, 403],
  '/admin-api/visits/requests': [403, 403, 200, 403],
  '/admin-api/visits/history': [200, 403, 200, 403],
  '/admin-api/correspondence/destinations': [403, 403, 200, 403],
  '/admin-api/correspondence/items': [403, 403, 200, 403],
  '/admin-api/profile': [200, 200, 200, 200],
  '/admin-api/profile/notifications': [200, 200, 200, 200],
  '/admin-api/resident/apartments': [403, 200, 403, 403],
  '/admin-api/resident/visits/pending': [403, 200, 403, 403],
  '/admin-api/resident/visits/history': [403, 200, 403, 403],
  '/admin-api/resident/correspondence/history': [403, 200, 403, 403],
  '/admin-api/correspondence/history': [200, 403, 200, 403],
  '/admin-api/resident/correspondence': [403, 200, 403, 403],
  '/admin-api/maintenance/tasks': [200, 403, 403, 200],
  '/admin-api/maintenance/lookups': [200, 403, 403, 200],
};

describe('permisos por rol', () => {
  for (const [ruta, esperados] of Object.entries(matriz)) {
    it(`${ruta} exige sesión`, async () => {
      const res = await api().get(ruta);
      expect(res.status).toBe(401);
    });

    roles.forEach((rol, i) => {
      it(`${ruta} como ${rol} → ${esperados[i]}`, async () => {
        const res = await (await as(rol)).get(ruta);
        expect(res.status).toBe(esperados[i]);
      });
    });
  }

  it('explica por qué se rechaza a un rol', async () => {
    const res = await (await as('residente')).get('/admin-api/maintenance/tasks');
    expect(res.body.message).toBe('Este módulo es exclusivo de administración y mantenimiento.');
  });

  it('rechaza un token inválido', async () => {
    const res = await api().get('/admin-api/profile').set('Authorization', 'Bearer no-es-un-token');
    expect(res.status).toBe(401);
  });
});
