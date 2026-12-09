// Dream Colors — activation keys
// keys/keys.json holds only SHA-256 fingerprints of valid keys, never the keys themselves.
// Removing a fingerprint from that file switches the key off on every device the next time it is online.

const SALT = 'dream-colors-v1:';
const LIVE_URL = 'https://raw.githubusercontent.com/tara44x-code/Dream-Colors/main/keys/keys.json';
const LS = 'dc.license';

export function normalizeKey(k) {
  return String(k || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function formatKey(k) {
  const n = normalizeKey(k).replace(/^DC/, '').slice(0, 12);
  const parts = ['DC'];
  for (let i = 0; i < n.length; i += 4) parts.push(n.slice(i, i + 4));
  return parts.join('-');
}

export async function keyHash(k) {
  const data = new TextEncoder().encode(SALT + normalizeKey(k));
  const buf = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function fetchList(url) {
  const r = await fetch(url + (url.includes('?') ? '&' : '?') + 't=' + Date.now(), { cache: 'no-store' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json();
  if (!Array.isArray(j.hashes)) throw new Error('bad list');
  return new Set(j.hashes);
}

// live list first (so new and removed keys work at once), the copy inside the app when offline
async function loadList() {
  try { return { set: await fetchList(LIVE_URL), live: true }; } catch (e) { /* offline */ }
  try { return { set: await fetchList(new URL('keys/keys.json', location.href).href), live: false }; } catch (e) { /* none */ }
  return { set: null, live: false };
}

export function getLicense() {
  try { return JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) { return null; }
}

function setLicense(v) {
  try {
    if (v) localStorage.setItem(LS, JSON.stringify(v));
    else localStorage.removeItem(LS);
  } catch (e) { /* ignore */ }
}

export async function activate(key) {
  const norm = normalizeKey(key);
  if (!/^DC[A-Z0-9]{12}$/.test(norm)) return { ok: false, reason: 'format' };
  const h = await keyHash(norm);
  const { set } = await loadList();
  if (!set) return { ok: false, reason: 'offline' };
  if (!set.has(h)) return { ok: false, reason: 'invalid' };
  setLicense({ h, k: formatKey(norm).slice(0, 7) + '-••••-••••', at: Date.now() });
  return { ok: true };
}

// true = may use the app. Checks again online; a removed key is switched off.
export async function verify() {
  const lic = getLicense();
  if (!lic || !lic.h) return false;
  const { set, live } = await loadList();
  if (set && live && !set.has(lic.h)) { setLicense(null); return false; }
  return true;
}

export function hasLicense() {
  const l = getLicense();
  return !!(l && l.h);
}

export function deactivate() { setLicense(null); }
