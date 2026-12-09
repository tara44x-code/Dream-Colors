// Dream Colors — app shell: library, coloring screen, gallery, settings
import { t, L, getLang, setLang, applyDir } from './i18n.js';
import { ColoringEngine } from './engine.js';
import { TOOL_ORDER, TOOL_ICONS, paletteFor, BRUSHES } from './brushes.js';
import {
  loadAllPacks, loadPack, lineImage, colorImage, thumbUrl,
  getUserPackUrls, setUserPackUrls
} from './packs.js';
import { store, workKey } from './store.js';

const app = document.getElementById('app');
const toastEl = document.getElementById('toast');

const S = {
  packs: [],
  works: new Map(),
  mode: ls('dc.mode', 'kids'),
  cat: 'all',
  penOnly: ls('dc.penOnly', '0') === '1',
  recent: JSON.parse(ls('dc.recent', '[]') || '[]'),
  engine: null,
  installPrompt: null
};

function ls(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } }

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let toastTimer = 0;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2200);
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
  lines: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M9 12l2 2 4-4"/></svg>',
  image: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/></svg>'
};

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

// ---------------------------------------------------------------- native (Android app)
function isNative() {
  const c = window.Capacitor;
  return !!(c && c.isNativePlatform && c.isNativePlatform());
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1]);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

// In the Android app a download link does nothing: write the picture and open the share sheet
async function shareNative(blob, name) {
  if (!isNative()) return false;
  const { Filesystem, Share } = window.Capacitor.Plugins;
  if (!Filesystem || !Share) return false;
  const res = await Filesystem.writeFile({ path: name, data: await blobToBase64(blob), directory: 'CACHE' });
  await Share.share({ title: t('appName'), files: [res.uri] });
  return true;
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
    `<a href="${hash}" class="nav-item${active === id ? ' on' : ''}" ${active === id ? 'aria-current="page"' : ''}>${icon}<span>${label}</span></a>`;
  return `<nav class="bottom-nav">
    ${item('library', '#/', ICON.grid, t('library'))}
    ${item('gallery', '#/gallery', ICON.heart, t('myArt'))}
    ${item('settings', '#/settings', ICON.gear, t('settings'))}
  </nav>`;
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
      <h1 class="hello">${t('whatToColor')}</h1>
      <div class="segmented" role="group" aria-label="${t('mode')}">
        ${modes.map(([id, label]) => `<button type="button" data-mode="${id}" class="${S.mode === id ? 'on' : ''}" aria-pressed="${S.mode === id}">${label}</button>`).join('')}
      </div>
      <div class="chips" role="group">
        ${cats.map((c) => `<button type="button" class="chip${S.cat === c ? ' on' : ''}" data-cat="${esc(c)}" aria-pressed="${S.cat === c}">${c === 'all' ? t('all') : esc(t('categories.' + c) || c)}</button>`).join('')}
      </div>
      <div class="cards">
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
      <button class="icon-btn" id="paperBtn" type="button" aria-label="${t('darkPaper')}" title="${t('darkPaper')}" aria-pressed="false">${ICON.moon}</button>
      <button class="icon-btn" id="clearBtn" type="button" aria-label="${t('clear')}" title="${t('clear')}">${ICON.trash}</button>
      <button class="icon-btn primary" id="saveBtn" type="button" aria-label="${t('download')}" title="${t('download')}">${ICON.download}</button>
    </div>
    <div class="stage">
      <div class="viewport" id="viewport"><div class="loading">${t('loading')}</div></div>
      <div class="ref" id="ref" hidden>
        <button type="button" class="ref-toggle" id="refToggle" aria-label="${t('reference')}"><canvas id="refCanvas"></canvas></button>
        <div class="ref-big" id="refBig" hidden>
          <div class="ref-big-head"><span>${t('refHint')}</span><button type="button" class="icon-btn small" id="refClose" aria-label="${t('cancel')}">${ICON.close}</button></div>
          <canvas id="refBigCanvas"></canvas>
        </div>
      </div>
      <button class="icon-btn fit-btn" id="fitBtn" type="button" aria-label="${t('zoomReset')}" title="${t('zoomReset')}">${ICON.fit}</button>
    </div>
    <div class="panel">
      <div class="tools" role="toolbar" aria-label="tools">
        ${tools.map((id) => `<button type="button" class="tool" data-tool="${id}" aria-pressed="false"><span class="tool-ico">${TOOL_ICONS[id]}</span><span class="tool-label">${t('tools.' + id)}</span></button>`).join('')}
      </div>
      <div class="swatches" id="swatches"></div>
      <div class="sliders">
        <label class="slider" id="sizeRow"><span>${t('size')}</span><input type="range" id="size" min="2" max="120" value="28"><span class="size-dot" id="sizeDot"></span></label>
        ${toolMode === 'adults' ? `<label class="slider"><span>${t('opacity')}</span><input type="range" id="opacity" min="10" max="100" value="100"><output id="opOut">100%</output></label>` : ''}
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

  // ---- state & controls
  const st = {
    tool: 'fill',
    color: ls('dc.color', '#3A86FF'),
    size: Number(ls('dc.size.' + toolMode, toolMode === 'kids' ? 34 : 20)),
    neonTipShown: false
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
    renderSwatches();
    if (id === 'neon' && !engine.dark && !st.neonTipShown) { st.neonTipShown = true; toast(t('tipNeon')); }
    if (id === 'picker') toast(t('eyedropper'));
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
  }

  function renderSwatches() {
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

  app.querySelectorAll('.tool').forEach((b) => b.onclick = () => setTool(b.dataset.tool));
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
  $('paperBtn').onclick = () => {
    engine.setDark(!engine.dark);
    $('paperBtn').setAttribute('aria-pressed', engine.dark);
    $('paperBtn').classList.toggle('on', engine.dark);
    scheduleSave();
  };
  $('clearBtn').onclick = () => { if (confirm(t('clearConfirm'))) engine.clearAll(); };
  $('saveBtn').onclick = async () => {
    const blob = await engine.exportPNG();
    await saveNow();
    const name = `dream-colors-${String(item.id).replace(/[^\w-]+/g, '') || 'art'}-${Date.now().toString(36)}.png`;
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
  };

  engine.onHistory = updateHistory;
  engine.onPick = (hex) => { setColor(hex, true); if (st.prevTool) { setTool(st.prevTool); st.prevTool = null; } };

  // ---- autosave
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
      const rec = { key, packId: pack.id, itemId: item.id, name: item.name, paint, thumb, dark: engine.dark, updated: Date.now() };
      await store.put('works', rec);
      S.works.set(key, rec);
    } catch (e) { console.warn('save failed', e); }
  }
  function scheduleSave() {
    dirty = true;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 1200);
  }
  engine.onCommit = scheduleSave;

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
    window.removeEventListener('pagehide', saveNow);
    engine.destroy();
    if (S.engine === engine) S.engine = null;
  };

  setTool(st.tool);
  setColor(st.color, false);
  updateSizeDot();

  // ---- load drawing
  try {
    const [line, color] = await Promise.all([lineImage(item), colorImage(item).catch(() => null)]);
    if (!alive) return;
    viewport.querySelector('.loading')?.remove();
    engine.setLineArt(line);
    const saved = S.works.get(key);
    if (saved && saved.paint) {
      const url = URL.createObjectURL(saved.paint);
      try {
        const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
        if (!alive) return;
        await engine.loadPaint(img);
      } finally { URL.revokeObjectURL(url); }
      if (saved.dark) { engine.setDark(true); $('paperBtn').setAttribute('aria-pressed', 'true'); $('paperBtn').classList.add('on'); }
    }
    if (color) setupReference(color);
  } catch (e) {
    console.error(e);
    if (alive) viewport.innerHTML = `<div class="loading">${t('loadFail')}</div>`;
  }

  function setupReference(img) {
    const ref = $('ref');
    ref.hidden = false;
    const small = $('refCanvas'), big = $('refBigCanvas');
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    const ks = 160 / Math.max(iw, ih), kb = 700 / Math.max(iw, ih);
    small.width = Math.round(iw * ks); small.height = Math.round(ih * ks);
    big.width = Math.round(iw * kb); big.height = Math.round(ih * kb);
    for (const [c, k] of [[small, ks], [big, kb]]) {
      const x = c.getContext('2d', { willReadFrequently: c === big });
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
            <button type="button" class="mini-btn ghost" data-del="${esc(w.key)}" aria-label="${t('delete')}">${ICON.trash}</button>
          </div>
        </div>`).join('')}</div>` : `<p class="empty big">${t('emptyGallery')}</p>`}
    </main>
    ${navBar('gallery')}
  </div>`;
  bindHeader();
  app.querySelectorAll('[data-del]').forEach((b) => b.onclick = async () => {
    if (!confirm(t('deleteConfirm'))) return;
    await store.del('works', b.dataset.del);
    viewGallery();
  });
}

// ---------------------------------------------------------------- settings
function viewSettings() {
  const userUrls = getUserPackUrls();
  const builtin = S.packs.filter((p) => p.source === 'builtin');
  const userPacks = S.packs.filter((p) => p.source === 'user');
  const openImport = location.hash.includes('import');
  app.innerHTML = `
  <div class="page">
    ${header()}
    <main class="page-body settings">
      <h1 class="hello">${t('settings')}</h1>

      <section class="box" id="importBox">
        <h2>${t('importImage')}</h2>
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
        <div><strong>${t('appName')}</strong><p>${t('about')}</p></div>
        ${S.installPrompt ? `<button class="btn" id="installBtn" type="button">${t('install')}</button>` : ''}
      </section>
    </main>
    ${navBar('settings')}
  </div>`;
  bindHeader();
  if (openImport) document.getElementById('importBox').scrollIntoView({ block: 'start' });

  app.querySelectorAll('[data-lang]').forEach((b) => b.onclick = () => { setLang(b.dataset.lang); viewSettings(); });
  document.getElementById('penOnly').onchange = (e) => { S.penOnly = e.target.checked; lsSet('dc.penOnly', S.penOnly ? '1' : '0'); };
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
}

boot();

// exposed for automated tests
window.__dc = S;
