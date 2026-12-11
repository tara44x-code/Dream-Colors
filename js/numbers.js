// Dream Colors — color by number, made automatically from the colored reference picture

import { rgbToHex, hexToRgb } from './brushes.js';

function mk(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

export function buildNumbers(engine, refImg, maxColors = 12) {
  const { W, H, boundary } = engine;
  const n = W * H;
  const rm = engine.regionMap();
  const { labels, sizes, count } = rm;

  const c = mk(W, H);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  ctx.drawImage(refImg, 0, 0, W, H);
  const d = ctx.getImageData(0, 0, W, H).data;

  // average reference color per area
  const sums = new Float64Array(count * 3);
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    const l = labels[i];
    if (l < 0) continue;
    sums[l * 3] += d[p]; sums[l * 3 + 1] += d[p + 1]; sums[l * 3 + 2] += d[p + 2];
  }

  // distance to the nearest line (chamfer 3-4) → where a number fits best
  const INF = 65000;
  const dist = new Uint16Array(n);
  for (let i = 0; i < n; i++) dist[i] = boundary[i] ? 0 : INF;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!dist[i]) continue;
      let v = dist[i];
      if (x > 0) v = Math.min(v, dist[i - 1] + 3);
      if (y > 0) {
        v = Math.min(v, dist[i - W] + 3);
        if (x > 0) v = Math.min(v, dist[i - W - 1] + 4);
        if (x < W - 1) v = Math.min(v, dist[i - W + 1] + 4);
      }
      dist[i] = v;
    }
  }
  for (let y = H - 1; y >= 0; y--) {
    for (let x = W - 1; x >= 0; x--) {
      const i = y * W + x;
      if (!dist[i]) continue;
      let v = dist[i];
      if (x < W - 1) v = Math.min(v, dist[i + 1] + 3);
      if (y < H - 1) {
        v = Math.min(v, dist[i + W] + 3);
        if (x < W - 1) v = Math.min(v, dist[i + W + 1] + 4);
        if (x > 0) v = Math.min(v, dist[i + W - 1] + 4);
      }
      dist[i] = v;
    }
  }
  const best = new Int32Array(count).fill(-1);
  const bestD = new Uint16Array(count);
  for (let i = 0; i < n; i++) {
    const l = labels[i];
    if (l >= 0 && dist[i] > bestD[l]) { bestD[l] = dist[i]; best[l] = i; }
  }

  // which areas get a number
  const minArea = n * 0.00012;
  const regions = [];
  for (let l = 0; l < count; l++) {
    const r = bestD[l] / 3;
    if (sizes[l] < minArea || r < 7) continue;
    const col = [sums[l * 3] / sizes[l], sums[l * 3 + 1] / sizes[l], sums[l * 3 + 2] / sizes[l]];
    const mx = Math.max(...col), mn = Math.min(...col);
    if (mn > 238 && mx - mn < 12) continue; // white paper stays white
    regions.push({ id: l, x: best[l] % W, y: Math.floor(best[l] / W), r, size: sizes[l], col });
  }

  // group similar colors into a small numbered palette
  let pal = [];
  const dist2 = (a, b) => (a[0] - b[0]) ** 2 * 0.3 + (a[1] - b[1]) ** 2 * 0.59 + (a[2] - b[2]) ** 2 * 0.11;
  for (let th = 300; ; th *= 1.6) {
    pal = [];
    for (const rg of regions.slice().sort((a, b) => b.size - a.size)) {
      let k = pal.findIndex((p) => dist2(p.c, rg.col) < th);
      if (k < 0) { pal.push({ c: rg.col.slice(), w: rg.size }); k = pal.length - 1; }
      else {
        const p = pal[k], w = p.w + rg.size;
        p.c = p.c.map((v, j) => (v * p.w + rg.col[j] * rg.size) / w);
        p.w = w;
      }
      rg.k = k;
    }
    if (pal.length <= maxColors || th > 20000) break;
  }
  pal.sort((a, b) => (0.3 * a.c[0] + 0.59 * a.c[1] + 0.11 * a.c[2]) - (0.3 * b.c[0] + 0.59 * b.c[1] + 0.11 * b.c[2]));
  const palette = pal.map((p) => rgbToHex(...p.c));
  for (const rg of regions) {
    // map to sorted palette index
    let bestK = 0, bd = Infinity;
    palette.forEach((h, k) => { const v = dist2(hexToRgb(h), rg.col); if (v < bd) { bd = v; bestK = k; } });
    rg.num = bestK + 1;
    rg.color = palette[bestK];
  }
  return { regions, palette };
}

// Draw the numbers that still need coloring. Returns how many are left.
export function drawNumbers(engine, data) {
  const { W, H } = engine;
  const ctx = engine.nums.getContext('2d');
  ctx.clearRect(0, 0, W, H);
  const paint = engine.paintComposite().getContext('2d').getImageData(0, 0, W, H).data;
  let left = 0;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  for (const rg of data.regions) {
    const p = (rg.y * W + rg.x) * 4;
    const want = hexToRgb(rg.color);
    const done = paint[p + 3] > 180 &&
      Math.abs(paint[p] - want[0]) + Math.abs(paint[p + 1] - want[1]) + Math.abs(paint[p + 2] - want[2]) < 90;
    if (done) continue;
    left++;
    const fs = Math.max(13, Math.min(42, rg.r * 0.95));
    ctx.font = `700 ${fs}px 'Baloo Bhaijaan 2', system-ui, sans-serif`;
    ctx.lineWidth = Math.max(3, fs / 5);
    ctx.strokeStyle = engine.dark ? 'rgba(20,16,46,.85)' : 'rgba(255,255,255,.9)';
    ctx.fillStyle = engine.dark ? '#E9E4FF' : '#4A3F7A';
    ctx.strokeText(String(rg.num), rg.x, rg.y + 1);
    ctx.fillText(String(rg.num), rg.x, rg.y + 1);
  }
  return left;
}
