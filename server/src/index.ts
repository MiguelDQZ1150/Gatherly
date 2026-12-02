import cors from 'cors';
import express from 'express';
import { env } from './config/env.js';
import { supabase } from './config/supabase.js';
import { database } from './config/database.js';

const app = express();
app.disable('x-powered-by');
app.use(cors({ origin: env.CLIENT_ORIGIN }));
app.use(express.json({ limit: '1mb' }));
app.get('/api/health', (_req, res) => res.json({ status: 'ok', app: 'gatherly' }));
app.get('/api/health/database', async (_req, res) => {
  try {
    await database.query('SELECT 1');
    return res.json({ status: 'connected', provider: 'supabase-postgresql-remote' });
  } catch {
    return res.status(503).json({ status: 'unavailable' });
  }
});
app.listen(env.PORT, () => console.log(`Gatherly API escuchando en http://localhost:${env.PORT}`));
