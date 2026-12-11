import { existsSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { env } from './config/env.js';
import { database } from './config/database.js';
import { users } from './routes/users.js';
import { community } from './routes/community.js';
import { reservations } from './routes/reservations.js';
import { visits } from './routes/visits.js';
import { correspondence } from './routes/correspondence.js';
import { profile } from './routes/profile.js';
import { housing } from './routes/housing.js';
import { resident } from './routes/resident.js';
import { maintenance } from './routes/maintenance.js';

export const app = express();
app.disable('x-powered-by');
app.set('trust proxy', env.TRUST_PROXY);
const supabaseOrigin = new URL(env.SUPABASE_URL).origin;
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      connectSrc: ["'self'", supabaseOrigin],
      imgSrc: ["'self'", 'data:', 'blob:', supabaseOrigin],
    },
  },
}));
app.use(cors({ origin: [env.CLIENT_ORIGIN, 'https://gatherly-cilg.onrender.com'] }));

// Límite por IP para toda la API. Las pruebas automáticas lo desactivan.
if (env.NODE_ENV !== 'test') {
  app.use('/admin-api', rateLimit({
    windowMs: 60_000,
    limit: 300,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { message: 'Demasiadas solicitudes. Espera un momento e inténtalo de nuevo.' },
  }));
}

// Solo las rutas que reciben fotos, firmas o importaciones aceptan cuerpos grandes.
const largeBody = express.json({ limit: '7mb' });
const smallBody = express.json({ limit: '100kb' });

app.use('/admin-api/users', largeBody, users);
app.use('/admin-api/community', largeBody, community);
app.use('/admin-api/correspondence', largeBody, correspondence);
app.use('/admin-api/maintenance', largeBody, maintenance);
app.use('/admin-api/reservations', smallBody, reservations);
app.use('/admin-api/visits', smallBody, visits);
app.use('/admin-api/profile', smallBody, profile);
app.use('/admin-api/housing', smallBody, housing);
app.use('/admin-api/resident', smallBody, resident);

app.get('/api/health', (_req, res) => res.json({ status: 'ok', app: 'gatherly' }));
app.get('/api/health/database', async (_req, res) => {
  try {
    await database.query('SELECT 1');
    const provider = ['127.0.0.1', 'localhost'].includes(env.DATABASE_HOST) ? 'supabase-postgresql-local' : 'supabase-postgresql-remote';
    return res.json({ status: 'connected', provider });
  } catch (error) {
    const code = error instanceof Error && 'code' in error ? error.code : undefined;
    console.error('Comprobación de PostgreSQL fallida:', typeof code === 'string' ? code : 'sin código');
    return res.status(503).json({ status: 'unavailable' });
  }
});

// Errores que no maneja ningún módulo (JSON mal formado, cuerpo demasiado grande, rutas inexistentes).
app.use(['/admin-api', '/api'], (_req, res) => { res.status(404).json({ message: 'Ruta no encontrada.' }); });

const docsDir = resolve(__dirname, '../../docs/.vitepress/dist');
const docsCsp = helmet({
  contentSecurityPolicy: {
    directives: {
      connectSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'blob:'],
      fontSrc: ["'self'", 'data:'],
    },
  },
});
const docsStatic = express.static(docsDir, { extensions: ['html'] });
app.use('/docs', (req, res, next) => {
  if (!existsSync(docsDir)) return next();
  if (req.path === '/' && !req.originalUrl.split('?')[0].endsWith('/')) {
    const queryIndex = req.originalUrl.indexOf('?');
    const query = queryIndex >= 0 ? req.originalUrl.slice(queryIndex) : '';
    return res.redirect(301, `/docs/${query}`);
  }
  return docsCsp(req, res, (cspErr) => {
    if (cspErr) return next(cspErr);
    return docsStatic(req, res, (staticErr) => {
      if (staticErr) return next(staticErr);
      const notFoundPage = resolve(docsDir, '404.html');
      if (existsSync(notFoundPage)) return res.status(404).sendFile('404.html', { root: docsDir });
      return res.status(404).json({ message: 'Ruta no encontrada.' });
    });
  });
});

if (env.NODE_ENV === 'production') {
  const browser = resolve(__dirname, '../../client/dist/client/browser');
  app.use(express.static(browser));
  app.get('/{*path}', (req, res, next) => {
    if (extname(req.path) || !req.accepts('html')) return next();
    res.sendFile('index.html', { root: browser });
  });
}

app.use(((error, _req, res, _next) => {
  const status = typeof error?.status === 'number' && error.status >= 400 && error.status < 600 ? error.status : 500;
  if (status >= 500) console.error('Error no controlado:', error);
  const message = status === 413 ? 'El archivo o los datos enviados son demasiado grandes.'
    : status === 400 ? 'La solicitud no tiene un formato válido.'
    : status < 500 ? 'No se pudo procesar la solicitud.' : 'Error interno del servidor.';
  res.status(status).json({ message });
}) as express.ErrorRequestHandler);
