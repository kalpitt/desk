// QR code generator: what goes in the code (text, Wi-Fi, contact card) and the PNG and SVG pictures of it.
// The `qrcode` library only builds the grid of dark and light squares; the pictures are drawn here.
import { zlibSync } from 'fflate';
import { create } from 'qrcode/lib/core/qrcode.js';

export type Level = 'L' | 'M' | 'Q' | 'H';

export interface Grid {
  size: number;
  version: number;
  /** size * size cells, row by row: 1 dark, 0 light. */
  cells: Uint8Array;
}

/** Light border around the code, in squares. Scanners need 4. */
export const QUIET = 4;

/** Wi-Fi codes as phones read them: WIFI:T:WPA;S:name;P:password;; with \ ; , : " escaped. */
export function wifiPayload(name: string, password: string, security: 'WPA' | 'WEP' | 'nopass', hidden: boolean): string {
  const esc = (s: string) => s.replace(/([\\;,:"])/g, '\\$1');
  const parts = [`T:${security}`, `S:${esc(name)}`];
  if (security !== 'nopass') parts.push(`P:${esc(password)}`);
  if (hidden) parts.push('H:true');
  return `WIFI:${parts.join(';')};;`;
}

/** A vCard 3.0 contact card. Commas, semicolons, backslashes and line breaks are escaped as the format asks. */
export function vcardPayload(name: string, phone: string, email: string): string {
  const esc = (s: string) => s.replace(/([\\;,])/g, '\\$1').replace(/\r\n|\r|\n/g, '\\n');
  const lines = ['BEGIN:VCARD', 'VERSION:3.0', `N:${esc(name)};;;;`, `FN:${esc(name)}`];
  if (phone.trim()) lines.push(`TEL:${esc(phone.trim())}`);
  if (email.trim()) lines.push(`EMAIL:${esc(email.trim())}`);
  lines.push('END:VCARD');
  return lines.join('\r\n');
}

/** Build the grid. Throws RangeError when the text does not fit in the largest QR code at this level. */
export function makeGrid(text: string, level: Level): Grid {
  const qr = create(text, { errorCorrectionLevel: level });
  const size = qr.modules.size;
  return { size, version: qr.version, cells: Uint8Array.from(qr.modules.data, (v) => (v ? 1 : 0)) };
}

/** An SVG with one path for all dark squares, black on white, with the quiet border. */
export function toSvg(g: Grid): string {
  const total = g.size + QUIET * 2;
  let d = '';
  for (let y = 0; y < g.size; y++) {
    let x = 0;
    while (x < g.size) {
      if (!g.cells[y * g.size + x]) {
        x++;
        continue;
      }
      let run = 1;
      while (x + run < g.size && g.cells[y * g.size + x + run]) run++;
      d += `M${x + QUIET} ${y + QUIET}h${run}v1h-${run}z`;
      x += run;
    }
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges">` +
    `<rect width="${total}" height="${total}" fill="#fff"/><path fill="#000" d="${d}"/></svg>\n`
  );
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/** A black and white PNG (8-bit grey), `scale` pixels per square, with the quiet border. */
export function toPng(g: Grid, scale: number): Uint8Array {
  const width = (g.size + QUIET * 2) * scale;
  const raw = new Uint8Array((width + 1) * width).fill(255);
  for (let row = 0; row < width; row++) {
    const at = row * (width + 1);
    raw[at] = 0; // filter: none
    const y = Math.floor(row / scale) - QUIET;
    if (y < 0 || y >= g.size) continue;
    for (let x = 0; x < g.size; x++) {
      if (g.cells[y * g.size + x]) raw.fill(0, at + 1 + (x + QUIET) * scale, at + 1 + (x + QUIET + 1) * scale);
    }
  }
  const header = new Uint8Array(13);
  const hv = new DataView(header.buffer);
  hv.setUint32(0, width);
  hv.setUint32(4, width);
  header[8] = 8; // bit depth
  header[9] = 0; // greyscale
  const parts = [Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', zlibSync(raw, { level: 9 })), chunk('IEND', new Uint8Array())];
  const png = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    png.set(p, o);
    o += p.length;
  }
  return png;
}
