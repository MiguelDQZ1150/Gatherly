import cors from 'cors';
import express from 'express';
import { env } from './config/env.js';
import { supabase } from './config/supabase.js';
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
import { purgeExpiredCommunityPhotos } from './services/community-photo-cleanup.js';

const app = express();
app.disable('x-powered-by');
app.use(cors({ origin: env.CLIENT_ORIGIN }));
app.use(express.json({ limit: '7mb' }));
app.use('/admin-api/users', users);
app.use('/admin-api/community', community);
app.use('/admin-api/reservations', reservations);
app.use('/admin-api/visits', visits);
app.use('/admin-api/correspondence', correspondence);
app.use('/admin-api/profile', profile);
app.use('/admin-api/housing', housing);
app.use('/admin-api/resident', resident);
app.use('/admin-api/maintenance', maintenance);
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

// Supabase Storage exige borrar los objetos mediante su API, no directamente desde SQL.
const photoCleanup = setInterval(() => {
  void purgeExpiredCommunityPhotos().catch(() => console.error('No se pudieron purgar las fotos vencidas de Comunidad.'));
}, 6 * 60 * 60 * 1000);
photoCleanup.unref();
void purgeExpiredCommunityPhotos().catch(() => console.error('No se pudieron purgar las fotos vencidas de Comunidad.'));
