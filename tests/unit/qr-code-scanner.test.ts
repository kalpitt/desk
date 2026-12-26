// QR code scanner: what people are told about each code (links, Wi-Fi and UPI requests are named, never acted on),
// and the steps for each picture: one read at a time, huge or broken pictures refused. Codes are made by Desk's own
// generator and read back with zxing-wasm in Node. Every picture is made up here (AGENTS.md rule 3).
import { beforeAll, describe, expect, it } from 'vitest';
import { readHeader } from '../../src/shell/image-header.ts';
import { makeGrid, toPng } from '../../src/tools/qr-code-generator/qr.ts';
import { scanPictures, type Picture, type Pixels, type ScanDeps } from '../../src/tools/qr-code-scanner/scan.ts';
import { hostileFiles } from '../fixtures/hostile.ts';
import { buf, decoder, errorOf, initDecoders } from '../support/image-codecs.ts';
import { storedPng } from '../support/images.ts';
import { readQr } from '../support/qr.ts';

beforeAll(initDecoders);

const deps: ScanDeps = {
  decode: (bytes, i) => decoder.decode(bytes, readHeader(bytes, i), i) as Promise<Pixels>,
  find: (img) => readQr(new Uint8Array(storedPng(img as Parameters<typeof storedPng>[0]))),
};
const picture = (name: string, bytes: ArrayBuffer | Uint8Array): Picture => ({ name, read: async () => (bytes instanceof Uint8Array ? buf(bytes) : bytes) });

describe('scanning pictures', () => {
  it('every hostile file gets its exact plain error, a huge one before it is decoded', async () => {
    let decoded = 0;
    const counting: ScanDeps = { ...deps, decode: (b, i) => (decoded++, deps.decode(b, i)) };
    for (const f of hostileFiles()) {
      const code = await errorOf(scanPictures([picture('ok.png', toPng(makeGrid('ok', 'M'), 4)), picture(f.name, f.bytes)], counting));
      expect(code, f.name).toBe(f.name === 'huge.png' ? 'too-complex@1' : 'damaged@1');
    }
    expect(decoded).toBe(hostileFiles().length); // only the good first picture each time: no hostile file reached the decoder
  });
});
