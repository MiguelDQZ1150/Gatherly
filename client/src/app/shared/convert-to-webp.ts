export async function convertToWebp(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Selecciona archivos de imagen.');
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('El navegador no pudo procesar la fotografía.');
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  let quality = .84;
  let blob = await new Promise<Blob|null>(resolve => canvas.toBlob(resolve, 'image/webp', quality));
  while (blob && blob.size > 1024 * 1024 && quality > .45) {
    quality -= .1;
    blob = await new Promise<Blob|null>(resolve => canvas.toBlob(resolve, 'image/webp', quality));
  }
  if (!blob || blob.type !== 'image/webp' || blob.size > 1024 * 1024) throw new Error('Cada fotografía debe pesar menos de 1 MB.');
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('No se pudo leer la fotografía.'));
    reader.readAsDataURL(blob);
  });
}
