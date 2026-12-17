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

// 1) copie le texte, 2) partage ou télécharge les photos.
// L'ouverture de la plateforme est un 2e tap (iOS bloque window.open après un partage).
export async function shareTo(platform, item, photoBlobs, env = {
  navigator: globalThis.navigator, download: browserDownload,
}) {
  const text = formatForPlatform(item.listing, item.price, platform);
  try { await env.navigator.clipboard.writeText(text); } catch { /* presse-papier refusé : le texte reste affiché */ }
  const base = slug(item.listing.title);
  const files = photoBlobs.map((b, i) => new File([b], `${base}-${i + 1}.jpg`, { type: 'image/jpeg' }));
  let mode;
  if (env.navigator.canShare?.({ files })) {
    mode = 'shared';
    try { await env.navigator.share({ files }); } catch { /* annulé */ }
  } else {
    mode = 'downloaded';
    files.forEach((f) => env.download(f, f.name));
  }
  return mode;
}
