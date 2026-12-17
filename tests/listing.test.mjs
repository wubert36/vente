import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPrompt, parseListing, formatForPlatform, PLATFORMS } from '../js/listing.js';

const raw = {
  title: 'Vélo enfant 20"', description: 'Bon vélo.', condition: 'Bon état', category: 'Vélos',
  price: { suggested: 95, min: 80, max: 120 },
  comparables: [
    { title: 'Vélo A', price: 90, url: 'https://www.anibis.ch/x', site: 'anibis.ch' },
    { title: 'Vélo B', price: 100, url: 'http://evil.example', site: 'x' },
    { title: 'Vélo C', url: 'https://www.ricardo.ch/y', site: 'ricardo.ch' },
  ],
};

test('buildPrompt inclut la note, CHF et JSON', () => {
  const p = buildPrompt('un peu rayé');
  assert.match(p, /un peu rayé/);
  assert.match(p, /CHF/);
  assert.match(p, /JSON/);
});

test('parseListing accepte JSON nu', () => {
  assert.equal(parseListing(JSON.stringify(raw)).title, 'Vélo enfant 20"');
});
test('parseListing accepte bloc ```json', () => {
  assert.equal(parseListing('```json\n' + JSON.stringify(raw) + '\n```').price.suggested, 95);
});
test('parseListing accepte texte avant/après', () => {
  assert.equal(parseListing('Voici :\n' + JSON.stringify(raw) + '\nBonne vente !').category, 'Vélos');
});
test('parseListing rejette texte sans JSON', () => {
  assert.throws(() => parseListing('désolé'), /Réponse IA illisible/);
});
test('parseListing filtre URLs non https et normalise prix', () => {
  const l = parseListing(JSON.stringify(raw));
  assert.deepEqual(l.comparables.map(c => c.title), ['Vélo A', 'Vélo C']);
  assert.equal(l.comparables[1].price, null);
});
test('parseListing: prix non numérique -> null, champs manquants -> ""', () => {
  const l = parseListing(JSON.stringify({ title: 'X', price: { suggested: 'env. 50' } }));
  assert.equal(l.price.suggested, null);
  assert.equal(l.description, '');
  assert.deepEqual(l.comparables, []);
});

test('PLATFORMS a 3 plateformes https', () => {
  assert.deepEqual(Object.keys(PLATFORMS), ['anibis', 'marketplace', 'ricardo']);
  for (const p of Object.values(PLATFORMS)) assert.match(p.createUrl, /^https:\/\//);
});
test('formatForPlatform anibis contient titre, état, description, prix', () => {
  const t = formatForPlatform(parseListing(JSON.stringify(raw)), 95, 'anibis');
  assert.match(t, /Vélo enfant 20"/);
  assert.match(t, /Bon état/);
  assert.match(t, /Bon vélo\./);
  assert.match(t, /Prix : 95 CHF/);
});
test('formatForPlatform marketplace sans titre', () => {
  const t = formatForPlatform(parseListing(JSON.stringify(raw)), 95, 'marketplace');
  assert.doesNotMatch(t, /Vélo enfant 20"/);
});
test('formatForPlatform sans prix', () => {
  const t = formatForPlatform(parseListing(JSON.stringify(raw)), null, 'ricardo');
  assert.doesNotMatch(t, /Prix/);
});

test('buildPrompt sans recherche demande comparables vides', () => {
  const p = buildPrompt('', { search: false });
  assert.match(p, /sans recherche/i);
  assert.match(p, /"comparables":\[\]/);
});
