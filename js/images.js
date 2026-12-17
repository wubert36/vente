export function fitSize(w, h, max = 1600) {
  const s = Math.min(1, max / Math.max(w, h));
  return { w: Math.round(w * s), h: Math.round(h * s) };
}

// Navigateur uniquement : redimensionne et convertit en JPEG 0.8.
export async function compressImage(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); // respecte la rotation EXIF
  const { w, h } = fitSize(bmp.width, bmp.height);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d').drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  return new Promise((res, rej) =>
    canvas.toBlob((b) => (b ? res(b) : rej(new Error('Image illisible'))), 'image/jpeg', 0.8));
}
