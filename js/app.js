// Dream Colors — app shell: activation, library, coloring screen, gallery, settings
import { t, L, getLang, setLang, applyDir } from './i18n.js';
import { ColoringEngine } from './engine.js';
import { TOOL_ORDER, TOOL_ICONS, FILL_STYLES, paletteFor, fillPattern } from './brushes.js';
import {
  loadAllPacks, loadPack, lineImage, colorImage, thumbUrl,
  getUserPackUrls, setUserPackUrls
} from './packs.js';
import { store, workKey, addFrame, frameCount, getFrames, clearFrames } from './store.js';
import { isColorful, toLineArt } from './lineart.js';
import { buildNumbers, drawNumbers } from './numbers.js';
import { confetti, cheer } from './effects.js';
import { STICKERS, stickerUrl, stickerImage } from './stickers.js';
import { activate, verify, hasLicense, getLicense, formatKey, deactivate } from './license.js';

const REPO_URL = 'https://github.com/tara44x-code/Dream-Colors';
const APK_URL = REPO_URL + '/releases/latest/download/DreamColors.apk';
const RELEASE_API = 'https://api.github.com/repos/tara44x-code/Dream-Colors/releases/latest';
const MAX_FRAMES = 500;

const app = document.getElementById('app');
const toastEl = document.getElementById('toast');

const S = {
  packs: [],
  works: new Map(),
  mode: ls('dc.mode', 'kids'),
  cat: 'all',
  penOnly: ls('dc.penOnly', '0') === '1',
  lock: ls('dc.lock', '0') === '1',
  recent: JSON.parse(ls('dc.recent', '[]') || '[]'),
  engine: null,
  installPrompt: null,
  build: null,
  update: null,
  lineCache: new Map()
};

function ls(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } }

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

let toastTimer = 0;
function toast(msg, ms = 2200) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), ms);
}

const ICON = {
  logo: `<svg viewBox="0 0 120 120" aria-hidden="true"><rect width="120" height="120" rx="28" fill="#5B3DF5"/><path d="M58 20c24 0 42 15 42 34 0 12-9 17-18 17h-8c-6 0-9 4-9 9 0 3 2 5 2 8 0 6-4 9-10 9-23 0-41-17-41-38s19-39 42-39z" fill="#FFF7EC"/><circle cx="36" cy="50" r="8" fill="#FF3D8B"/><circle cx="52" cy="35" r="8" fill="#FFC83D"/><circle cx="72" cy="37" r="8" fill="#22D8C8"/><circle cx="84" cy="53" r="8" fill="#7CE34A"/><circle cx="40" cy="72" r="8" fill="#3A86FF"/><path d="M104 106L80 82" stroke="#FFC83D" stroke-width="9" stroke-linecap="round"/><path d="M82 84l-8-8" stroke="#E9E4FF" stroke-width="11"/><path d="M75 77c-4-4-12-4-16 2-3 5-3 10-8 13 8 2 18 1 22-4 4-4 5-8 2-11z" fill="#FF3D8B"/></svg>`,
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>',
  undo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>',
  redo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/></svg>',
  download: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11"/><path d="M7 10l5 5 5-5"/><path d="M5 20h14"/></svg>',
  moon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z"/></svg>',
  trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16"/><path d="M10 11v6M14 11v6"/><path d="M6 7l1 13h10l1-13"/><path d="M9 7V4h6v3"/></svg>',
  fit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
  grid: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></svg>',
  heart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-8-5-8-11a4.5 4.5 0 0 1 8-3 4.5 4.5 0 0 1 8 3c0 6-8 11-8 11z"/></svg>',
  gear: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  image: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/></svg>',
  more: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>',
  hash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9h14M5 15h14M10 4L8 20M16 4l-2 16"/></svg>',
  film: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9.5v5l4.5-2.5z"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5v14l12-7z"/></svg>',
  page: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4"/><path d="M9 14c2-3 4 1 6-2"/></svg>',
  lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  key: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3M18 5l2 2"/></svg>',
  refresh: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 0 0-14-5l-2 2"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14 5l2-2"/><path d="M20 20v-4h-4"/></svg>'
};

// ---------------------------------------------------------------- native (Android app) & links
function isNative() {
  const c = window.Capacitor;
  return !!(c && c.isNativePlatform && c.isNativePlatform());
}

function openExternal(url) {
  if (isNative()) location.href = url;   // the Android app hands web links to the browser
  else window.open(url, '_blank', 'noopener');
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1]);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

// In the Android app a download link does nothing: write the file and open the share sheet
async function shareNative(blob, name) {
  if (!isNative()) return false;
  const { Filesystem, Share } = window.Capacitor.Plugins;
  if (!Filesystem || !Share) return false;
  const res = await Filesystem.writeFile({ path: name, data: await blobToBase64(blob), directory: 'CACHE' });
  await Share.share({ title: t('appName'), files: [res.uri] });
  return true;
}

async function deliver(blob, name) {
  try {
    if (await shareNative(blob, name)) return;
  } catch (e) { console.warn('share failed', e); }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast(t('saved'));
}

function developerCard() {
  return `<button type="button" class="dev-card" id="devCard" aria-label="${t('developer')} — GitHub">
    <video class="dev-media" autoplay loop muted playsinline preload="auto" aria-hidden="true" poster="">
      <source src="assets/developer.webm" type="video/webm">
    </video>
    <span class="dev-label">${t('developer')} · GitHub</span>
  </button>`;
}

function bindDeveloperCard() {
  const card = document.getElementById('devCard');
  if (!card) return;
  card.onclick = () => openExternal(REPO_URL);
  const v = card.querySelector('video');
  const fallback = () => {
    if (!v.isConnected) return;
    const img = document.createElement('img');
    img.className = 'dev-media';
    img.src = 'assets/developer.gif';
    img.alt = '';
    v.replaceWith(img);
  };
  if (!v.canPlayType('video/webm; codecs="vp9"')) { fallback(); return; }
  v.addEventListener('error', fallback, true);
  v.querySelector('source').addEventListener('error', fallback);
  const p = v.play();
  if (p && p.catch) p.catch(() => { /* autoplay blocked: still shows first frame */ });
}

// ---------------------------------------------------------------- dialogs
function modal(html, cls = '') {
  const wrap = document.createElement('div');
  wrap.className = 'modal-wrap';
  wrap.innerHTML = `<div class="modal ${cls}" role="dialog" aria-modal="true">${html}</div>`;
  document.body.appendChild(wrap);
  const close = () => wrap.remove();
  wrap.addEventListener('click', (e) => { if (e.target === wrap) close(); });
  return { el: wrap.firstElementChild, close };
}

// Grown-up check before settings or deleting, when the parent lock is on
function parentGate(force) {
  if (!S.lock && !force) return Promise.resolve(true);
  return new Promise((resolve) => {
    const a = 3 + Math.floor(Math.random() * 7), b = 3 + Math.floor(Math.random() * 7);
    const m = modal(`
      <div class="modal-head">${ICON.lock}<h2>${t('parentTitle')}</h2></div>
      <p>${t('parentAsk')}</p>
      <p class="gate-q" dir="ltr">${a} × ${b} = ?</p>
      <form class="form" id="gateForm">
        <input type="number" inputmode="numeric" id="gateIn" aria-label="${t('answer')}" required>
        <div class="row-btns"><button class="btn" type="submit">${t('ok')}</button><button class="btn ghost" type="button" id="gateNo">${t('cancel')}</button></div>
      </form>`, 'small');
    const done = (v) => { m.close(); resolve(v); };
    m.el.querySelector('#gateNo').onclick = () => done(false);
    m.el.querySelector('#gateForm').onsubmit = (e) => {
      e.preventDefault();
      if (Number(m.el.querySelector('#gateIn').value) === a * b) done(true);
      else { toast(t('wrongAnswer')); done(false); }
    };
    setTimeout(() => m.el.querySelector('#gateIn').focus(), 50);
  });
}

function confirmBox(msg) {
  return new Promise((resolve) => {
    const m = modal(`<p class="confirm-msg">${esc(msg)}</p>
      <div class="row-btns"><button class="btn danger" type="button" id="cYes">${t('ok')}</button><button class="btn ghost" type="button" id="cNo">${t('cancel')}</button></div>`, 'small');
    m.el.querySelector('#cYes').onclick = () => { m.close(); resolve(true); };
    m.el.querySelector('#cNo').onclick = () => { m.close(); resolve(false); };
  });
}

// ---------------------------------------------------------------- data
async function refreshWorks() {
  S.works.clear();
  try {
    for (const w of await store.all('works')) S.works.set(w.key, w);
  } catch (e) { console.warn(e); }
}

const workThumbUrls = new Map();
function workThumb(w) {
  const old = workThumbUrls.get(w.key);
  if (old && old.updated === w.updated) return old.url;
  if (old) URL.revokeObjectURL(old.url);
  const url = URL.createObjectURL(w.thumb);
  workThumbUrls.set(w.key, { url, updated: w.updated });
  return url;
}

function findItem(packId, itemId) {
  const pack = S.packs.find((p) => p.id === packId);
  const item = pack && pack.items.find((i) => i.id === itemId);
  return pack && item ? { pack, item } : null;
}

async function createBlankPage() {
  const c = document.createElement('canvas');
  c.width = 1400; c.height = 1400;
  const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, 1400, 1400);
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  const mine = (await store.all('mine')).filter((m) => m.blank).length;
  const id = 'b' + Date.now().toString(36);
  await store.put('mine', { id, name: `${t('blankName')} ${mine + 1}`, line: blob, color: null, created: Date.now(), blank: true });
  await reloadPacks();
  go(`#/color/mine/${id}`);
}

// ---------------------------------------------------------------- updates (Android app)
async function checkUpdate() {
  try {
    const v = await fetch('app-version.json', { cache: 'no-store' });
    if (!v.ok) return;
    S.build = (await v.json()).build;
  } catch (e) { return; }
  try {
    const r = await fetch(RELEASE_API, { headers: { Accept: 'application/vnd.github+json' } });
    if (!r.ok) return;
    const rel = await r.json();
    const latest = Number(String(rel.tag_name || '').split('.').pop());
    if (latest > Number(S.build)) S.update = { version: '1.' + latest };
  } catch (e) { /* offline */ }
}

function updateBanner() {
  if (!S.update) return '';
  return `<div class="update-banner" role="status">
    ${ICON.refresh}<span>${t('updateAvail')} <b dir="ltr">${S.update.version}</b></span>
    <button type="button" class="mini-btn" id="updBtn">${t('updateNow')}</button>
  </div>`;
}

function bindUpdate() {
  const b = document.getElementById('updBtn');
  if (b) b.onclick = () => { toast(t('updateHow'), 5000); openExternal(APK_URL); };
}

// ---------------------------------------------------------------- router
function route() {
  if (S.leave) { const f = S.leave; S.leave = null; f(); }
  if (!hasLicense()) return viewActivate();
  const h = location.hash.replace(/^#\/?/, '').split('?')[0];
  const parts = h.split('/').map(decodeURIComponent);
  if (parts[0] === 'color' && parts[1] && parts[2]) return viewColor(parts[1], parts[2]);
  if (parts[0] === 'gallery') return viewGallery();
  if (parts[0] === 'settings') return viewSettings();
  return viewLibrary();
}

function go(hash) {
  if (location.hash === hash) route();
  else location.hash = hash;
}

function navBar(active) {
  const item = (id, hash, icon, label) =>
    `<a href="${hash}" class="nav-item${active === id ? ' on' : ''}" ${active === id ? 'aria-current="page"' : ''} data-nav="${id}">${icon}<span>${label}</span></a>`;
  return `<nav class="bottom-nav">
    ${item('library', '#/', ICON.grid, t('library'))}
    ${item('gallery', '#/gallery', ICON.heart, t('myArt'))}
    ${item('settings', '#/settings', ICON.gear, t('settings'))}
  </nav>`;
}

function bindNav() {
  const s = app.querySelector('[data-nav="settings"]');
  if (s && S.lock) {
    s.addEventListener('click', async (e) => {
      e.preventDefault();
      if (await parentGate()) { S.gatePassed = Date.now(); go('#/settings'); }
    });
  }
}

function header() {
  const other = getLang() === 'ar' ? 'en' : 'ar';
  return `<header class="app-header">
    <div class="brand"><span class="brand-logo">${ICON.logo}</span><span class="brand-name">${t('appName')}</span></div>
    <button class="pill-btn" id="langBtn" type="button" aria-label="${other === 'en' ? 'English' : 'العربية'}">${other === 'en' ? 'EN' : 'ع'}</button>
  </header>`;
}

function bindHeader() {
  const b = document.getElementById('langBtn');
  if (b) b.onclick = () => { setLang(getLang() === 'ar' ? 'en' : 'ar'); route(); };
  bindNav();
  bindUpdate();
}

// ---------------------------------------------------------------- activation
function viewActivate(msg) {
  const other = getLang() === 'ar' ? 'en' : 'ar';
  app.innerHTML = `
  <div class="page activate">
    <header class="app-header">
      <div class="brand"><span class="brand-logo">${ICON.logo}</span><span class="brand-name">${t('appName')}</span></div>
      <button class="pill-btn" id="langBtn" type="button">${other === 'en' ? 'EN' : 'ع'}</button>
    </header>
    <main class="page-body narrow">
      <section class="box act-box">
        <span class="act-ico">${ICON.key}</span>
        <h1>${t('activateTitle')}</h1>
        <p>${t('activateText')}</p>
        <form id="actForm" class="form">
          <label for="actKey">${t('keyLabel')}</label>
          <input id="actKey" class="key-input" type="text" dir="ltr" inputmode="text" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="DC-XXXX-XXXX-XXXX" maxlength="17" required>
          <p class="act-err" id="actErr" role="alert">${msg ? esc(msg) : ''}</p>
          <button class="btn" type="submit" id="actBtn">${t('activate')}</button>
        </form>
      </section>
      ${developerCard()}
      <p class="act-foot">${t('getKey')}</p>
    </main>
  </div>`;
  document.getElementById('langBtn').onclick = () => { setLang(other); viewActivate(); };
  bindDeveloperCard();
  const input = document.getElementById('actKey');
  input.oninput = () => {
    const pos = input.value.length;
    input.value = formatKey(input.value);
    if (pos >= input.value.length) input.setSelectionRange(input.value.length, input.value.length);
  };
  document.getElementById('actForm').onsubmit = async (e) => {
    e.preventDefault();
    const btn = document.getElementById('actBtn');
    btn.disabled = true;
    btn.textContent = t('checking');
    const res = await activate(input.value);
    btn.disabled = false;
    btn.textContent = t('activate');
    if (res.ok) {
      toast(t('activated'));
      route();
      return;
    }
    document.getElementById('actErr').textContent =
      res.reason === 'format' ? t('keyFormat') : res.reason === 'offline' ? t('keyOffline') : t('keyInvalid');
  };
}

// ---------------------------------------------------------------- library
function viewLibrary() {
  const modes = [['kids', t('kids')], ['adults', t('adults')], ['all', t('all')]];
  const items = [];
  for (const p of S.packs) for (const it of p.items) items.push({ pack: p, item: it });
  const visible = items.filter(({ item }) => S.mode === 'all' || item.level === S.mode || item.category === 'mine');
  const cats = ['all', ...new Set(visible.map(({ item }) => item.category))];
  if (!cats.includes(S.cat)) S.cat = 'all';
  const shown = visible.filter(({ item }) => S.cat === 'all' || item.category === S.cat);

  app.innerHTML = `
  <div class="page">
    ${header()}
    <main class="page-body">
      ${updateBanner()}
      <h1 class="hello">${t('whatToColor')}</h1>
      <div class="segmented" role="group" aria-label="${t('mode')}">
        ${modes.map(([id, label]) => `<button type="button" data-mode="${id}" class="${S.mode === id ? 'on' : ''}" aria-pressed="${S.mode === id}">${label}</button>`).join('')}
      </div>
      <div class="chips" role="group">
        ${cats.map((c) => `<button type="button" class="chip${S.cat === c ? ' on' : ''}" data-cat="${esc(c)}" aria-pressed="${S.cat === c}">${c === 'all' ? t('all') : esc(t('categories.' + c) || c)}</button>`).join('')}
      </div>
      <div class="cards">
        <button type="button" class="card add-card blank-card" id="blankBtn"><div class="card-img">${ICON.page}</div><div class="card-title">${t('blankPage')}</div></button>
        ${shown.map(({ pack, item }) => {
          const w = S.works.get(workKey(pack.id, item.id));
          const img = w ? workThumb(w) : thumbUrl(item);
          return `<a class="card" href="#/color/${encodeURIComponent(pack.id)}/${encodeURIComponent(item.id)}">
            <div class="card-img${w ? ' has-work' : ''}"><img src="${esc(img)}" alt="" loading="lazy"></div>
            <div class="card-title">${esc(L(item.name))}</div>
            <div class="card-meta"><span class="lvl ${item.level}">${t('levels.' + item.level)}</span>${w ? `<span class="badge">${t('continueArt')}</span>` : ''}</div>
          </a>`;
        }).join('') || `<p class="empty">${t('loading')}</p>`}
        <a class="card add-card" href="#/settings?import"><div class="card-img">${ICON.plus}</div><div class="card-title">${t('importImage')}</div></a>
      </div>
    </main>
    ${navBar('library')}
  </div>`;
  bindHeader();
  app.querySelectorAll('[data-mode]').forEach((b) => b.onclick = () => {
    S.mode = b.dataset.mode; lsSet('dc.mode', S.mode); viewLibrary();
  });
  app.querySelectorAll('[data-cat]').forEach((b) => b.onclick = () => { S.cat = b.dataset.cat; viewLibrary(); });
  document.getElementById('blankBtn').onclick = createBlankPage;
  const imp = app.querySelector('a[href="#/settings?import"]');
  if (imp && S.lock) imp.addEventListener('click', async (e) => {
    e.preventDefault();
    if (await parentGate()) { S.gatePassed = Date.now(); go('#/settings?import'); }
  });
}

// ---------------------------------------------------------------- coloring
async function viewColor(packId, itemId) {
  const found = findItem(packId, itemId);
  if (!found) {
    if (!S.packs.length) return; // still loading; route() runs again after load
    toast(t('loadFail'));
    return go('#/');
  }
  const { pack, item } = found;
  const key = workKey(pack.id, item.id);
  const toolMode = S.mode === 'kids' ? 'kids' : 'adults';
  const tools = TOOL_ORDER[toolMode];

  app.innerHTML = `
  <div class="color-view" data-mode="${toolMode}">
    <div class="topbar">
      <a class="icon-btn" href="#/" aria-label="${t('back')}">${ICON.back}</a>
      <h1 class="title">${esc(L(item.name))}</h1>
      <button class="icon-btn" id="undoBtn" type="button" aria-label="${t('undo')}" title="${t('undo')}" disabled>${ICON.undo}</button>
      <button class="icon-btn" id="redoBtn" type="button" aria-label="${t('redo')}" title="${t('redo')}" disabled>${ICON.redo}</button>
      <button class="icon-btn" id="numBtn" type="button" aria-label="${t('byNumber')}" title="${t('byNumber')}" aria-pressed="false" hidden>${ICON.hash}</button>
      <button class="icon-btn" id="moreBtn" type="button" aria-label="${t('more')}" title="${t('more')}" aria-haspopup="menu" aria-expanded="false">${ICON.more}</button>
      <button class="icon-btn primary" id="saveBtn" type="button" aria-label="${t('download')}" title="${t('download')}">${ICON.download}</button>
      <div class="menu" id="moreMenu" role="menu" hidden>
        <button type="button" role="menuitemcheckbox" id="paperBtn" aria-checked="false">${ICON.moon}<span>${t('darkPaper')}</span></button>
        <button type="button" role="menuitem" id="videoBtn">${ICON.film}<span>${t('timelapse')}</span></button>
        <button type="button" role="menuitem" id="clearBtn" class="danger">${ICON.trash}<span>${t('clear')}</span></button>
      </div>
    </div>
    <div class="stage" id="stage">
      <div class="viewport" id="viewport"><div class="loading" id="loadMsg">${t('loading')}</div></div>
      <div class="ref" id="ref" hidden>
        <button type="button" class="ref-toggle" id="refToggle" aria-label="${t('reference')}"><canvas id="refCanvas"></canvas></button>
        <div class="ref-big" id="refBig" hidden>
          <div class="ref-big-head"><span>${t('refHint')}</span><button type="button" class="icon-btn small" id="refClose" aria-label="${t('cancel')}">${ICON.close}</button></div>
          <canvas id="refBigCanvas"></canvas>
        </div>
      </div>
      <div class="num-left" id="numLeft" hidden></div>
      <button class="icon-btn fit-btn" id="fitBtn" type="button" aria-label="${t('zoomReset')}" title="${t('zoomReset')}">${ICON.fit}</button>
    </div>
    <div class="panel">
      <div class="tools" role="toolbar" aria-label="tools">
        ${tools.map((id) => `<button type="button" class="tool" data-tool="${id}" aria-pressed="false"><span class="tool-ico">${TOOL_ICONS[id]}</span><span class="tool-label">${t('tools.' + id)}</span></button>`).join('')}
      </div>
      <div class="options" id="fillStyles" role="group" aria-label="${t('fillStyle')}" hidden>
        ${FILL_STYLES.map((f) => `<button type="button" class="opt" data-fs="${f}" aria-pressed="false"><canvas width="28" height="28" data-prev="${f}" aria-hidden="true"></canvas><span>${t('fills.' + f)}</span></button>`).join('')}
      </div>
      <div class="options stickers" id="stickers" role="group" aria-label="${t('tools.sticker')}" hidden>
        ${STICKERS.map((s) => `<button type="button" class="stk" data-stk="${s.id}" aria-label="${s.id}" aria-pressed="false"><img src="${stickerUrl(s.id)}" alt=""></button>`).join('')}
      </div>
      <div class="swatches" id="swatches"></div>
      <div class="sliders">
        <label class="slider" id="sizeRow"><span>${t('size')}</span><input type="range" id="size" min="2" max="120" value="28"><span class="size-dot" id="sizeDot"></span></label>
        ${toolMode === 'adults' ? `<label class="slider"><span>${t('opacity')}</span><input type="range" id="opacity" min="10" max="100" value="100"><output id="opOut">100%</output></label>` : ''}
        <div class="sym" role="group" aria-label="${t('mirror')}">
          <span>${t('mirror')}</span>
          ${[1, 2, 4, 8].map((n) => `<button type="button" data-sym="${n}" class="${n === 1 ? 'on' : ''}" aria-pressed="${n === 1}">${n === 1 ? t('off') : n}</button>`).join('')}
        </div>
        <label class="switch"><input type="checkbox" id="lines" checked><span class="switch-ui" aria-hidden="true"></span><span>${t('stayInLines')}</span></label>
      </div>
    </div>
  </div>`;

  const $ = (id) => document.getElementById(id);
  const viewport = $('viewport');
  const engine = new ColoringEngine(viewport);
  S.engine = engine;
  engine.penOnly = S.penOnly;
  let alive = true;

  const st = {
    tool: 'fill',
    color: ls('dc.color', '#3A86FF'),
    size: Number(ls('dc.size.' + toolMode, toolMode === 'kids' ? 34 : 20)),
    fill: 'solid',
    sticker: null,
    neonTipShown: false,
    numbers: null,       // color-by-number data when that mode is on
    refImg: null,
    celebrated: false,
    frames: 0
  };

  function setTool(id) {
    if (id === 'picker' && st.tool !== 'picker') st.prevTool = st.tool;
    st.tool = id;
    engine.tool = id;
    app.querySelectorAll('.tool').forEach((b) => {
      const on = b.dataset.tool === id;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on);
    });
    $('sizeRow').classList.toggle('dim', id === 'fill' || id === 'picker');
    $('fillStyles').hidden = id !== 'fill' || !!st.numbers;
    $('stickers').hidden = id !== 'sticker';
    $('swatches').hidden = id === 'sticker';
    if (id === 'sticker' && !st.sticker) pickSticker(STICKERS[0].id);
    renderSwatches();
    if (id === 'neon' && !engine.dark && !st.neonTipShown) { st.neonTipShown = true; toast(t('tipNeon')); }
    if (id === 'picker') toast(t('eyedropper'));
  }

  async function pickSticker(id) {
    st.sticker = id;
    app.querySelectorAll('.stk').forEach((b) => { const on = b.dataset.stk === id; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    engine.sticker = await stickerImage(id);
  }

  function setFillStyle(f) {
    st.fill = f;
    engine.fillStyle = f;
    app.querySelectorAll('[data-fs]').forEach((b) => { const on = b.dataset.fs === f; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  }

  function drawFillPreviews() {
    app.querySelectorAll('canvas[data-prev]').forEach((c) => {
      const x = c.getContext('2d');
      const f = c.dataset.prev;
      x.clearRect(0, 0, 28, 28);
      x.save();
      x.beginPath(); x.arc(14, 14, 13, 0, Math.PI * 2); x.clip();
      if (f === 'solid') x.fillStyle = st.color;
      else if (f === 'gradient') {
        const g = x.createRadialGradient(10, 9, 0, 14, 14, 16);
        g.addColorStop(0, '#fff'); g.addColorStop(0.5, st.color); g.addColorStop(1, '#1E1442');
        x.fillStyle = g;
      } else {
        x.setTransform(0.45, 0, 0, 0.45, 0, 0);
        x.fillStyle = fillPattern(x, f, st.color, false);
      }
      x.fillRect(0, 0, 70, 70);
      x.restore();
    });
  }

  function setColor(c, remember) {
    st.color = c.toLowerCase();
    engine.color = st.color;
    lsSet('dc.color', st.color);
    if (remember) {
      S.recent = [st.color, ...S.recent.filter((x) => x !== st.color)].slice(0, 8);
      lsSet('dc.recent', JSON.stringify(S.recent));
    }
    renderSwatches();
    updateSizeDot();
    drawFillPreviews();
  }

  function renderSwatches() {
    if (st.numbers) {
      $('swatches').innerHTML = st.numbers.palette.map((c, i) =>
        `<button type="button" class="sw num${c.toLowerCase() === st.color ? ' on' : ''}" data-c="${c}" style="--c:${c}" aria-label="${i + 1}"><b>${i + 1}</b></button>`).join('');
      $('swatches').querySelectorAll('[data-c]').forEach((b) => b.onclick = () => setColor(b.dataset.c, false));
      return;
    }
    const pal = paletteFor(st.tool);
    const recent = S.recent.filter((c) => !pal.includes(c.toUpperCase()) && !pal.includes(c));
    const sw = (c) => `<button type="button" class="sw${c.toLowerCase() === st.color ? ' on' : ''}" data-c="${c}" style="--c:${c}" aria-label="${c}"></button>`;
    $('swatches').innerHTML = `
      ${pal.map(sw).join('')}
      ${recent.length ? `<span class="sw-sep" aria-hidden="true"></span>${recent.map(sw).join('')}` : ''}
      <label class="sw custom" title="${t('customColor')}" style="--c:${st.color}"><input type="color" id="customColor" value="${st.color}" aria-label="${t('customColor')}"><span aria-hidden="true">+</span></label>`;
    $('swatches').querySelectorAll('[data-c]').forEach((b) => b.onclick = () => setColor(b.dataset.c, false));
    const cc = $('customColor');
    cc.oninput = () => { st.color = cc.value; engine.color = cc.value; cc.parentElement.style.setProperty('--c', cc.value); updateSizeDot(); };
    cc.onchange = () => setColor(cc.value, true);
  }

  function updateSizeDot() {
    const d = Math.max(4, Math.min(40, st.size * 0.4));
    $('sizeDot').style.cssText = `width:${d}px;height:${d}px;background:${st.color}`;
  }

  function updateHistory() {
    $('undoBtn').disabled = !engine.canUndo();
    $('redoBtn').disabled = !engine.canRedo();
  }

  // ---- color by number
  function refreshNumbers() {
    if (!st.numbers) return;
    const left = drawNumbers(engine, st.numbers);
    $('numLeft').hidden = false;
    $('numLeft').textContent = left ? `${t('left')}: ${left}` : t('wellDone');
    if (left === 0 && !st.numbersDone) { st.numbersDone = true; celebrate(); }
  }

  async function toggleNumbers() {
    if (st.numbers) {
      st.numbers = null;
      engine.nums.getContext('2d').clearRect(0, 0, engine.W, engine.H);
      $('numLeft').hidden = true;
      $('numBtn').classList.remove('on');
      $('numBtn').setAttribute('aria-pressed', 'false');
      setTool(st.tool);
      return;
    }
    $('loadMsg') && ($('loadMsg').hidden = false);
    toast(t('preparing'));
    await nextFrame();
    st.numbers = st.numbersCache || (st.numbersCache = buildNumbers(engine, st.refImg));
    st.numbersDone = false;
    $('numBtn').classList.add('on');
    $('numBtn').setAttribute('aria-pressed', 'true');
    setFillStyle('solid');
    setTool('fill');
    setColor(st.numbers.palette[0], false);
    refreshNumbers();
  }

  // ---- celebration
  function celebrate() {
    confetti($('stage'));
    cheer();
    toast(t('wellDone'), 3000);
  }

  // ---- controls
  app.querySelectorAll('.tool').forEach((b) => b.onclick = () => setTool(b.dataset.tool));
  app.querySelectorAll('[data-fs]').forEach((b) => b.onclick = () => setFillStyle(b.dataset.fs));
  app.querySelectorAll('[data-stk]').forEach((b) => b.onclick = () => pickSticker(b.dataset.stk));
  app.querySelectorAll('[data-sym]').forEach((b) => b.onclick = () => {
    engine.sym = Number(b.dataset.sym);
    app.querySelectorAll('[data-sym]').forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
  });
  const sizeIn = $('size');
  sizeIn.value = st.size;
  engine.size = st.size;
  sizeIn.oninput = () => { st.size = Number(sizeIn.value); engine.size = st.size; updateSizeDot(); lsSet('dc.size.' + toolMode, st.size); };
  if ($('opacity')) {
    $('opacity').oninput = () => { engine.opacity = Number($('opacity').value) / 100; $('opOut').textContent = $('opacity').value + '%'; };
  }
  $('lines').onchange = () => { engine.stayInLines = $('lines').checked; };
  $('undoBtn').onclick = () => engine.undo();
  $('redoBtn').onclick = () => engine.redo();
  $('fitBtn').onclick = () => engine.fit();
  $('numBtn').onclick = toggleNumbers;

  const menu = $('moreMenu');
  const closeMenu = () => { menu.hidden = true; $('moreBtn').setAttribute('aria-expanded', 'false'); };
  $('moreBtn').onclick = (e) => {
    e.stopPropagation();
    menu.hidden = !menu.hidden;
    $('moreBtn').setAttribute('aria-expanded', String(!menu.hidden));
  };
  const onDocClick = (e) => { if (!menu.hidden && !menu.contains(e.target)) closeMenu(); };
  document.addEventListener('click', onDocClick);

  $('paperBtn').onclick = () => {
    engine.setDark(!engine.dark);
    $('paperBtn').setAttribute('aria-checked', engine.dark);
    $('paperBtn').classList.toggle('on', engine.dark);
    if (st.numbers) refreshNumbers();
    closeMenu();
    dirty = true;
    scheduleSave();
  };
  $('clearBtn').onclick = async () => {
    closeMenu();
    if (!(await parentGate())) return;
    if (await confirmBox(t('clearConfirm'))) engine.clearAll();
  };
  $('videoBtn').onclick = () => { closeMenu(); saveNow().then(() => showTimelapse(key, L(item.name))); };
  $('saveBtn').onclick = async () => {
    const blob = await engine.exportPNG();
    await saveNow();
    const name = `dream-colors-${String(item.id).replace(/[^\w-]+/g, '') || 'art'}-${Date.now().toString(36)}.png`;
    await deliver(blob, name);
  };

  engine.onHistory = updateHistory;
  engine.onPick = (hex) => { setColor(hex, true); if (st.prevTool) { setTool(st.prevTool); st.prevTool = null; } };

  // ---- autosave + time-lapse frames + celebration
  let saveTimer = 0;
  let dirty = false;
  async function saveNow() {
    clearTimeout(saveTimer);
    if (!dirty || !engine.W) return;
    dirty = false;
    try {
      if (engine.isBlank()) {
        await store.del('works', key);
        S.works.delete(key);
        return;
      }
      const [paint, thumb] = await Promise.all([engine.exportPaint(), engine.thumbnail()]);
      const rec = { key, packId: pack.id, itemId: item.id, name: item.name, paint, thumb, dark: engine.dark, updated: Date.now(), celebrated: st.celebrated };
      await store.put('works', rec);
      S.works.set(key, rec);
    } catch (e) { console.warn('save failed', e); }
  }
  // one time-lapse frame after each change (at most ~3 a second)
  let frameTimer = 0;
  function scheduleFrame() {
    if (frameTimer || st.frames >= MAX_FRAMES) return;
    frameTimer = setTimeout(async () => {
      frameTimer = 0;
      if (!engine.W) return;
      try {
        const frame = await engine.toBlob(engine.composite(540), 'image/jpeg', 0.8);
        await addFrame(key, frame);
        st.frames++;
      } catch (e) { console.warn('frame failed', e); }
    }, 300);
  }
  function scheduleSave() {
    dirty = true;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 900);
  }
  let covTimer = 0;
  engine.onCommit = () => {
    scheduleSave();
    scheduleFrame();
    if (st.numbers) refreshNumbers();
    clearTimeout(covTimer);
    covTimer = setTimeout(() => {
      if (!alive || st.celebrated || st.numbers) return;
      if (engine.coverage() >= 0.92) { st.celebrated = true; celebrate(); dirty = true; scheduleSave(); }
    }, 500);
  };

  // ---- keyboard
  const onKey = (e) => {
    if (e.target && /input|textarea/i.test(e.target.tagName) && e.target.type !== 'range') return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); engine.undo(); }
    else if (mod && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) { e.preventDefault(); engine.redo(); }
    else if (e.key === '[' || e.key === ']') {
      st.size = Math.max(2, Math.min(120, st.size + (e.key === ']' ? 4 : -4)));
      sizeIn.value = st.size; engine.size = st.size; updateSizeDot();
    } else if (e.key === '0') engine.fit();
    else if (e.key === 'Escape') closeMenu();
  };
  window.addEventListener('keydown', onKey);
  const onHide = () => { if (document.visibilityState === 'hidden') saveNow(); };
  document.addEventListener('visibilitychange', onHide);
  window.addEventListener('pagehide', saveNow);

  S.leave = () => {
    alive = false;
    saveNow();
    window.removeEventListener('keydown', onKey);
    document.removeEventListener('visibilitychange', onHide);
    document.removeEventListener('click', onDocClick);
    window.removeEventListener('pagehide', saveNow);
    engine.destroy();
    if (S.engine === engine) S.engine = null;
  };

  setTool(st.tool);
  setFillStyle('solid');
  setColor(st.color, false);
  updateSizeDot();

  // ---- load the drawing
  try {
    let [line, color] = await Promise.all([lineImage(item), colorImage(item).catch(() => null)]);
    if (!alive) return;
    if (!item.art) {
      const cacheKey = key;
      if (S.lineCache.has(cacheKey)) {
        const c = S.lineCache.get(cacheKey);
        color = color || c.color; line = c.line;
      } else if (!color && isColorful(line)) {
        // a colored picture: draw the coloring page from it, keep the picture as the reference
        $('loadMsg').textContent = t('converting');
        await nextFrame();
        const src = line;
        line = toLineArt(src);
        color = color || src;
        S.lineCache.set(cacheKey, { line, color });
      }
    }
    if (!alive) return;
    $('loadMsg')?.remove();
    engine.setLineArt(line);
    const saved = S.works.get(key);
    if (saved && saved.paint) {
      const url = URL.createObjectURL(saved.paint);
      try {
        const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
        if (!alive) return;
        await engine.loadPaint(img);
      } finally { URL.revokeObjectURL(url); }
      if (saved.dark) { engine.setDark(true); $('paperBtn').setAttribute('aria-checked', 'true'); $('paperBtn').classList.add('on'); }
      st.celebrated = !!saved.celebrated;
    }
    try { st.frames = await frameCount(key); } catch (e) { st.frames = 0; }
    if (!alive) return;
    if (color) {
      st.refImg = color;
      setupReference(color);
      $('numBtn').hidden = false;
    }
  } catch (e) {
    console.error(e);
    if (alive) viewport.innerHTML = `<div class="loading">${t('loadFail')}</div>`;
  }

  function setupReference(img) {
    const ref = $('ref');
    ref.hidden = false;
    const small = $('refCanvas'), big = $('refBigCanvas');
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    const ks = 200 / Math.max(iw, ih), kb = 760 / Math.max(iw, ih);
    small.width = Math.round(iw * ks); small.height = Math.round(ih * ks);
    big.width = Math.round(iw * kb); big.height = Math.round(ih * kb);
    for (const [c, k] of [[small, ks], [big, kb]]) {
      const x = c.getContext('2d', { willReadFrequently: c === big });
      x.imageSmoothingQuality = 'high';
      x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      x.drawImage(img, 0, 0, iw * k, ih * k);
    }
    $('refToggle').onclick = () => { $('refBig').hidden = !$('refBig').hidden; };
    $('refClose').onclick = () => { $('refBig').hidden = true; };
    big.onclick = (e) => {
      const r = big.getBoundingClientRect();
      const x = Math.floor((e.clientX - r.left) / r.width * big.width);
      const y = Math.floor((e.clientY - r.top) / r.height * big.height);
      try {
        const d = big.getContext('2d').getImageData(x, y, 1, 1).data;
        setColor('#' + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join(''), true);
        $('refBig').hidden = true;
      } catch (err) { console.warn(err); }
    };
  }
}

// ---------------------------------------------------------------- time-lapse
async function showTimelapse(key, title) {
  const frames = await getFrames(key);
  if (frames.length < 2) { toast(t('noVideo')); return; }
  const m = modal(`
    <div class="modal-head">${ICON.film}<h2>${esc(title)}</h2><button type="button" class="icon-btn small" id="tlClose" aria-label="${t('cancel')}">${ICON.close}</button></div>
    <canvas id="tlCanvas" class="tl-canvas"></canvas>
    <div class="row-btns">
      <button class="btn ghost" type="button" id="tlPlay">${ICON.play}${t('replay')}</button>
      <button class="btn" type="button" id="tlSave">${ICON.download}${t('saveVideo')}</button>
    </div>`, 'video');
  const cv = m.el.querySelector('#tlCanvas');
  const imgs = await Promise.all(frames.map((b) => createImageBitmap(b)));
  cv.width = imgs[0].width; cv.height = imgs[0].height;
  const ctx = cv.getContext('2d');
  const fps = Math.max(4, Math.min(12, Math.round(imgs.length / 6)));
  let timer = 0;
  const play = () => new Promise((resolve) => {
    clearInterval(timer);
    let i = 0;
    ctx.drawImage(imgs[0], 0, 0);
    timer = setInterval(() => {
      i++;
      if (i < imgs.length) ctx.drawImage(imgs[i], 0, 0);
      else if (i > imgs.length + fps * 1.5) { clearInterval(timer); resolve(); }
    }, 1000 / fps);
  });
  play();
  m.el.querySelector('#tlPlay').onclick = play;
  m.el.querySelector('#tlClose').onclick = () => { clearInterval(timer); m.close(); };
  m.el.querySelector('#tlSave').onclick = async () => {
    if (!window.MediaRecorder || !cv.captureStream) { toast(t('noRecorder')); return; }
    const types = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
    const type = types.find((x) => MediaRecorder.isTypeSupported(x));
    if (!type) { toast(t('noRecorder')); return; }
    const btn = m.el.querySelector('#tlSave');
    btn.disabled = true;
    btn.textContent = t('recording');
    const rec = new MediaRecorder(cv.captureStream(30), { mimeType: type, videoBitsPerSecond: 4_000_000 });
    const chunks = [];
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    const stopped = new Promise((r) => { rec.onstop = r; });
    rec.start(250);
    await play();
    rec.stop();
    await stopped;
    const blob = new Blob(chunks, { type: type.split(';')[0] });
    btn.disabled = false;
    btn.innerHTML = `${ICON.download}${t('saveVideo')}`;
    await deliver(blob, `dream-colors-${Date.now().toString(36)}.${type.includes('mp4') ? 'mp4' : 'webm'}`);
  };
}

// ---------------------------------------------------------------- gallery
async function viewGallery() {
  await refreshWorks();
  const works = [...S.works.values()].sort((a, b) => b.updated - a.updated);
  app.innerHTML = `
  <div class="page">
    ${header()}
    <main class="page-body">
      <h1 class="hello">${t('myArt')}</h1>
      ${works.length ? `<div class="cards">${works.map((w) => `
        <div class="card work">
          <a class="card-img" href="#/color/${encodeURIComponent(w.packId)}/${encodeURIComponent(w.itemId)}" aria-label="${t('continueArt')} ${esc(L(w.name))}"><img src="${workThumb(w)}" alt=""></a>
          <div class="card-title">${esc(L(w.name))}</div>
          <div class="card-actions">
            <a class="mini-btn" href="#/color/${encodeURIComponent(w.packId)}/${encodeURIComponent(w.itemId)}">${t('continueArt')}</a>
            <button type="button" class="mini-btn ghost" data-video="${esc(w.key)}" aria-label="${t('timelapse')}">${ICON.film}</button>
            <button type="button" class="mini-btn ghost" data-del="${esc(w.key)}" aria-label="${t('delete')}">${ICON.trash}</button>
          </div>
        </div>`).join('')}</div>` : `<p class="empty big">${t('emptyGallery')}</p>`}
    </main>
    ${navBar('gallery')}
  </div>`;
  bindHeader();
  app.querySelectorAll('[data-del]').forEach((b) => b.onclick = async () => {
    if (!(await parentGate())) return;
    if (!(await confirmBox(t('deleteConfirm')))) return;
    await store.del('works', b.dataset.del);
    await clearFrames(b.dataset.del).catch(() => {});
    viewGallery();
  });
  app.querySelectorAll('[data-video]').forEach((b) => b.onclick = () => {
    const w = S.works.get(b.dataset.video);
    showTimelapse(b.dataset.video, w ? L(w.name) : '');
  });
}

// ---------------------------------------------------------------- settings
async function viewSettings() {
  if (S.lock && !(S.gatePassed && Date.now() - S.gatePassed < 60000)) {
    if (!(await parentGate())) return go('#/');
    S.gatePassed = Date.now();
  }
  const userUrls = getUserPackUrls();
  const builtin = S.packs.filter((p) => p.source === 'builtin');
  const userPacks = S.packs.filter((p) => p.source === 'user');
  const openImport = location.hash.includes('import');
  const lic = getLicense();
  app.innerHTML = `
  <div class="page">
    ${header()}
    <main class="page-body settings">
      ${updateBanner()}
      <h1 class="hello">${t('settings')}</h1>

      ${developerCard()}

      <section class="box" id="importBox">
        <h2>${t('importImage')}</h2>
        <p class="hint">${t('importHint')}</p>
        <form id="importForm" class="form">
          <label>${t('importName')}<input type="text" id="impName" required maxlength="40"></label>
          <label>${t('importLine')}<input type="file" id="impLine" accept="image/*" required></label>
          <label>${t('importColor')}<input type="file" id="impColor" accept="image/*"></label>
          <button class="btn" type="submit">${ICON.image}${t('importGo')}</button>
        </form>
      </section>

      <section class="box">
        <h2>${t('language')}</h2>
        <div class="segmented">
          <button type="button" data-lang="ar" class="${getLang() === 'ar' ? 'on' : ''}" aria-pressed="${getLang() === 'ar'}">العربية</button>
          <button type="button" data-lang="en" class="${getLang() === 'en' ? 'on' : ''}" aria-pressed="${getLang() === 'en'}">English</button>
        </div>
        <label class="switch row"><input type="checkbox" id="penOnly" ${S.penOnly ? 'checked' : ''}><span class="switch-ui" aria-hidden="true"></span><span>${t('penOnly')}</span></label>
        <label class="switch row"><input type="checkbox" id="lockSw" ${S.lock ? 'checked' : ''}><span class="switch-ui" aria-hidden="true"></span><span>${t('parentLock')}</span></label>
      </section>

      <section class="box">
        <h2>${t('packs')}</h2>
        <ul class="pack-list">
          ${builtin.map((p) => `<li><span>${esc(L(p.name))}</span><small>${p.items.length} ${t('items')} · ${t('builtIn')}</small></li>`).join('')}
          ${userUrls.map((u) => {
            const p = userPacks.find((x) => x.url === new URL(u, location.href).href);
            return `<li><span>${p ? esc(L(p.name)) : esc(u)}</span><small>${p ? p.items.length + ' ' + t('items') : t('loadFail')}</small><button type="button" class="mini-btn ghost" data-rm="${esc(u)}">${t('remove')}</button></li>`;
          }).join('')}
        </ul>
        <form id="packForm" class="form inline">
          <label class="grow">${t('addPack')}<input type="url" id="packUrl" placeholder="${t('packUrlPh')}" dir="ltr" required></label>
          <button class="btn" type="submit">${t('add')}</button>
        </form>
      </section>

      <section class="box about">
        <span class="brand-logo big">${ICON.logo}</span>
        <div class="grow">
          <strong>${t('appName')}</strong>
          <p>${t('about')}</p>
          <p class="hint">${t('version')}: <span dir="ltr">${S.build ? '1.' + S.build : 'web'}</span>${lic ? ` · ${t('keyLabel')}: <span dir="ltr">${esc(lic.k)}</span>` : ''}</p>
        </div>
        ${isNative() ? `<button class="btn ghost" id="checkUpd" type="button">${ICON.refresh}${t('checkUpdate')}</button>` : ''}
        ${S.installPrompt ? `<button class="btn" id="installBtn" type="button">${t('install')}</button>` : ''}
      </section>
    </main>
    ${navBar('settings')}
  </div>`;
  bindHeader();
  bindDeveloperCard();
  if (openImport) document.getElementById('importBox').scrollIntoView({ block: 'start' });

  app.querySelectorAll('[data-lang]').forEach((b) => b.onclick = () => { setLang(b.dataset.lang); viewSettings(); });
  document.getElementById('penOnly').onchange = (e) => { S.penOnly = e.target.checked; lsSet('dc.penOnly', S.penOnly ? '1' : '0'); };
  document.getElementById('lockSw').onchange = async (e) => {
    const on = e.target.checked;
    if (on && !(await parentGate(true))) { e.target.checked = false; return; }
    S.lock = on;
    lsSet('dc.lock', on ? '1' : '0');
    S.gatePassed = Date.now();
    toast(on ? t('lockOn') : t('lockOff'));
  };
  app.querySelectorAll('[data-rm]').forEach((b) => b.onclick = async () => {
    setUserPackUrls(getUserPackUrls().filter((u) => u !== b.dataset.rm));
    await reloadPacks();
    viewSettings();
  });
  document.getElementById('packForm').onsubmit = async (e) => {
    e.preventDefault();
    const url = document.getElementById('packUrl').value.trim();
    try {
      await loadPack(url);
      const list = getUserPackUrls();
      if (!list.includes(url)) list.push(url);
      setUserPackUrls(list);
      await reloadPacks();
      toast(t('packAdded'));
      viewSettings();
    } catch (err) {
      console.warn(err);
      toast(t('packBad'));
    }
  };
  document.getElementById('importForm').onsubmit = async (e) => {
    e.preventDefault();
    const name = document.getElementById('impName').value.trim();
    const line = document.getElementById('impLine').files[0];
    const color = document.getElementById('impColor').files[0] || null;
    if (!name || !line) return;
    const id = 'm' + Date.now().toString(36);
    await store.put('mine', { id, name, line, color, created: Date.now() });
    await reloadPacks();
    go(`#/color/mine/${id}`);
  };
  const cu = document.getElementById('checkUpd');
  if (cu) cu.onclick = async () => {
    await checkUpdate();
    if (S.update) viewSettings();
    else toast(t('upToDate'));
  };
  const ib = document.getElementById('installBtn');
  if (ib) ib.onclick = async () => { S.installPrompt.prompt(); S.installPrompt = null; };
}

// ---------------------------------------------------------------- boot
async function reloadPacks() {
  S.packs = await loadAllPacks();
}

window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); S.installPrompt = e; });
window.addEventListener('hashchange', route);

async function boot() {
  applyDir();
  route();
  await Promise.all([reloadPacks(), refreshWorks()]);
  route();
  if ('serviceWorker' in navigator && location.protocol === 'https:' && !isNative()) {
    navigator.serviceWorker.register('sw.js').catch((e) => console.warn('sw', e));
  }
  // a key that was switched off stops working
  if (hasLicense()) {
    verify().then((ok) => { if (!ok) { toast(t('keyRevoked'), 4000); route(); } });
  }
  checkUpdate().then(() => {
    if (S.update && !location.hash.startsWith('#/color')) route();
  });
}

boot();

// exposed for automated tests
window.__dc = S;
