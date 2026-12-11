import { existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

if (!existsSync(resolve(process.cwd(), '../.env'))) {
  process.env.NODE_ENV ??= 'test';
  process.env.SUPABASE_URL ??= 'http://127.0.0.1:54321';
  process.env.SUPABASE_PUBLISHABLE_KEY ??= 'sb_publishable_test';
  process.env.DATABASE_HOST ??= '127.0.0.1';
  process.env.DATABASE_PASSWORD ??= 'postgres';
  process.env.DATABASE_SSL ??= 'disable';
}

const { app } = await import('../src/app.js');

const docsDist = resolve(process.cwd(), '../docs/.vitepress/dist');
const docsBuilt = existsSync(docsDist);

describe.runIf(docsBuilt)('documentación VitePress en /docs', () => {
  const routes = [
    '/docs/',
    '/docs/README',
    '/docs/manual-tecnico/01-arquitectura-del-sistema',
    '/docs/manual-tecnico/02-instalacion-y-configuracion',
    '/docs/manual-tecnico/03-administracion',
    '/docs/manual-tecnico/04-recuperacion-ante-fallos',
    '/docs/manual-usuario/01-introduccion',
    '/docs/manual-usuario/02-acceso-al-sistema',
    '/docs/manual-usuario/03-descripcion-de-modulos',
    '/docs/manual-usuario/04-procedimientos-de-uso',
    '/docs/manual-usuario/05-preguntas-frecuentes',
  ];

  it('redirige /docs a /docs/ preservando la barra final y parámetros', async () => {
    const res = await request(app).get('/docs?q=test');
    expect(res.status).toBe(301);
    expect(res.headers.location).toBe('/docs/?q=test');
  });

  for (const route of routes) {
    it(`sirve ${route} como HTML con CSP compatible`, async () => {
      const res = await request(app).get(route);
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/text\/html/);
      expect(res.headers['content-security-policy']).toContain("'unsafe-inline'");
      expect(res.text).toContain('Gatherly');
    });
  }

  it('también resuelve URLs con extensión .html', async () => {
    const res = await request(app).get('/docs/manual-usuario/01-introduccion.html');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
  });

  it('sirve assets, índice de búsqueda, logo y diagramas Mermaid sin enlaces rotos', async () => {
    const home = await request(app).get('/docs/');
    expect(home.status).toBe(200);

    const assetsDir = resolve(docsDist, 'assets');
    const chunksDir = resolve(assetsDir, 'chunks');
    const searchIndex = readdirSync(chunksDir).find(name => /^@localSearchIndexroot\..+\.js$/.test(name));
    expect(searchIndex).toBeDefined();
    expect((await request(app).get(`/docs/assets/chunks/${searchIndex}`)).status).toBe(200);

    const arch = await request(app).get('/docs/manual-tecnico/01-arquitectura-del-sistema');
    expect(arch.status).toBe(200);
    expect((arch.text.match(/class="mermaid"/g) ?? []).length).toBe(4);

    const install = await request(app).get('/docs/manual-tecnico/02-instalacion-y-configuracion');
    expect(install.status).toBe(200);
    expect(install.text).toContain('custom-block');

    const referencedAssets = new Set(
      [...home.text.matchAll(/(?:href|src)="(\/docs\/[^"#?]+)"/g)].map(match => match[1]),
    );
    expect(referencedAssets.size).toBeGreaterThan(10);

    for (const url of referencedAssets) {
      const assetRes = await request(app).get(url);
      expect(assetRes.status, `Recurso referenciado falló: ${url}`).toBe(200);
    }
  });

  it('responde 404 con la página 404 de VitePress para rutas inexistentes en /docs', async () => {
    const res = await request(app).get('/docs/ruta-que-no-existe');
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(/text\/html/);
    expect(res.text).toContain('Gatherly Docs');
  });

  it('mantiene intacta la CSP estricta fuera de /docs', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.headers['content-security-policy']).not.toContain("script-src 'self' 'unsafe-inline'");
  });
});
