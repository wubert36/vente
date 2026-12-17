const items = new Map(); const blobs = new Map(); let cb;
const session = { user: { email: 'robert@test.ch' } };
export const signIn = async (e, pw) => { if (pw !== 'bon') throw new Error('x'); cb(session); }; export const signOut = async () => cb(null);
export function onSession(f) { cb = f; setTimeout(() => f(null), 0); }
export const listItems = async () => [...items.values()];
export const getItem = async (id) => structuredClone(items.get(id));
export const saveItem = async (it) => { if (window.__failSave) { window.__failSave = false; throw new Error('Réseau coupé'); } const m = { status: 'brouillon', photos: [], ...(items.get(it.id) || {}), ...structuredClone(it) }; items.set(it.id, m); window.__saved = m; return m; };
export const deleteItem = async (id) => items.delete(id);
export const uploadPhotos = async (id, bs) => bs.map((b, i) => { const p = `${id}/${i}.jpg`; blobs.set(p, b); return p; });
export const photoUrls = async (ps) => ps.map((p) => URL.createObjectURL(blobs.get(p)));
export const photoBlobs = async (ps) => ps.map((p) => blobs.get(p));
