// Dream Colors — a tiny PDF writer: one A4 page with the picture centred, ready to print
const enc = new TextEncoder();

export async function pdfFromCanvas(canvas) {
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.92));
  const jpg = new Uint8Array(await blob.arrayBuffer());
  const iw = canvas.width, ih = canvas.height;
  // A4 in points, turned to fit the picture
  const land = iw > ih;
  const PW = land ? 842 : 595, PH = land ? 595 : 842, M = 28;
  const k = Math.min((PW - 2 * M) / iw, (PH - 2 * M) / ih);
  const dw = iw * k, dh = ih * k, x = (PW - dw) / 2, y = (PH - dh) / 2;
  const content = `q ${dw.toFixed(2)} 0 0 ${dh.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm /Im0 Do Q`;

  const parts = [];
  const offsets = [];
  let len = 0;
  const push = (u8) => { parts.push(u8); len += u8.length; };
  const str = (t) => push(enc.encode(t));
  str('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  const obj = (n, body) => { offsets[n] = len; str(`${n} 0 obj\n`); body(); str('\nendobj\n'); };
  obj(1, () => str('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => str('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'));
  obj(3, () => str(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`));
  obj(4, () => {
    str(`<< /Type /XObject /Subtype /Image /Width ${iw} /Height ${ih} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`);
    push(jpg);
    str('\nendstream');
  });
  obj(5, () => str(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));
  const xref = len;
  let x2 = `xref\n0 6\n0000000000 65535 f \n`;
  for (let n = 1; n <= 5; n++) x2 += String(offsets[n]).padStart(10, '0') + ' 00000 n \n';
  str(x2 + `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}
