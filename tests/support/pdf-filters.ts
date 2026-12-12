// Encoders for PDF stream layers (the opposite of src/tools/compress-pdf/unwrap.ts), and a made-up scan whose photos
// sit behind such layers, like PDFs from some scanners and print drivers: [/ASCII85Decode /DCTDecode] and friends.
import { PDFDocument, PDFName, PDFRawStream, PDFNumber, PDFArray } from '@cantoo/pdf-lib';
import { zlibSync } from 'fflate';
import { photo } from './images.ts';
import { pdfWithText } from './pdf-text.ts';
import { codecs } from './image-codecs.ts';

/** ASCII85 with "z" for zero groups, a line break every 75 characters and the "~>" end mark. */
export function ascii85Encode(data: Uint8Array): Uint8Array {
  let out = '';
  let line = 0;
  const put = (s: string) => {
    out += s;
    line += s.length;
    if (line >= 75) {
      out += '\n';
      line = 0;
    }
  };
  for (let i = 0; i < data.length; i += 4) {
    const n = Math.min(4, data.length - i);
    let v = 0;
    for (let k = 0; k < 4; k++) v = v * 256 + (k < n ? data[i + k]! : 0);
    if (v === 0 && n === 4) {
      put('z');
      continue;
    }
    const digits: string[] = [];
    for (let k = 0; k < 5; k++) {
      digits.unshift(String.fromCharCode((v % 85) + 33));
      v = Math.floor(v / 85);
    }
    put(digits.slice(0, n + 1).join(''));
  }
  return new TextEncoder().encode(`${out}~>`);
}

export function asciiHexEncode(data: Uint8Array): Uint8Array {
  let out = '';
  for (let i = 0; i < data.length; i++) out += data[i]!.toString(16).padStart(2, '0') + (i % 40 === 39 ? '\n' : '');
  return new TextEncoder().encode(`${out}>`);
}

/** Run length with literal runs only (up to 128 bytes each), then the end mark 128. */
export function runLengthEncode(data: Uint8Array): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < data.length; i += 128) {
    const part = data.subarray(i, i + 128);
    out.push(part.length - 1, ...part);
  }
  out.push(128);
  return Uint8Array.from(out);
}

const ENCODE: Record<string, (d: Uint8Array) => Uint8Array> = {
  ASCII85Decode: ascii85Encode,
  ASCIIHexDecode: asciiHexEncode,
  FlateDecode: (d) => zlibSync(d),
  RunLengthDecode: runLengthEncode,
  // Desk does not decode LZW, so made-up bytes are enough: they must never be read.
  LZWDecode: (d) => d,
};

/**
 * A one-page scan with Hindi text and a big photo whose JPEG sits behind `layers` (outermost first), for example
 * ['ASCII85Decode'] gives /Filter [/ASCII85Decode /DCTDecode]. Returns the PDF and the plain JPEG inside it.
 */
export async function wrappedPhotoPdf(layers: string[], parms?: unknown[]): Promise<{ pdf: Uint8Array; jpeg: Uint8Array }> {
  const jpeg = await codecs.encodeJpeg(photo(3000, 2000), 95);
  const doc = await PDFDocument.load(pdfWithText([['स्कैन की गई रसीद ₹2,500']]));
  const img = await doc.embedJpg(jpeg);
  doc.getPage(0).drawImage(img, { x: 40, y: 300, width: 500, height: 333 });
  await doc.flush();
  const stream = doc.context.lookup(img.ref) as PDFRawStream;
  let data = jpeg;
  for (const layer of [...layers].reverse()) data = ENCODE[layer]!(data);
  const dict = stream.dict.clone(doc.context);
  dict.set(PDFName.of('Filter'), doc.context.obj([...layers, 'DCTDecode'].map((l) => PDFName.of(l))) as PDFArray);
  if (parms) dict.set(PDFName.of('DecodeParms'), doc.context.obj(parms as never));
  dict.set(PDFName.of('Length'), PDFNumber.of(data.length));
  doc.context.assign(img.ref, PDFRawStream.of(dict, data));
  return { pdf: await doc.save({ useObjectStreams: false }), jpeg };
}
