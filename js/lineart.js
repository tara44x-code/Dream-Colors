// Dream Colors — turn any colored picture into a clean coloring page.
//
// 1. scale to full working size (1400–1800 px) with high-quality smoothing
// 2. soften noise, then group the colors into a small palette (k-means)
// 3. keep thin dark outlines that the picture already has
// 4. merge specks into their neighbours
// 5. draw a line wherever two color areas meet — areas are always closed, so "fill" works
// 6. anti-alias the result

const MAX_SIDE = 1800;

function mk(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// Is the picture colored, or already a black & white page?
export function isColorful(img) {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const k = Math.min(1, 400 / Math.max(iw, ih));
  const w = Math.max(1, Math.round(iw * k)), h = Math.max(1, Math.round(ih * k));
  const c = mk(w, h);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;
  let colored = 0;
  for (let i = 0; i < d.length; i += 4) {
    const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
    // clearly colored pixels only: JPEG noise and gray shading do not count
    if (mx > 60 && mx - mn > 45 && (mx - mn) / mx > 0.25) colored++;
  }
  return colored / (w * h) > 0.05;
}

// What kind of picture is it?  'lineart' (ready to color) · 'cartoon' (flat colors) · 'photo'
export function classify(img) {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const k = Math.min(1, 800 / Math.max(iw, ih));
  const w = Math.max(2, Math.round(iw * k)), h = Math.max(2, Math.round(ih * k));
  const c = mk(w, h);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;
  let white = 0, mid = 0, colored = 0;
  const n = w * h;
  for (let i = 0; i < d.length; i += 4) {
    const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    if (mx > 60 && mx - mn > 45 && (mx - mn) / mx > 0.25) colored++;
    if (lum > 215) white++;
    else if (lum > 80) mid++;
  }
  const stats = { white: white / n, mid: mid / n, colored: colored / n };
  if (stats.colored < 0.05 && stats.white > 0.45 && stats.mid < 0.3) return { kind: 'lineart', stats };
  return { kind: isPhoto(img) ? 'photo' : 'cartoon', stats };
}

// integral-image helpers for fast square erosion / dilation of a 0/1 mask
function boxCount(mask, W, H, r) {
  const I = new Uint32Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y++) {
    let row = 0;
    for (let x = 0; x < W; x++) {
      row += mask[y * W + x];
      I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1] + row;
    }
  }
  const out = new Uint16Array(W * H);
  for (let y = 0; y < H; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(H, y + r + 1);
    for (let x = 0; x < W; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(W, x + r + 1);
      out[y * W + x] = I[y1 * (W + 1) + x1] - I[y0 * (W + 1) + x1] - I[y1 * (W + 1) + x0] + I[y0 * (W + 1) + x0];
    }
  }
  return out;
}

function dilate(mask, W, H, r) {
  if (r <= 0) return mask;
  const c = boxCount(mask, W, H, r);
  const out = new Uint8Array(W * H);
  for (let i = 0; i < out.length; i++) out[i] = c[i] > 0 ? 1 : 0;
  return out;
}

function erode(mask, W, H, r) {
  const c = boxCount(mask, W, H, r);
  const out = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    const ry = Math.min(H, y + r + 1) - Math.max(0, y - r);
    for (let x = 0; x < W; x++) {
      const rx = Math.min(W, x + r + 1) - Math.max(0, x - r);
      out[y * W + x] = c[y * W + x] === rx * ry ? 1 : 0;
    }
  }
  return out;
}

function kmeans(data, n, K, iters) {
  // sample pixels
  const step = Math.max(1, Math.floor(n / 40000));
  const samples = [];
  for (let i = 0; i < n; i += step) samples.push(i * 4);
  // init: spread over the luminance range plus a few saturated picks
  const sorted = samples.slice().sort((a, b) =>
    (data[a] * 3 + data[a + 1] * 6 + data[a + 2]) - (data[b] * 3 + data[b + 1] * 6 + data[b + 2]));
  const C = [];
  for (let k = 0; k < K; k++) {
    const p = sorted[Math.floor((k + 0.5) / K * (sorted.length - 1))];
    C.push([data[p], data[p + 1], data[p + 2]]);
  }
  const sums = new Float64Array(K * 4);
  for (let it = 0; it < iters; it++) {
    sums.fill(0);
    for (const p of samples) {
      const r = data[p], g = data[p + 1], b = data[p + 2];
      let best = 0, bd = Infinity;
      for (let k = 0; k < K; k++) {
        const dr = r - C[k][0], dg = g - C[k][1], db = b - C[k][2];
        const dd = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11 + Math.abs(dr - dg) * 0;
        if (dd < bd) { bd = dd; best = k; }
      }
      sums[best * 4] += r; sums[best * 4 + 1] += g; sums[best * 4 + 2] += b; sums[best * 4 + 3]++;
    }
    for (let k = 0; k < K; k++) {
      const c = sums[k * 4 + 3];
      if (c) C[k] = [sums[k * 4] / c, sums[k * 4 + 1] / c, sums[k * 4 + 2] / c];
      else {
        // empty cluster: move it to a random sample
        const p = samples[(Math.random() * samples.length) | 0];
        C[k] = [data[p], data[p + 1], data[p + 2]];
      }
    }
  }
  return C;
}

// Photos (lots of fine texture) need a different, much simpler treatment than drawings
export function isPhoto(img) {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const k = 300 / Math.max(iw, ih);
  const w = Math.max(2, Math.round(iw * k)), h = Math.max(2, Math.round(ih * k));
  const c = mk(w, h);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;
  const L = new Float32Array(w * h);
  for (let i = 0, p = 0; i < w * h; i++, p += 4) L[i] = 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2];
  let busy = 0, flat = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const g = Math.abs(L[i + 1] - L[i - 1]) + Math.abs(L[i + w] - L[i - w]);
      if (g > 24) busy++;
      else if (g < 4) flat++;
    }
  }
  const n = (w - 2) * (h - 2);
  // drawings have large flat areas; photos have texture almost everywhere
  return flat / n < 0.45 && busy / n > 0.18;
}

function modeFilter(labels, W, H, K, passes) {
  let src = labels;
  for (let pass = 0; pass < passes; pass++) {
    const out = new Uint8Array(src.length);
    const cnt = new Uint16Array(K);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        cnt.fill(0);
        for (let dy = -2; dy <= 2; dy++) {
          const yy = Math.min(H - 1, Math.max(0, y + dy));
          for (let dx = -2; dx <= 2; dx++) {
            const xx = Math.min(W - 1, Math.max(0, x + dx));
            cnt[src[yy * W + xx]]++;
          }
        }
        let best = src[y * W + x], bv = 0;
        for (let q = 0; q < K; q++) if (cnt[q] > bv) { bv = cnt[q]; best = q; }
        out[y * W + x] = best;
      }
    }
    src = out;
  }
  return src;
}

function mergeSpecks(labels, W, H, K, minArea, passes) {
  const n = W * H;
  const seen = new Uint8Array(n), stack = new Int32Array(n), pix = new Int32Array(n);
  for (let pass = 0; pass < passes; pass++) {
    seen.fill(0);
    for (let s = 0; s < n; s++) {
      if (seen[s]) continue;
      const L = labels[s];
      let sp = 0, cnt = 0;
      stack[sp++] = s; seen[s] = 1;
      while (sp) {
        const i = stack[--sp]; pix[cnt++] = i;
        const x = i % W;
        if (x > 0 && !seen[i - 1] && labels[i - 1] === L) { seen[i - 1] = 1; stack[sp++] = i - 1; }
        if (x < W - 1 && !seen[i + 1] && labels[i + 1] === L) { seen[i + 1] = 1; stack[sp++] = i + 1; }
        if (i >= W && !seen[i - W] && labels[i - W] === L) { seen[i - W] = 1; stack[sp++] = i - W; }
        if (i < n - W && !seen[i + W] && labels[i + W] === L) { seen[i + W] = 1; stack[sp++] = i + W; }
      }
      if (cnt >= minArea) continue;
      const votes = new Uint32Array(K);
      for (let j = 0; j < cnt; j++) {
        const i = pix[j], x = i % W;
        if (x > 0) votes[labels[i - 1]]++;
        if (x < W - 1) votes[labels[i + 1]]++;
        if (i >= W) votes[labels[i - W]]++;
        if (i < n - W) votes[labels[i + W]]++;
      }
      votes[L] = 0;
      let best = -1, bv = 0;
      for (let q = 0; q < K; q++) if (votes[q] > bv) { bv = votes[q]; best = q; }
      if (best >= 0) for (let j = 0; j < cnt; j++) labels[pix[j]] = best;
    }
  }
}

// photo → sketch lines that follow the real shapes (XDoG edge filter), cleaned up
function photoToLineArt(img, W, H, detail) {
  const n = W * H;
  const sig = Math.max(1.2, W / (detail === 'high' ? 800 : detail === 'low' ? 560 : 650));
  // less detail = only the strongest edges
  const eps = detail === 'high' ? -1.4 : detail === 'low' ? -5.5 : -2.6;

  // 1) gray picture with a little extra contrast
  const base = mk(W, H);
  const bx = base.getContext('2d', { willReadFrequently: true });
  bx.fillStyle = '#fff'; bx.fillRect(0, 0, W, H);
  bx.imageSmoothingQuality = 'high';
  bx.filter = 'grayscale(1) contrast(1.15)';
  bx.drawImage(img, 0, 0, W, H);
  bx.filter = 'none';
  const bd = bx.getImageData(0, 0, W, H);
  // 2) smart smoothing: wipe out texture (grass, stone, noise) but keep the real outlines
  //    (bilateral filter: neighbours only count when their brightness is close)
  const L = new Float32Array(n);
  for (let i = 0; i < n; i++) L[i] = bd.data[i * 4];
  const S = new Float32Array(n);
  const R = 3, rs2 = 2 * 22 * 22;
  const wsp = [];
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) wsp.push([dx, dy, Math.exp(-(dx * dx + dy * dy) / (2 * 2.2 * 2.2))]);
  const rng = new Float32Array(256);
  for (let v = 0; v < 256; v++) rng[v] = Math.exp(-(v * v) / rs2);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x, c = L[i];
      let sum = 0, wsum = 0;
      for (let k = 0; k < wsp.length; k++) {
        const xx = x + wsp[k][0], yy = y + wsp[k][1];
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const v = L[yy * W + xx];
        const w = wsp[k][2] * rng[Math.min(255, Math.abs(v - c) | 0)];
        sum += v * w; wsum += w;
      }
      S[i] = sum / wsum;
    }
  }
  for (let i = 0; i < n; i++) { const v = S[i]; bd.data[i * 4] = bd.data[i * 4 + 1] = bd.data[i * 4 + 2] = v; }
  bx.putImageData(bd, 0, 0);
  // 3) difference of two blurs (XDoG) → line where brightness steps
  const grab = (blur) => {
    const c = mk(W, H);
    const x = c.getContext('2d', { willReadFrequently: true });
    x.filter = `blur(${blur}px)`;
    x.drawImage(base, 0, 0);
    const d = x.getImageData(0, 0, W, H).data;
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) out[i] = d[i * 4];
    return out;
  };
  const g1 = grab(sig), g2 = grab(sig * 1.6);
  let line = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const D = g1[i] - 0.985 * g2[i];
    line[i] = D < eps ? 1 : 0;
  }
  // 4) outline the big light and dark masses too (a dark figure on a dark ground keeps its shape)
  {
    const big = grab(sig * 3.5);
    const hist = new Uint32Array(256);
    for (let i = 0; i < n; i++) hist[big[i] | 0]++;
    // Otsu: the brightness that best splits the picture in two
    let sum = 0; for (let v = 0; v < 256; v++) sum += v * hist[v];
    let sB = 0, wB = 0, best = 0, th = 128;
    for (let v = 0; v < 256; v++) {
      wB += hist[v]; if (!wB) continue;
      const wF = n - wB; if (!wF) break;
      sB += v * hist[v];
      const mB = sB / wB, mF = (sum - sB) / wF;
      const between = wB * wF * (mB - mF) * (mB - mF);
      if (between > best) { best = between; th = v; }
    }
    const mass = new Uint8Array(n);
    for (let i = 0; i < n; i++) mass[i] = big[i] < th ? 1 : 0;
    // drop small blobs so only real shapes are outlined
    const minMass = Math.round(n * 0.004);
    const seen = new Uint8Array(n), stack = new Int32Array(n), pix = new Int32Array(n);
    for (let s0 = 0; s0 < n; s0++) {
      if (seen[s0]) continue;
      const v0 = mass[s0];
      let sp = 0, cnt = 0;
      stack[sp++] = s0; seen[s0] = 1;
      while (sp) {
        const i = stack[--sp]; pix[cnt++] = i;
        const x = i % W;
        if (x > 0 && !seen[i - 1] && mass[i - 1] === v0) { seen[i - 1] = 1; stack[sp++] = i - 1; }
        if (x < W - 1 && !seen[i + 1] && mass[i + 1] === v0) { seen[i + 1] = 1; stack[sp++] = i + 1; }
        if (i >= W && !seen[i - W] && mass[i - W] === v0) { seen[i - W] = 1; stack[sp++] = i - W; }
        if (i < n - W && !seen[i + W] && mass[i + W] === v0) { seen[i + W] = 1; stack[sp++] = i + W; }
      }
      if (cnt < minMass) for (let j = 0; j < cnt; j++) mass[pix[j]] = 1 - v0;
    }
    const edge = new Uint8Array(n);
    for (let y = 0; y < H - 1; y++) {
      for (let x = 0; x < W - 1; x++) {
        const i = y * W + x;
        if (mass[i] !== mass[i + 1] || mass[i] !== mass[i + W]) edge[i] = 1;
      }
    }
    const thick = dilate(edge, W, H, Math.max(1, Math.round(W / 800)));
    for (let i = 0; i < n; i++) if (thick[i]) line[i] = 1;
  }

  // join small gaps, then drop dust
  line = erode(dilate(line, W, H, 1), W, H, 1);
  const seen = new Uint8Array(n), stack = new Int32Array(n), pix = new Int32Array(n);
  const minDust = Math.round(n * (detail === 'low' ? 0.00025 : detail === 'high' ? 0.00003 : 0.00008));
  for (let s0 = 0; s0 < n; s0++) {
    if (!line[s0] || seen[s0]) continue;
    let sp = 0, cnt = 0;
    stack[sp++] = s0; seen[s0] = 1;
    while (sp) {
      const i = stack[--sp]; pix[cnt++] = i;
      const x = i % W;
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) {
        if (j >= 0 && j < n && line[j] && !seen[j]) { seen[j] = 1; stack[sp++] = j; }
      }
    }
    if (cnt < minDust) for (let j = 0; j < cnt; j++) line[pix[j]] = 0;
  }
  const raw = mk(W, H);
  const rctx = raw.getContext('2d');
  const out = rctx.createImageData(W, H);
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    const v = line[i] ? 18 : 255;
    out.data[p] = v; out.data[p + 1] = v; out.data[p + 2] = v; out.data[p + 3] = 255;
  }
  rctx.putImageData(out, 0, 0);
  const fin = mk(W, H);
  const fctx = fin.getContext('2d');
  fctx.fillStyle = '#fff'; fctx.fillRect(0, 0, W, H);
  fctx.filter = 'blur(0.7px)';
  fctx.drawImage(raw, 0, 0);
  fctx.filter = 'none';
  return fin;
}

// Returns a canvas: black lines on white, ready for the coloring engine.
export function toLineArt(img, opts = {}) {
  const K = opts.colors || 14;
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const long = Math.max(iw, ih);
  const k = Math.min(MAX_SIDE, Math.max(1400, long)) / long;
  const W = Math.round(iw * k), H = Math.round(ih * k), n = W * H;
  if (opts.photo ?? isPhoto(img)) return photoToLineArt(img, W, H, opts.detail || 'medium');

  const base = mk(W, H);
  const bctx = base.getContext('2d', { willReadFrequently: true });
  bctx.imageSmoothingEnabled = true;
  bctx.imageSmoothingQuality = 'high';
  bctx.fillStyle = '#fff'; bctx.fillRect(0, 0, W, H);
  bctx.drawImage(img, 0, 0, W, H);
  const orig = bctx.getImageData(0, 0, W, H).data;

  const soft = mk(W, H);
  const sctx = soft.getContext('2d', { willReadFrequently: true });
  sctx.filter = 'blur(1.6px)';
  sctx.drawImage(base, 0, 0);
  sctx.filter = 'none';
  const sd = sctx.getImageData(0, 0, W, H).data;

  // --- palette & labels
  const C = kmeans(sd, n, K, 10);
  const labels = new Uint8Array(n);
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    const r = sd[p], g = sd[p + 1], b = sd[p + 2];
    let best = 0, bd = Infinity;
    for (let q = 0; q < K; q++) {
      const dr = r - C[q][0], dg = g - C[q][1], db = b - C[q][2];
      const dd = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
      if (dd < bd) { bd = dd; best = q; }
    }
    labels[i] = best;
  }

  // --- thin dark outlines already in the picture become lines
  const dark = new Uint8Array(n);
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    const lum = 0.299 * orig[p] + 0.587 * orig[p + 1] + 0.114 * orig[p + 2];
    dark[i] = lum < 70 ? 1 : 0;
  }
  // dark strokes up to ~2% of the width are outlines; wider dark areas stay colorable
  const rThin = Math.max(4, Math.round(W / 110));
  const thick = dilate(erode(dark, W, H, rThin), W, H, rThin);
  const LINE = 255;
  const thin = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (dark[i] && !thick[i]) thin[i] = 1;
  // the outline plus its soft edge: no new lines are drawn inside it
  const edge = dilate(thin, W, H, Math.max(3, Math.round(W / 400)));
  for (let i = 0; i < n; i++) if (edge[i]) labels[i] = LINE;

  // --- merge specks into their biggest neighbour
  const minArea = Math.max(60, Math.round(n * 0.00022));
  const seen = new Uint8Array(n);
  const stack = new Int32Array(n);
  const pix = new Int32Array(n);
  for (let pass = 0; pass < 2; pass++) {
    seen.fill(0);
    for (let s = 0; s < n; s++) {
      if (seen[s] || labels[s] === LINE) continue;
      const L = labels[s];
      let sp = 0, cnt = 0;
      stack[sp++] = s; seen[s] = 1;
      while (sp) {
        const i = stack[--sp];
        pix[cnt++] = i;
        const x = i % W;
        if (x > 0 && !seen[i - 1] && labels[i - 1] === L) { seen[i - 1] = 1; stack[sp++] = i - 1; }
        if (x < W - 1 && !seen[i + 1] && labels[i + 1] === L) { seen[i + 1] = 1; stack[sp++] = i + 1; }
        if (i >= W && !seen[i - W] && labels[i - W] === L) { seen[i - W] = 1; stack[sp++] = i - W; }
        if (i < n - W && !seen[i + W] && labels[i + W] === L) { seen[i + W] = 1; stack[sp++] = i + W; }
      }
      if (cnt >= minArea) continue;
      const votes = new Uint32Array(256);
      for (let j = 0; j < cnt; j++) {
        const i = pix[j], x = i % W;
        if (x > 0) votes[labels[i - 1]]++;
        if (x < W - 1) votes[labels[i + 1]]++;
        if (i >= W) votes[labels[i - W]]++;
        if (i < n - W) votes[labels[i + W]]++;
      }
      votes[L] = 0;
      let best = -1, bv = 0;
      for (let q = 0; q < K; q++) if (votes[q] > bv) { bv = votes[q]; best = q; }
      if (best < 0) {
        // only surrounded by lines: a tiny closed spot, keep it unless it is dust
        if (cnt < 12) for (let j = 0; j < cnt; j++) labels[pix[j]] = LINE;
        continue;
      }
      for (let j = 0; j < cnt; j++) labels[pix[j]] = best;
    }
  }

  // --- lines where areas meet (outlines of the picture are kept separately)
  const line = new Uint8Array(n);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x, L = labels[i];
      if (L === LINE) continue;
      if (x < W - 1 && labels[i + 1] !== L && labels[i + 1] !== LINE) line[i] = 1;
      else if (y < H - 1 && labels[i + W] !== L && labels[i + W] !== LINE) line[i] = 1;
    }
  }
  // lines that ended up as dust (left from merged specks) also go
  for (let i = 0; i < n; i++) if (labels[i] === LINE && !edge[i]) line[i] = 1;
  const thickness = Math.max(1, Math.round(W / 700));
  const lines = dilate(line, W, H, thickness);

  // --- draw the new lines, smooth them, then lay the picture's own outlines on top
  // with their original soft edges (no jagged steps)
  const raw = mk(W, H);
  const rctx = raw.getContext('2d');
  const out = rctx.createImageData(W, H);
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    const v = lines[i] ? 18 : 255;
    out.data[p] = v; out.data[p + 1] = v; out.data[p + 2] = v; out.data[p + 3] = 255;
  }
  rctx.putImageData(out, 0, 0);
  const fin = mk(W, H);
  const fctx = fin.getContext('2d', { willReadFrequently: true });
  fctx.fillStyle = '#fff'; fctx.fillRect(0, 0, W, H);
  fctx.filter = 'blur(0.8px)';
  fctx.drawImage(raw, 0, 0);
  fctx.filter = 'none';
  const fd = fctx.getImageData(0, 0, W, H);
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    if (!edge[i]) continue;
    const lum = 0.299 * orig[p] + 0.587 * orig[p + 1] + 0.114 * orig[p + 2];
    // dark → 18, anything lighter than mid-gray → white, keep the soft edge in between
    const v = Math.max(18, Math.min(255, (lum - 25) * (237 / 85) + 18));
    if (v < fd.data[p]) { fd.data[p] = v; fd.data[p + 1] = v; fd.data[p + 2] = v; }
  }
  fctx.putImageData(fd, 0, 0);
  return fin;
}
