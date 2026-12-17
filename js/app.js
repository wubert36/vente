import * as store from './store.js';
import { generateListing, GeminiError } from './gemini.js';
import { compressImage } from './images.js';
import { shareTo } from './share.js';
import { PLATFORMS } from './listing.js';

const KEY = 'vente.geminiKey';
const STATUS = { brouillon: 'Brouillon', en_ligne: 'En ligne', vendu: 'Vendu' };
const MAX_PHOTOS = 10;
const view = document.getElementById('view');
const blobCache = new Map(); // itemId -> Blob[] (évite de re-télécharger pour partager)
let session = null;
let filter = 'tous';
let draft = { blobs: [], note: '', id: null, listing: null };
let generating = false;

// ---------- utilitaires DOM (toujours textContent, jamais innerHTML) ----------
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  return el;
}
const safeHref = (u) => (typeof u === 'string' && u.startsWith('https://') ? u : null);
const chf = (n) => (n == null ? '—' : `${Number(n).toLocaleString('fr-CH')} CHF`);
function toast(msg, ms = 2600) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (t.hidden = true), ms);
}
function show(title, ...nodes) {
  document.getElementById('title').textContent = title;
  view.replaceChildren(...nodes);
  window.scrollTo(0, 0);
}
const loading = (msg) => h('div', { class: 'center' }, h('div', { class: 'spinner' }), h('p', { class: 'mute' }, msg));
const errMsg = (e) => e?.userMessage || e?.message || 'Erreur inconnue';

// ---------- écrans ----------
function loginView() {
  const email = h('input', { type: 'email', autocomplete: 'email', placeholder: 'ton@email.ch', required: true });
  const code = h('input', { inputmode: 'numeric', autocomplete: 'one-time-code', placeholder: '123456', maxlength: 10 });
  const msg = h('p', { class: 'mute' });
  const step2 = h('form', {
    hidden: true,
    onsubmit: async (e) => {
      e.preventDefault();
      msg.className = 'mute';
      msg.textContent = 'Vérification…';
      try { await store.verifyCode(email.value.trim(), code.value.trim()); }
      catch (err) { msg.className = 'err'; msg.textContent = 'Code incorrect ou expiré.'; }
    },
  }, h('label', {}, 'Code reçu par e-mail'), code, h('p'), h('button', { class: 'full' }, 'Se connecter'));
  const step1 = h('form', {
    onsubmit: async (e) => {
      e.preventDefault();
      msg.className = 'mute';
      msg.textContent = 'Envoi…';
      try {
        await store.signIn(email.value.trim());
        msg.textContent = 'E-mail envoyé ! Recopie ici le code qu’il contient.';
        step2.hidden = false;
        code.focus();
      } catch (err) {
        msg.className = 'err';
        msg.textContent = errMsg(err);
      }
    },
  }, h('p', {}, 'Connecte-toi avec ton e-mail : tu recevras un code de connexion.'),
  h('label', {}, 'E-mail'), email, h('p'), h('button', { class: 'full' }, 'Recevoir le code'));
  show('Vente', h('div', { class: 'card' }, step1, step2, msg));
}

async function itemsView() {
  show('Mes objets', loading('Chargement…'));
  let items;
  try { items = await store.listItems(); } catch (e) { return show('Mes objets', h('p', { class: 'err' }, errMsg(e))); }
  const chips = h('div', { class: 'chips' },
    ['tous', ...Object.keys(STATUS)].map((s) => h('button', {
      class: s === filter ? 'on' : '', onclick: () => { filter = s; itemsView(); },
    }, s === 'tous' ? `Tous (${items.length})` : `${STATUS[s]} (${items.filter((i) => i.status === s).length})`)));
  const shown = items.filter((i) => filter === 'tous' || i.status === filter);
  const list = shown.length
    ? shown.map((it) => {
      const img = h('div', { class: 'thumb' });
      if (it.photos[0]) store.photoUrls([it.photos[0]]).then(([u]) => img.replaceWith(h('img', { src: u, alt: '' }))).catch(() => {});
      return h('a', { class: 'card item', href: `#item/${it.id}` }, img,
        h('div', { style: 'min-width:0' },
          h('div', { class: 't' }, it.listing?.title || 'Sans titre'),
          h('div', { class: 'meta' }, h('span', { class: 'price' }, chf(it.price)), h('span', { class: `badge ${it.status}` }, STATUS[it.status]))));
    })
    : [h('div', { class: 'card center' }, h('p', {}, 'Aucun objet ici.'), h('a', { class: 'btn', href: '#new' }, '＋ Ajouter un objet'))];
  show('Mes objets', chips, ...list);
}

function newView() {
  const previews = h('div', { class: 'photos' });
  const count = h('p', { class: 'mute' });
  const renderPreviews = () => {
    previews.replaceChildren(...draft.blobs.map((b, i) => h('div', { style: 'position:relative' },
      h('img', { src: URL.createObjectURL(b), alt: `Photo ${i + 1}` }),
      h('button', { class: 'sec', style: 'position:absolute;top:4px;right:4px;min-height:30px;padding:2px 9px', 'aria-label': 'Retirer',
        onclick: () => { draft.blobs.splice(i, 1); draft.listing = null; renderPreviews(); } }, '×'))));
    count.textContent = `${draft.blobs.length} / ${MAX_PHOTOS} photos`;
    go.disabled = !draft.blobs.length;
  };
  const input = h('input', { type: 'file', accept: 'image/*', multiple: true, onchange: async (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    if (files.length > MAX_PHOTOS - draft.blobs.length) toast(`Maximum ${MAX_PHOTOS} photos.`);
    for (const f of files) {
      if (draft.blobs.length >= MAX_PHOTOS) break;
      try { draft.blobs.push(await compressImage(f)); } catch { toast('Une photo n’a pas pu être lue.'); }
    }
    renderPreviews();
  } });
  const note = h('textarea', { placeholder: 'Ex. : acheté 200.- en 2023, petite rayure sur le côté, câble inclus', style: 'min-height:90px',
    oninput: (e) => { draft.note = e.target.value; draft.listing = null; } });
  note.value = draft.note;
  const go = h('button', { class: 'full', onclick: generate }, '✨ Générer l’annonce');
  show('Nouvel objet',
    h('label', { class: 'pick' }, input, h('strong', {}, '📷 Prendre / choisir des photos'), h('span', { class: 'mute' }, 'Jusqu’à 10. Vue d’ensemble, détails, défauts, étiquette.')),
    h('p'), previews, count,
    h('label', {}, 'Note pour l’IA (facultatif)'), note, h('p'), go);
  renderPreviews();
}

async function generate() {
  const apiKey = localStorage.getItem(KEY);
  if (!apiKey) { toast('Ajoute d’abord ta clé Gemini.'); location.hash = '#settings'; return; }
  if (generating) return;
  generating = true;
  const blobs = [...draft.blobs];
  show('Nouvel objet', loading('Analyse des photos et recherche des prix… (20 à 40 s)'));
  try {
    // Le résultat Gemini et l'id sont gardés : un nouvel essai après une erreur d'enregistrement ne reconsomme pas le quota.
    draft.listing ||= await generateListing({ apiKey, images: blobs, note: draft.note });
    draft.id ||= crypto.randomUUID();
    const { id, listing } = draft;
    const photos = await store.uploadPhotos(id, blobs);
    await store.saveItem({ id, note: draft.note, listing, price: listing.price.suggested, photos, status: 'brouillon' });
    blobCache.set(id, blobs);
    draft = { blobs: [], note: '', id: null, listing: null };
    generating = false;
    location.hash = `#item/${id}`;
  } catch (e) {
    generating = false;
    if (location.hash === '#new') newView();
    toast(errMsg(e) + (draft.listing ? ' (l’annonce est gardée, réessaie)' : ''), 6000);
  }
}

async function itemView(id) {
  show('Annonce', loading('Chargement…'));
  let it;
  try { it = await store.getItem(id); } catch (e) { return show('Annonce', h('p', { class: 'err' }, errMsg(e))); }
  const L = it.listing;
  const photos = h('div', { class: 'photos' });
  store.photoUrls(it.photos).then((urls) => photos.replaceChildren(...urls.map((u) => h('img', { src: u, alt: '' })))).catch(() => {});

  let timer;
  const save = () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      try { await store.saveItem({ id: it.id, listing: it.listing, price: it.price, status: it.status }); toast('Enregistré ✓', 1200); }
      catch (e) { toast(errMsg(e), 4000); }
    }, 600);
  };
  const field = (label, key, tag = 'input') => {
    const el = h(tag, { oninput: (e) => { L[key] = e.target.value; save(); } });
    el.value = L[key] || '';
    return [h('label', {}, label), el];
  };
  const price = h('input', { type: 'number', inputmode: 'decimal', min: 0, step: 1,
    oninput: (e) => { it.price = e.target.value === '' ? null : Number(e.target.value); save(); } });
  price.value = it.price ?? '';
  const statusSel = h('select', { onchange: (e) => { it.status = e.target.value; save(); } },
    Object.entries(STATUS).map(([v, t]) => h('option', { value: v, selected: v === it.status }, t)));

  const range = L.price.min != null && L.price.max != null ? `Fourchette du marché : ${chf(L.price.min)} – ${chf(L.price.max)}` : '';
  const comps = L.comparables.length
    ? L.comparables.map((c) => h('div', { class: 'comp' },
      h('a', { href: safeHref(c.url), target: '_blank', rel: 'noopener noreferrer' }, c.title || c.site || 'Annonce'),
      h('span', { class: 'price' }, chf(c.price))))
    : [h('p', { class: 'mute' }, 'Aucune annonce comparable trouvée.')];

  // Préchargement : au clic, rien n'est attendu avant la copie (iOS exige le « tap »).
  if (!blobCache.has(it.id)) blobCache.set(it.id, store.photoBlobs(it.photos).catch(() => { blobCache.delete(it.id); return []; }));
  const blobsP = Promise.resolve(blobCache.get(it.id));
  const plat = h('div', { class: 'plat' }, Object.entries(PLATFORMS).flatMap(([k, p]) => [
    h('h3', {}, p.label),
    h('button', { class: 'sec', onclick: async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      try {
        const r = await shareTo(k, it, blobsP);
        const txt = r.copied ? 'Texte copié ✓' : 'Texte NON copié : sélectionne la description et copie-la à la main.';
        const ph = { shared: 'Photos partagées ✓', downloaded: 'Photos téléchargées ✓', cancelled: 'Partage des photos annulé.', failed: 'Photos non partagées, réessaie.', none: '' }[r.photos];
        toast(`${txt} ${ph} Puis « Ouvrir ${p.label} ».`, 5000);
      } catch (err) { toast(errMsg(err), 4000); }
      btn.disabled = false;
    } }, '1. Copier texte + photos'),
    h('a', { class: 'btn', href: p.createUrl, target: '_blank', rel: 'noopener noreferrer' }, `2. Ouvrir ${p.label} ↗`),
  ]));

  show('Annonce',
    photos,
    h('div', { class: 'pricebox' },
      h('div', { class: 'mute' }, 'Prix conseillé'),
      h('div', { class: 'big' }, chf(L.price.suggested)),
      range && h('div', { class: 'mute' }, range)),
    h('div', { class: 'card' },
      ...field('Titre', 'title'),
      h('div', { class: 'row' },
        h('div', {}, h('label', {}, 'Ton prix (CHF)'), price),
        h('div', {}, h('label', {}, 'Statut'), statusSel)),
      ...field('État', 'condition'),
      ...field('Catégorie', 'category'),
      ...field('Description', 'description', 'textarea')),
    h('h2', {}, 'Publier'),
    h('div', { class: 'card' }, h('p', { class: 'mute', style: 'margin:0' }, 'Copie le texte et les photos, puis ouvre la plateforme et colle.'), plat),
    h('h2', {}, 'Annonces comparables'),
    h('div', { class: 'card' }, ...comps),
    h('p', { class: 'center' }, h('button', { class: 'danger', onclick: async () => {
      if (!confirm('Supprimer cet objet et ses photos ?')) return;
      try { await store.deleteItem(it.id); location.hash = '#items'; } catch (e) { toast(errMsg(e), 4000); }
    } }, 'Supprimer l’objet')));
}

function settingsView() {
  const key = h('input', { type: 'password', autocomplete: 'off', placeholder: 'AIza…' });
  key.value = localStorage.getItem(KEY) || '';
  show('Réglages',
    h('div', { class: 'card' },
      h('label', {}, 'Clé Google Gemini (gratuite)'), key, h('p'),
      h('button', { class: 'full', onclick: () => {
        const v = key.value.trim();
        if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY);
        toast('Clé enregistrée sur ce téléphone ✓');
      } }, 'Enregistrer'),
      h('p', { class: 'mute' }, 'Obtenir une clé : ouvre Google AI Studio, connecte-toi avec ton compte Google, puis « Create API key ». Copie-la ici. Elle reste sur ce téléphone.'),
      h('a', { class: 'btn sec full', href: 'https://aistudio.google.com/apikey', target: '_blank', rel: 'noopener noreferrer' }, 'Ouvrir Google AI Studio ↗')),
    h('div', { class: 'card' },
      h('p', { class: 'mute', style: 'margin-top:0' }, `Connecté : ${session?.user?.email || ''}`),
      h('button', { class: 'sec full', onclick: () => store.signOut() }, 'Se déconnecter')));
}

// ---------- routage ----------
function route() {
  const tabs = document.getElementById('tabs');
  tabs.hidden = !session;
  if (!session) return loginView();
  const [name, id] = (location.hash.slice(1) || 'items').split('/');
  for (const a of tabs.querySelectorAll('a')) a.classList.toggle('on', a.dataset.tab === name);
  if (name === 'new') return newView();
  if (name === 'item' && id) return itemView(id);
  if (name === 'settings') return settingsView();
  return itemsView();
}

window.addEventListener('hashchange', route);
store.onSession((s) => {
  const changed = !!s !== !!session;
  session = s;
  if (changed || !view.childElementCount) route();
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
