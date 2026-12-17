import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.1';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

const BUCKET = 'vente-photos';
export const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const check = ({ data, error }) => { if (error) throw error; return data; };

export async function signIn(email) {
  const redirect = location.origin + location.pathname;
  check(await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: redirect, shouldCreateUser: true } }));
}
export async function verifyCode(email, token) {
  check(await sb.auth.verifyOtp({ email, token, type: 'email' }));
}
export async function signOut() { await sb.auth.signOut(); }
export function onSession(cb) {
  sb.auth.getSession().then(({ data }) => cb(data.session));
  sb.auth.onAuthStateChange((_e, session) => cb(session));
}

export async function listItems() {
  return check(await sb.from('vente_items').select('*').order('updated_at', { ascending: false }));
}
export async function getItem(id) {
  return check(await sb.from('vente_items').select('*').eq('id', id).single());
}
export async function saveItem(item) {
  const row = { ...item, updated_at: new Date().toISOString() };
  return check(await sb.from('vente_items').upsert(row).select().single());
}
export async function deleteItem(id) {
  const item = await getItem(id);
  if (item.photos.length) check(await sb.storage.from(BUCKET).remove(item.photos));
  check(await sb.from('vente_items').delete().eq('id', id));
}
export async function uploadPhotos(itemId, blobs) {
  const paths = [];
  for (let i = 0; i < blobs.length; i++) {
    const path = `${itemId}/${i + 1}.jpg`; // chemin fixe : un nouvel essai écrase au lieu de dupliquer
    check(await sb.storage.from(BUCKET).upload(path, blobs[i], { contentType: 'image/jpeg', upsert: true }));
    paths.push(path);
  }
  return paths;
}
export async function photoUrls(paths) {
  if (!paths.length) return [];
  const data = check(await sb.storage.from(BUCKET).createSignedUrls(paths, 3600));
  return data.map((d) => d.signedUrl);
}
export async function photoBlobs(paths) {
  const out = [];
  for (const p of paths) out.push(check(await sb.storage.from(BUCKET).download(p)));
  return out;
}
