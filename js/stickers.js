// Dream Colors — stickers (original simple drawings)
const O = 'stroke="#1E1442" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"';
const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="200" height="200">${body}</svg>`;

function starPts(cx, cy, ro, ri, n = 5) {
  const p = [];
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? ri : ro, a = -Math.PI / 2 + i * Math.PI / n;
    p.push((cx + r * Math.cos(a)).toFixed(1) + ',' + (cy + r * Math.sin(a)).toFixed(1));
  }
  return p.join(' ');
}

export const STICKERS = [
  { id: 'star', svg: svg(`<polygon points="${starPts(50, 53, 44, 19)}" fill="#FFC83D" ${O}/><circle cx="40" cy="52" r="3.5" fill="#1E1442"/><circle cx="60" cy="52" r="3.5" fill="#1E1442"/><path d="M43 62q7 6 14 0" fill="none" ${O}/>`) },
  { id: 'heart', svg: svg(`<path d="M50 88C18 66 8 46 16 30c7-14 26-16 34 0 8-16 27-14 34 0 8 16-2 36-34 58z" fill="#FF4F8B" ${O}/><path d="M28 32q4-6 11-6" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>`) },
  { id: 'flower', svg: svg(`${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="50" cy="26" rx="14" ry="20" fill="#FF85B3" ${O} transform="rotate(${a} 50 50)"/>`).join('')}<circle cx="50" cy="50" r="15" fill="#FFC83D" ${O}/>`) },
  { id: 'sun', svg: svg(`${Array.from({ length: 10 }, (_, i) => `<path d="M50 6v14" ${O} transform="rotate(${i * 36} 50 50)"/>`).join('')}<circle cx="50" cy="50" r="26" fill="#FFC83D" ${O}/><circle cx="41" cy="47" r="3.5" fill="#1E1442"/><circle cx="59" cy="47" r="3.5" fill="#1E1442"/><path d="M41 57q9 8 18 0" fill="none" ${O}/>`) },
  { id: 'rainbow', svg: svg(`<path d="M8 74a42 42 0 0 1 84 0" fill="none" stroke="#E63946" stroke-width="9"/><path d="M17 74a33 33 0 0 1 66 0" fill="none" stroke="#FFC83D" stroke-width="9"/><path d="M26 74a24 24 0 0 1 48 0" fill="none" stroke="#7CE34A" stroke-width="9"/><path d="M35 74a15 15 0 0 1 30 0" fill="none" stroke="#3A86FF" stroke-width="9"/><path d="M4 78q6-14 18-6 8-8 16 2 4 8-6 10H8q-6-2-4-6z" fill="#fff" ${O}/><path d="M62 78q6-14 18-6 8-8 16 2 4 8-6 10H66q-6-2-4-6z" fill="#fff" ${O}/>`) },
  { id: 'crown', svg: svg(`<path d="M12 74L8 28l22 20 20-30 20 30 22-20-4 46z" fill="#FFC83D" ${O}/><rect x="12" y="72" width="76" height="14" rx="3" fill="#E0A526" ${O}/><circle cx="50" cy="56" r="6" fill="#FF4F8B" ${O}/><circle cx="30" cy="62" r="4.5" fill="#3A86FF" ${O}/><circle cx="70" cy="62" r="4.5" fill="#7CE34A" ${O}/>`) },
  { id: 'balloon', svg: svg(`<path d="M50 70q-6 12 4 26" fill="none" ${O}/><ellipse cx="50" cy="38" rx="26" ry="32" fill="#8338EC" ${O}/><path d="M45 69h10l-5 6z" fill="#8338EC" ${O}/><path d="M36 26q4-8 12-10" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>`) },
  { id: 'moon', svg: svg(`<path d="M62 10a40 40 0 1 0 28 62A34 34 0 0 1 62 10z" fill="#FFE66D" ${O}/><polygon points="${starPts(78, 26, 9, 4)}" fill="#FFC83D" ${O}/>`) },
  { id: 'butterfly', svg: svg(`<ellipse cx="30" cy="36" rx="22" ry="18" fill="#22D8C8" ${O} transform="rotate(-25 30 36)"/><ellipse cx="70" cy="36" rx="22" ry="18" fill="#22D8C8" ${O} transform="rotate(25 70 36)"/><ellipse cx="34" cy="68" rx="15" ry="13" fill="#FF4F8B" ${O}/><ellipse cx="66" cy="68" rx="15" ry="13" fill="#FF4F8B" ${O}/><ellipse cx="50" cy="52" rx="6" ry="30" fill="#8B5A2B" ${O}/><path d="M46 24q-6-12-14-14M54 24q6-12 14-14" fill="none" ${O}/>`) },
  { id: 'cloud', svg: svg(`<path d="M22 76q-16 0-16-14 0-14 16-14 2-20 22-20 14 0 20 12 4-4 12-4 16 0 16 18 8 2 8 10 0 12-14 12z" fill="#fff" ${O}/><circle cx="40" cy="58" r="3.5" fill="#1E1442"/><circle cx="60" cy="58" r="3.5" fill="#1E1442"/><path d="M44 66q6 5 12 0" fill="none" ${O}/><circle cx="32" cy="66" r="4" fill="#FFB4C8"/><circle cx="68" cy="66" r="4" fill="#FFB4C8"/>`) },
  { id: 'note', svg: svg(`<path d="M38 72V20l44-8v50" fill="none" stroke="#1E1442" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/><ellipse cx="28" cy="74" rx="13" ry="10" fill="#3A86FF" ${O}/><ellipse cx="72" cy="66" rx="13" ry="10" fill="#3A86FF" ${O}/><path d="M38 32l44-8" stroke="#1E1442" stroke-width="6" stroke-linecap="round"/>`) },
  { id: 'sparkle', svg: svg(`<path d="M50 6l9 30 30 9-30 9-9 30-9-30-30-9 30-9z" fill="#FFE66D" ${O}/><path d="M80 66l4 10 10 4-10 4-4 10-4-10-10-4 10-4z" fill="#FF85B3" ${O}/>`) },
  { id: 'cat', svg: svg(`<path d="M22 40L18 10l22 16M78 40l4-30-22 16" fill="#FF9F43" ${O}/><circle cx="50" cy="56" r="34" fill="#FF9F43" ${O}/><ellipse cx="38" cy="50" rx="5" ry="7" fill="#1E1442"/><ellipse cx="62" cy="50" rx="5" ry="7" fill="#1E1442"/><path d="M46 62h8l-4 5z" fill="#FF4F8B" ${O}/><path d="M50 67q-4 6-10 4M50 67q4 6 10 4M30 62H12M30 68l-16 4M70 62h18M70 68l16 4" fill="none" ${O}/>`) },
  { id: 'dog', svg: svg(`<ellipse cx="22" cy="44" rx="12" ry="24" fill="#8B5A2B" ${O} transform="rotate(20 22 44)"/><ellipse cx="78" cy="44" rx="12" ry="24" fill="#8B5A2B" ${O} transform="rotate(-20 78 44)"/><circle cx="50" cy="52" r="32" fill="#F2D2A9" ${O}/><circle cx="39" cy="46" r="4.5" fill="#1E1442"/><circle cx="61" cy="46" r="4.5" fill="#1E1442"/><ellipse cx="50" cy="60" rx="8" ry="6" fill="#1E1442"/><path d="M50 66v6M42 74q8 6 16 0" fill="none" ${O}/><path d="M47 76q3 10 6 0" fill="#FF4F8B" ${O}/>`) },
  { id: 'cake', svg: svg(`<rect x="16" y="50" width="68" height="38" rx="6" fill="#FFB4C8" ${O}/><path d="M16 62q8 8 17 0t17 0 17 0 17 0" fill="none" ${O}/><rect x="16" y="50" width="68" height="10" rx="4" fill="#fff" ${O}/><rect x="46" y="28" width="8" height="22" rx="2" fill="#3A86FF" ${O}/><path d="M50 12q-7 9 0 14 7-5 0-14z" fill="#FFC83D" ${O}/>`) },
  { id: 'gift', svg: svg(`<rect x="14" y="40" width="72" height="48" rx="5" fill="#7CE34A" ${O}/><rect x="10" y="28" width="80" height="16" rx="4" fill="#5FC23A" ${O}/><rect x="44" y="28" width="12" height="60" fill="#E63946" ${O}/><path d="M50 28c-10-18-30-14-22-2 4 5 14 3 22 2zM50 28c10-18 30-14 22-2-4 5-14 3-22 2z" fill="#E63946" ${O}/>`) },
  { id: 'apple', svg: svg(`<path d="M50 30c-14-10-38-4-36 22 2 24 20 40 36 32 16 8 34-8 36-32 2-26-22-32-36-22z" fill="#E63946" ${O}/><path d="M50 30q0-12 8-18" fill="none" ${O}/><path d="M54 22q14-10 22 0-12 8-22 0z" fill="#7CE34A" ${O}/><path d="M28 44q2-8 10-10" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>`) },
  { id: 'fish', svg: svg(`<path d="M70 50l22-18v36z" fill="#FFC83D" ${O}/><ellipse cx="44" cy="50" rx="32" ry="22" fill="#22D8C8" ${O}/><circle cx="28" cy="45" r="5" fill="#1E1442"/><path d="M50 32q8 18 0 36M60 36q6 14 0 28" fill="none" ${O}/>`) },
  { id: 'tree', svg: svg(`<rect x="44" y="62" width="12" height="30" rx="3" fill="#8B5A2B" ${O}/><circle cx="50" cy="40" r="26" fill="#5FC23A" ${O}/><circle cx="30" cy="54" r="16" fill="#5FC23A" ${O}/><circle cx="70" cy="54" r="16" fill="#5FC23A" ${O}/><circle cx="40" cy="36" r="4" fill="#E63946"/><circle cx="60" cy="48" r="4" fill="#E63946"/><circle cx="34" cy="56" r="4" fill="#E63946"/>`) },
  { id: 'car', svg: svg(`<path d="M8 66v-12q0-8 8-10l12-3 10-14q4-5 10-5h18q6 0 10 5l10 14 6 2q6 2 6 9v14z" fill="#3A86FF" ${O}/><path d="M42 30h12v14H34zM60 30h8l8 14H60z" fill="#BDE0FE" ${O}/><circle cx="28" cy="68" r="11" fill="#3C3C46" ${O}/><circle cx="74" cy="68" r="11" fill="#3C3C46" ${O}/><circle cx="28" cy="68" r="4" fill="#fff"/><circle cx="74" cy="68" r="4" fill="#fff"/>`) },
  { id: 'icecream', svg: svg(`<path d="M32 50l18 44 18-44z" fill="#F2C38A" ${O}/><path d="M38 58l20 10M36 66l22-4M42 76l12-6" fill="none" stroke="#C48A4A" stroke-width="3"/><circle cx="50" cy="38" r="20" fill="#FFB4C8" ${O}/><path d="M30 46q6 8 10 0t10 0 10 0 10 0" fill="#FFB4C8" ${O}/><circle cx="50" cy="16" r="6" fill="#E63946" ${O}/>`) },
  { id: 'medal', svg: svg(`<path d="M34 8l12 30M66 8L54 38" stroke="#3A86FF" stroke-width="9" stroke-linecap="round"/><path d="M34 8l12 30M66 8L54 38" fill="none" ${O}/><circle cx="50" cy="62" r="26" fill="#FFC83D" ${O}/><polygon points="${starPts(50, 63, 15, 6)}" fill="#E0A526" ${O}/>`) },
  { id: 'trophy', svg: svg(`<path d="M30 14h40v20q0 22-20 26-20-4-20-26z" fill="#FFC83D" ${O}/><path d="M30 20H16q0 18 16 20M70 20h14q0 18-16 20" fill="none" ${O}/><rect x="44" y="60" width="12" height="14" fill="#E0A526" ${O}/><rect x="30" y="74" width="40" height="14" rx="3" fill="#8B5A2B" ${O}/>`) },
  { id: 'ok', svg: svg(`<circle cx="50" cy="50" r="40" fill="#7CE34A" ${O}/><path d="M30 52l14 14 26-30" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>`) },
];

const cache = new Map();
export function stickerUrl(id) {
  if (!cache.has(id)) {
    const s = STICKERS.find((x) => x.id === id) || STICKERS[0];
    cache.set(id, 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s.svg));
  }
  return cache.get(id);
}

export function stickerImage(id) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = stickerUrl(id);
  });
}
