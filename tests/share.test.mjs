import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shareTo } from '../js/share.js';
import { formatForPlatform, PLATFORMS } from '../js/listing.js';

const item = { listing: { title: 'Lampe', description: 'Belle lampe', condition: 'Bon état', category: '', price: {}, comparables: [] }, price: 30 };
const photos = [new Blob(['a'], { type: 'image/jpeg' }), new Blob(['b'], { type: 'image/jpeg' })];

function env({ canShare }) {
  const calls = { copied: null, shared: null, opened: null, downloaded: [] };
  return {
    calls,
    env: {
      navigator: {
        clipboard: { writeText: async (t) => { calls.copied = t; } },
        ...(canShare ? { canShare: () => true, share: async (d) => { calls.shared = d; } } : {}),
      },
      open: (u) => { calls.opened = u; },
      download: (blob, name) => calls.downloaded.push(name),
    },
  };
}

test('partage natif quand possible', async () => {
  const { env: e, calls } = env({ canShare: true });
  assert.equal(await shareTo('anibis', item, photos, e), 'shared');
  assert.equal(calls.copied, formatForPlatform(item.listing, 30, 'anibis'));
  assert.equal(calls.shared.files.length, 2);
  assert.equal(calls.opened, null);
});

test('sans partage de fichiers -> téléchargement', async () => {
  const { env: e, calls } = env({ canShare: false });
  assert.equal(await shareTo('ricardo', item, photos, e), 'downloaded');
  assert.deepEqual(calls.downloaded, ['lampe-1.jpg', 'lampe-2.jpg']);
  assert.equal(calls.opened, null);
});

test('partage annulé par l’utilisateur -> pas d’erreur', async () => {
  const { env: e, calls } = env({ canShare: true });
  e.navigator.share = async () => { throw Object.assign(new Error('x'), { name: 'AbortError' }); };
  assert.equal(await shareTo('marketplace', item, photos, e), 'shared');
  assert.equal(calls.copied.includes('Belle lampe'), true);
});
