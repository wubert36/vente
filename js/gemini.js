import { buildPrompt, parseListing } from './listing.js';

export const GEMINI_MODEL = 'gemini-flash-latest';
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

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
  const parts = [{ text: buildPrompt(note) }];
  for (const img of images) parts.push({ inline_data: { mime_type: img.type || 'image/jpeg', data: await toBase64(img) } });
  let res;
  try {
    res = await fetchFn(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({ contents: [{ role: 'user', parts }], tools: [{ google_search: {} }] }),
    });
  } catch (e) {
    throw new GeminiError('Pas de connexion internet, réessaie.', String(e));
  }
  if (res.status === 429) throw new GeminiError('Quota gratuit Gemini atteint, réessaie plus tard.');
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
    return parseListing(text);
  } catch {
    throw new GeminiError("L'IA n'a pas su décrire l'objet, réessaie avec d'autres photos.", text);
  }
}
