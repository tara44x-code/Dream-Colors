// Dream Colors — app shell: library, coloring screen, gallery, settings
import { t, L, getLang, setLang, applyDir } from './i18n.js';
import { ColoringEngine } from './engine.js';
import { TOOL_ORDER, TOOL_ICONS, FILL_STYLES, paletteFor, fillPattern, lighten, shade } from './brushes.js';
import {
  loadAllPacks, loadPack, lineImage, colorImage, thumbUrl, warmThumbs,
  getUserPackUrls, setUserPackUrls
} from './packs.js';
import { store, workKey, addFrame, frameCount, getFrames, clearFrames } from './store.js';
import { classify, isPhoto, toLineArt } from './lineart.js';
import { buildNumbers, drawNumbers } from './numbers.js';
import { confetti, cheer } from './effects.js';
import { STICKERS, stickerUrl, stickerImage } from './stickers.js';
import { mountPicker } from './colorpicker.js';
import { pdfFromCanvas } from './pdf.js';
import { installBundle, applyPending, keepLiveBundle } from './updater.js';

const REPO_URL = 'https://github.com/tara44x-code/Dream-Colors';
const APK_URL = REPO_URL + '/releases/latest/download/DreamColors.apk';
const RELEASE_API = 'https://api.github.com/repos/tara44x-code/Dream-Colors/releases/latest';
const MAX_FRAMES = 500;
// Arabic fonts for word stickers (from Google Fonts; without internet the phone's font is used)
const FONTS = [
  { id: 'Baloo Bhaijaan 2', label: 'بالو' },
  { id: 'Lalezar', label: 'لاله‌زار' },
  { id: 'Reem Kufi', label: 'كوفي' },
  { id: 'Aref Ruqaa', label: 'رقعة' },
  { id: 'Amiri', label: 'أميري' },
  { id: 'Rakkas', label: 'رقّاص' },
  { id: 'Cairo', label: 'القاهرة' }
];

const app = document.getElementById('app');
const toastEl = document.getElementById('toast');

const S = {
  packs: [],
  works: new Map(),
  mode: ls('dc.mode', 'kids'),
  cat: 'all',
  penOnly: ls('dc.penOnly', '0') === '1',
  lock: ls('dc.lock', '0') === '1',
  unlocked: false,          // a grown-up opened the lock: lasts until the app is closed
  theme: ls('dc.theme', 'light'),
  recent: JSON.parse(ls('dc.recent', '[]') || '[]'),
  engine: null,
  installPrompt: null,
  build: null,
  update: null,
  lineCache: new Map()
};

function ls(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } }

function applyTheme() {
  const dark = S.theme === 'dark' || (S.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const m = document.querySelector('meta[name=theme-color]');
  if (m) m.content = dark ? '#0E0B1E' : '#5B3DF5';
}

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
  unlock: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/></svg>',
  compare: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 2v20"/><path d="M7 12l-2 0M19 12l-2 0"/></svg>',
  print: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6z"/></svg>',
  eye: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  layers: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/></svg>',
  share: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg>',
  pen: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
  swap: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4L3 8l4 4"/><path d="M3 8h14"/><path d="M17 20l4-4-4-4"/><path d="M21 16H7"/></svg>',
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
  // phones: open the share sheet (save to gallery, WhatsApp…)
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare) {
    try {
      const file = new File([blob], name, { type: blob.type });
      if (navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: t('appName') }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast(t('saved'));
}

const SITE_URL = 'https://tara44x-code.github.io/Dream-Colors/';

async function shareApp() {
  const text = `${t('shareText')}\n\n${t('shareWeb')}: ${SITE_URL}\n${t('shareApk')}: ${APK_URL}`;
  try {
    if (isNative() && window.Capacitor.Plugins.Share) { await window.Capacitor.Plugins.Share.share({ title: t('appName'), text }); return; }
    if (navigator.share) { await navigator.share({ title: t('appName'), text }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text); toast(t('copied')); }
  catch (e) { prompt(t('shareApp'), text); }
}

function welcome() {
  if (ls('dc.welcomed', '') === '1' || navigator.webdriver) return;   // automated test browsers skip it
  lsSet('dc.welcomed', '1');
  const m = modal(`
    <div class="welcome">
      <span class="brand-logo big">${ICON.logo}</span>
      <h2>${t('welcomeTitle')}</h2>
      <ul class="help-list">${t('helpItems').slice(0, 4).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      <button class="btn" type="button" id="wGo">${t('welcomeGo')}</button>
    </div>`, 'small');
  m.el.querySelector('#wGo').onclick = m.close;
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
  const opened = Date.now();
  // ignore the tap that ends a long press (it lands on the backdrop right after opening)
  wrap.addEventListener('click', (e) => { if (e.target === wrap && Date.now() - opened > 500) close(); });
  return { el: wrap.firstElementChild, close };
}

// Grown-up check before settings or deleting, when the parent lock is on
function isLocked() { return S.lock && !S.unlocked; }
function curMode() { return isLocked() ? 'kids' : S.mode; }

function parentGate(force) {
  if (!isLocked() && !force) return Promise.resolve(true);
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
      if (Number(m.el.querySelector('#gateIn').value) === a * b) { if (S.lock) S.unlocked = true; done(true); }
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
  await store.put('mine', { id, name: `${t('blankName')} ${mine + 1}`, line: blob, color: null, created: Date.now(), blank: true, level: curMode() === 'adults' ? 'adults' : 'kids' });
  await reloadPacks();
  go(`#/color/mine/${id}`);
}

// ---------------------------------------------------------------- updates (Android app)
// Live update: the app downloads the newest app files from GitHub by itself (no reinstall).
function canLiveUpdate() {
  const P = isNative() && window.Capacitor.Plugins;
  return !!(P && P.Filesystem && P.WebView && 'DecompressionStream' in window);
}

// The newest app files are published on the "live" branch: GitHub serves them there directly
// (release downloads go through a redirect that the updater could not follow).
const LIVE_URL = 'https://raw.githubusercontent.com/tara44x-code/Dream-Colors/live/';

async function latestBuild() {
  try {
    const r = await fetch(LIVE_URL + 'version.json?t=' + Date.now(), { cache: 'no-store' });
    if (r.ok) return { build: Number((await r.json()).build), zip: LIVE_URL + 'web.zip' };
  } catch (e) { /* try the release */ }
  const r = await fetch(RELEASE_API, { headers: { Accept: 'application/vnd.github+json' } });
  if (!r.ok) throw new Error('GitHub ' + r.status);
  const rel = await r.json();
  const web = (rel.assets || []).find((a) => a.name === 'web.zip');
  return { build: Number(String(rel.tag_name || '').split('.').pop()), zip: web ? web.browser_download_url : null };
}

async function liveUpdate() {
  if (!canLiveUpdate() || !S.build) { if (isNative()) setUpdState('live update not available on this phone'); return false; }
  try {
    const { build, zip } = await latestBuild();
    if (!(build > Number(S.build))) { setUpdState('up to date (1.' + build + ')'); return false; }
    if (!zip) { setUpdState('no web.zip for 1.' + build); return false; }
    toast(t('updating'), 4000);
    const coloring = location.hash.startsWith('#/color');
    const res = await installBundle({ zipUrl: zip, build, applyNow: !coloring, log: (m) => setUpdState(m) });
    setUpdState(res + ' 1.' + build);
    if (res === 'pending') toast(t('updateNext'), 4000);
    return true;
  } catch (e) {
    console.warn('live update failed', e);
    setUpdState('error: ' + (e && (e.message || e.code) || e));
    return false;
  }
}

// last update attempt, shown in Settings so a problem can be reported
function setUpdState(msg) {
  lsSet('dc.updState', new Date().toLocaleString() + ' — ' + msg);
}

async function checkUpdate() {
  try {
    const v = await fetch('app-version.json', { cache: 'no-store' });
    if (!v.ok) return;
    S.build = (await v.json()).build;
  } catch (e) { return; }
  try {
    const { build } = await latestBuild();
    if (build > Number(S.build)) S.update = { version: '1.' + build };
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
  if (s && isLocked()) {
    s.addEventListener('click', async (e) => {
      e.preventDefault();
      if (await parentGate()) go('#/settings');
    });
  }
  const lb = document.getElementById('lockBtn');
  if (lb) lb.onclick = async () => {
    if (isLocked()) { if (await parentGate()) { toast(t('unlockedMsg')); route(); } }
    else { S.unlocked = false; toast(t('lockOn')); go('#/'); route(); }
  };
}

// a section name: built-in ones are translated, a folder name is shown as it is ("حروف-الأبجدية" → "حروف الأبجدية")
function catLabel(c) {
  const v = t('categories.' + c);
  return v.startsWith('categories.') ? String(c).replace(/[-_]+/g, ' ') : v;
}

function header() {
  const other = getLang() === 'ar' ? 'en' : 'ar';
  return `<header class="app-header">
    <div class="brand"><span class="brand-logo">${ICON.logo}</span><span class="brand-name">${t('appName')}</span></div>
    <div class="head-btns">
      ${S.lock ? `<button class="pill-btn lock-btn${isLocked() ? '' : ' open'}" id="lockBtn" type="button" aria-label="${isLocked() ? t('unlock') : t('relock')}" title="${isLocked() ? t('unlock') : t('relock')}">${isLocked() ? ICON.lock : ICON.unlock}</button>` : ''}
      <button class="pill-btn" id="langBtn" type="button" aria-label="${other === 'en' ? 'English' : 'العربية'}">${other === 'en' ? 'EN' : 'ع'}</button>
    </div>
  </header>`;
}

function bindHeader() {
  const b = document.getElementById('langBtn');
  if (b) b.onclick = () => { setLang(getLang() === 'ar' ? 'en' : 'ar'); route(); };
  bindNav();
  bindUpdate();
}

// ---------------------------------------------------------------- library
function viewLibrary() {
  const modes = [['kids', t('kids')], ['adults', t('adults')], ['all', t('all')]];
  const items = [];
  for (const p of S.packs) for (const it of p.items) items.push({ pack: p, item: it });
  const mode = curMode();
  const visible = items.filter(({ item }) => mode === 'all' || item.level === mode);
  const cats = ['all', ...new Set(visible.map(({ item }) => item.category))];
  if (!cats.includes(S.cat)) S.cat = 'all';
  let shown = visible.filter(({ item }) => S.cat === 'all' || item.category === S.cat);
  // a section with folders inside (e.g. تعلم → الحروف العربية / الحروف الإنكليزية)
  const subs = S.cat === 'all' ? [] : [...new Set(shown.map(({ item }) => item.sub).filter(Boolean))];
  if (!subs.includes(S.sub)) S.sub = subs[0] || null;
  if (subs.length) shown = shown.filter(({ item }) => item.sub === S.sub);

  app.innerHTML = `
  <div class="page">
    ${header()}
    <main class="page-body">
      ${updateBanner()}
      <h1 class="hello">${t('whatToColor')}</h1>
      ${isLocked() ? '' : `<div class="segmented" role="group" aria-label="${t('mode')}">
        ${modes.map(([id, label]) => `<button type="button" data-mode="${id}" class="${S.mode === id ? 'on' : ''}" aria-pressed="${S.mode === id}">${label}</button>`).join('')}
      </div>`}
      <div class="chips" role="group">
        ${cats.map((c) => `<button type="button" class="chip${S.cat === c ? ' on' : ''}" data-cat="${esc(c)}" aria-pressed="${S.cat === c}">${c === 'all' ? t('all') : esc(catLabel(c))}</button>`).join('')}
      </div>
      ${subs.length > 1 || (subs.length === 1) ? `<div class="chips sub-chips" role="group">
        ${subs.map((x) => `<button type="button" class="chip sub${S.sub === x ? ' on' : ''}" data-sub="${esc(x)}" aria-pressed="${S.sub === x}">${esc(catLabel(x))}</button>`).join('')}
      </div>` : ''}
      <div class="cards">
        <button type="button" class="card add-card blank-card" id="blankBtn"><div class="card-img">${ICON.page}</div><div class="card-title">${t('blankPage')}</div></button>
        ${shown.map(({ pack, item }) => {
          const w = S.works.get(workKey(pack.id, item.id));
          const img = w ? workThumb(w) : thumbUrl(item);
          return `<a class="card" href="#/color/${encodeURIComponent(pack.id)}/${encodeURIComponent(item.id)}"${pack.id === 'mine' ? ` data-mine="${esc(item.id)}"` : ''}>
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
  app.querySelectorAll('[data-cat]').forEach((b) => b.onclick = () => { S.cat = b.dataset.cat; S.sub = null; viewLibrary(); });
  app.querySelectorAll('[data-sub]').forEach((b) => b.onclick = () => { S.sub = b.dataset.sub; viewLibrary(); });
  document.getElementById('blankBtn').onclick = createBlankPage;
  welcome();
  const imp = app.querySelector('a[href="#/settings?import"]');
  if (imp && isLocked()) imp.addEventListener('click', async (e) => {
    e.preventDefault();
    if (await parentGate()) go('#/settings?import');
  });
  bindLongPress();
}

// ---- long press (or right click) on your own drawing: rename, move, delete for good
function bindLongPress() {
  app.querySelectorAll('[data-mine]').forEach((card) => {
    let timer = 0, fired = false, sx = 0, sy = 0;
    const start = (e) => {
      fired = false; sx = e.clientX; sy = e.clientY;
      clearTimeout(timer);
      timer = setTimeout(() => { fired = true; navigator.vibrate?.(30); mineMenu(card.dataset.mine); }, 550);
    };
    const cancel = () => clearTimeout(timer);
    card.addEventListener('pointerdown', start);
    card.addEventListener('pointermove', (e) => { if (Math.hypot(e.clientX - sx, e.clientY - sy) > 10) cancel(); });
    card.addEventListener('pointerup', cancel);
    card.addEventListener('pointercancel', cancel);
    card.addEventListener('pointerleave', cancel);
    card.addEventListener('click', (e) => { if (fired) { e.preventDefault(); fired = false; } });
    card.addEventListener('contextmenu', (e) => { e.preventDefault(); cancel(); mineMenu(card.dataset.mine); });
  });
}

async function mineMenu(id) {
  const rec = await store.get('mine', id);
  if (!rec) return;
  const level = rec.level === 'adults' ? 'adults' : 'kids';
  const m = modal(`
    <div class="modal-head">${ICON.image}<h2>${esc(rec.name)}</h2><button type="button" class="icon-btn small" id="mmClose" aria-label="${t('cancel')}">${ICON.close}</button></div>
    <div class="action-list">
      <button type="button" id="mmRename">${ICON.pen}<span>${t('rename')}</span></button>
      <button type="button" id="mmMove">${ICON.swap}<span>${level === 'kids' ? t('moveAdults') : t('moveKids')}</span></button>
      <button type="button" id="mmDelete" class="danger">${ICON.trash}<span>${t('deleteForever')}</span></button>
    </div>`, 'small');
  m.el.querySelector('#mmClose').onclick = m.close;
  m.el.querySelector('#mmRename').onclick = async () => {
    m.close();
    const name = await askText(t('rename'), rec.name);
    if (!name) return;
    rec.name = name;
    await store.put('mine', rec);
    await reloadPacks(); route();
  };
  m.el.querySelector('#mmMove').onclick = async () => {
    m.close();
    if (!(await parentGate())) return;
    rec.level = level === 'kids' ? 'adults' : 'kids';
    await store.put('mine', rec);
    await reloadPacks(); route();
    toast(t('moved'));
  };
  m.el.querySelector('#mmDelete').onclick = async () => {
    m.close();
    if (!(await parentGate())) return;
    if (!(await confirmBox(t('deleteForeverAsk')))) return;
    const key = workKey('mine', id);
    await store.del('mine', id);
    await store.del('works', key);
    await clearFrames(key).catch(() => {});
    S.works.delete(key);
    S.lineCache.delete(key);
    await reloadPacks(); route();
    toast(t('deleted'));
  };
}

function askText(title, value) {
  return new Promise((resolve) => {
    const m = modal(`<div class="modal-head"><h2>${esc(title)}</h2></div>
      <form class="form" id="atForm"><input type="text" id="atIn" maxlength="40" required value="${esc(value)}" aria-label="${esc(title)}">
      <div class="row-btns"><button class="btn" type="submit">${t('ok')}</button><button class="btn ghost" type="button" id="atNo">${t('cancel')}</button></div></form>`, 'small');
    m.el.querySelector('#atNo').onclick = () => { m.close(); resolve(null); };
    m.el.querySelector('#atForm').onsubmit = (e) => { e.preventDefault(); const v = m.el.querySelector('#atIn').value.trim(); m.close(); resolve(v || null); };
    setTimeout(() => m.el.querySelector('#atIn').select(), 50);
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
  const toolMode = curMode() === 'kids' ? 'kids' : 'adults';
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
        <div class="menu-detail" id="detailRow" hidden>
          <span>${t('detail')}</span>
          <div class="sym">${['low', 'medium', 'high'].map((d) => `<button type="button" data-detail="${d}">${t('details.' + d)}</button>`).join('')}</div>
        </div>
        <button type="button" role="menuitem" id="compareBtn">${ICON.compare}<span>${t('compare')}</span></button>
        <button type="button" role="menuitem" id="pdfBtn">${ICON.print}<span>${t('printPdf')}</span></button>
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
      <div class="stk-panel" id="stickers" hidden>
        <div class="options stickers" role="group" aria-label="${t('tools.sticker')}">
          ${STICKERS.map((s) => `<button type="button" class="stk" data-stk="${s.id}" aria-label="${s.id}" aria-pressed="false"><img src="${stickerUrl(s.id)}" alt=""></button>`).join('')}
        </div>
        <div class="options fonts" id="fontRow" role="group" aria-label="${t('font')}">
          ${FONTS.map((f) => `<button type="button" class="opt font-opt" data-font="${f.id}" style="font-family:'${f.id}',sans-serif" aria-pressed="false">${f.label}</button>`).join('')}
        </div>
        <div class="options txt-style" id="txtStyle" role="group" aria-label="${t('textStyle')}">
          <button type="button" class="opt" data-ts="outline" aria-label="${t('ts.outline')}"><span class="g2-dot" id="tsOutlineDot"></span><span>${t('ts.outline')}</span></button>
          <label class="slider mini"><span>${t('ts.width')}</span><input type="range" id="tsOutlineW" min="0" max="30" value="8"></label>
          <button type="button" class="opt" data-ts="shadow" aria-pressed="false">${t('ts.shadow')}</button>
          <button type="button" class="opt" data-ts="glow" aria-pressed="false">${t('ts.glow')}</button>
          <button type="button" class="opt" data-ts="grad" aria-pressed="false">${t('ts.grad')}</button>
          <button type="button" class="opt" data-ts="bg" aria-pressed="false">${t('ts.bg')}</button>
          <button type="button" class="opt dot-only" data-ts="bgColor" aria-label="${t('ts.bgColor')}"><span class="g2-dot" id="tsBgDot"></span></button>
        </div>
        <form class="stk-text" id="stkTextForm">
          <input type="text" id="stkText" maxlength="14" placeholder="${t('stkTextPh')}" aria-label="${t('stkTextPh')}" enterkeyhint="done">
          <button type="submit" class="mini-btn">${t('use')}</button>
        </form>
        <div class="stk-edit" id="stkEdit" hidden role="group" aria-label="${t('stkEdit')}">
          <span class="stk-hint">${t('stkMoveHint')}</span>
          <button type="button" data-stkact="rotl" aria-label="${t('rotateLeft')}">↺</button>
          <button type="button" data-stkact="rotr" aria-label="${t('rotateRight')}">↻</button>
          <button type="button" data-stkact="front" aria-label="${t('toFront')}">${ICON.layers}</button>
          <button type="button" data-stkact="del" class="danger" aria-label="${t('delete')}">${ICON.trash}</button>
          <button type="button" data-stkact="done" class="ok">${t('done')}</button>
        </div>
      </div>
      <div class="options" id="gradOpts" role="group" aria-label="${t('color2')}" hidden>
        <span class="opt-label">${t('color2')}</span>
        ${['light', 'dark', 'white', 'prev'].map((g) => `<button type="button" class="opt" data-g2="${g}" aria-pressed="false"><span class="g2-dot" data-g2dot="${g}"></span><span>${t('g2.' + g)}</span></button>`).join('')}
      </div>
      <div class="swatches" id="swatches"></div>
      ${toolMode === 'adults' ? `<div class="layers-row" role="group" aria-label="${t('layer')}">
        <span>${t('layer')}</span>
        ${[0, 1, 2].map((i) => `<button type="button" data-layer="${i}" class="${i === 1 ? 'on' : ''}" aria-pressed="${i === 1}">${t('layers.' + i)}</button>`).join('')}
        <button type="button" class="eye" id="layerEye" aria-pressed="true" aria-label="${t('hideLayer')}" title="${t('hideLayer')}">${ICON.eye}</button>
      </div>` : ''}
      <div class="sliders">
        <div class="two-sliders">
          <label class="slider" id="sizeRow"><span>${t('size')}</span><input type="range" id="size" min="2" max="120" value="28"><span class="size-dot" id="sizeDot"></span></label>
          <label class="slider" id="opRow"><span>${t('opacity')}</span><input type="range" id="opacity" min="10" max="100" value="100"><output id="opOut">100%</output></label>
        </div>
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
    $('gradOpts').hidden = id !== 'gfill';
    if (id === 'gfill') { updateGradDots(); toast(t('gfillHint')); }
    $('stickers').hidden = id !== 'sticker';
    if (id !== 'sticker') engine.select(null);
    if (id === 'sticker' && !st.sticker) pickSticker(STICKERS[0].id);
    renderSwatches();
    if (id === 'neon' && !engine.dark && !st.neonTipShown) { st.neonTipShown = true; toast(t('tipNeon')); }
    if (id === 'picker') toast(t('eyedropper'));
  }

  async function pickSticker(id) {
    st.sticker = id;
    app.querySelectorAll('.stk').forEach((b) => { const on = b.dataset.stk === id; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    $('stkText').classList.remove('on');
    $('stickers').classList.remove('text-mode');
    const img = await stickerImage(id);
    engine.registerStickerImage(id, img);
    engine.sticker = { kind: 'img', ref: id, img };
  }

  // a sticker typed with the keyboard: an emoji, a letter or a short word
  function useTextSticker(text) {
    text = String(text || '').trim();
    if (!text) return;
    st.sticker = 'text';
    engine.sticker = { kind: 'text', text, font: st.font || null, style: tsPayload() };
    app.querySelectorAll('.stk').forEach((b) => { b.classList.remove('on'); b.setAttribute('aria-pressed', 'false'); });
    $('stkText').classList.add('on');
    $('stickers').classList.add('text-mode');
    toast(t('stkTapToPlace'));
  }

  function showStickerEdit(sel) {
    $('stkEdit').hidden = !sel;
    if (sel) {
      // the sliders now change the chosen sticker
      sizeIn.value = Math.round(Math.max(2, Math.min(120, sel.size / 4)));
      $('opacity').value = Math.round((sel.alpha ?? 1) * 100);
      $('opOut').textContent = $('opacity').value + '%';
    }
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
    if (st.color && st.color !== c.toLowerCase()) st.prevColor = st.color;
    st.color = c.toLowerCase();
    engine.color = st.color;
    if (st.tool === 'sticker' && engine.selected) engine.editSelected({ color: st.color });
    lsSet('dc.color', st.color);
    if (remember) {
      S.recent = [st.color, ...S.recent.filter((x) => x !== st.color)].slice(0, 8);
      lsSet('dc.recent', JSON.stringify(S.recent));
    }
    renderSwatches();
    updateSizeDot();
    drawFillPreviews();
    if (st.tool === 'gfill') updateGradDots();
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
      ${myColors().length ? `<span class="sw-sep" aria-hidden="true"></span>${myColors().map(sw).join('')}` : ''}
      <button type="button" class="sw custom" id="customColor" title="${t('customColor')}" aria-label="${t('customColor')}" style="--c:${st.color}"><span aria-hidden="true">+</span></button>`;
    $('swatches').querySelectorAll('[data-c]').forEach((b) => b.onclick = () => setColor(b.dataset.c, false));
    $('customColor').onclick = () => openPicker();
  }

  // ---- professional color picker with "my colors"
  function myColors() { try { return JSON.parse(ls('dc.myPal', '[]')) || []; } catch (e) { return []; } }
  function openPicker(initial = st.color, onUse = (c) => setColor(c, true), title = t('customColor')) {
    const m = modal(`
      <div class="modal-head"><h2>${esc(title)}</h2><button type="button" class="icon-btn small" id="cpClose" aria-label="${t('cancel')}">${ICON.close}</button></div>
      <div id="cpRoot"></div>
      <div class="cp-mine" id="cpMine"></div>
      <div class="row-btns">
        <button class="btn" type="button" id="cpUse">${t('use')}</button>
        <button class="btn ghost" type="button" id="cpSave">${ICON.heart}${t('saveColor')}</button>
      </div>`, 'small');
    const picker = mountPicker(m.el.querySelector('#cpRoot'), initial);
    const drawMine = () => {
      const list = myColors();
      m.el.querySelector('#cpMine').innerHTML = list.length
        ? list.map((c) => `<span class="cp-chip"><button type="button" class="sw" data-mc="${c}" style="--c:${c}" aria-label="${c}"></button><button type="button" class="cp-x" data-rm="${c}" aria-label="${t('remove')}">×</button></span>`).join('')
        : `<p class="hint">${t('myColorsEmpty')}</p>`;
      m.el.querySelectorAll('[data-mc]').forEach((b) => b.onclick = () => picker.set(b.dataset.mc));
      m.el.querySelectorAll('[data-rm]').forEach((b) => b.onclick = () => { lsSet('dc.myPal', JSON.stringify(myColors().filter((c) => c !== b.dataset.rm))); drawMine(); renderSwatches(); });
    };
    drawMine();
    m.el.querySelector('#cpClose').onclick = m.close;
    m.el.querySelector('#cpUse').onclick = () => { onUse(picker.get()); m.close(); };
    m.el.querySelector('#cpSave').onclick = () => {
      const c = picker.get().toLowerCase();
      lsSet('dc.myPal', JSON.stringify([c, ...myColors().filter((x) => x !== c)].slice(0, 16)));
      drawMine(); renderSwatches(); toast(t('colorSaved'));
    };
  }

  // ---- gradient: second color
  function color2For(g) {
    if (g === 'dark') return shade(st.color, -0.55);
    if (g === 'white') return '#ffffff';
    if (g === 'prev') return st.prevColor || lighten(st.color, 0.8);
    return lighten(st.color, 0.75);
  }
  function setG2(g) {
    st.g2 = g; engine.color2 = color2For(g);
    app.querySelectorAll('[data-g2]').forEach((b) => { const on = b.dataset.g2 === g; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  }
  function updateGradDots() {
    app.querySelectorAll('[data-g2dot]').forEach((d) => { d.style.background = color2For(d.dataset.g2dot); });
    setG2(st.g2 || 'light');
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
  sizeIn.oninput = () => {
    if (st.tool === 'sticker' && engine.selected) { engine.editSelected({ size: Number(sizeIn.value) * 4 }, false); return; }
    st.size = Number(sizeIn.value); engine.size = st.size; updateSizeDot(); lsSet('dc.size.' + toolMode, st.size);
  };
  $('opacity').oninput = () => {
    $('opOut').textContent = $('opacity').value + '%';
    if (st.tool === 'sticker' && engine.selected) { engine.editSelected({ alpha: Number($('opacity').value) / 100 }, false); return; }
    engine.opacity = Number($('opacity').value) / 100;
  };
  // record one undo step when the finger leaves the slider
  let stkBefore = null;
  for (const el of [sizeIn, $('opacity')]) {
    el.addEventListener('pointerdown', () => { if (st.tool === 'sticker' && engine.selected) stkBefore = engine._stkSnap(); });
    el.addEventListener('change', () => { if (stkBefore) { engine._pushStk(stkBefore); stkBefore = null; } });
  }
  $('stkTextForm').onsubmit = (e) => { e.preventDefault(); useTextSticker($('stkText').value); $('stkText').blur(); };
  $('stkText').addEventListener('focus', () => $('stickers').classList.add('text-mode'));
  $('stkText').addEventListener('input', () => { if ($('stkText').value.trim()) useTextSticker($('stkText').value); });
  app.querySelectorAll('[data-stkact]').forEach((b) => b.onclick = () => {
    const a = b.dataset.stkact;
    if (a === 'rotl') engine.editSelected({ rotBy: -Math.PI / 12 });
    else if (a === 'rotr') engine.editSelected({ rotBy: Math.PI / 12 });
    else if (a === 'front') engine.bringForward();
    else if (a === 'del') engine.deleteSelected();
    else engine.select(null);
  });
  engine.onSelect = (sel) => {
    showStickerEdit(sel);
    $('stickers').classList.toggle('text-mode', !!(sel ? sel.kind === 'text' : engine.sticker && engine.sticker.kind === 'text'));
    if (sel && sel.kind === 'text') {
      Object.assign(st.ts, { outline: sel.outline || '#ffffff', outlineW: sel.outlineW == null ? 8 : sel.outlineW, shadow: !!sel.shadow, glow: !!sel.glow, grad: !!sel.grad, bg: sel.bg || null });
      if (sel.bg) st.ts.bgColor = sel.bg;
      syncTs();
      if (sel.font) markFont(sel.font);
    }
  };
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

  // ---- layers
  app.querySelectorAll('[data-layer]').forEach((b) => b.onclick = () => {
    const i = Number(b.dataset.layer);
    engine.setLayer(i);
    app.querySelectorAll('[data-layer]').forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
    const vis = engine.layers[i].style.visibility !== 'hidden';
    if ($('layerEye')) { $('layerEye').setAttribute('aria-pressed', vis); $('layerEye').classList.toggle('off', !vis); }
    toast(t('layerHint.' + i));
  });
  if ($('layerEye')) $('layerEye').onclick = () => {
    const i = engine.active, vis = engine.layers[i].style.visibility === 'hidden';
    engine.setLayerVisible(i, vis);
    $('layerEye').setAttribute('aria-pressed', vis);
    $('layerEye').classList.toggle('off', !vis);
  };
  // ---- gradient options
  app.querySelectorAll('[data-g2]').forEach((b) => b.onclick = () => setG2(b.dataset.g2));
  // ---- text style for word stickers (outline color/width, shadow, glow, gradient, background)
  st.ts = { outline: '#ffffff', outlineW: 8, shadow: false, glow: false, grad: false, bg: null, bgColor: '#FFE66D' };
  function tsPayload() { const { bgColor, ...rest } = st.ts; return rest; }
  function syncTs() {
    $('tsOutlineDot').style.background = st.ts.outline;
    $('tsBgDot').style.background = st.ts.bgColor;
    $('tsOutlineW').value = st.ts.outlineW;
    for (const k of ['shadow', 'glow', 'grad']) { const b = app.querySelector(`[data-ts="${k}"]`); b.classList.toggle('on', !!st.ts[k]); b.setAttribute('aria-pressed', !!st.ts[k]); }
    const bb = app.querySelector('[data-ts="bg"]'); bb.classList.toggle('on', !!st.ts.bg); bb.setAttribute('aria-pressed', !!st.ts.bg);
  }
  function applyTs(ch, record = true) {
    Object.assign(st.ts, ch);
    if (engine.sticker && engine.sticker.kind === 'text') engine.sticker.style = tsPayload();
    const sel = engine.stickers.find((x) => x.id === engine.selected);
    if (sel && sel.kind === 'text') engine.editSelected(ch.bgColor !== undefined ? { bg: st.ts.bg } : ch, record);
    syncTs();
  }
  app.querySelectorAll('[data-ts]').forEach((b) => b.onclick = () => {
    const k = b.dataset.ts;
    if (k === 'outline') openPicker(st.ts.outline, (c) => applyTs({ outline: c, outlineW: st.ts.outlineW || 8 }), t('ts.outline'));
    else if (k === 'bgColor') openPicker(st.ts.bgColor, (c) => { st.ts.bgColor = c; applyTs({ bg: c }); }, t('ts.bgColor'));
    else if (k === 'bg') applyTs({ bg: st.ts.bg ? null : st.ts.bgColor });
    else applyTs({ [k]: !st.ts[k] });
  });
  let tsBefore = null;
  $('tsOutlineW').addEventListener('pointerdown', () => { if (engine.selected) tsBefore = engine._stkSnap(); });
  $('tsOutlineW').oninput = () => applyTs({ outlineW: Number($('tsOutlineW').value) }, false);
  $('tsOutlineW').onchange = () => { if (tsBefore) { engine._pushStk(tsBefore); tsBefore = null; } };
  syncTs();

  // ---- fonts for word stickers
  function markFont(f) { app.querySelectorAll('[data-font]').forEach((b) => { const on = b.dataset.font === f; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); }
  app.querySelectorAll('[data-font]').forEach((b) => b.onclick = async () => {
    const f = b.dataset.font;
    st.font = f; markFont(f);
    try { await document.fonts.load(`700 60px "${f}"`, 'أب ab'); } catch (e) { /* offline: system font */ }
    if (engine.sticker && engine.sticker.kind === 'text') engine.sticker.font = f;
    const sel = engine.stickers.find((x) => x.id === engine.selected);
    if (sel && sel.kind === 'text') engine.editSelected({ font: f });
    else engine.renderStickers();
  });
  markFont(st.font = FONTS[0].id);
  // ---- before / after
  $('compareBtn').onclick = () => { closeMenu(); showCompare(); };
  function showCompare() {
    const after = engine.composite(1400);
    const before = document.createElement('canvas');
    before.width = after.width; before.height = after.height;
    const bx = before.getContext('2d');
    bx.fillStyle = engine.dark ? '#14102e' : '#fff'; bx.fillRect(0, 0, before.width, before.height);
    bx.drawImage(engine.line, 0, 0, before.width, before.height);
    const m = modal(`
      <div class="modal-head">${ICON.compare}<h2>${t('compare')}</h2><button type="button" class="icon-btn small" id="cmpClose" aria-label="${t('cancel')}">${ICON.close}</button></div>
      <div class="cmp" id="cmp" style="aspect-ratio:${after.width}/${after.height}">
        <img class="cmp-a" alt="" src="${after.toDataURL('image/jpeg', 0.9)}">
        <img class="cmp-b" id="cmpB" alt="" src="${before.toDataURL('image/png')}">
        <div class="cmp-bar" id="cmpBar"><span></span></div>
      </div>
      <p class="hint">${t('compareHint')}</p>`, 'video');
    const box = m.el.querySelector('#cmp'), b = m.el.querySelector('#cmpB'), bar = m.el.querySelector('#cmpBar');
    const setAt = (k) => { k = Math.max(0, Math.min(1, k)); b.style.clipPath = `inset(0 ${(1 - k) * 100}% 0 0)`; bar.style.left = (k * 100) + '%'; };
    setAt(0.5);
    const go = (e) => { const r = box.getBoundingClientRect(); setAt((e.clientX - r.left) / r.width); };
    box.addEventListener('pointerdown', (e) => { box.setPointerCapture(e.pointerId); go(e); });
    box.addEventListener('pointermove', (e) => { if (e.buttons || e.pointerType === 'touch') go(e); });
    m.el.querySelector('#cmpClose').onclick = m.close;
  }
  // ---- print-ready PDF (A4)
  $('pdfBtn').onclick = async () => {
    closeMenu();
    await saveNow();
    const pdf = await pdfFromCanvas(engine.composite());
    await deliver(pdf, `dream-colors-${String(item.id).replace(/[^\w-]+/g, '') || 'art'}.pdf`);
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
      const rec = { key, packId: pack.id, itemId: item.id, name: item.name, paint, thumb, dark: engine.dark, updated: Date.now(), celebrated: st.celebrated, stickers: engine.stickersData() };
      for (const [i, name] of [[0, 'bg'], [2, 'top']]) if (!engine.layerBlank(i)) rec[name] = await engine.exportLayer(i);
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
    else if (engine.selected && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); engine.deleteSelected(); }
    else if (engine.selected && e.key.startsWith('Arrow')) {
      e.preventDefault();
      const sel = engine.stickers.find((x) => x.id === engine.selected);
      const d = e.shiftKey ? 20 : 4;
      if (sel) { sel.x += e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0; sel.y += e.key === 'ArrowUp' ? -d : e.key === 'ArrowDown' ? d : 0; engine.renderStickers(); dirty = true; scheduleSave(); }
    }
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

  function markDetail(d) {
    app.querySelectorAll('[data-detail]').forEach((b) => { const on = b.dataset.detail === d; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  }
  app.querySelectorAll('[data-detail]').forEach((b) => b.onclick = async () => {
    if (!st.conv || b.dataset.detail === st.conv.detail) { closeMenu(); return; }
    closeMenu();
    if (!engine.isBlank() && !(await confirmBox(t('detailAsk')))) return;
    toast(t('converting'));
    await nextFrame();
    const d = b.dataset.detail;
    st.conv.line = toLineArt(st.conv.src, { detail: d });
    st.conv.detail = d;
    lsSet('dc.detail.' + key, d);
    engine.setLineArt(st.conv.line);
    st.numbers = null; st.numbersCache = null;
    $('numLeft').hidden = true;
    markDetail(d);
    dirty = true; scheduleSave();
  });

  // ---- load the drawing
  try {
    let [line, color] = await Promise.all([lineImage(item), colorImage(item).catch(() => null)]);
    if (!alive) return;
    if (!item.art) {
      const cacheKey = key;
      if (S.lineCache.has(cacheKey)) {
        const c = S.lineCache.get(cacheKey);
        color = color || c.color; line = c.line;
        st.conv = c;
      } else if (classify(line).kind !== 'lineart') {
        // a colored picture or a photo (even a gray one): draw the coloring page from it
        // a colored picture: draw the coloring page from it, keep the picture as the reference
        $('loadMsg').textContent = t('converting');
        await nextFrame();
        const src = line;
        const detail = ls('dc.detail.' + cacheKey, 'medium');
        line = toLineArt(src, { detail });
        color = color || src;
        st.conv = { line, color, src, detail };
        S.lineCache.set(cacheKey, st.conv);
      }
    }
    if (!alive) return;
    $('loadMsg')?.remove();
    // a picture that is already a coloring page keeps its full sharpness (up to 2600 px)
    engine.setLineArt(line, st.conv ? 1800 : 2600);
    const saved = S.works.get(key);
    if (saved && saved.paint) {
      const url = URL.createObjectURL(saved.paint);
      try {
        const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
        if (!alive) return;
        await engine.loadPaint(img);
      } finally { URL.revokeObjectURL(url); }
    }
    for (const [i, name] of [[0, 'bg'], [2, 'top']]) {
      if (!saved || !saved[name]) continue;
      const u = URL.createObjectURL(saved[name]);
      try {
        const img = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = u; });
        if (!alive) return;
        await engine.loadPaint(img, i);
      } finally { URL.revokeObjectURL(u); }
    }
    if (saved && saved.stickers && saved.stickers.length) {
      for (const ref of new Set(saved.stickers.filter((x) => x.kind === 'img').map((x) => x.ref))) {
        try { engine.registerStickerImage(ref, await stickerImage(ref)); } catch (e) { /* unknown sticker */ }
      }
      if (!alive) return;
      engine.setStickers(saved.stickers);
    }
    if (saved && saved.paint) {
      if (saved.dark) { engine.setDark(true); $('paperBtn').setAttribute('aria-checked', 'true'); $('paperBtn').classList.add('on'); }
      st.celebrated = !!saved.celebrated;
    }
    try { st.frames = await frameCount(key); } catch (e) { st.frames = 0; }
    if (!alive) return;
    if (st.conv && st.conv.src && isPhoto(st.conv.src)) {
      $('detailRow').hidden = false;
      markDetail(st.conv.detail);
    }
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
  if (isLocked()) {
    if (!(await parentGate())) return go('#/');
  }
  const userUrls = getUserPackUrls();
  const builtin = S.packs.filter((p) => p.source === 'builtin');
  const userPacks = S.packs.filter((p) => p.source === 'user');
  const openImport = location.hash.includes('import');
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
          <fieldset class="level-pick"><legend>${t('forWho')}</legend>
            <label><input type="radio" name="impLevel" value="kids" checked><span>${t('kids')}</span></label>
            <label><input type="radio" name="impLevel" value="adults"><span>${t('adults')}</span></label>
          </fieldset>
          <button class="btn" type="submit">${ICON.image}${t('importGo')}</button>
        </form>
      </section>

      <section class="box">
        <h2>${t('language')}</h2>
        <div class="segmented">
          <button type="button" data-lang="ar" class="${getLang() === 'ar' ? 'on' : ''}" aria-pressed="${getLang() === 'ar'}">العربية</button>
          <button type="button" data-lang="en" class="${getLang() === 'en' ? 'on' : ''}" aria-pressed="${getLang() === 'en'}">English</button>
        </div>
        <h2>${t('theme')}</h2>
        <div class="segmented">
          ${[['light', t('themeLight')], ['dark', t('themeDark')], ['auto', t('themeAuto')]].map(([id, l]) => `<button type="button" data-theme-pick="${id}" class="${S.theme === id ? 'on' : ''}" aria-pressed="${S.theme === id}">${l}</button>`).join('')}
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

      <section class="box">
        <button class="btn share-btn" type="button" id="shareBtn">${ICON.share}${t('shareApp')}</button>
        <details class="help">
          <summary>${t('help')}</summary>
          <ul class="help-list">${t('helpItems').map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        </details>
        <a class="link-row" href="${REPO_URL}/issues" target="_blank" rel="noopener" id="fbLink">${t('feedback')}</a>
      </section>

      <section class="box about">
        <span class="brand-logo big">${ICON.logo}</span>
        <div class="grow">
          <strong>${t('appName')}</strong>
          <p>${t('about')}</p>
          <p class="hint">${t('version')}: <span dir="ltr">${S.build ? '1.' + S.build : 'web'}</span></p>
          ${isNative() ? `<p class="hint small-log" dir="ltr">${esc(ls('dc.updState', ''))}</p>` : ''}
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
  app.querySelectorAll('[data-theme-pick]').forEach((b) => b.onclick = () => {
    S.theme = b.dataset.themePick; lsSet('dc.theme', S.theme); applyTheme(); viewSettings();
  });
  document.getElementById('penOnly').onchange = (e) => { S.penOnly = e.target.checked; lsSet('dc.penOnly', S.penOnly ? '1' : '0'); };
  document.getElementById('lockSw').onchange = async (e) => {
    const on = e.target.checked;
    S.lock = on;
    S.unlocked = on;          // the grown-up who turned it on stays in until the app closes
    lsSet('dc.lock', on ? '1' : '0');
    toast(on ? t('lockSet') : t('lockOff'));
    viewSettings();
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
    const level = (app.querySelector('input[name=impLevel]:checked') || {}).value === 'adults' ? 'adults' : 'kids';
    if (!name || !line) return;
    const id = 'm' + Date.now().toString(36);
    await store.put('mine', { id, name, line, color, level, created: Date.now() });
    if (level === 'adults' && S.mode === 'kids') { S.mode = 'adults'; lsSet('dc.mode', 'adults'); }
    await reloadPacks();
    go(`#/color/mine/${id}`);
  };
  document.getElementById('shareBtn').onclick = shareApp;
  document.getElementById('fbLink').onclick = (e) => { e.preventDefault(); openExternal(REPO_URL + '/issues'); };
  const cu = document.getElementById('checkUpd');
  if (cu) cu.onclick = async () => {
    await checkUpdate();
    if (S.update) { if (!(await liveUpdate())) viewSettings(); }
    else toast(t('upToDate'));
  };
  const ib = document.getElementById('installBtn');
  if (ib) ib.onclick = async () => { S.installPrompt.prompt(); S.installPrompt = null; };
}

// ---------------------------------------------------------------- boot
async function reloadPacks() {
  // new or changed pictures found on GitHub: redraw the list (only where it shows)
  const onChange = async () => {
    S.packs = await loadAllPacks();
    await warmThumbs(S.packs.flatMap((p) => p.items));
    const h = location.hash;
    if (!h.startsWith('#/color') && !h.startsWith('#/settings')) route();
  };
  S.packs = await loadAllPacks(onChange);
  await warmThumbs(S.packs.flatMap((p) => p.items));
}

window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); S.installPrompt = e; });
window.addEventListener('hashchange', route);

async function boot() {
  // tell the updater this version started fine (otherwise it rolls back after 10 s)
  applyDir();
  applyTheme();
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);
  // leaving the app for a while locks it again
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') hiddenAt = Date.now();
    else if (S.lock && S.unlocked && hiddenAt && Date.now() - hiddenAt > 60000) {
      S.unlocked = false;
      if (!location.hash.startsWith('#/color')) { go('#/'); route(); }
    }
  });
  route();
  await Promise.all([reloadPacks(), refreshWorks()]);
  // the settings page does not need the drawings: don't redraw it (it would clear what is being typed)
  if (!location.hash.startsWith('#/settings')) route();
  if ('serviceWorker' in navigator && location.protocol === 'https:' && !isNative()) {
    navigator.serviceWorker.register('sw.js').catch((e) => console.warn('sw', e));
  }
  checkUpdate().then(async () => {
    if (isNative()) {
      try {
        const path = await keepLiveBundle();
        if (path && path === ls('dc.livePath', '') && S.build) setUpdState('running 1.' + S.build + ' (online update)');
      } catch (e) { setUpdState('keep failed: ' + e.message); }
    }
    // an update downloaded last time (while coloring) is switched on now, before anything else
    if (isNative() && S.build && !location.hash.startsWith('#/color')) {
      try { if (await applyPending(S.build)) return; } catch (e) { setUpdState('apply failed: ' + e.message); }
    }
    if (!S.update) return;
    if (await liveUpdate()) { S.update = null; return; }
    if (!location.hash.startsWith('#/color')) route();
  });
}

boot();

// exposed for automated tests
window.__dc = S;
