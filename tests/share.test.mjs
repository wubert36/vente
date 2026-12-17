import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shareTo } from '../js/share.js';
import { formatForPlatform } from '../js/listing.js';

const item = { listing: { title: 'Lampe', description: 'Belle lampe', condition: 'Bon état', category: '', price: {}, comparables: [] }, price: 30 };
const photos = [new Blob(['a'], { type: 'image/jpeg' }), new Blob(['b'], { type: 'image/jpeg' })];

function env({ canShare = true, clipboardFails = false, shareError = null } = {}) {
  const calls = { copied: null, shared: null, downloaded: [], order: [] };
  return {
    calls,
    env: {
      navigator: {
        clipboard: { writeText: async (t) => { calls.order.push('copy'); if (clipboardFails) throw new Error('NotAllowedError'); calls.copied = t; } },
        ...(canShare ? { canShare: () => true, share: async (d) => { if (shareError) throw shareError; calls.shared = d; } } : {}),
      },
      download: (blob, name) => calls.downloaded.push(name),
    },
  };
}

test('partage natif : texte copié et 2 fichiers partagés', async () => {
  const { env: e, calls } = env();
  assert.deepEqual(await shareTo('anibis', item, photos, e), { copied: true, photos: 'shared' });
  assert.equal(calls.copied, formatForPlatform(item.listing, 30, 'anibis'));
  assert.equal(calls.shared.files.length, 2);
});

test('sans partage de fichiers -> téléchargement', async () => {
  const { env: e, calls } = env({ canShare: false });
  assert.deepEqual(await shareTo('ricardo', item, photos, e), { copied: true, photos: 'downloaded' });
  assert.deepEqual(calls.downloaded, ['lampe-1.jpg', 'lampe-2.jpg']);
});

test('annulation -> cancelled, autre erreur -> failed', async () => {
  const abort = Object.assign(new Error('x'), { name: 'AbortError' });
  assert.equal((await shareTo('marketplace', item, photos, env({ shareError: abort }).env)).photos, 'cancelled');
  const notAllowed = Object.assign(new Error('x'), { name: 'NotAllowedError' });
  assert.equal((await shareTo('marketplace', item, photos, env({ shareError: notAllowed }).env)).photos, 'failed');
});

test('presse-papier refusé -> copied:false', async () => {
  assert.equal((await shareTo('anibis', item, photos, env({ clipboardFails: true }).env)).copied, false);
});

test('photos en promesse : copie lancée avant d’attendre les photos', async () => {
  const { env: e, calls } = env();
  let resolve;
  const p = new Promise((r) => (resolve = r));
  const done = shareTo('anibis', item, p, e);
  assert.deepEqual(calls.order, ['copy']); // synchrone, avant la résolution des photos
  resolve(photos);
  assert.equal((await done).photos, 'shared');
});
