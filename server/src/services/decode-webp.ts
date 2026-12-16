import { Problem } from '../http.js';

export function decodeWebp(dataUrl: string): Buffer {
  const match = dataUrl.match(/^data:image\/webp;base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!match) throw new Problem(400, 'Las evidencias deben ser imágenes WebP.');
  const data = Buffer.from(match[1], 'base64');
  if (!data.length || data.length > 1024 * 1024 || data.toString('ascii', 0, 4) !== 'RIFF' || data.toString('ascii', 8, 12) !== 'WEBP')
    throw new Problem(400, 'Cada fotografía debe ser WebP válida y pesar máximo 1 MB.');
  return data;
}
