import { formatForPlatform } from './listing.js';

const slug = (s) => (s || 'objet').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'objet';

function browserDownload(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

// 1) copie le texte (lancé immédiatement, avant toute attente, pour garder le « tap » sur iOS)
// 2) partage ou télécharge les photos. `photos` : Blob[] ou promesse de Blob[].
// L'ouverture de la plateforme est un 2e tap (iOS bloque window.open après un partage).
export async function shareTo(platform, item, photos, env = { navigator: globalThis.navigator, download: browserDownload }) {
  const text = formatForPlatform(item.listing, item.price, platform);
  let copyP;
  try { copyP = env.navigator.clipboard.writeText(text); } catch (e) { copyP = Promise.reject(e); }
  const copied = await copyP.then(() => true, () => false);
  const blobs = await photos;
  const base = slug(item.listing.title);
  const files = blobs.map((b, i) => new File([b], `${base}-${i + 1}.jpg`, { type: 'image/jpeg' }));
  if (!files.length) return { copied, photos: 'none' };
  if (env.navigator.canShare?.({ files })) {
    try {
      await env.navigator.share({ files });
      return { copied, photos: 'shared' };
    } catch (e) {
      return { copied, photos: e?.name === 'AbortError' ? 'cancelled' : 'failed' };
    }
  }
  files.forEach((f) => env.download(f, f.name));
  return { copied, photos: 'downloaded' };
}
