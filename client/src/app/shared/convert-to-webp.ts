export async function convertToWebp(file: File, allowJpegFallback = false): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Selecciona archivos de imagen.');
  const source = URL.createObjectURL(file);
  const image = new Image();
  const canvas = document.createElement('canvas');
  try {
    image.src = source;
    await image.decode().catch(() => {
      throw new Error('No se pudo abrir la foto. Prueba con una imagen JPG, PNG o WebP.');
    });
    const scale = Math.min(1, 1800 / Math.max(image.naturalWidth, image.naturalHeight));
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('El navegador no pudo procesar la fotografía.');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
  } finally {
    URL.revokeObjectURL(source);
  }
  let format = 'image/webp';
  let quality = .84;
  let blob = await new Promise<Blob|null>(resolve => canvas.toBlob(resolve, format, quality));
  if (allowJpegFallback && blob?.type !== format) {
    format = 'image/jpeg';
    blob = await new Promise<Blob|null>(resolve => canvas.toBlob(resolve, format, quality));
  }
  while (blob && blob.size > 1024 * 1024 && quality > .45) {
    quality -= .1;
    blob = await new Promise<Blob|null>(resolve => canvas.toBlob(resolve, format, quality));
  }
  if (!blob || blob.type !== format || blob.size > 1024 * 1024) throw new Error('Cada fotografía debe pesar menos de 1 MB.');
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('No se pudo leer la fotografía.'));
    reader.readAsDataURL(blob);
  });
}
