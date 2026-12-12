// Dream Colors — live update for the Android app, done by the app itself:
// download web.zip → unpack it in the app's private folder → tell the WebView to serve from there.
// (Same address inside the app, so saved drawings stay where they are.)

// ---- unzip (stored and deflate entries; uses the browser's own decompressor)
async function inflateRaw(bytes) {
  const ds = new DecompressionStream('deflate-raw');
  const stream = new Blob([bytes]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function unzip(buf) {
  const u8 = new Uint8Array(buf);
  const dv = new DataView(buf);
  // end of central directory: search backwards for the signature
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('zip: no directory');
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const dec = new TextDecoder();
  const files = [];
  for (let k = 0; k < count; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('zip: bad entry');
    const method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
    p += 46 + nlen + xlen + clen;
    if (name.endsWith('/')) continue;
    if (name.includes('..') || name.startsWith('/')) throw new Error('zip: unsafe path');
    const lnlen = dv.getUint16(local + 26, true), lxlen = dv.getUint16(local + 28, true);
    const start = local + 30 + lnlen + lxlen;
    const raw = u8.subarray(start, start + csize);
    let data;
    if (method === 0) data = raw.slice();
    else if (method === 8) data = await inflateRaw(raw);
    else throw new Error('zip: method ' + method);
    files.push({ name, data });
  }
  return files;
}

function toBase64(u8) {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}

// returns 'applied' | 'pending' (used next start) — throws with a readable message on failure
export async function installBundle({ zipUrl, build, applyNow, log }) {
  const C = window.Capacitor;
  const FS = C.Plugins.Filesystem, WV = C.Plugins.WebView;
  if (!FS || !WV) throw new Error('missing Filesystem/WebView plugin');
  log('download ' + zipUrl);
  const r = await fetch(zipUrl + (zipUrl.includes('?') ? '&' : '?') + 't=' + Date.now(), { cache: 'no-store' });
  if (!r.ok) throw new Error('download HTTP ' + r.status);
  const buf = await r.arrayBuffer();
  log('unpack ' + Math.round(buf.byteLength / 1024) + ' KB');
  const files = await unzip(buf);
  if (!files.some((f) => f.name === 'index.html')) throw new Error('zip has no index.html');
  const dir = 'live/' + build;
  try { await FS.rmdir({ path: dir, directory: 'DATA', recursive: true }); } catch (e) { /* not there yet */ }
  let n = 0;
  for (const f of files) {
    await FS.writeFile({ path: dir + '/' + f.name, data: toBase64(f.data), directory: 'DATA', recursive: true });
    n++;
  }
  log('wrote ' + n + ' files');
  const { uri } = await FS.getUri({ path: dir, directory: 'DATA' });
  const path = decodeURIComponent(uri.replace(/^file:\/\//, ''));
  try { localStorage.setItem('dc.livePath', path); localStorage.setItem('dc.liveBuild', String(build)); } catch (e) { /* ignore */ }
  if (applyNow) {
    await WV.setServerBasePath({ path });   // reloads the app from the new files
    await WV.persistServerBasePath();       // and keeps them after a restart
    return 'applied';
  }
  return 'pending';
}

// a bundle downloaded while the child was coloring: switch to it when the app starts next time
export async function applyPending(currentBuild) {
  const C = window.Capacitor;
  const WV = C && C.Plugins && C.Plugins.WebView;
  if (!WV) return false;
  let path = null, build = 0;
  try { path = localStorage.getItem('dc.livePath'); build = Number(localStorage.getItem('dc.liveBuild') || 0); } catch (e) { return false; }
  if (!path || !(build > Number(currentBuild))) return false;
  await WV.setServerBasePath({ path });
  await WV.persistServerBasePath();
  return true;
}

// Switching to new files reloads the page at once, so the "keep them after a restart" call
// may never get through. So at every start: if the app runs from downloaded files, keep them,
// and remove older downloaded versions (keeping the one waiting for the next start).
export async function keepLiveBundle() {
  const C = window.Capacitor;
  const WV = C && C.Plugins && C.Plugins.WebView, FS = C && C.Plugins && C.Plugins.Filesystem;
  if (!WV || !WV.getServerBasePath) return null;
  let live = null, waiting = null;
  try { live = localStorage.getItem('dc.livePath'); waiting = localStorage.getItem('dc.liveBuild'); } catch (e) { /* ignore */ }
  const { path } = (await WV.getServerBasePath()) || {};
  if (live && path === live) await WV.persistServerBasePath();
  if (FS && FS.readdir) {
    try {
      const cur = path && path.includes('/live/') ? path.split('/live/').pop().replace(/\/$/, '') : null;
      const { files } = await FS.readdir({ path: 'live', directory: 'DATA' });
      for (const f of files || []) {
        const name = typeof f === 'string' ? f : f.name;
        if (name && name !== cur && name !== waiting) {
          await FS.rmdir({ path: 'live/' + name, directory: 'DATA', recursive: true });
        }
      }
    } catch (e) { /* no downloaded versions */ }
  }
  return path;
}
