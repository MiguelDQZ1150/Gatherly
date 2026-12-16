import { randomUUID } from 'node:crypto';
import { supabaseAdmin } from '../config/supabase.js';
import { Problem } from '../http.js';
import { decodeWebp } from './decode-webp.js';

const bucket = 'img_correspondencia';

async function privateStorage() {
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
  if (!data || data.public !== false) throw new Problem(503, 'No se pudo acceder al almacenamiento privado de paquetes.');
  return storage.from(bucket);
}

export async function savePackagePhotos(photos: string[]) {
  if (!photos.length) return null;
  const images = photos.map(decodeWebp);
  const storage = await privateStorage();
  const folder = randomUUID();
  const paths: string[] = [];
  async function discard() {
    if (!paths.length) return;
    try {
      const { error } = await storage.remove(paths);
      if (error) throw error;
    } catch { console.error('No se pudieron retirar las fotos de un registro fallido.', folder); }
  }
  try {
    for (const image of images) {
      const path = folder + '/' + (paths.length + 1) + '.webp';
      const { error } = await storage.upload(path, image, { contentType: 'image/webp', upsert: false });
      if (error) throw error;
      paths.push(path);
    }
    return { folder, discard };
  } catch {
    await discard();
    throw new Problem(503, 'No se pudieron guardar las fotos. Intenta registrar el paquete de nuevo.');
  }
}

export async function packagePhotoUrls(folder: string) {
  if (!/^[a-f0-9-]{36}$/.test(folder)) throw new Problem(404, 'No hay fotos disponibles.');
  const storage = await privateStorage();
  const { data: files, error } = await storage.list(folder, { limit: 3, sortBy: { column: 'name', order: 'asc' } });
  if (error || !files?.length) throw new Problem(503, 'No se pudieron consultar las fotos.');
  const paths = files.map(file => folder + '/' + file.name);
  const result = await storage.createSignedUrls(paths, 600);
  if (result.error || !result.data?.length || result.data.some(photo => !photo.signedUrl))
    throw new Problem(503, 'No se pudieron abrir las fotos.');
  return result.data.map(photo => photo.signedUrl);
}
