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
    .filter((it) => it && (it.art || it.line))
    .map((it, i) => ({
      id: String(it.id || 'item' + i),
      name: it.name || it.id || '',
      category: it.category || 'other',
      level: it.level === 'adults' ? 'adults' : 'kids',
      art: abs(it.art),
      line: abs(it.line),
      color: abs(it.color),
      thumb: abs(it.thumb)
    }));
  return { id, name: raw.name || id, url: packUrl, source, items };
}

export async function loadPack(url, source = 'user') {
  const raw = await fetchJSON(url);
  return normalizePack(raw, new URL(url, location.href).href, source);
}

export async function loadAllPacks() {
  const packs = [];
  const seen = new Set();
  const add = (p) => {
    let id = p.id;
    while (seen.has(id)) id += '_';
    p.id = id; seen.add(id);
    packs.push(p);
  };

  let builtIn = [];
  try {
    const idx = await fetchJSON(new URL('packs/index.json', location.href).href);
    builtIn = (idx.packs || []).map((p) => new URL(p, new URL('packs/index.json', location.href)).href);
  } catch (e) { console.warn('packs index', e); }

  const results = await Promise.allSettled([
    ...builtIn.map((u) => loadPack(u, 'builtin')),
    ...getUserPackUrls().map((u) => loadPack(u, 'user'))
  ]);
  for (const r of results) if (r.status === 'fulfilled') add(r.value);

  const mine = await loadMinePack();
  if (mine.items.length) add(mine);
  return packs;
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
      id: r.id, name: r.name, category: 'mine', level: 'kids',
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
      try { return luminance(s) < 0.3 ? s : '#ffffff'; } catch (e) { return '#ffffff'; }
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

export function lineImage(item) {
  if (item.lineBlob) return loadImage(blobUrl(item.id + '#l', item.lineBlob));
  if (item.art) return svgImage(item.art, true);
  if (isSvg(item.line)) return svgImage(item.line, false);
  return loadImage(item.line);
}

export function colorImage(item) {
  if (item.colorBlob) return loadImage(blobUrl(item.id + '#c', item.colorBlob));
  if (item.art) return svgImage(item.art, false);
  if (item.color) return isSvg(item.color) ? svgImage(item.color, false) : loadImage(item.color);
  return Promise.resolve(null);
}

// a URL usable directly in <img> for the library cards
export function thumbUrl(item) {
  if (item.thumb) return item.thumb;
  if (item.colorBlob) return blobUrl(item.id + '#c', item.colorBlob);
  if (item.lineBlob) return blobUrl(item.id + '#l', item.lineBlob);
  return item.art || item.color || item.line;
}
