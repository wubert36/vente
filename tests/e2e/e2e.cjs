const { chromium, devices } = require('playwright');
const fs = require('fs');
const SP = process.argv[2] || __dirname;
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'], permissions: ['clipboard-read', 'clipboard-write'] });
  const p = await ctx.newPage();
  const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  await p.route('**/js/store.js', (r) => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(__dirname + '/fake-store.js', 'utf8') }));
  let geminiBody, geminiCalls = 0;
  await p.route('https://generativelanguage.googleapis.com/**', (r) => {
    geminiCalls++; geminiBody = JSON.parse(r.request().postData());
    const listing = { title: 'Lampe de bureau Ikea Forså', description: 'Lampe articulée en métal noir, fonctionne parfaitement. Petite rayure sur le pied.', condition: 'Bon état', category: 'Maison & Déco',
      price: { suggested: 25, min: 18, max: 35 }, comparables: [
        { title: 'Lampe Forså noire', price: 20, url: 'https://www.anibis.ch/fr/vi/1', site: 'anibis.ch' },
        { title: 'Ikea Forså', price: 30, url: 'https://www.ricardo.ch/fr/a/2', site: 'ricardo.ch' },
        { title: 'louche', price: 1, url: 'javascript:alert(1)', site: 'x' }] };
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ candidates: [{ content: { parts: [{ text: '```json\n' + JSON.stringify(listing) + '\n```' }] } }] }) });
  });
  await p.goto('http://localhost:8765/');
  await p.fill('input[type=email]', 'robert@test.ch');
  await p.fill('input[type=password]', 'faux');
  await p.click('text=Se connecter');
  await p.waitForSelector('text=E-mail ou mot de passe incorrect.');
  await p.fill('input[type=password]', 'bon');
  await p.click('text=Se connecter');
  await p.waitForSelector('text=Aucun objet ici.');
  await p.screenshot({ path: SP + '/1-liste-vide.png' });
  // Sans clé -> Réglages
  await p.click('a.plus');
  await p.setInputFiles('input[type=file]', ['icon-512.png', 'icon-192.png']);
  await p.waitForSelector('text=2 / 10 photos');
  await p.click('text=Générer');
  await p.waitForSelector('text=Clé Google Gemini');
  if (!p.url().endsWith('#settings')) throw new Error('pas redirigé vers réglages');
  await p.fill('input[type=password]', 'TESTKEY');
  await p.click('text=Enregistrer');
  await p.click('a.plus');
  await p.waitForSelector('text=2 / 10 photos'); // brouillon conservé
  await p.fill('textarea', 'petite rayure');
  await p.screenshot({ path: SP + '/2-nouvel-objet.png' });
  await p.evaluate(() => (window.__failSave = true));
  await p.click('text=Générer');
  await p.waitForSelector('text=l’annonce est gardée');
  await p.click('text=Générer');
  await p.waitForSelector('text=Prix conseillé');
  await p.waitForTimeout(300);
  await p.screenshot({ path: SP + '/3-annonce.png', fullPage: true });
  if (geminiCalls !== 1) throw new Error('Gemini appelé ' + geminiCalls + ' fois');
  if (geminiBody.contents[0].parts.filter((x) => x.inline_data).length !== 2) throw new Error('2 images attendues');
  if (await p.locator('a[href^="javascript"]').count()) throw new Error('lien non https affiché');
  // Partage : texte copié
  await p.click('button:has-text("1. Copier texte + photos") >> nth=0');
  await p.waitForTimeout(500);
  const clip = await p.evaluate(() => navigator.clipboard.readText());
  if (!clip.includes('Prix : 25 CHF') || !clip.includes('Lampe de bureau')) throw new Error('presse-papier: ' + clip);
  // Édition prix -> sauvegardé
  await p.fill('input[type=number]', '22');
  await p.waitForTimeout(900);
  const saved = await p.evaluate(() => window.__saved.price);
  if (saved !== 22) throw new Error('prix non sauvegardé ' + saved);
  await p.click('a[data-tab=items]');
  await p.waitForSelector('text=22 CHF');
  await p.screenshot({ path: SP + '/4-liste.png' });
  if (errors.length) throw new Error('erreurs JS: ' + errors.join(' | '));
  console.log('E2E OK');
  await b.close();
})().catch((e) => { console.error('E2E FAIL', e.message); process.exit(1); });
