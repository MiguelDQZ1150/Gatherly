import { supabaseAdmin } from '../config/supabase.js';
import { Problem } from '../http.js';

export async function privateStorage(bucket: 'img_mantenimiento' | 'img_correspondencia') {
  if (!supabaseAdmin) throw new Problem(503, 'El almacenamiento de fotos no está disponible.');
  const storage = supabaseAdmin.storage;
  let { data } = await storage.getBucket(bucket);
  if (!data) {
    await storage.createBucket(bucket, {
      public: false, fileSizeLimit: 1048576, allowedMimeTypes: ['image/webp'],
    });
    // Otra solicitud puede haber creado el bucket al mismo tiempo.
    data = (await storage.getBucket(bucket)).data;
  }
  if (!data || data.public !== false) throw new Problem(503, 'No se pudo acceder al almacenamiento privado de fotos.');
  return storage.from(bucket);
}
