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
for (const s of [401, 403]) test(`${s} -> clé invalide`, async () => {
  await assert.rejects(generateListing({ apiKey: 'K', images: [img()], note: '', fetchFn: fail(s) }),
    (e) => e instanceof GeminiError && e.userMessage === 'Clé Gemini invalide (voir Réglages).');
});
test('réseau coupé -> message', async () => {
  await assert.rejects(generateListing({ apiKey: 'K', images: [img()], note: '', fetchFn: async () => { throw new TypeError('x'); } }),
    (e) => e instanceof GeminiError && /connexion/i.test(e.userMessage));
});

test('400 autre que clé -> message générique', async () => {
  const f = async () => new Response(JSON.stringify({ error: { message: 'Request payload size exceeds the limit' } }), { status: 400 });
  await assert.rejects(generateListing({ apiKey: 'K', images: [img()], note: '', fetchFn: f }),
    (e) => e instanceof GeminiError && /Erreur Gemini \(400\)/.test(e.userMessage));
});
test('400 API key not valid -> clé invalide', async () => {
  const f = async () => new Response(JSON.stringify({ error: { message: 'API key not valid. Please pass a valid API key.' } }), { status: 400 });
  await assert.rejects(generateListing({ apiKey: 'K', images: [img()], note: '', fetchFn: f }),
    (e) => e.userMessage === 'Clé Gemini invalide (voir Réglages).');
});
test('parts "thought" ignorées', async () => {
  const f = async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"title":"pensée"}', thought: true }, { text: '{"title":"Vrai"}' }] } }] }), { status: 200 });
  assert.equal((await generateListing({ apiKey: 'K', images: [img()], note: '', fetchFn: f })).title, 'Vrai');
});

test('modèle principal gemini-3.6-flash', async () => {
  await generateListing({ apiKey: 'K', images: [img()], note: '', fetchFn: ok(listingJson) });
  assert.match(ok.last.url, /models\/gemini-3\.6-flash:generateContent/);
});
test('429 sur le principal -> secours gemini-3.5-flash-lite', async () => {
  const urls = [];
  const f = async (url, init) => { urls.push(url); return urls.length === 1 ? new Response('{}', { status: 429 }) : ok(listingJson)(url, init); };
  assert.equal((await generateListing({ apiKey: 'K', images: [img()], note: '', fetchFn: f })).title, 'Lampe');
  assert.match(urls[1], /gemini-3\.5-flash-lite/);
});
test('429 partout -> message quota avec détail Google', async () => {
  const f = async () => new Response(JSON.stringify({ error: { message: 'Quota exceeded for metric x, limit: 0' } }), { status: 429 });
  await assert.rejects(generateListing({ apiKey: 'K', images: [img()], note: '', fetchFn: f }),
    (e) => /Quota gratuit Gemini atteint/.test(e.userMessage) && /limit: 0/.test(e.userMessage));
});

test('429 avec recherche partout -> essai final sans recherche, marqué estimation', async () => {
  const bodies = [];
  const f = async (url, init) => {
    const b = JSON.parse(init.body); bodies.push(b);
    return b.tools ? new Response('{}', { status: 429 }) : ok(listingJson)(url, init);
  };
  const l = await generateListing({ apiKey: 'K', images: [img()], note: '', fetchFn: f });
  assert.equal(l.title, 'Lampe');
  assert.equal(l.webSearch, false);
  assert.equal(bodies.at(-1).tools, undefined);
  assert.match(bodies.at(-1).contents[0].parts[0].text, /sans recherche/i);
});
test('réponse avec recherche -> webSearch true', async () => {
  assert.equal((await generateListing({ apiKey: 'K', images: [img()], note: '', fetchFn: ok(listingJson) })).webSearch, true);
});
