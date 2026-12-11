// Dream Colors — coloring engine
// Layers (bottom → top): paper (CSS) · paint · preview (live stroke) · line art
// Works with mouse, pen (pressure) and touch (pinch to zoom / pan).

import { BRUSHES, hexToRgb, lighten, shade, grainPattern, fillPattern } from './brushes.js';

const MIN_SIDE = 1400;
const MAX_SIDE = 1800;
const HISTORY_BYTES = 90 * 1024 * 1024;
const HISTORY_STEPS = 60;

function mk(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function cropImageData(full, x, y, w, h) {
  const out = new ImageData(w, h);
  const src = full.data, dst = out.data, fw = full.width;
  for (let row = 0; row < h; row++) {
    const s = ((y + row) * fw + x) * 4;
    dst.set(src.subarray(s, s + w * 4), row * w * 4);
  }
  return out;
}

export class ColoringEngine {
  constructor(viewport) {
    this.viewport = viewport;
    this.sheet = document.createElement('div');
    this.sheet.className = 'sheet';
    viewport.appendChild(this.sheet);

    this.tool = 'fill';
    this.color = '#3A86FF';
    this.size = 24;
    this.opacity = 1;
    this.stayInLines = true;
    this.dark = false;
    this.penOnly = false;
    this.penSeen = false;
    this.sym = 1;            // symmetry: 1 (off), 2 (mirror), 4, 8 (kaleidoscope)
    this.fillStyle = 'solid'; // solid | gradient | dots | stripes | stars | hearts
    this.sticker = null;     // what the sticker tool places: { kind: 'img', ref, img } or { kind: 'text', text }
    this.stickers = [];      // placed stickers stay movable: { id, kind, ref|text, x, y, size, rot }
    this.selected = null;    // id of the sticker being edited
    this._stkImg = new Map();
    this.onSelect = () => {};

    this.undoStack = [];
    this.redoStack = [];
    this.historyBytes = 0;

    this.onHistory = () => {};
    this.onCommit = () => {};
    this.onPick = () => {};
    this.onToolHint = () => {};

    this.s = 1; this.tx = 0; this.ty = 0; this.fitS = 1;
    this.pointers = new Map();
    this.stroke = null;
    this.gesture = null;
    this.pan = null;
    this.pendingTap = null;

    this._bindInput();
    this._ro = new ResizeObserver(() => { if (this.W) this.fit(); });
    this._ro.observe(viewport);
  }

  destroy() {
    this._ro.disconnect();
    this._unbind && this._unbind();
    this.viewport.innerHTML = '';
  }

  // ---------- setup ----------
  // maxSide: ready-made coloring pages keep up to 2600 px so fine lines stay sharp
  setLineArt(img, maxSide = MAX_SIDE) {
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    // small pictures are enlarged to 1400 px, big ones keep their detail up to 1800 px
    const long = Math.max(iw, ih);
    const k = Math.min(maxSide, Math.max(MIN_SIDE, long)) / long;
    const W = Math.max(64, Math.round(iw * k)), H = Math.max(64, Math.round(ih * k));
    this.W = W; this.H = H;

    // three paint layers: 0 background · 1 coloring · 2 on top (all under the lines)
    this.layers = [0, 1, 2].map((i) => { const c = mk(W, H); c.className = 'layer paint p' + i; return c; });
    this.active = 1;
    this.paint = this.layers[1];
    this.preview = mk(W, H); this.preview.className = 'layer preview';
    this.nums = mk(W, H); this.nums.className = 'layer nums';
    this.stk = mk(W, H); this.stk.className = 'layer stk-layer';
    this.line = mk(W, H); this.line.className = 'layer line';
    this.raw = mk(W, H);
    this.raw2 = mk(W, H);
    this.mask = mk(W, H);
    this.pctx = this.paint.getContext('2d');
    this.vctx = this.preview.getContext('2d');
    this.rctx = this.raw.getContext('2d');
    this.r2ctx = this.raw2.getContext('2d');
    this.mctx = this.mask.getContext('2d');

    this.sheet.innerHTML = '';
    this.sheet.style.width = W + 'px';
    this.sheet.style.height = H + 'px';
    this.sheet.append(...this.layers, this.nums, this.preview, this.line, this.stk);
    this.stickers = []; this.selected = null;
    this._regionMap = null;

    // Analyse line art → boundary map + line alpha
    const tmp = mk(W, H);
    const tctx = tmp.getContext('2d', { willReadFrequently: true });
    tctx.fillStyle = '#fff';
    tctx.fillRect(0, 0, W, H);
    tctx.drawImage(img, 0, 0, W, H);
    const d = tctx.getImageData(0, 0, W, H).data;
    const n = W * H;
    this.boundary = new Uint8Array(n);
    this.lineAlpha = new Uint8ClampedArray(n);
    for (let i = 0, p = 0; i < n; i++, p += 4) {
      const lum = (0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2]) / 255;
      const dark = 1 - lum;
      this.lineAlpha[i] = Math.max(0, Math.min(255, (dark - 0.06) / 0.6 * 255));
      this.boundary[i] = dark > 0.45 ? 1 : 0;
    }
    this._renderLine();
    this.grain = grainPattern(this.vctx);
    this.undoStack = []; this.redoStack = []; this.historyBytes = 0;
    this.onHistory();
    this.fit();
  }

  _renderLine() {
    const { W, H } = this;
    const ctx = this.line.getContext('2d');
    const img = ctx.createImageData(W, H);
    const c = this.dark ? [244, 241, 255] : [17, 12, 34];
    const a = this.lineAlpha, d = img.data;
    for (let i = 0, p = 0; i < a.length; i++, p += 4) {
      d[p] = c[0]; d[p + 1] = c[1]; d[p + 2] = c[2]; d[p + 3] = a[i];
    }
    ctx.putImageData(img, 0, 0);
  }

  setDark(dark) {
    this.dark = !!dark;
    this.sheet.classList.toggle('dark', this.dark);
    if (this.W) this._renderLine();
  }

  async loadPaint(img, layer = 1) {
    const ctx = this.layers[layer].getContext('2d');
    ctx.clearRect(0, 0, this.W, this.H);
    ctx.drawImage(img, 0, 0, this.W, this.H);
  }

  setLayer(i) {
    this.active = i;
    this.paint = this.layers[i];
    this.pctx = this.paint.getContext('2d');
  }

  setLayerVisible(i, on) { this.layers[i].style.visibility = on ? '' : 'hidden'; }

  layerBlank(i) {
    const d = this.layers[i].getContext('2d').getImageData(0, 0, this.W, this.H).data;
    for (let k = 3; k < d.length; k += 16) if (d[k]) return false;
    return true;
  }

  isBlank() {
    if (this.stickers.length) return false;
    return this.layers.every((_, i) => this.layerBlank(i));
  }

  // all paint layers flattened (for the picker, numbers, coverage, export)
  paintComposite() {
    const c = mk(this.W, this.H);
    const x = c.getContext('2d');
    for (const l of this.layers) if (l.style.visibility !== 'hidden') x.drawImage(l, 0, 0);
    return c;
  }

  // ---------- view (zoom / pan) ----------
  fit() {
    const r = this.viewport.getBoundingClientRect();
    if (!r.width || !this.W) return;
    const s = Math.min(r.width / this.W, r.height / this.H) * 0.96;
    this.fitS = s; this.s = s;
    this.tx = (r.width - this.W * s) / 2;
    this.ty = (r.height - this.H * s) / 2;
    this._applyView();
  }

  _applyView() {
    this.sheet.style.transform = `translate(${this.tx}px, ${this.ty}px) scale(${this.s})`;
  }

  zoomAt(factor, cx, cy) {
    const ns = Math.max(this.fitS * 0.5, Math.min(this.fitS * 10, this.s * factor));
    const k = ns / this.s;
    this.tx = cx - (cx - this.tx) * k;
    this.ty = cy - (cy - this.ty) * k;
    this.s = ns;
    this._applyView();
  }

  _toCanvas(e) {
    const r = this.paint.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) / r.width * this.W,
      y: (e.clientY - r.top) / r.height * this.H
    };
  }

  // ---------- input ----------
  _bindInput() {
    const vp = this.viewport;
    const down = (e) => this._down(e);
    const move = (e) => this._move(e);
    const up = (e) => this._up(e);
    const wheel = (e) => {
      e.preventDefault();
      const r = vp.getBoundingClientRect();
      const f = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
      this.zoomAt(f, e.clientX - r.left, e.clientY - r.top);
    };
    const ctx = (e) => e.preventDefault();
    vp.addEventListener('pointerdown', down);
    vp.addEventListener('pointermove', move);
    vp.addEventListener('pointerup', up);
    vp.addEventListener('pointercancel', up);
    vp.addEventListener('wheel', wheel, { passive: false });
    vp.addEventListener('contextmenu', ctx);
    this._unbind = () => {
      vp.removeEventListener('pointerdown', down);
      vp.removeEventListener('pointermove', move);
      vp.removeEventListener('pointerup', up);
      vp.removeEventListener('pointercancel', up);
      vp.removeEventListener('wheel', wheel);
      vp.removeEventListener('contextmenu', ctx);
    };
  }

  _canDraw(e) {
    if (e.pointerType === 'pen') return true;
    if (e.pointerType === 'touch' && (this.penOnly || this.penSeen)) return false;
    return true;
  }

  _down(e) {
    if (!this.W) return;
    try { this.viewport.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    if (e.pointerType === 'pen') this.penSeen = true;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
    const touches = [...this.pointers.values()].filter((p) => p.type === 'touch');

    if (e.pointerType === 'touch' && touches.length >= 2 && this.tool === 'sticker' && this.selected) {
      const sel = this.stickers.find((x) => x.id === this.selected);
      const before = this.drag ? this.drag.before : this._stkSnap();
      this.drag = null; this.pendingTap = null;
      const [a, b] = touches;
      this.stkPinch = { d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, a0: Math.atan2(b.y - a.y, b.x - a.x), size0: sel.size, rot0: sel.rot, before };
      return;
    }
    if (e.pointerType === 'touch' && touches.length >= 2) {
      if (this.stroke) this._cancelStroke();
      if (this.drag) { this._stkRestore(this.drag.before); this.drag = null; }
      this.pendingTap = null;
      this.pan = null;
      this._startGesture();
      return;
    }
    if (e.pointerType === 'mouse' && (e.button === 1 || e.button === 2)) {
      this.pan = { id: e.pointerId, x: e.clientX, y: e.clientY, tx: this.tx, ty: this.ty };
      return;
    }
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (!this._canDraw(e)) {
      this.pan = { id: e.pointerId, x: e.clientX, y: e.clientY, tx: this.tx, ty: this.ty };
      return;
    }
    if (this.stroke || this.gesture) return;

    const p = this._toCanvas(e);
    const tool = this.tool;
    if (tool === 'sticker') {
      const h = this._hitHandle(p.x, p.y);
      if (h) {
        this.resize = { id: e.pointerId, sid: h.id, d0: Math.hypot(p.x - h.x, p.y - h.y) || 1, a0: Math.atan2(p.y - h.y, p.x - h.x), size0: h.size, rot0: h.rot, before: this._stkSnap() };
        return;
      }
      const hit = this._hitSticker(p.x, p.y);
      if (hit) {
        this.select(hit.id);
        this.drag = { id: e.pointerId, sid: hit.id, ox: p.x - hit.x, oy: p.y - hit.y, before: this._stkSnap(), moved: false };
        return;
      }
      this.pendingTap = { id: e.pointerId, x: e.clientX, y: e.clientY, p };
      return;
    }
    if (tool === 'fill' || tool === 'picker') {
      this.pendingTap = { id: e.pointerId, x: e.clientX, y: e.clientY, p };
      return;
    }
    if (tool === 'gfill') {
      const reg = this._region(Math.floor(p.x), Math.floor(p.y));
      if (!reg) return;
      this.gdrag = { id: e.pointerId, a: p, b: p, reg };
      this._paintMasks([reg]);
      this._gradPreview();
      return;
    }
    this._startStroke(e, p);
  }

  _move(e) {
    const ptr = this.pointers.get(e.pointerId);
    if (!ptr) return;
    ptr.x = e.clientX; ptr.y = e.clientY;
    if (this.gesture) { this._updateGesture(); return; }
    if (this.pan && this.pan.id === e.pointerId) {
      this.tx = this.pan.tx + (e.clientX - this.pan.x);
      this.ty = this.pan.ty + (e.clientY - this.pan.y);
      this._applyView();
      return;
    }
    if (this.stkPinch) {
      const t = [...this.pointers.values()].filter((q) => q.type === 'touch').slice(0, 2);
      const sel = this.stickers.find((x) => x.id === this.selected);
      if (t.length === 2 && sel) {
        const d = Math.hypot(t[0].x - t[1].x, t[0].y - t[1].y);
        const a = Math.atan2(t[1].y - t[0].y, t[1].x - t[0].x);
        sel.size = Math.max(20, Math.min(Math.max(this.W, this.H) * 2, this.stkPinch.size0 * d / this.stkPinch.d0));
        sel.rot = this.stkPinch.rot0 + (a - this.stkPinch.a0);
        this.renderStickers();
        this.onSelect(sel);
      }
      return;
    }
    if (this.resize && this.resize.id === e.pointerId) {
      const p = this._toCanvas(e);
      const sel = this.stickers.find((x) => x.id === this.resize.sid);
      if (sel) {
        const r = this.resize;
        sel.size = Math.max(20, Math.min(Math.max(this.W, this.H) * 2, r.size0 * Math.hypot(p.x - sel.x, p.y - sel.y) / r.d0));
        sel.rot = r.rot0 + (Math.atan2(p.y - sel.y, p.x - sel.x) - r.a0);
        this.renderStickers();
        this.onSelect(sel);
      }
      return;
    }
    if (this.gdrag && this.gdrag.id === e.pointerId) {
      this.gdrag.b = this._toCanvas(e);
      this._gradPreview();
      return;
    }
    if (this.drag && this.drag.id === e.pointerId) {
      const p = this._toCanvas(e);
      const st = this.stickers.find((x) => x.id === this.drag.sid);
      if (st) {
        st.x = Math.max(0, Math.min(this.W, p.x - this.drag.ox));
        st.y = Math.max(0, Math.min(this.H, p.y - this.drag.oy));
        this.drag.moved = true;
        this.renderStickers();
      }
      return;
    }
    if (this.pendingTap && this.pendingTap.id === e.pointerId) {
      if (Math.hypot(e.clientX - this.pendingTap.x, e.clientY - this.pendingTap.y) > 12) this.pendingTap = null;
      return;
    }
    if (this.stroke && this.stroke.id === e.pointerId) {
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
      const list = evs && evs.length ? evs : [e];
      for (const ev of list) this._addPoint(ev);
      this._schedulePreview();
    }
  }

  _up(e) {
    this.pointers.delete(e.pointerId);
    if (this.stkPinch) {
      if ([...this.pointers.values()].filter((q) => q.type === 'touch').length < 2) {
        const b = this.stkPinch.before;
        this.stkPinch = null;
        this._pushStk(b);
      }
      return;
    }
    if (this.resize && this.resize.id === e.pointerId) {
      const b = this.resize.before;
      this.resize = null;
      this._pushStk(b);
      return;
    }
    if (this.gdrag && this.gdrag.id === e.pointerId) {
      const g = this.gdrag;
      this.gdrag = null;
      this.vctx.clearRect(0, 0, this.W, this.H);
      if (e.type !== 'pointercancel') this._gradCommit(g);
      return;
    }
    if (this.gesture) {
      if ([...this.pointers.values()].filter((p) => p.type === 'touch').length < 2) this.gesture = null;
      else this._startGesture();
      return;
    }
    if (this.pan && this.pan.id === e.pointerId) { this.pan = null; return; }
    if (this.drag && this.drag.id === e.pointerId) {
      const d = this.drag;
      this.drag = null;
      if (d.moved) this._pushStk(d.before);
      return;
    }
    if (this.pendingTap && this.pendingTap.id === e.pointerId) {
      const { p } = this.pendingTap;
      this.pendingTap = null;
      if (e.type === 'pointercancel') return;
      if (this.tool === 'fill') this.fillAt(p.x, p.y);
      else if (this.tool === 'sticker') {
        // tapping empty space: first tap only puts the edited sticker down, the next one adds a new sticker
        if (this.selected) this.select(null);
        else this.stickerAt(p.x, p.y);
      }
      else this.pickAt(p.x, p.y);
      return;
    }
    if (this.stroke && this.stroke.id === e.pointerId) {
      if (e.type === 'pointercancel') this._cancelStroke();
      else this._endStroke();
    }
  }

  _startGesture() {
    const t = [...this.pointers.values()].filter((p) => p.type === 'touch').slice(0, 2);
    const r = this.viewport.getBoundingClientRect();
    const mid = { x: (t[0].x + t[1].x) / 2 - r.left, y: (t[0].y + t[1].y) / 2 - r.top };
    this.gesture = {
      d0: Math.hypot(t[0].x - t[1].x, t[0].y - t[1].y) || 1,
      s0: this.s,
      cx: (mid.x - this.tx) / this.s,
      cy: (mid.y - this.ty) / this.s
    };
  }

  _updateGesture() {
    const t = [...this.pointers.values()].filter((p) => p.type === 'touch').slice(0, 2);
    if (t.length < 2) return;
    const r = this.viewport.getBoundingClientRect();
    const g = this.gesture;
    const d = Math.hypot(t[0].x - t[1].x, t[0].y - t[1].y) || 1;
    const mid = { x: (t[0].x + t[1].x) / 2 - r.left, y: (t[0].y + t[1].y) / 2 - r.top };
    this.s = Math.max(this.fitS * 0.5, Math.min(this.fitS * 10, g.s0 * d / g.d0));
    this.tx = mid.x - g.cx * this.s;
    this.ty = mid.y - g.cy * this.s;
    this._applyView();
  }

  // ---------- symmetry ----------
  _xforms() {
    const cx = this.W / 2, cy = this.H / 2;
    const m = (deg, sx, sy) => new DOMMatrix().translate(cx, cy).rotate(deg).scale(sx, sy).translate(-cx, -cy);
    if (this.sym === 2) return [new DOMMatrix(), m(0, -1, 1)];
    if (this.sym === 4) return [new DOMMatrix(), m(0, -1, 1), m(0, 1, -1), m(0, -1, -1)];
    if (this.sym === 8) {
      const out = [];
      for (let k = 0; k < 4; k++) { out.push(m(k * 90, 1, 1)); out.push(m(k * 90, -1, 1)); }
      return out;
    }
    return [new DOMMatrix()];
  }

  _mapPoints(x, y) {
    return this._xforms().map((M) => {
      const q = M.transformPoint(new DOMPoint(x, y));
      return { x: q.x, y: q.y, M };
    });
  }

  // grow a bounding box so it covers all symmetric copies
  _symBox(bb) {
    if (this.sym === 1) return bb;
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (const M of this._xforms()) {
      for (const [x, y] of [[bb.x, bb.y], [bb.x + bb.w, bb.y], [bb.x, bb.y + bb.h], [bb.x + bb.w, bb.y + bb.h]]) {
        const q = M.transformPoint(new DOMPoint(x, y));
        x1 = Math.min(x1, q.x); y1 = Math.min(y1, q.y); x2 = Math.max(x2, q.x); y2 = Math.max(y2, q.y);
      }
    }
    const x = Math.max(0, Math.floor(x1)), y = Math.max(0, Math.floor(y1));
    return { x, y, w: Math.max(1, Math.min(this.W, Math.ceil(x2)) - x), h: Math.max(1, Math.min(this.H, Math.ceil(y2)) - y) };
  }

  // ---------- strokes ----------
  _width(e) {
    const brush = BRUSHES[this.tool] || {};
    let f = 1;
    if (e.pointerType === 'pen' && e.pressure > 0) f = 0.25 + e.pressure * 1.4;
    return Math.max(1, this.size * (brush.sizeMul || 1) * f);
  }

  _startStroke(e, p) {
    const brush = BRUSHES[this.tool];
    if (!brush) return;
    this.before = this.pctx.getImageData(0, 0, this.W, this.H);
    let clip = null;
    if (this.stayInLines && this.tool !== 'eraser') {
      const first = this._region(Math.floor(p.x), Math.floor(p.y));
      if (first) {
        const regs = [first];
        if (this.sym > 1) {
          for (const q of this._mapPoints(p.x, p.y).slice(1)) {
            if (first.mask[Math.floor(q.y) * this.W + Math.floor(q.x)]) continue;
            const r = this._region(Math.floor(q.x), Math.floor(q.y));
            if (r) regs.push(r);
          }
        }
        this._paintMasks(regs);
        clip = true;
      }
    }
    this.rctx.clearRect(0, 0, this.W, this.H);
    this.r2ctx.clearRect(0, 0, this.W, this.H);
    this.vctx.clearRect(0, 0, this.W, this.H);
    const w = this._width(e);
    this.stroke = {
      id: e.pointerId, brush, tool: this.tool, color: brush.fixed || this.color,
      clip, pts: [{ x: p.x, y: p.y, w }], dist: 0,
      minX: p.x, minY: p.y, maxX: p.x, maxY: p.y, maxW: w,
      seed: (Math.random() * 1e9) | 0
    };
    this._setupPreviewStyle();
    if (brush.kind === 'stamp') brush.stamp(this.rctx, p.x, p.y, w, this.color, 0, this.stroke);
    else this._segment(p, p, p, w);
    this._schedulePreview();
  }

  _setupPreviewStyle() {
    const st = this.stroke;
    const b = st.brush;
    if (b.kind === 'erase') {
      this.preview.style.opacity = '0';
      return;
    }
    let blend = b.blend || 'normal';
    if (this.dark) blend = b.blendDark || 'normal';
    this.preview.style.mixBlendMode = blend;
    this.preview.style.opacity = String((b.opacity ?? 1) * this.opacity);
    st.blend = blend === 'normal' ? 'source-over' : blend;
    if (b.atop) st.blend = 'source-atop';   // shading and highlights only touch paint that is already there
    st.alpha = (b.opacity ?? 1) * this.opacity;
  }

  _addPoint(e) {
    const st = this.stroke;
    const p = this._toCanvas(e);
    const last = st.pts[st.pts.length - 1];
    const dx = p.x - last.x, dy = p.y - last.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.8) return;
    const w = this._width(e);
    p.w = w;
    st.minX = Math.min(st.minX, p.x); st.maxX = Math.max(st.maxX, p.x);
    st.minY = Math.min(st.minY, p.y); st.maxY = Math.max(st.maxY, p.y);
    st.maxW = Math.max(st.maxW, w);
    const b = st.brush;
    if (b.kind === 'stamp') {
      const spacing = Math.max(1, w * (b.spacing || 0.2));
      const ang = Math.atan2(dy, dx);
      // st.dist = distance travelled since the last stamp
      let t = Math.max(0, spacing - st.dist);
      let lastT = -st.dist;
      while (t <= dist) {
        const k = t / dist;
        const ww = last.w + (w - last.w) * k;
        b.stamp(this.rctx, last.x + dx * k, last.y + dy * k, ww, st.color, ang, st);
        lastT = t;
        t += spacing;
      }
      st.dist = dist - lastT;
      st.pts.push(p);
    } else {
      st.pts.push(p);
      const n = st.pts.length;
      const p0 = st.pts[n - 3] || st.pts[n - 2];
      const p1 = st.pts[n - 2];
      const p2 = st.pts[n - 1];
      this._segment(p0, p1, p2, (p1.w + p2.w) / 2);
    }
  }

  _segment(p0, p1, p2, w) {
    const st = this.stroke;
    const b = st.brush;
    const m1 = { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 };
    const m2 = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
    const draw = (ctx, color, width) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      if (p0 === p1 && p1 === p2) {
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p1.x + 0.01, p1.y);
      } else {
        ctx.moveTo(m1.x, m1.y);
        ctx.quadraticCurveTo(p1.x, p1.y, m2.x, m2.y);
      }
      ctx.stroke();
    };
    if (b.kind === 'erase') {
      for (const M of this._xforms()) {
        this.pctx.save();
        this.pctx.setTransform(M);
        this.pctx.globalCompositeOperation = 'destination-out';
        draw(this.pctx, '#000', w);
        this.pctx.restore();
      }
      return;
    }
    if (b.kind === 'neon') {
      draw(this.rctx, st.color, w * 0.8);
      draw(this.r2ctx, lighten(st.color, 0.8), Math.max(1, w * 0.28));
      return;
    }
    draw(this.rctx, st.color, w);
  }

  _schedulePreview() {
    if (this._raf) return;
    this._raf = requestAnimationFrame(() => {
      this._raf = 0;
      if (this.stroke) this._composePreview(this.vctx, this.stroke);
    });
  }

  _bbox(st) {
    const pad = st.maxW * (st.brush.glow ? 2.6 : st.brush.soft ? 1.8 : 1) + 4;
    const x = Math.max(0, Math.floor(st.minX - pad));
    const y = Math.max(0, Math.floor(st.minY - pad));
    const x2 = Math.min(this.W, Math.ceil(st.maxX + pad));
    const y2 = Math.min(this.H, Math.ceil(st.maxY + pad));
    return this._symBox({ x, y, w: Math.max(1, x2 - x), h: Math.max(1, y2 - y) });
  }

  _composePreview(ctx, st) {
    const b = st.brush;
    if (b.kind === 'erase') return;
    const bb = this._bbox(st);
    ctx.save();
    ctx.clearRect(bb.x, bb.y, bb.w, bb.h);
    const xf = this._xforms();
    const blit = (src) => {
      if (xf.length === 1) { ctx.drawImage(src, bb.x, bb.y, bb.w, bb.h, bb.x, bb.y, bb.w, bb.h); return; }
      for (const M of xf) { ctx.setTransform(M); ctx.drawImage(src, 0, 0); }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    };
    if (b.glow) {
      ctx.shadowColor = st.color;
      ctx.shadowBlur = Math.max(4, st.maxW * b.glow) * this._shadowScale();
      blit(this.raw);
      if (b.kind === 'neon') blit(this.raw);
      ctx.shadowBlur = 0;
      ctx.shadowColor = 'transparent';
    } else {
      if (b.soft) ctx.filter = `blur(${Math.max(1, st.maxW * 0.3)}px)`;
      blit(this.raw);
      ctx.filter = 'none';
    }
    if (b.kind === 'neon') blit(this.raw2);
    if (b.grain) {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = this.grain;
      ctx.fillRect(bb.x, bb.y, bb.w, bb.h);
    }
    if (st.clip) {
      ctx.globalCompositeOperation = 'destination-in';
      ctx.drawImage(this.mask, bb.x, bb.y, bb.w, bb.h, bb.x, bb.y, bb.w, bb.h);
    }
    if (b.atop) {
      // shading/highlight shows only where there is paint on this layer
      ctx.globalCompositeOperation = 'destination-in';
      ctx.drawImage(this.paint, bb.x, bb.y, bb.w, bb.h, bb.x, bb.y, bb.w, bb.h);
    }
    ctx.restore();
  }

  // shadowBlur is in device px of the canvas and is not scaled by transforms: keep it as is.
  _shadowScale() { return 1; }

  _endStroke() {
    const st = this.stroke;
    if (!st) return;
    if (this._raf) { cancelAnimationFrame(this._raf); this._raf = 0; }
    const bb = this._bbox(st);
    if (st.brush.kind !== 'erase') {
      this._composePreview(this.vctx, st);
      this.pctx.save();
      this.pctx.globalAlpha = st.alpha;
      this.pctx.globalCompositeOperation = st.blend;
      this.pctx.drawImage(this.preview, bb.x, bb.y, bb.w, bb.h, bb.x, bb.y, bb.w, bb.h);
      this.pctx.restore();
      this.vctx.clearRect(0, 0, this.W, this.H);
    }
    this.stroke = null;
    this._pushHistory(bb);
  }

  _cancelStroke() {
    if (!this.stroke) return;
    if (this._raf) { cancelAnimationFrame(this._raf); this._raf = 0; }
    if (this.stroke.brush.kind === 'erase' && this.before) this.pctx.putImageData(this.before, 0, 0);
    this.vctx.clearRect(0, 0, this.W, this.H);
    this.stroke = null;
    this.before = null;
  }

  // ---------- regions & fill ----------
  _region(sx, sy) {
    const { W, H, boundary } = this;
    if (sx < 0 || sy < 0 || sx >= W || sy >= H) return null;
    if (boundary[sy * W + sx]) return null;
    const mask = new Uint8Array(W * H);
    const stack = [sx, sy];
    let minX = sx, maxX = sx, minY = sy, maxY = sy, count = 0;
    while (stack.length) {
      const y = stack.pop(), x0 = stack.pop();
      let x = x0;
      const row = y * W;
      while (x >= 0 && !boundary[row + x] && !mask[row + x]) x--;
      x++;
      let up = false, dn = false;
      while (x < W && !boundary[row + x] && !mask[row + x]) {
        mask[row + x] = 1; count++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y > 0) {
          const i = row - W + x;
          if (!boundary[i] && !mask[i]) { if (!up) { stack.push(x, y - 1); up = true; } } else up = false;
        }
        if (y < H - 1) {
          const i = row + W + x;
          if (!boundary[i] && !mask[i]) { if (!dn) { stack.push(x, y + 1); dn = true; } } else dn = false;
        }
        x++;
      }
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    // grow under the lines so no white halo is left next to them
    const R = 3;
    for (let pass = 0; pass < R; pass++) {
      const x1 = Math.max(0, minX - 1), x2 = Math.min(W - 1, maxX + 1);
      const y1 = Math.max(0, minY - 1), y2 = Math.min(H - 1, maxY + 1);
      const mark = pass + 2;
      for (let y = y1; y <= y2; y++) {
        for (let x = x1; x <= x2; x++) {
          const i = y * W + x;
          if (mask[i] || !boundary[i]) continue;
          const l = x > 0 ? mask[i - 1] : 0, r = x < W - 1 ? mask[i + 1] : 0;
          const u = y > 0 ? mask[i - W] : 0, d = y < H - 1 ? mask[i + W] : 0;
          if ((l && l < mark) || (r && r < mark) || (u && u < mark) || (d && d < mark)) mask[i] = mark;
        }
      }
      minX = x1; maxX = x2; minY = y1; maxY = y2;
    }
    return { mask, x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1, count };
  }

  _paintMasks(regs, rgb) {
    this.mctx.clearRect(0, 0, this.W, this.H);
    const tmp = mk(1, 1);
    for (const reg of regs) {
      const img = this._maskImage(reg, rgb);
      tmp.width = reg.w; tmp.height = reg.h;
      tmp.getContext('2d').putImageData(img, 0, 0);
      this.mctx.drawImage(tmp, reg.x, reg.y);
    }
  }

  _maskImage(reg, rgb) {
    const { W } = this;
    const img = new ImageData(reg.w, reg.h);
    const d = img.data;
    const c = rgb || [0, 0, 0];
    for (let y = 0; y < reg.h; y++) {
      const srow = (reg.y + y) * W + reg.x;
      for (let x = 0; x < reg.w; x++) {
        if (reg.mask[srow + x]) {
          const p = (y * reg.w + x) * 4;
          d[p] = c[0]; d[p + 1] = c[1]; d[p + 2] = c[2]; d[p + 3] = 255;
        }
      }
    }
    return img;
  }

  _paintMask(reg, rgb) {
    const { W } = this;
    const img = new ImageData(reg.w, reg.h);
    const d = img.data;
    const c = rgb || [0, 0, 0];
    for (let y = 0; y < reg.h; y++) {
      const srow = (reg.y + y) * W + reg.x;
      for (let x = 0; x < reg.w; x++) {
        if (reg.mask[srow + x]) {
          const p = (y * reg.w + x) * 4;
          d[p] = c[0]; d[p + 1] = c[1]; d[p + 2] = c[2]; d[p + 3] = 255;
        }
      }
    }
    this.mctx.clearRect(0, 0, this.W, this.H);
    this.mctx.putImageData(img, reg.x, reg.y);
    return img;
  }

  fillAt(x, y) {
    const first = this._region(Math.floor(x), Math.floor(y));
    if (!first) return false;
    const regs = [first];
    if (this.sym > 1) {
      for (const q of this._mapPoints(x, y).slice(1)) {
        const ix = Math.floor(q.x), iy = Math.floor(q.y);
        if (ix < 0 || iy < 0 || ix >= this.W || iy >= this.H) continue;
        if (regs.some((r) => r.mask[iy * this.W + ix])) continue;
        const r = this._region(ix, iy);
        if (r) regs.push(r);
      }
    }
    this.before = this.pctx.getImageData(0, 0, this.W, this.H);
    this._paintMasks(regs);
    let x1 = Infinity, y1 = Infinity, x2 = 0, y2 = 0;
    for (const r of regs) { x1 = Math.min(x1, r.x); y1 = Math.min(y1, r.y); x2 = Math.max(x2, r.x + r.w); y2 = Math.max(y2, r.y + r.h); }
    const bb = { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };

    // what goes into the area: plain color, gradient or a pattern
    const fc = mk(this.W, this.H);
    const f = fc.getContext('2d');
    if (this.fillStyle === 'gradient') {
      for (const r of regs) {
        const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
        const g = f.createRadialGradient(cx - r.w * 0.15, cy - r.h * 0.2, 0, cx, cy, Math.max(r.w, r.h) * 0.65);
        g.addColorStop(0, lighten(this.color, 0.55));
        g.addColorStop(0.55, this.color);
        g.addColorStop(1, shade(this.color, -0.3));
        f.fillStyle = g;
        f.fillRect(r.x, r.y, r.w, r.h);
      }
    } else if (this.fillStyle !== 'solid') {
      f.fillStyle = fillPattern(f, this.fillStyle, this.color, this.dark);
      f.fillRect(bb.x, bb.y, bb.w, bb.h);
    } else {
      f.fillStyle = this.color;
      f.fillRect(bb.x, bb.y, bb.w, bb.h);
    }
    f.globalCompositeOperation = 'destination-in';
    f.drawImage(this.mask, 0, 0);

    this.pctx.save();
    // replace what was there so the new color is clean
    this.pctx.globalCompositeOperation = 'destination-out';
    this.pctx.drawImage(this.mask, bb.x, bb.y, bb.w, bb.h, bb.x, bb.y, bb.w, bb.h);
    this.pctx.globalCompositeOperation = 'source-over';
    this.pctx.globalAlpha = this.opacity;
    this.pctx.drawImage(fc, bb.x, bb.y, bb.w, bb.h, bb.x, bb.y, bb.w, bb.h);
    this.pctx.restore();
    this._pushHistory(bb);
    return true;
  }

  // ---------- stickers (stay movable) ----------
  // ---------- gradient by dragging inside an area ----------
  _gradFill(ctx, g) {
    const { reg } = g;
    let { a, b } = g;
    if (Math.hypot(b.x - a.x, b.y - a.y) < 8) { a = { x: reg.x, y: reg.y }; b = { x: reg.x, y: reg.y + reg.h }; }
    const gr = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
    gr.addColorStop(0, this.color);
    gr.addColorStop(1, this.color2 || lighten(this.color, 0.8));
    ctx.save();
    ctx.fillStyle = gr;
    ctx.fillRect(reg.x, reg.y, reg.w, reg.h);
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(this.mask, 0, 0);
    ctx.restore();
  }

  _gradPreview() {
    const g = this.gdrag;
    this.preview.style.opacity = String(this.opacity);
    this.preview.style.mixBlendMode = 'normal';
    this.vctx.clearRect(0, 0, this.W, this.H);
    this._gradFill(this.vctx, g);
    // the drag line
    const lw = Math.max(2, 3 / (this.s || 1));
    this.vctx.save();
    this.vctx.lineWidth = lw; this.vctx.strokeStyle = '#ffffff'; this.vctx.setLineDash([lw * 3, lw * 2]);
    this.vctx.beginPath(); this.vctx.moveTo(g.a.x, g.a.y); this.vctx.lineTo(g.b.x, g.b.y); this.vctx.stroke();
    this.vctx.restore();
  }

  _gradCommit(g) {
    const bb = { x: g.reg.x, y: g.reg.y, w: g.reg.w, h: g.reg.h };
    this.before = this.pctx.getImageData(0, 0, this.W, this.H);
    const fc = mk(this.W, this.H);
    this._gradFill(fc.getContext('2d'), g);
    this.pctx.save();
    this.pctx.globalCompositeOperation = 'destination-out';
    this.pctx.drawImage(this.mask, bb.x, bb.y, bb.w, bb.h, bb.x, bb.y, bb.w, bb.h);
    this.pctx.globalCompositeOperation = 'source-over';
    this.pctx.globalAlpha = this.opacity;
    this.pctx.drawImage(fc, bb.x, bb.y, bb.w, bb.h, bb.x, bb.y, bb.w, bb.h);
    this.pctx.restore();
    this._pushHistory(bb);
  }

  stickerAt(x, y) {
    const src = this.sticker;
    if (!src) return false;
    const before = this._stkSnap();
    const size = Math.max(40, this.size * 4);
    let last = null;
    for (const q of this._mapPoints(x, y)) {
      const mirrored = q.M.a * q.M.d - q.M.b * q.M.c < 0;
      const rot = Math.atan2(q.M.b, q.M.a);
      last = {
        id: 's' + Math.random().toString(36).slice(2, 9),
        kind: src.kind, ref: src.ref || null, text: src.text || null,
        x: q.x, y: q.y, size, rot, flip: mirrored, alpha: this.opacity, color: this.color, font: src.font || null,
        ...(src.kind === 'text' && src.style ? src.style : {})
      };
      if (src.img) this._stkImg.set(src.ref, src.img);
      this.stickers.push(last);
    }
    this.selected = last.id;
    this.renderStickers();
    this._pushStk(before);
    this.onSelect(last);
    return true;
  }

  registerStickerImage(ref, img) { this._stkImg.set(ref, img); }

  _stkBox(st) {
    if (st.kind === 'text') {
      const ctx = this.stk.getContext('2d');
      ctx.font = this._stkFont(st);
      const w = Math.max(st.size * 0.5, ctx.measureText(st.text || '').width);
      return { w, h: st.size };
    }
    const img = this._stkImg.get(st.ref);
    const iw = img ? (img.naturalWidth || img.width) : 1, ih = img ? (img.naturalHeight || img.height) : 1;
    const k = st.size / Math.max(iw, ih);
    return { w: iw * k, h: ih * k };
  }

  _stkFont(st) {
    const fam = st.font ? `'${st.font}',` : '';
    return `700 ${Math.round(st.size * 0.82)}px ${fam}'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji','Baloo Bhaijaan 2',system-ui,sans-serif`;
  }

  _hitSticker(x, y) {
    for (let i = this.stickers.length - 1; i >= 0; i--) {
      const st = this.stickers[i];
      const { w, h } = this._stkBox(st);
      const c = Math.cos(-st.rot), s2 = Math.sin(-st.rot);
      const dx = x - st.x, dy = y - st.y;
      const lx = dx * c - dy * s2, ly = dx * s2 + dy * c;
      const pad = 12;
      if (Math.abs(lx) <= w / 2 + pad && Math.abs(ly) <= h / 2 + pad) return st;
    }
    return null;
  }

  // corner handles of the selected sticker: drag one to resize and turn it
  _hitHandle(x, y) {
    const st = this.stickers.find((q) => q.id === this.selected);
    if (!st) return null;
    const { w, h } = this._stkBox(st);
    // big enough for a finger, but never so big that the middle of a small sticker counts as a corner
    const rad = Math.max(14, Math.min(26 / (this.s || 1), 0.3 * Math.min(w, h) + 10));
    const c = Math.cos(st.rot), s2 = Math.sin(st.rot);
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const lx = sx * (w / 2 + 10), ly = sy * (h / 2 + 10);
      const hx = st.x + lx * c - ly * s2, hy = st.y + lx * s2 + ly * c;
      const dc = Math.hypot(x - hx, y - hy);
      if (dc <= rad && dc < Math.hypot(x - st.x, y - st.y)) return st;
    }
    return null;
  }

  _drawSticker(ctx, st) {
    const { w, h } = this._stkBox(st);
    ctx.save();
    ctx.translate(st.x, st.y);
    ctx.rotate(st.rot);
    if (st.flip && st.kind !== 'text') ctx.scale(-1, 1);
    ctx.globalAlpha = st.alpha ?? 1;
    if (st.kind === 'text') {
      // text styles: background label, outline (color + thickness), shadow, glow, gradient
      ctx.font = this._stkFont(st);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      const y0 = st.size * 0.04;
      const fill = st.color || '#1E1442';
      if (st.bg) {
        const pad = st.size * 0.28, bh = st.size * 1.12, bw = w + pad * 2;
        ctx.save();
        if (st.shadow) { ctx.shadowColor = 'rgba(20,16,46,.35)'; ctx.shadowBlur = st.size * 0.12; ctx.shadowOffsetY = st.size * 0.05; }
        ctx.fillStyle = st.bg;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(-bw / 2, -bh / 2, bw, bh, bh * 0.3); else ctx.rect(-bw / 2, -bh / 2, bw, bh);
        ctx.fill();
        ctx.restore();
      }
      const ow = st.outlineW == null ? 8 : st.outlineW;   // % of the letter size
      if (ow > 0) {
        ctx.save();
        if (st.shadow && !st.bg) { ctx.shadowColor = 'rgba(20,16,46,.45)'; ctx.shadowBlur = st.size * 0.08; ctx.shadowOffsetX = st.size * 0.04; ctx.shadowOffsetY = st.size * 0.06; }
        ctx.lineWidth = Math.max(1, st.size * ow / 100);
        ctx.strokeStyle = st.outline || '#ffffff';
        ctx.strokeText(st.text, 0, y0);
        ctx.restore();
      }
      ctx.save();
      if (st.grad) {
        const g = ctx.createLinearGradient(0, -st.size / 2, 0, st.size / 2);
        g.addColorStop(0, lighten(fill, 0.55));
        g.addColorStop(1, fill);
        ctx.fillStyle = g;
      } else ctx.fillStyle = fill;
      if (st.glow) {
        ctx.shadowColor = fill; ctx.shadowBlur = st.size * 0.35;
        ctx.fillText(st.text, 0, y0);
      } else if (st.shadow && ow <= 0 && !st.bg) {
        ctx.shadowColor = 'rgba(20,16,46,.45)'; ctx.shadowBlur = st.size * 0.08; ctx.shadowOffsetX = st.size * 0.04; ctx.shadowOffsetY = st.size * 0.06;
      }
      ctx.fillText(st.text, 0, y0);
      ctx.restore();
    } else {
      const img = this._stkImg.get(st.ref);
      if (img) ctx.drawImage(img, -w / 2, -h / 2, w, h);
    }
    ctx.restore();
    return { w, h };
  }

  renderStickers() {
    if (!this.stk) return;
    const ctx = this.stk.getContext('2d');
    ctx.clearRect(0, 0, this.W, this.H);
    for (const st of this.stickers) {
      const { w, h } = this._drawSticker(ctx, st);
      if (st.id === this.selected) {
        ctx.save();
        ctx.translate(st.x, st.y);
        ctx.rotate(st.rot);
        const lw = Math.max(2, this.W / 500);
        ctx.lineWidth = lw;
        ctx.setLineDash([lw * 4, lw * 3]);
        ctx.strokeStyle = '#5B3DF5';
        ctx.strokeRect(-w / 2 - 10, -h / 2 - 10, w + 20, h + 20);
        ctx.setLineDash([]);
        const hr = Math.max(lw * 3, 8 / (this.s || 1));
        for (const [cx, cy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          ctx.beginPath(); ctx.arc(cx * (w / 2 + 10), cy * (h / 2 + 10), hr, 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff'; ctx.fill();
          ctx.lineWidth = Math.max(2, hr / 3); ctx.strokeStyle = '#5B3DF5'; ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  select(id) {
    this.selected = id;
    this.renderStickers();
    this.onSelect(id ? this.stickers.find((x) => x.id === id) : null);
  }

  // change the sticker being edited: { size, rotBy, alpha, color }
  editSelected(ch, record = true) {
    const st = this.stickers.find((x) => x.id === this.selected);
    if (!st) return false;
    const before = record ? this._stkSnap() : null;
    if (ch.size != null) st.size = Math.max(20, ch.size);
    if (ch.rotBy != null) st.rot += ch.rotBy;
    if (ch.alpha != null) st.alpha = ch.alpha;
    if (ch.color != null) st.color = ch.color;
    if (ch.font !== undefined) st.font = ch.font;
    for (const k of ['outline', 'outlineW', 'shadow', 'glow', 'bg', 'grad']) if (ch[k] !== undefined) st[k] = ch[k];
    this.renderStickers();
    if (record) this._pushStk(before);
    return true;
  }

  deleteSelected() {
    if (!this.selected) return;
    const before = this._stkSnap();
    this.stickers = this.stickers.filter((x) => x.id !== this.selected);
    this.selected = null;
    this.renderStickers();
    this._pushStk(before);
    this.onSelect(null);
  }

  bringForward() {
    const i = this.stickers.findIndex((x) => x.id === this.selected);
    if (i < 0 || i === this.stickers.length - 1) return;
    const before = this._stkSnap();
    const [st] = this.stickers.splice(i, 1);
    this.stickers.push(st);
    this.renderStickers();
    this._pushStk(before);
  }

  stickersData() { return this.stickers.map((x) => ({ ...x })); }

  setStickers(list) {
    this.stickers = (list || []).map((x) => ({ ...x }));
    this.selected = null;
    this.renderStickers();
  }

  _stkSnap() { return JSON.stringify(this.stickers); }
  _stkRestore(snap) { this.stickers = JSON.parse(snap); if (!this.stickers.some((x) => x.id === this.selected)) this.selected = null; this.renderStickers(); }

  _pushStk(before) {
    const after = this._stkSnap();
    if (before === after) return;
    this.undoStack.push({ type: 'stk', before, after, bytes: before.length + after.length });
    this.historyBytes += before.length + after.length;
    for (const r of this.redoStack) this.historyBytes -= r.bytes;
    this.redoStack = [];
    this.onHistory();
    this.onCommit();
  }

  // share of the colorable area that has paint (0..1)
  coverage() {
    const d = this.paintComposite().getContext('2d').getImageData(0, 0, this.W, this.H).data;
    const b = this.boundary;
    let tot = 0, painted = 0;
    for (let i = 0; i < b.length; i += 3) {
      if (b[i]) continue;
      tot++;
      if (d[i * 4 + 3] > 40) painted++;
    }
    return tot ? painted / tot : 0;
  }

  // every closed area: label per pixel, plus size of each
  regionMap() {
    if (this._regionMap) return this._regionMap;
    const { W, H, boundary } = this;
    const n = W * H;
    const labels = new Int32Array(n).fill(-1);
    const sizes = [];
    const stack = new Int32Array(n);
    let id = 0;
    for (let s0 = 0; s0 < n; s0++) {
      if (boundary[s0] || labels[s0] !== -1) continue;
      let sp = 0, cnt = 0;
      stack[sp++] = s0; labels[s0] = id;
      while (sp) {
        const i = stack[--sp]; cnt++;
        const x = i % W;
        if (x > 0 && !boundary[i - 1] && labels[i - 1] === -1) { labels[i - 1] = id; stack[sp++] = i - 1; }
        if (x < W - 1 && !boundary[i + 1] && labels[i + 1] === -1) { labels[i + 1] = id; stack[sp++] = i + 1; }
        if (i >= W && !boundary[i - W] && labels[i - W] === -1) { labels[i - W] = id; stack[sp++] = i - W; }
        if (i < n - W && !boundary[i + W] && labels[i + W] === -1) { labels[i + W] = id; stack[sp++] = i + W; }
      }
      sizes.push(cnt);
      id++;
    }
    this._regionMap = { labels, sizes, count: id };
    return this._regionMap;
  }

  pickAt(x, y) {
    const ix = Math.max(0, Math.min(this.W - 1, Math.floor(x)));
    const iy = Math.max(0, Math.min(this.H - 1, Math.floor(y)));
    const d = this.paintComposite().getContext('2d').getImageData(ix, iy, 1, 1).data;
    let hex;
    if (d[3] < 20) hex = this.dark ? '#14102e' : '#ffffff';
    else hex = '#' + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join('');
    this.onPick(hex);
  }

  clearAll() {
    const keep = this.active;
    for (let i = 0; i < this.layers.length; i++) {
      if (this.layerBlank(i)) continue;
      this.setLayer(i);
      this.before = this.pctx.getImageData(0, 0, this.W, this.H);
      this.pctx.clearRect(0, 0, this.W, this.H);
      this._pushHistory({ x: 0, y: 0, w: this.W, h: this.H });
    }
    this.setLayer(keep);
    if (this.stickers.length) {
      const before = this._stkSnap();
      this.stickers = []; this.selected = null;
      this.renderStickers();
      this._pushStk(before);
      this.onSelect(null);
    }
  }


  // ---------- history ----------
  _pushHistory(bb) {
    if (!this.before) return;
    const before = cropImageData(this.before, bb.x, bb.y, bb.w, bb.h);
    const after = this.pctx.getImageData(bb.x, bb.y, bb.w, bb.h);
    this.before = null;
    const bytes = before.data.length * 2;
    this.undoStack.push({ ...bb, before, after, bytes, layer: this.active });
    this.historyBytes += bytes;
    for (const r of this.redoStack) this.historyBytes -= r.bytes;
    this.redoStack = [];
    while (this.undoStack.length > HISTORY_STEPS || (this.historyBytes > HISTORY_BYTES && this.undoStack.length > 1)) {
      this.historyBytes -= this.undoStack.shift().bytes;
    }
    this.onHistory();
    this.onCommit();
  }

  canUndo() { return this.undoStack.length > 0; }
  canRedo() { return this.redoStack.length > 0; }

  undo() {
    const h = this.undoStack.pop();
    if (!h) return;
    if (h.type === 'stk') this._stkRestore(h.before);
    else this.layers[h.layer ?? 1].getContext('2d').putImageData(h.before, h.x, h.y);
    this.redoStack.push(h);
    this.onHistory();
    this.onCommit();
  }

  redo() {
    const h = this.redoStack.pop();
    if (!h) return;
    if (h.type === 'stk') this._stkRestore(h.after);
    else this.layers[h.layer ?? 1].getContext('2d').putImageData(h.after, h.x, h.y);
    this.undoStack.push(h);
    this.onHistory();
    this.onCommit();
  }

  // ---------- export ----------
  composite(maxSide) {
    const k = maxSide ? Math.min(1, maxSide / Math.max(this.W, this.H)) : 1;
    const w = Math.round(this.W * k), h = Math.round(this.H * k);
    const c = mk(w, h);
    const ctx = c.getContext('2d');
    ctx.fillStyle = this.dark ? '#14102e' : '#ffffff';
    ctx.fillRect(0, 0, w, h);
    for (const l of this.layers) if (l.style.visibility !== 'hidden') ctx.drawImage(l, 0, 0, w, h);
    ctx.drawImage(this.line, 0, 0, w, h);
    if (this.stickers.length) {
      ctx.save();
      ctx.scale(k, k);
      for (const st of this.stickers) this._drawSticker(ctx, st);
      ctx.restore();
    }
    return c;
  }

  toBlob(canvas, type = 'image/png', q) {
    return new Promise((res) => canvas.toBlob(res, type, q));
  }

  exportPNG() { return this.toBlob(this.composite()); }
  exportPaint() { return this.toBlob(this.layers[1]); }
  exportLayer(i) { return this.toBlob(this.layers[i]); }
  thumbnail() { return this.toBlob(this.composite(360), 'image/jpeg', 0.85); }
}
