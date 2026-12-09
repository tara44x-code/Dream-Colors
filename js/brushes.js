// Dream Colors — brushes, palettes and color helpers

export function hexToRgb(hex) {
  let h = String(hex).replace('#', '').trim();
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(r, g, b) {
  return '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

export function lighten(hex, k) {
  const [r, g, b] = hexToRgb(hex);
  return rgbToHex(r + (255 - r) * k, g + (255 - g) * k, b + (255 - b) * k);
}

export function shade(hex, k) {
  // k in [-1, 1]: negative darkens, positive lightens
  if (k >= 0) return lighten(hex, k);
  const [r, g, b] = hexToRgb(hex);
  return rgbToHex(r * (1 + k), g * (1 + k), b * (1 + k));
}

let _grainCanvas = null;
export function grainPattern(ctx) {
  if (!_grainCanvas) {
    const s = 160;
    _grainCanvas = document.createElement('canvas');
    _grainCanvas.width = s; _grainCanvas.height = s;
    const g = _grainCanvas.getContext('2d');
    const img = g.createImageData(s, s);
    for (let i = 0; i < s * s; i++) {
      const r = Math.random();
      img.data[i * 4 + 3] = r < 0.28 ? 120 + Math.random() * 135 : 0;
    }
    g.putImageData(img, 0, 0);
  }
  return ctx.createPattern(_grainCanvas, 'repeat');
}

// tile patterns for the fill tool
const _tiles = new Map();
export function fillPattern(ctx, style, color, dark) {
  const key = style + color;
  let t = _tiles.get(key);
  if (!t) {
    const S = 44;
    t = document.createElement('canvas');
    t.width = S; t.height = S;
    const g = t.getContext('2d');
    const light = lighten(color, 0.6);
    g.fillStyle = color;
    g.fillRect(0, 0, S, S);
    g.fillStyle = light;
    g.strokeStyle = light;
    if (style === 'dots') {
      for (const [x, y] of [[11, 11], [33, 33]]) { g.beginPath(); g.arc(x, y, 6, 0, Math.PI * 2); g.fill(); }
    } else if (style === 'stripes') {
      g.lineWidth = 9;
      for (let k = -S; k <= S * 2; k += 22) { g.beginPath(); g.moveTo(k, S); g.lineTo(k + S, 0); g.stroke(); }
    } else if (style === 'stars') {
      const star = (cx, cy, r) => {
        g.beginPath();
        for (let i = 0; i < 10; i++) {
          const rr = i % 2 ? r * 0.45 : r, a = -Math.PI / 2 + i * Math.PI / 5;
          g.lineTo(cx + rr * Math.cos(a), cy + rr * Math.sin(a));
        }
        g.closePath(); g.fill();
      };
      star(11, 12, 8); star(33, 34, 8);
    } else if (style === 'hearts') {
      const heart = (cx, cy, r) => {
        g.beginPath();
        g.moveTo(cx, cy + r * 0.9);
        g.bezierCurveTo(cx - r * 1.4, cy - r * 0.1, cx - r * 0.6, cy - r * 1.1, cx, cy - r * 0.35);
        g.bezierCurveTo(cx + r * 0.6, cy - r * 1.1, cx + r * 1.4, cy - r * 0.1, cx, cy + r * 0.9);
        g.fill();
      };
      heart(11, 12, 7); heart(33, 34, 7);
    }
    _tiles.set(key, t);
  }
  return ctx.createPattern(t, 'repeat');
}

export const FILL_STYLES = ['solid', 'gradient', 'dots', 'stripes', 'stars', 'hearts'];

function dot(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0.4, r), 0, Math.PI * 2);
  ctx.fill();
}

function inCircle(r) {
  const a = Math.random() * Math.PI * 2;
  const d = Math.sqrt(Math.random()) * r;
  return [Math.cos(a) * d, Math.sin(a) * d];
}

const stamps = {
  crayon(ctx, x, y, w, color) {
    ctx.fillStyle = color;
    dot(ctx, x, y, w / 2);
  },
  pencil(ctx, x, y, w, color) {
    ctx.fillStyle = color;
    const r = w / 2;
    const n = Math.max(6, Math.round(r * r * 1.8));
    for (let i = 0; i < n; i++) {
      const [ox, oy] = inCircle(r);
      ctx.globalAlpha = 0.55 + Math.random() * 0.45;
      ctx.fillRect(x + ox, y + oy, 1.6, 1.6);
    }
    ctx.globalAlpha = 1;
  },
  oil(ctx, x, y, w, color, ang) {
    const r = w / 2;
    ctx.fillStyle = color;
    dot(ctx, x, y, r * 0.92);
    // bristle streaks across the stroke direction
    const nx = -Math.sin(ang), ny = Math.cos(ang);
    const bristles = Math.max(5, Math.round(w / 3));
    for (let i = 0; i < bristles; i++) {
      const off = (i / (bristles - 1) - 0.5) * 2 * r * 0.7;
      const k = (Math.sin(i * 12.9898) * 43758.5453) % 1;
      ctx.fillStyle = shade(color, k * 0.38);
      ctx.globalAlpha = 0.75;
      dot(ctx, x + nx * off, y + ny * off, Math.max(0.8, r * 0.14));
    }
    ctx.globalAlpha = 1;
  },
  water(ctx, x, y, w, color) {
    const r = w / 2;
    const [cr, cg, cb] = hexToRgb(color);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${cr},${cg},${cb},0.22)`);
    g.addColorStop(0.7, `rgba(${cr},${cg},${cb},0.18)`);
    g.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
    ctx.fillStyle = g;
    dot(ctx, x, y, r);
  },
  glitter(ctx, x, y, w, color) {
    const r = w / 2;
    ctx.fillStyle = color;
    dot(ctx, x, y, r);
    const n = Math.max(2, Math.round(r / 3));
    for (let i = 0; i < n; i++) {
      const [ox, oy] = inCircle(r);
      const s = 0.6 + Math.random() * 1.6;
      ctx.fillStyle = Math.random() < 0.5 ? '#ffffff' : lighten(color, 0.6);
      if (Math.random() < 0.15) {
        // tiny 4-point star
        const cx = x + ox, cy = y + oy, L = s * 3;
        ctx.beginPath();
        ctx.moveTo(cx, cy - L); ctx.lineTo(cx + s * 0.6, cy); ctx.lineTo(cx, cy + L); ctx.lineTo(cx - s * 0.6, cy);
        ctx.closePath(); ctx.fill();
        ctx.beginPath();
        ctx.moveTo(cx - L, cy); ctx.lineTo(cx, cy + s * 0.6); ctx.lineTo(cx + L, cy); ctx.lineTo(cx, cy - s * 0.6);
        ctx.closePath(); ctx.fill();
      } else {
        dot(ctx, x + ox, y + oy, s * 0.6);
      }
    }
  },
  spray(ctx, x, y, w, color) {
    ctx.fillStyle = color;
    const r = w / 2;
    const n = Math.max(6, Math.round(r * 1.2));
    for (let i = 0; i < n; i++) {
      const [ox, oy] = inCircle(r);
      dot(ctx, x + ox, y + oy, 0.5 + Math.random() * 0.9);
    }
  }
};

// kind: line | stamp | neon | erase | fill | picker
export const BRUSHES = {
  fill: { kind: 'fill' },
  marker: { kind: 'line', opacity: 0.92, blend: 'multiply' },
  crayon: { kind: 'stamp', stamp: stamps.crayon, spacing: 0.12, grain: true, opacity: 0.95 },
  pencil: { kind: 'stamp', stamp: stamps.pencil, spacing: 0.25, sizeMul: 0.45, opacity: 0.95 },
  oil: { kind: 'stamp', stamp: stamps.oil, spacing: 0.08 },
  water: { kind: 'stamp', stamp: stamps.water, spacing: 0.1, opacity: 0.85, blend: 'multiply' },
  neon: { kind: 'neon', glow: 1.4, blendDark: 'screen' },
  fluo: { kind: 'line', glow: 0.5, opacity: 0.95 },
  glitter: { kind: 'stamp', stamp: stamps.glitter, spacing: 0.3 },
  spray: { kind: 'stamp', stamp: stamps.spray, spacing: 0.15, sizeMul: 1.6 },
  eraser: { kind: 'erase' },
  picker: { kind: 'picker' },
  sticker: { kind: 'sticker' }
};

export const TOOL_ORDER = {
  kids: ['fill', 'marker', 'crayon', 'neon', 'glitter', 'water', 'sticker', 'eraser'],
  adults: ['fill', 'marker', 'pencil', 'crayon', 'oil', 'water', 'neon', 'fluo', 'glitter', 'spray', 'sticker', 'eraser', 'picker']
};

export const PALETTES = {
  normal: ['#E63946', '#FF7A3D', '#FFC83D', '#FFE66D', '#7CE34A', '#2A9D8F', '#3A86FF', '#1D3FA6',
    '#8338EC', '#FF4F8B', '#FFB4C8', '#8B5A2B', '#F2D2A9', '#9AA0A6', '#3C3C46', '#FFFFFF'],
  water: ['#D96C75', '#F4A6B8', '#F7C59F', '#FFD59E', '#E8E59A', '#A8E0B5', '#7FC8C8', '#9BC1F0',
    '#6E8FD6', '#C6A8F0', '#B48EC9', '#C49A7A', '#E9D8C4', '#A7B2BC', '#5F6B78', '#FFFFFF'],
  oil: ['#B3261E', '#D9531E', '#E0A526', '#F3D36B', '#5B8C2A', '#1F6E5A', '#1F5AA6', '#0F2A5C',
    '#5B2A86', '#B03060', '#E8B4A0', '#6B3E1F', '#D8C3A5', '#7A7A72', '#2A2622', '#F5F0E6'],
  neon: ['#FF2BD6', '#FF3131', '#FF5F1F', '#FFF01F', '#CCFF00', '#39FF14', '#1FFFA5', '#00F0FF',
    '#00A2FF', '#7B61FF', '#B026FF', '#FF6EC7', '#FFFFFF'],
  fluo: ['#FF6EC7', '#FF5E5E', '#FF9F1C', '#FFAA1D', '#FFFF33', '#DFFF00', '#CCFF00', '#66FF66',
    '#00FFEF', '#7DF9FF', '#E36BFF', '#FF85FF']
};

export function paletteFor(tool) {
  if (tool === 'neon') return PALETTES.neon;
  if (tool === 'fluo') return PALETTES.fluo;
  if (tool === 'water') return PALETTES.water;
  if (tool === 'oil') return PALETTES.oil;
  return PALETTES.normal;
}

// small icon per tool (stroke icons, inherit currentColor)
const I = (d) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const TOOL_ICONS = {
  fill: I('<path d="M5 11l7-7 7 7-7 7z"/><path d="M5 11h14"/><path d="M20 16s-2 2.2-2 3.5a2 2 0 0 0 4 0C22 18.2 20 16 20 16z"/>'),
  marker: I('<path d="M14 4l6 6-9 9H5v-6z"/><path d="M12 6l6 6"/>'),
  crayon: I('<path d="M4 20l3-1 12-12-2-2L5 17z"/><path d="M15 5l4 4"/><path d="M7 15l2 2"/>'),
  pencil: I('<path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 6l3 3"/>'),
  oil: I('<path d="M18 3l3 3-8 8-3-3z"/><path d="M10 11c-3 0-5 2-5 5 0 2-1 3-2 4 4 1 9 0 10-4"/>'),
  water: I('<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>'),
  neon: I('<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>'),
  fluo: I('<path d="M9 14l-4 4v2h4l4-4"/><path d="M9 14l7-9 3 3-9 7z"/><path d="M3 21h18"/>'),
  glitter: I('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>'),
  spray: I('<rect x="7" y="9" width="8" height="12" rx="2"/><path d="M9 9V6h4v3"/><path d="M17 5h.01M20 4h.01M20 8h.01M17 2h.01"/>'),
  eraser: I('<path d="M20 20H9l-5-5a2 2 0 0 1 0-3l8-8a2 2 0 0 1 3 0l5 5a2 2 0 0 1 0 3l-8 8"/><path d="M7 11l6 6"/>'),
  sticker: I('<path d="M15 3H6a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3h7l8-8V6a3 3 0 0 0-3-3z"/><path d="M13 21v-5a3 3 0 0 1 3-3h5"/><path d="M8 10h.01M12 10h.01M8.5 14a4 4 0 0 0 5 0"/>'),
  picker: I('<path d="M19 5a2.8 2.8 0 0 0-4 0l-2 2-1-1-2 2 1 1-7 7v3h3l7-7 1 1 2-2-1-1 2-2a2.8 2.8 0 0 0 0-4z"/>')
};
