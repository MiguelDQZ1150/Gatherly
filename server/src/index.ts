import { app } from './app.js';
import { env } from './config/env.js';
import { purgeExpiredCommunityPhotos } from './services/community-photo-cleanup.js';

app.listen(env.PORT, () => console.log(`Gatherly API escuchando en http://localhost:${env.PORT}`));

// Supabase Storage exige borrar los objetos mediante su API, no directamente desde SQL.
const purge = () => purgeExpiredCommunityPhotos().catch(() => console.error('No se pudieron purgar las fotos vencidas de Comunidad.'));
const photoCleanup = setInterval(() => void purge(), 6 * 60 * 60 * 1000);
photoCleanup.unref();
void purge();
