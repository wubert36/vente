import { buildPrompt, parseListing } from './listing.js';

// Modèles dont la version gratuite inclut la recherche Google (5 000 recherches/mois).
// gemini-3.8-flash (alias flash-latest) n'a PAS la recherche en gratuit -> erreur 429.
export const GEMINI_MODELS = ['gemini-3.6-flash', 'gemini-3.5-flash-lite'];
// Dernier recours si la recherche est refusée : estimation sans recherche web.
const ATTEMPTS = [
  ...GEMINI_MODELS.map((model) => ({ model, search: true })),
  { model: 'gemini-3.5-flash-lite', search: false },
];
const endpoint = (model) => `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

export class GeminiError extends Error {
  constructor(userMessage, detail) {
    super(detail || userMessage);
    this.userMessage = userMessage;
  }
}

async function toBase64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export async function generateListing({ apiKey, images, note, fetchFn = fetch }) {
  const imageParts = [];
  for (const img of images) imageParts.push({ inline_data: { mime_type: img.type || 'image/jpeg', data: await toBase64(img) } });
  let res;
  let detail = '';
  let attempt;
  for (attempt of ATTEMPTS) {
    const req = { contents: [{ role: 'user', parts: [{ text: buildPrompt(note, { search: attempt.search }) }, ...imageParts] }] };
    if (attempt.search) req.tools = [{ google_search: {} }];
    try {
      res = await fetchFn(endpoint(attempt.model), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify(req),
      });
    } catch (e) {
      throw new GeminiError('Pas de connexion internet, réessaie.', String(e));
    }
    if (res.status !== 429) break;
    detail = await res.text().catch(() => '');
  }
  if (res.status === 429) {
    let msg = '';
    try { msg = JSON.parse(detail).error?.message || ''; } catch { /* corps non JSON */ }
    throw new GeminiError('Quota gratuit Gemini atteint, réessaie plus tard.' + (msg ? ` (Google : ${msg.slice(0, 200)})` : ''), detail);
  }
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    if (res.status === 401 || res.status === 403 || (res.status === 400 && /API key/i.test(detail))) {
      throw new GeminiError('Clé Gemini invalide (voir Réglages).', detail);
    }
    throw new GeminiError(`Erreur Gemini (${res.status}), réessaie.`, detail);
  }
  const data = await res.json();
  const text = (data.candidates?.[0]?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || '').join('');
  try {
    return { ...parseListing(text), webSearch: attempt.search };
  } catch {
    throw new GeminiError("L'IA n'a pas su décrire l'objet, réessaie avec d'autres photos.", text);
  }
}
