// Dream Colors — drawing packs
//
// packs/index.json → { "packs": ["basic/pack.json", "https://example.com/my-pack/pack.json"] }
// pack.json        → { "id", "name": {ar, en}, "items": [ ... ] }
// item             → { "id", "name": {ar, en}, "category", "level": "kids"|"adults",
//                      "art": "fish.svg"                       (one colored SVG; lines made automatically)
//                   or "line": "cat.png", "color": "cat-color.png" (two images; color is optional) }

import { store } from './store.js';

const USER_PACKS_KEY = 'dc.packs';
const urlCache = new Map();

export function getUserPackUrls() {
  try { return JSON.parse(localStorage.getItem(USER_PACKS_KEY) || '[]'); } catch (e) { return []; }
}

export function setUserPackUrls(list) {
  try { localStorage.setItem(USER_PACKS_KEY, JSON.stringify(list)); } catch (e) { /* ignore */ }
}

async function fetchJSON(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

function normalizePack(raw, packUrl, source) {
  if (!raw || !Array.isArray(raw.items)) throw new Error('pack has no items');
  const base = new URL('.', packUrl).href;
  const abs = (p) => (p ? new URL(p, base).href : null);
  const id = String(raw.id || packUrl).replace(/[^\w-]+/g, '_');
  const items = raw.items
    .filter((it) => it && (it.art || it.line || it.color))
    .map((it, i) => ({
      id: String(it.id || 'item' + i),
      name: it.name || it.id || '',
      category: it.category || 'other',
      level: it.level === 'adults' ? 'adults' : 'kids',
      art: abs(it.art),
      line: abs(it.line || it.color),
      color: abs(it.color),
      thumb: abs(it.thumb)
    }));
  return { id, name: raw.name || id, url: packUrl, source, items };
}

export async function loadPack(url, source = 'user') {
  const raw = await fetchJSON(url);
  return normalizePack(raw, new URL(url, location.href).href, source);
}

// ---------- the uploads list is kept on the phone: the app shows it at once and refreshes it quietly
const LIST_KEY = 'dc.uploads.v1';
function readList(spec) {
  try { const all = JSON.parse(localStorage.getItem(LIST_KEY) || '{}'); return all[spec.github + '/' + spec.path] || null; } catch (e) { return null; }
}
function saveList(spec, pack) {
  try {
    const all = JSON.parse(localStorage.getItem(LIST_KEY) || '{}');
    all[spec.github + '/' + spec.path] = pack;
    localStorage.setItem(LIST_KEY, JSON.stringify(all));
  } catch (e) { /* full: fine, it is only a speed-up */ }
}
const sameItems = (a, b) => JSON.stringify(a && a.items) === JSON.stringify(b && b.items);

const lastCheck = new Map();   // ask GitHub at most once a minute
async function loadGithubCached(spec, onChange) {
  const saved = readList(spec);
  const key = spec.github + '/' + spec.path;
  if (saved && Date.now() - (lastCheck.get(key) || 0) < 60000) return saved;
  lastCheck.set(key, Date.now());
  const fresh = loadGithubFolder(spec).then((p) => {
    if (!sameItems(p, saved)) { saveList(spec, p); if (saved && onChange) onChange(); }
    prefetchPictures(p.items);
    return p;
  });
  if (saved) { fresh.catch(() => {}); prefetchPictures(saved.items); return saved; }
  // first start: don't hold up the built-in drawings — the uploads appear as soon as they arrive
  fresh.then((p) => { saveList(spec, p); if (onChange && p.items.length) onChange(); }).catch((e) => console.warn('uploads', e));
  return { id: String(spec.id || 'uploads'), name: spec.name, source: 'builtin', items: [] };
}

export async function loadAllPacks(onChange) {
  const packs = [];
  const seen = new Set();
  const add = (p) => {
    let id = p.id;
    while (seen.has(id)) id += '_';
    p.id = id; seen.add(id);
    packs.push(p);
  };

  let builtIn = [];
  const indexUrl = new URL('packs/index.json', location.href);
  try {
    const idx = await fetchJSON(indexUrl.href);
    builtIn = idx.packs || [];
  } catch (e) { console.warn('packs index', e); }

  const results = await Promise.allSettled([
    ...builtIn.map((p) => (typeof p === 'string'
      ? loadPack(new URL(p, indexUrl).href, 'builtin')
      : loadGithubCached(p, onChange))),
    ...getUserPackUrls().map((u) => loadPack(u, 'user'))
  ]);
  for (const r of results) {
    if (r.status === 'fulfilled') { if (r.value.items.length) add(r.value); }
    else console.warn('pack failed', r.reason);
  }

  const mine = await loadMinePack();
  if (mine.items.length) add(mine);
  return packs;
}

// ---------- a GitHub folder of images: just upload pictures, no JSON to edit ----------
// index.json entry: { "github": "owner/repo", "path": "packs/uploads", "id": "uploads", "name": {…} }
// Inside the folder: sub-folders "kids" and "adults" (or "اطفال" / "كبار").
// lion.png = line art · lion-color.png (or lion-ملون.png) = optional colored version.
const IMG_RE = /\.(png|jpe?g|webp|svg)$/i;
const COLOR_RE = /[-_ ](color|colour|colored|ملون|ملونة)$/i;
const ADULT_DIRS = /^(adults?|كبار|متقدم)$/i;

async function listGithub(repo, path, branch) {
  const url = `https://api.github.com/repos/${repo}/contents/${path.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(branch)}`;
  const r = await fetch(url, { headers: { Accept: 'application/vnd.github+json' } });
  if (!r.ok) throw new Error('GitHub ' + r.status);
  const list = await r.json();
  return Array.isArray(list) ? list : [];
}

function itemsFromFiles(files, level, folder) {
  const byBase = new Map();
  for (const f of files) {
    if (f.type !== 'file' || !IMG_RE.test(f.name)) continue;
    const base = f.name.replace(IMG_RE, '');
    const isColor = COLOR_RE.test(base);
    const key = isColor ? base.replace(COLOR_RE, '') : base;
    const e = byBase.get(key) || {};
    if (isColor) { e.color = f.download_url; e.colorVer = f.sha || ''; } else { e.line = f.download_url; e.lineVer = f.sha || ''; }
    byBase.set(key, e);
  }
  const items = [];
  for (const [base, e] of byBase) {
    if (!e.line && !e.color) continue;
    if (!e.line) { e.line = e.color; e.lineVer = e.colorVer; }   // only a colored picture: the app draws the lines itself
    const name = base.replace(/[-_]+/g, ' ').trim();
    items.push({
      id: folder + '-' + base, name, category: 'new', level,
      art: null, line: e.line, color: e.color || null, thumb: e.color || e.line,
      lineVer: e.lineVer || '', colorVer: e.colorVer || '', cached: true
    });
  }
  return items;
}

// Whole folder tree in ONE request (also sub-folders, which become their own sections in the app):
//   kids/lion.png                     → Kids, section "New"
//   kids/حروف-الأبجدية/أ.png          → Kids, section "حروف الأبجدية"
async function loadGithubTree(spec) {
  const branch = spec.branch || 'main';
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15000);
  const r = await fetch(`https://api.github.com/repos/${spec.github}/git/trees/${encodeURIComponent(branch)}?recursive=1`, { headers: { Accept: 'application/vnd.github+json' }, signal: ctl.signal }).finally(() => clearTimeout(timer));
  if (!r.ok) throw new Error('GitHub ' + r.status);
  const tree = (await r.json()).tree || [];
  const prefix = spec.path.replace(/\/$/, '') + '/';
  const groups = new Map();   // level|category → files
  for (const e of tree) {
    if (e.type !== 'blob' || !e.path.startsWith(prefix)) continue;
    const parts = e.path.slice(prefix.length).split('/');
    const name = parts[parts.length - 1];
    if (!IMG_RE.test(name)) continue;
    let level = 'kids', cat = 'new', sub = '';
    if (parts.length >= 2) level = ADULT_DIRS.test(parts[0]) ? 'adults' : 'kids';
    if (parts.length >= 3) cat = parts[1];
    if (parts.length >= 4) sub = parts[2];   // a folder inside a section: kids/تعلم/الحروف-العربية/
    const url = `https://raw.githubusercontent.com/${spec.github}/${encodeURIComponent(branch)}/${e.path.split('/').map(encodeURIComponent).join('/')}`;
    const k = level + '|' + cat + '|' + sub;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push({ type: 'file', name, download_url: url, sha: e.sha || '' });
  }
  const coll = new Intl.Collator('ar', { numeric: true, sensitivity: 'base' });
  const items = [];
  for (const [k, files] of groups) {
    const [level, cat, sub] = k.split('|');
    const list = itemsFromFiles(files, level, level + (cat === 'new' ? '' : '/' + cat) + (sub ? '/' + sub : ''));
    list.sort((a, b) => coll.compare(String(a.name), String(b.name)));
    for (const it of list) { it.category = cat; it.sub = sub || null; }
    items.push(...list);
  }
  return {
    id: String(spec.id || spec.path).replace(/[^\w-]+/g, '_'),
    name: spec.name || spec.path,
    url: 'github:' + spec.github + '/' + spec.path,
    source: 'builtin',
    items
  };
}

export async function loadGithubFolder(spec) {
  try { return await loadGithubTree(spec); } catch (e) { console.warn('tree failed, using folder listing', e); }
  const branch = spec.branch || 'main';
  const root = await listGithub(spec.github, spec.path, branch);
  const items = itemsFromFiles(root, 'kids', 'root');
  const dirs = root.filter((f) => f.type === 'dir');
  const sub = await Promise.allSettled(dirs.map((d) => listGithub(spec.github, d.path, branch)));
  sub.forEach((r, i) => {
    if (r.status !== 'fulfilled') return;
    const level = ADULT_DIRS.test(dirs[i].name) ? 'adults' : 'kids';
    items.push(...itemsFromFiles(r.value, level, dirs[i].name));
  });
  return {
    id: String(spec.id || spec.path).replace(/[^\w-]+/g, '_'),
    name: spec.name || spec.path,
    url: 'github:' + spec.github + '/' + spec.path,
    source: 'builtin',
    items
  };
}

export async function loadMinePack() {
  let rows = [];
  try { rows = await store.all('mine'); } catch (e) { /* ignore */ }
  rows.sort((a, b) => b.created - a.created);
  return {
    id: 'mine',
    name: { ar: 'رسوماتي الخاصة', en: 'My own drawings' },
    source: 'mine',
    items: rows.map((r) => ({
      id: r.id, name: r.name, category: 'mine', level: r.level === 'adults' ? 'adults' : 'kids',
      lineBlob: r.line, colorBlob: r.color || null
    }))
  };
}

// ---------- image loading ----------

function blobUrl(key, blob) {
  if (!urlCache.has(key)) urlCache.set(key, URL.createObjectURL(blob));
  return urlCache.get(key);
}

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image failed: ' + src));
    img.src = src;
  });
}

let _lumCtx = null;
function luminance(color) {
  const c = _lumCtx || (_lumCtx = document.createElement('canvas').getContext('2d'));
  c.fillStyle = '#000';
  c.fillStyle = color;
  const v = c.fillStyle; // normalised #rrggbb or rgba()
  let r, g, b;
  if (v[0] === '#') {
    const n = parseInt(v.slice(1, 7), 16);
    r = (n >> 16) & 255; g = (n >> 8) & 255; b = n & 255;
  } else {
    [r, g, b] = v.match(/[\d.]+/g).map(Number);
  }
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

// Make an SVG drawable as an <img> at a good size, optionally turning it into line art.
function prepareSvg(text, lineArt) {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  const svg = doc.documentElement;
  if (!svg || svg.nodeName.toLowerCase() !== 'svg') throw new Error('bad svg');
  const vb = (svg.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number);
  let w = parseFloat(svg.getAttribute('width')) || vb[2] || 1000;
  let h = parseFloat(svg.getAttribute('height')) || vb[3] || 1000;
  if (!svg.getAttribute('viewBox')) svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  const k = 1400 / Math.max(w, h);
  svg.setAttribute('width', Math.round(w * k));
  svg.setAttribute('height', Math.round(h * k));
  if (lineArt) {
    const whiten = (v) => {
      if (!v) return v;
      const s = v.trim();
      if (s === 'none' || s === 'transparent') return s;
      if (s.startsWith('url(')) return '#ffffff';
      try { return luminance(s) < 0.13 ? s : '#ffffff'; } catch (e) { return '#ffffff'; }
    };
    svg.querySelectorAll('*').forEach((el) => {
      if (el.hasAttribute('fill')) el.setAttribute('fill', whiten(el.getAttribute('fill')));
      const st = el.getAttribute('style');
      if (st && /fill\s*:/.test(st)) {
        el.setAttribute('style', st.replace(/fill\s*:\s*([^;]+)/g, (m, v) => 'fill:' + whiten(v)));
      }
      if (el.nodeName === 'stop') el.setAttribute('stop-color', '#ffffff');
    });
  }
  return new XMLSerializer().serializeToString(svg);
}

async function svgImage(url, lineArt) {
  const key = url + (lineArt ? '#line' : '#color');
  if (!urlCache.has(key)) {
    const r = await fetch(url);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const text = prepareSvg(await r.text(), lineArt);
    urlCache.set(key, URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' })));
  }
  return loadImage(urlCache.get(key));
}

function isSvg(url) { return /\.svg(\?|#|$)/i.test(url || ''); }

// ---------- pictures kept on the phone (downloaded once; a changed picture is downloaded again)
const IMG_CACHE = 'dc-pictures-v1';
const hasCache = () => typeof caches !== 'undefined';
const verKey = (url, ver) => url + (url.includes('?') ? '&' : '?') + 'v=' + encodeURIComponent(ver || '0');
const thumbUrls = new Map();

export async function cachedBlob(url, ver) {
  if (!hasCache()) { const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); }
  const c = await caches.open(IMG_CACHE);
  const key = verKey(url, ver);
  const hit = await c.match(key);
  if (hit) return hit.blob();
  const r = await fetch(url);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const blob = await r.blob();
  try { await c.put(key, new Response(blob, { headers: { 'content-type': blob.type || 'image/png' } })); } catch (e) { /* storage full */ }
  return blob;
}

async function cachedImage(url, ver, tag) {
  const k = verKey(url, ver) + tag;
  if (!urlCache.has(k)) urlCache.set(k, URL.createObjectURL(await cachedBlob(url, ver)));
  return loadImage(urlCache.get(k));
}

// small copy of a picture for the library cards (fast to show, little memory)
const thumbKey = (url, ver) => verKey(url, ver) + '&thumb=1';
async function makeThumb(blob) {
  const bmp = await createImageBitmap(blob);
  const k = 320 / Math.max(bmp.width, bmp.height);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bmp.width * Math.min(1, k))); c.height = Math.max(1, Math.round(bmp.height * Math.min(1, k)));
  const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  x.imageSmoothingQuality = 'high';
  x.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.82));
}

// before the library is drawn: pictures already on the phone get a local address (no flicker)
export async function warmThumbs(items) {
  if (!hasCache()) return;
  const c = await caches.open(IMG_CACHE);
  await Promise.all(items.filter((it) => it.cached && !thumbUrls.has(it.thumb)).map(async (it) => {
    const ver = it.thumb === it.color ? it.colorVer : it.lineVer;
    const hit = (await c.match(thumbKey(it.thumb, ver))) || (await c.match(verKey(it.thumb, ver)));
    if (hit) thumbUrls.set(it.thumb, URL.createObjectURL(await hit.blob()));
  }));
}

// quietly download every picture (2 at a time) so they open at once and work without internet;
// old versions of changed or deleted pictures are removed
let prefetching = null;
export function prefetchPictures(items) {
  if (!hasCache() || prefetching) return prefetching;
  const jobs = [];
  const thumbs = [];
  for (const it of items) {
    if (!it.cached) continue;
    // the card picture first, so the library fills in quickly
    const tv = it.thumb === it.color ? it.colorVer : it.lineVer;
    thumbs.push([it.thumb, tv]);
    jobs.push([it.thumb, tv]);
    if (it.line && it.line !== it.thumb) jobs.push([it.line, it.lineVer]);
    if (it.color && it.color !== it.line && it.color !== it.thumb) jobs.push([it.color, it.colorVer]);
  }
  prefetching = (async () => {
    const c = await caches.open(IMG_CACHE);
    const keep = new Set([...jobs.map(([u, v]) => verKey(u, v)), ...thumbs.map(([u, v]) => thumbKey(u, v))]);
    const thumbSet = new Set(thumbs.map(([u, v]) => verKey(u, v)));
    let i = 0;
    const worker = async () => {
      while (i < jobs.length) {
        const [u, v] = jobs[i++];
        try {
          const blob = await cachedBlob(u, v);
          if (thumbSet.has(verKey(u, v)) && !(await c.match(thumbKey(u, v)))) {
            const t = await makeThumb(blob);
            if (t) {
              await c.put(thumbKey(u, v), new Response(t, { headers: { 'content-type': 'image/jpeg' } }));
              if (!thumbUrls.has(u)) thumbUrls.set(u, URL.createObjectURL(t));
            }
          }
        } catch (e) { /* offline: next time */ }
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    for (const req of await c.keys()) if (!keep.has(req.url)) await c.delete(req);
  })().finally(() => { prefetching = null; });
  return prefetching;
}

export function lineImage(item) {
  if (item.cached && item.line && !isSvg(item.line)) return cachedImage(item.line, item.lineVer, '#l');
  if (item.lineBlob) return loadImage(blobUrl(item.id + '#l', item.lineBlob));
  if (item.art) return svgImage(item.art, true);
  if (isSvg(item.line)) return svgImage(item.line, false);
  return loadImage(item.line);
}

export function colorImage(item) {
  if (item.colorBlob) return loadImage(blobUrl(item.id + '#c', item.colorBlob));
  if (item.art) return svgImage(item.art, false);
  if (item.cached && item.color && !isSvg(item.color)) return cachedImage(item.color, item.colorVer, '#c');
  if (item.color) return isSvg(item.color) ? svgImage(item.color, false) : loadImage(item.color);
  return Promise.resolve(null);
}

// a URL usable directly in <img> for the library cards
export function thumbUrl(item) {
  if (item.thumb && thumbUrls.has(item.thumb)) return thumbUrls.get(item.thumb);
  if (item.thumb) return item.thumb;
  if (item.colorBlob) return blobUrl(item.id + '#c', item.colorBlob);
  if (item.lineBlob) return blobUrl(item.id + '#l', item.lineBlob);
  return item.art || item.color || item.line;
}
