// Made-up test files (AGENTS.md rule 3): broken, hostile and edge-case inputs, generated in code.
// No real documents or personal data. Every tool's tests should feed these to its worker.
import { crc32, deflateRawSync, deflateSync } from 'node:zlib';

export interface Fixture {
  name: string;
  /** What a careful tool must do with it. */
  expect: string;
  bytes: Uint8Array;
}

const enc = new TextEncoder();

/** A small, valid, unencrypted PDF with one page of text. Offsets in the xref table are exact. */
export function makePdf(text = 'Desk test page'): Uint8Array {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    null, // content stream, filled below
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  const stream = `BT /F1 24 Tf 72 760 Td (${text.replace(/[()\\]/g, '\\$&')}) Tj ET`;
  objects[3] = `<< /Length ${enc.encode(stream).length} >>\nstream\n${stream}\nendstream`;
  let out = '%PDF-1.7\n';
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(enc.encode(out).length);
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = enc.encode(out).length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const o of offsets) out += `${String(o).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return enc.encode(out);
}

/** Looks like a PDF that needs a password: the trailer points at an /Encrypt dictionary. */
export function makeLockedPdf(): Uint8Array {
  const plain = new TextDecoder().decode(makePdf());
  return enc.encode(
    plain
      .replace('trailer\n<< /Size 6 /Root 1 0 R >>', 'trailer\n<< /Size 6 /Root 1 0 R /Encrypt << /Filter /Standard /V 2 /R 3 /Length 128 /P -1340 /O <00> /U <00> >> /ID [<00><00>] >>'),
  );
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const typeBytes = enc.encode(type);
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(typeBytes, 4);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(Buffer.concat([typeBytes, data])) >>> 0);
  return out;
}

/** A valid PNG. With big dimensions it is a "decompression bomb": tiny file, huge memory once decoded. */
export function makePng(width: number, height: number, rows = Math.min(height, 2)): Uint8Array {
  const ihdr = new Uint8Array(13);
  const v = new DataView(ihdr.buffer);
  v.setUint32(0, width);
  v.setUint32(4, height);
  ihdr.set([8, 2, 0, 0, 0], 8); // 8-bit RGB
  // Only the first rows of pixel data are present when the image is huge; decoders must check before allocating.
  const raw = new Uint8Array(rows * (1 + Math.min(width, 64) * 3));
  const idat = deflateSync(raw);
  const sig = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', new Uint8Array())]);
}

/** A ZIP with one entry that inflates to `size` bytes of zeros from about 1/1000 of that. */
export function makeZipBomb(size = 20_000_000): Uint8Array {
  const data = Buffer.alloc(size);
  const comp = deflateRawSync(data, { level: 9 });
  const name = enc.encode('zeros.bin');
  const crc = crc32(data) >>> 0;
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(8, 8); // deflate
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(comp.length, 18);
  local.writeUInt32LE(size, 22);
  local.writeUInt16LE(name.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(comp.length, 20);
  central.writeUInt32LE(size, 24);
  central.writeUInt16LE(name.length, 28);
  central.writeUInt32LE(0, 42); // local header offset
  const centralOffset = local.length + name.length + comp.length;
  const centralSize = central.length + name.length;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(centralOffset, 16);
  return Buffer.concat([local, name, comp, central, name, end]);
}

/** Strings that make backtracking regular expressions run for a very long time. */
export const REDOS_CASES: readonly { pattern: string; input: string }[] = [
  { pattern: '^(a+)+$', input: `${'a'.repeat(40)}!` },
  { pattern: '^(a|aa)+$', input: `${'a'.repeat(60)}!` },
  { pattern: '(x+x+)+y', input: 'x'.repeat(50) },
  { pattern: '^(\\w+\\s?)*$', input: `${'word '.repeat(30)}!` },
];

/** Text that must survive every text tool unchanged: Hindi conjuncts, the rupee sign, emoji, mixed scripts. */
export const TRICKY_TEXT = 'श्री गणेश ₹1,00,000.50 — café naïve 𝟘 👩🏽‍💻 ‍ end';

export function hostileFiles(): Fixture[] {
  const pdf = makePdf();
  return [
    { name: 'empty.pdf', expect: 'rejected as empty before any work', bytes: new Uint8Array() },
    { name: 'truncated.pdf', expect: 'reported as damaged, no crash', bytes: pdf.subarray(0, Math.floor(pdf.length / 2)) },
    { name: 'locked.pdf', expect: 'reported as password-protected', bytes: makeLockedPdf() },
    { name: 'notes.pdf', expect: 'rejected as the wrong type (text renamed to .pdf)', bytes: enc.encode('This is plain text, not a PDF.\n') },
    { name: 'photo.png', expect: 'rejected as the wrong type (PDF renamed to .png)', bytes: pdf },
    { name: 'huge.png', expect: 'refused before decoding (50,000 x 50,000 pixels)', bytes: makePng(50_000, 50_000) },
    { name: 'bomb.zip', expect: 'refused before inflating (about 1000:1 ratio)', bytes: makeZipBomb() },
    { name: 'random.bin', expect: 'rejected as the wrong type', bytes: Uint8Array.from({ length: 4096 }, (_, i) => (i * 7919 + 13) % 251) },
  ];
}
