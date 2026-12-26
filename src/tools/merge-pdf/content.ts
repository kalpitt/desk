// Unpacks the drawing commands of a page so they can be read, with a limit: a small hostile file can hold gigabytes.
import { PDFArray, PDFContext, PDFDict, PDFName, PDFNumber, PDFRawStream, decodePDFRawStream, type PDFObject } from '@cantoo/pdf-lib';
import { Unzlib } from 'fflate';
import { ToolError } from '../../shell/errors.ts';

const N = (s: string) => PDFName.of(s);
export const LIMITS = {
  /** Most bytes of drawing commands read for one page. Real pages have a few megabytes at most. */
  contentBytes: 64 * 1024 * 1024,
};

function join(parts: readonly Uint8Array[], size: number): Uint8Array {
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/**
 * Unpacks Flate data piece by piece. A file that is cut off gives what is there, which is all a viewer draws too. Damaged
 * data goes to pdf-lib's reader, which gets past what viewers get past but cannot stop half way, so only when it is small.
 */
function inflate(data: Uint8Array, max: number): Uint8Array {
  const parts: Uint8Array[] = [];
  let size = 0;
  const z = new Unzlib((chunk) => {
    size += chunk.length;
    if (size <= max) parts.push(chunk);
  });
  try {
    // Never marked as the last piece, since fflate gives nothing for a last piece that is cut off.
    for (let at = 0; at < data.length && size <= max; at += 65536) z.push(data.subarray(at, at + 65536));
  } catch {
    // Flate makes data at most 1,032 times bigger.
    if (data.length * 1032 > max) throw new ToolError('damaged');
    const ctx = PDFContext.create();
    try {
      return readLayer(PDFRawStream.of(ctx.obj({ Filter: 'FlateDecode' }), data), max);
    } catch {
      throw new ToolError('damaged');
    }
  }
  if (size > max) throw new ToolError('too-complex');
  return join(parts, size);
}

/** One layer that is not Flate, read a piece at a time so it can stop at the limit. */
function readLayer(layer: PDFRawStream, max: number): Uint8Array {
  const from = decodePDFRawStream(layer);
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const piece = from.getBytes(65536);
    if (piece.length === 0) return join(parts, size);
    size += piece.length;
    if (size > max) throw new ToolError('too-complex');
    parts.push(Uint8Array.from(piece));
  }
}

/**
 * The drawing commands in a stream, unpacked. Throws 'damaged' when nobody could read them, and 'too-complex' past `max` bytes, or when they are packed in a way
 * Desk cannot read: then it cannot be told what the page uses, and leaving something behind unsaid would be worse.
 */
export function readContent(stream: PDFRawStream, max: number): Uint8Array {
  const { dict, contents, transform } = stream;
  const ctx = dict.context;
  const list = (obj: PDFObject | undefined): (PDFObject | undefined)[] => (obj instanceof PDFArray ? obj.asArray().map((o) => ctx.lookup(o)) : [obj]);
  const filters = list(ctx.lookup(dict.get(N('Filter')))).filter((f) => f instanceof PDFName);
  const parms = list(ctx.lookup(dict.get(N('DecodeParms'))));
  let bytes = transform ? readLayer(PDFRawStream.of(ctx.obj({}), contents, transform), max) : contents;
  for (const [i, filter] of filters.entries()) {
    const own = parms[i];
    if (filter === N('FlateDecode')) {
      const predictor = own instanceof PDFDict ? ctx.lookup(own.get(N('Predictor'))) : undefined;
      if (predictor instanceof PDFNumber && predictor.asNumber() > 1) throw new ToolError('too-complex');
      bytes = inflate(bytes, max);
      continue;
    }
    const layer = PDFRawStream.of(ctx.obj({ Filter: filter }), bytes);
    if (own instanceof PDFDict) layer.dict.set(N('DecodeParms'), own);
    try {
      bytes = readLayer(layer, max);
    } catch {
      throw new ToolError('too-complex');
    }
  }
  if (bytes.length > max) throw new ToolError('too-complex');
  return bytes;
}
