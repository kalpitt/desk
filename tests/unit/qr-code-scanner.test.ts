// QR code scanner: what people are told about each code (links, Wi-Fi and UPI requests are named, never acted on),
// and the steps for each picture: one read at a time, huge or broken pictures refused. Codes are made by Desk's own
// generator and read back with zxing-wasm in Node. Every picture is made up here (AGENTS.md rule 3).
import { beforeAll, describe, expect, it } from 'vitest';
import { readHeader } from '../../src/shell/image-header.ts';
import { makeGrid, toPng } from '../../src/tools/qr-code-generator/qr.ts';
import { describe as kindOf, report } from '../../src/tools/qr-code-scanner/report.ts';
import { scanPictures, type Picture, type Pixels, type ScanDeps } from '../../src/tools/qr-code-scanner/scan.ts';
import { hostileFiles } from '../fixtures/hostile.ts';
import { buf, codecs, decoder, errorOf, initDecoders } from '../support/image-codecs.ts';
import { photo, storedPng } from '../support/images.ts';
import { readQr } from '../support/qr.ts';

beforeAll(initDecoders);

const deps: ScanDeps = {
  decode: (bytes, i) => decoder.decode(bytes, readHeader(bytes, i), i) as Promise<Pixels>,
  find: (img) => readQr(new Uint8Array(storedPng(img as Parameters<typeof storedPng>[0]))),
};
const picture = (name: string, bytes: ArrayBuffer | Uint8Array): Picture => ({ name, read: async () => (bytes instanceof Uint8Array ? buf(bytes) : bytes) });

describe('scanning pictures', () => {
  it('reads every code, Hindi and ₹ included, from PNG and JPG, and says when a picture has none', async () => {
    const menuPng = buf(toPng(makeGrid('https://example.com/menu?table=4', 'M'), 8));
    const jpg = await codecs.encodeJpeg(await decoder.decode(menuPng, readHeader(menuPng, 0), 0), 95);
    const found = await scanPictures(
      [picture('note.png', toPng(makeGrid('श्री गणेश ₹500', 'M'), 8)), picture('menu.jpg', jpg), picture('plain.png', storedPng(photo(64, 48)))],
      deps,
    );
    expect(found).toEqual([
      { name: 'note.png', texts: ['श्री गणेश ₹500'] },
      { name: 'menu.jpg', texts: ['https://example.com/menu?table=4'] },
      { name: 'plain.png', texts: [] },
    ]);
  });

  it('reads one picture at a time: the next is read only after the last was scanned', async () => {
    const log: string[] = [];
    const png = toPng(makeGrid('one', 'M'), 8);
    const pics = ['a', 'b', 'c'].map((n): Picture => ({ name: n, read: async () => (log.push(`read ${n}`), buf(png)) }));
    await scanPictures(pics, { ...deps, find: async (img) => (log.push('scan'), deps.find(img)) });
    expect(log).toEqual(['read a', 'scan', 'read b', 'scan', 'read c', 'scan']);
  });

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

describe('QR code scanner report', () => {
  it('names each kind of content so nothing is opened by surprise', () => {
    expect(kindOf('https://example.com/pay')).toBe('A link (not opened). Check where it goes before you open it.');
    expect(kindOf('www.example.com')).toMatch(/^A link \(not opened\)/);
    expect(kindOf('WIFI:T:WPA;S:Home;P:made-up;;')).toMatch(/^Wi-Fi network details/);
    expect(kindOf('BEGIN:VCARD\r\nVERSION:3.0\r\nEND:VCARD')).toBe('A contact card.');
    expect(kindOf('upi://pay?pa=shop@examplebank&pn=Example%20Shop')).toMatch(/^A UPI payment request \(not opened\)\. Scanning a code never receives money/);
    expect(kindOf('mailto:someone@example.com')).toBe('A MAILTO link (not opened).');
    expect(kindOf('Table 4 ₹ menu')).toBe('Text.');
  });

  it('lists every code under its picture, and says when a picture has none', () => {
    const text = report([
      { name: 'poster.png', texts: ['https://example.com', 'श्री गणेश'] },
      { name: 'blurry.jpg', texts: [] },
    ]);
    expect(text).toBe(
      [
        'poster.png: 2 QR codes',
        '',
        '1. A link (not opened). Check where it goes before you open it.',
        'https://example.com',
        '',
        '2. Text.',
        'श्री गणेश',
        '',
        'blurry.jpg: no QR code found. Try a sharper, closer picture with the whole code in it.',
      ].join('\n'),
    );
  });
});
