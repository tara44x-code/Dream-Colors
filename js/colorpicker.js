// Dream Colors — professional color picker: hue, saturation, brightness, hex, and "my colors"
import { hexToRgb, rgbToHex } from './brushes.js';

function rgb2hsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) {
    if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
  }
  return [h, mx ? d / mx : 0, mx];
}

function hsv2rgb(h, s, v) {
  const c = v * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0]; else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x]; else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c]; else [r, g, b] = [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}

// mount into an element; returns { get(), set(hex) }
export function mountPicker(root, initial, onChange) {
  root.innerHTML = `
    <div class="cp">
      <canvas class="cp-sv" width="300" height="200" aria-label="saturation and brightness"></canvas>
      <canvas class="cp-hue" width="300" height="26" aria-label="hue"></canvas>
      <div class="cp-row"><span class="cp-prev"></span><input class="cp-hex" dir="ltr" maxlength="7" aria-label="hex"></div>
    </div>`;
  const sv = root.querySelector('.cp-sv'), hue = root.querySelector('.cp-hue');
  const prev = root.querySelector('.cp-prev'), hex = root.querySelector('.cp-hex');
  let [h, s, v] = rgb2hsv(...hexToRgb(initial || '#3A86FF'));
  const cur = () => rgbToHex(...hsv2rgb(h, s, v));
  function draw() {
    const x = sv.getContext('2d');
    const W = sv.width, H = sv.height;
    x.fillStyle = rgbToHex(...hsv2rgb(h, 1, 1)); x.fillRect(0, 0, W, H);
    let g = x.createLinearGradient(0, 0, W, 0); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, '#000');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.lineWidth = 3; x.strokeStyle = v > 0.5 && s < 0.5 ? '#1E1442' : '#fff';
    x.beginPath(); x.arc(s * W, (1 - v) * H, 9, 0, Math.PI * 2); x.stroke();
    const y = hue.getContext('2d');
    const hg = y.createLinearGradient(0, 0, hue.width, 0);
    for (let i = 0; i <= 6; i++) hg.addColorStop(i / 6, rgbToHex(...hsv2rgb((i * 60) % 360, 1, 1)));
    y.fillStyle = hg; y.fillRect(0, 0, hue.width, hue.height);
    y.lineWidth = 3; y.strokeStyle = '#fff';
    y.strokeRect(h / 360 * hue.width - 4, 1, 8, hue.height - 2);
    const c = cur();
    prev.style.background = c;
    if (document.activeElement !== hex) hex.value = c;
    onChange && onChange(c);
  }
  const drag = (el, fn) => {
    const go = (e) => { const r = el.getBoundingClientRect(); fn(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))); draw(); };
    el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); go(e); });
    el.addEventListener('pointermove', (e) => { if (e.buttons || e.pointerType === 'touch') go(e); });
    el.style.touchAction = 'none';
  };
  drag(sv, (px, py) => { s = px; v = 1 - py; });
  drag(hue, (px) => { h = px * 359.9; });
  hex.addEventListener('input', () => {
    if (/^#?[0-9a-f]{6}$/i.test(hex.value.trim())) {
      [h, s, v] = rgb2hsv(...hexToRgb(hex.value.trim()));
      draw();
    }
  });
  draw();
  return { get: cur, set: (c) => { [h, s, v] = rgb2hsv(...hexToRgb(c)); draw(); } };
}
