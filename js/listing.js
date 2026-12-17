// Logique pure : prompt IA, lecture de la réponse, textes par plateforme.

export const PLATFORMS = {
  anibis: { label: 'Anibis', createUrl: 'https://www.anibis.ch/fr/listings/new' },
  marketplace: { label: 'Marketplace', createUrl: 'https://www.facebook.com/marketplace/create/item' },
  // Pas d'URL directe connue : la page d'accueil a le bouton « Vendre ».
  ricardo: { label: 'Ricardo', createUrl: 'https://www.ricardo.ch/fr/' },
};

export function buildPrompt(note, { search = true } = {}) {
  const step2 = search
    ? `2. Cherche sur le web des annonces comparables en Suisse (anibis.ch, ricardo.ch, tutti.ch, Facebook Marketplace) et, à défaut, les prix du neuf.`
    : `2. Tu travailles sans recherche web : estime le prix d'occasion en Suisse d'après tes connaissances (prix du neuf, décote habituelle).`;
  const comps = search
    ? `"comparables":[{"title":"...","price":0,"url":"https://...","site":"anibis.ch"}]}
Donne 3 à 5 comparables avec leurs vraies URLs.`
    : `"comparables":[]}
Laisse "comparables" vide (aucune URL inventée).`;
  return `Tu es un expert de la vente d'occasion en Suisse.
Analyse les photos de l'objet à vendre${note ? ` et cette note du vendeur : « ${note} »` : ''}.

1. Identifie précisément l'objet (marque, modèle, taille, couleur) et son état visible.
${step2}
3. Propose un prix de vente réaliste en CHF pour vendre en 1 à 2 semaines.
4. Rédige une annonce honnête et attrayante en français (description 60-150 mots, sans emojis, mentionne les défauts visibles).

Réponds UNIQUEMENT avec un objet JSON, sans texte autour, de cette forme :
{"title":"titre court (max 60 caractères)","description":"...","condition":"Neuf | Comme neuf | Très bon état | Bon état | État correct | Pour pièces","category":"catégorie","price":{"suggested":0,"min":0,"max":0},${comps}`;
}

const str = (v) => (typeof v === 'string' ? v.trim() : '');
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export function parseListing(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  let raw;
  try {
    if (start < 0 || end <= start) throw new Error();
    raw = JSON.parse(text.slice(start, end + 1));
  } catch {
    throw new Error('Réponse IA illisible');
  }
  const p = raw.price || {};
  return {
    title: str(raw.title),
    description: str(raw.description),
    condition: str(raw.condition),
    category: str(raw.category),
    price: { suggested: num(p.suggested), min: num(p.min), max: num(p.max) },
    comparables: (Array.isArray(raw.comparables) ? raw.comparables : [])
      .filter((c) => c && typeof c.url === 'string' && c.url.startsWith('https://'))
      .map((c) => ({ title: str(c.title), price: num(c.price), url: c.url, site: str(c.site) })),
  };
}

export function formatForPlatform(listing, price, platform) {
  const lines = [];
  if (platform !== 'marketplace') lines.push(listing.title, '');
  if (listing.condition) lines.push(`État : ${listing.condition}`, '');
  lines.push(listing.description);
  if (price != null) lines.push('', `Prix : ${price} CHF`);
  return lines.join('\n').trim();
}
