import { database } from '../config/database.js';
import { supabaseAdmin } from '../config/supabase.js';

const bucket = 'gatherly-community';

export async function purgeExpiredCommunityPhotos(): Promise<void> {
  if (!supabaseAdmin) return;
  const { rows } = await database.query(
    `select id::text, ruta from public.fotos_publicacion_comunidad
     where expira_en <= now() order by expira_en limit 500`,
  );
  if (!rows.length) return;

  const paths = rows.map(row => row.ruta as string);
  const { error } = await supabaseAdmin.storage.from(bucket).remove(paths);
  if (error) throw error;

  await database.query(
    'delete from public.fotos_publicacion_comunidad where id = any($1::bigint[])',
    [rows.map(row => row.id as string)],
  );
}
