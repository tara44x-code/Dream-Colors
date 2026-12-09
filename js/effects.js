// Dream Colors — celebration: confetti + a small happy tune (no sound files needed)

export function confetti(host, ms = 2800) {
  const c = document.createElement('canvas');
  c.className = 'confetti';
  host.appendChild(c);
  const r = host.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  c.width = r.width * dpr; c.height = r.height * dpr;
  const ctx = c.getContext('2d');
  ctx.scale(dpr, dpr);
  const colors = ['#FF4F8B', '#FFC83D', '#22D8C8', '#5B3DF5', '#7CE34A', '#FF7A3D'];
  const parts = Array.from({ length: 140 }, () => ({
    x: r.width / 2 + (Math.random() - 0.5) * 80,
    y: r.height * 0.55,
    vx: (Math.random() - 0.5) * 12,
    vy: -6 - Math.random() * 11,
    s: 5 + Math.random() * 7,
    a: Math.random() * Math.PI,
    va: (Math.random() - 0.5) * 0.4,
    c: colors[(Math.random() * colors.length) | 0],
    round: Math.random() < 0.3
  }));
  const t0 = performance.now();
  const step = (t) => {
    const k = (t - t0) / ms;
    ctx.clearRect(0, 0, r.width, r.height);
    for (const p of parts) {
      p.vy += 0.32; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.a += p.va;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - Math.max(0, k - 0.7) / 0.3);
      ctx.translate(p.x, p.y); ctx.rotate(p.a);
      ctx.fillStyle = p.c;
      if (p.round) { ctx.beginPath(); ctx.arc(0, 0, p.s / 2, 0, Math.PI * 2); ctx.fill(); }
      else ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
      ctx.restore();
    }
    if (k < 1) requestAnimationFrame(step);
    else c.remove();
  };
  requestAnimationFrame(step);
}

let audio = null;
export function cheer() {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const notes = [523.25, 659.25, 783.99, 1046.5];
    const now = audio.currentTime;
    notes.forEach((f, i) => {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = 'triangle';
      o.frequency.value = f;
      const t = now + i * 0.12;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.18, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      o.connect(g).connect(audio.destination);
      o.start(t); o.stop(t + 0.5);
    });
  } catch (e) { /* sound is optional */ }
}
