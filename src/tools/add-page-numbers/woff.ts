// WOFF 1 is a TrueType/OpenType font with each table zlib-compressed. Unpacking it here means only fontkit's
// TrueType reader is needed, not its WOFF module (which also brings a WOFF2/Brotli decoder we never use).
import { unzlibSync } from 'fflate';

/** Turns a WOFF 1 file back into the TrueType/OpenType font it was made from. Throws on anything malformed. */
export function woffToSfnt(woff: Uint8Array): Uint8Array {
  const dv = new DataView(woff.buffer, woff.byteOffset, woff.byteLength);
  if (woff.length < 44 || dv.getUint32(0) !== 0x774f4646) throw new Error('Not a WOFF file');
  const flavor = dv.getUint32(4);
  const numTables = dv.getUint16(12);
  const tables: { tag: number; checksum: number; data: Uint8Array }[] = [];
  for (let i = 0; i < numTables; i++) {
    const at = 44 + i * 20;
    if (at + 20 > woff.length) throw new Error('Cut-off WOFF table list');
    const offset = dv.getUint32(at + 4);
    const compLength = dv.getUint32(at + 8);
    const origLength = dv.getUint32(at + 12);
    if (offset + compLength > woff.length) throw new Error('Cut-off WOFF table');
    const packed = woff.subarray(offset, offset + compLength);
    const data = compLength < origLength ? unzlibSync(packed, { out: new Uint8Array(origLength) }) : packed;
    if (data.length !== origLength) throw new Error('Wrong WOFF table size');
    tables.push({ tag: dv.getUint32(at), checksum: dv.getUint32(at + 16), data });
  }
  let size = 12 + 16 * numTables;
  for (const t of tables) size += (t.data.length + 3) & ~3;
  const out = new Uint8Array(size);
  const o = new DataView(out.buffer);
  const entrySelector = Math.floor(Math.log2(Math.max(1, numTables)));
  const searchRange = 16 * 2 ** entrySelector;
  o.setUint32(0, flavor);
  o.setUint16(4, numTables);
  o.setUint16(6, searchRange);
  o.setUint16(8, entrySelector);
  o.setUint16(10, numTables * 16 - searchRange);
  let offset = 12 + 16 * numTables;
  tables.forEach((t, i) => {
    const rec = 12 + i * 16;
    o.setUint32(rec, t.tag);
    o.setUint32(rec + 4, t.checksum);
    o.setUint32(rec + 8, offset);
    o.setUint32(rec + 12, t.data.length);
    out.set(t.data, offset);
    offset += (t.data.length + 3) & ~3;
  });
  return out;
}
