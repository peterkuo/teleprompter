// Minimalist architectural teleprompter icon: matte obsidian frame, script lines, amber eyeline reticle.
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n >>> 0);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([u32(data.length), input, u32(crc32(input))]);
}

function blend(bg, fg, alpha) {
  const a = Math.max(0, Math.min(1, alpha));
  return [
    bg[0] + (fg[0] - bg[0]) * a,
    bg[1] + (fg[1] - bg[1]) * a,
    bg[2] + (fg[2] - bg[2]) * a
  ];
}

function sdfRoundRect(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - hw + r;
  const qy = Math.abs(py - cy) - hh + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

function sdfTriRight(px, py, tipX, cy, halfH, w) {
  // Right-pointing small tick triangle from (tipX - w, cy ± halfH) to (tipX, cy)
  const dx = tipX - px;
  if (dx < 0 || dx > w) return 10;
  const maxY = (dx / w) * halfH;
  return Math.abs(py - cy) - maxY;
}

function sdfTriLeft(px, py, tipX, cy, halfH, w) {
  const dx = px - tipX;
  if (dx < 0 || dx > w) return 10;
  const maxY = (dx / w) * halfH;
  return Math.abs(py - cy) - maxY;
}

const BG = [0x0c, 0x0d, 0x10];
const PANEL = [0x14, 0x17, 0x1c];
const BORDER = [0x2a, 0x2f, 0x38];
const TEXT_DIM = [0x58, 0x5d, 0x64];
const TEXT_BRIGHT = [0xf2, 0xef, 0xe9];
const AMBER = [0xe0, 0xa9, 0x4f];

mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  const data = Buffer.alloc((n * 3 + 1) * n);
  const aa = 1 / n;
  const cov = d => Math.max(0, Math.min(1, 0.5 - d / (aa * 1.4)));

  for (let y = 0; y < n; y++) {
    const py = (y + 0.5) / n;
    const row = y * (n * 3 + 1);
    data[row] = 0;
    for (let x = 0; x < n; x++) {
      const px = (x + 0.5) / n;
      let col = BG;

      // Subtle inner aperture frame
      const frameDist = sdfRoundRect(px, py, 0.5, 0.5, 0.36, 0.32, 0.06);
      col = blend(col, PANEL, cov(frameDist));
      const strokeDist = Math.abs(frameDist) - 0.009;
      col = blend(col, BORDER, cov(strokeDist));

      // Dim upper & lower context lines
      const dimLines = [
        [0.5, 0.30, 0.21, 0.017],
        [0.44, 0.38, 0.15, 0.017],
        [0.47, 0.62, 0.18, 0.017],
        [0.40, 0.70, 0.11, 0.017]
      ];
      for (const [cx, cy, hw, hh] of dimLines) {
        col = blend(col, TEXT_DIM, cov(sdfRoundRect(px, py, cx, cy, hw, hh, hh)));
      }

      // Soft translucent amber band at eyeline (y = 0.50)
      const bandDist = sdfRoundRect(px, py, 0.5, 0.50, 0.34, 0.068, 0.012);
      col = blend(col, AMBER, cov(bandDist) * 0.10);

      // Active focused script line right on the eyeline
      col = blend(col, TEXT_BRIGHT, cov(sdfRoundRect(px, py, 0.48, 0.50, 0.22, 0.025, 0.025)));

      // Crisp left/right amber eyeline reticles
      col = blend(col, AMBER, cov(sdfTriRight(px, py, 0.205, 0.50, 0.036, 0.05)));
      col = blend(col, AMBER, cov(sdfTriLeft(px, py, 0.795, 0.50, 0.036, 0.05)));

      // Subtle hairline guide extending softly on left/right edges
      const lineL = sdfRoundRect(px, py, 0.135, 0.50, 0.04, 0.005, 0.005);
      const lineR = sdfRoundRect(px, py, 0.865, 0.50, 0.04, 0.005, 0.005);
      col = blend(col, AMBER, Math.max(cov(lineL), cov(lineR)) * 0.75);

      const idx = row + 1 + x * 3;
      data[idx] = Math.round(col[0]);
      data[idx + 1] = Math.round(col[1]);
      data[idx + 2] = Math.round(col[2]);
    }
  }
  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([u32(n), u32(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data)),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync('icons/app-' + n + '.png', png);
}
console.log('Generated icons: app-180.png, app-192.png, app-512.png');
