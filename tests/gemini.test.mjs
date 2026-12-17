import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateListing, GeminiError } from '../js/gemini.js';

const listingJson = JSON.stringify({ title: 'Lampe', description: 'd', condition: 'Bon état', category: 'Maison',
  price: { suggested: 30, min: 20, max: 40 }, comparables: [] });
const img = () => new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' });
const ok = (text) => async (url, init) => {
  ok.last = { url, init };
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200 });
};
const fail = (status) => async () => new Response('{"error":{}}', { status });

test('generateListing envoie images + google_search et renvoie un Listing', async () => {
  const l = await generateListing({ apiKey: 'K', images: [img(), img()], note: 'n', fetchFn: ok(listingJson) });
  assert.equal(l.title, 'Lampe');
  const body = JSON.parse(ok.last.init.body);
  assert.ok(body.tools.some((t) => 'google_search' in t));
  assert.equal(body.contents[0].parts.filter((p) => p.inline_data).length, 2);
  assert.equal(body.contents[0].parts.find((p) => p.inline_data).inline_data.data, 'AQID');
  assert.equal(ok.last.init.headers['x-goog-api-key'], 'K');
  assert.match(ok.last.url, /generativelanguage\.googleapis\.com/);
});

test('429 -> quota', async () => {
  await assert.rejects(generateListing({ apiKey: 'K', images: [img()], note: '', fetchFn: fail(429) }),
    (e) => e instanceof GeminiError && e.userMessage === 'Quota gratuit Gemini atteint, réessaie plus tard.');
});
for (const s of [400, 403]) test(`${s} -> clé invalide`, async () => {
  await assert.rejects(generateListing({ apiKey: 'K', images: [img()], note: '', fetchFn: fail(s) }),
    (e) => e instanceof GeminiError && e.userMessage === 'Clé Gemini invalide (voir Réglages).');
});
test('réseau coupé -> message', async () => {
  await assert.rejects(generateListing({ apiKey: 'K', images: [img()], note: '', fetchFn: async () => { throw new TypeError('x'); } }),
    (e) => e instanceof GeminiError && /connexion/i.test(e.userMessage));
});
