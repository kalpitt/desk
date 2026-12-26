// Split PDF and Organize PDF pages: nothing of a page that was left out may stay in the new file, however the file ties
// its pages together, and a layer that was hidden stays hidden. Every test file is made up here (AGENTS.md rule 3).
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream, PDFRef, PDFString, StandardFonts, type PDFObject } from '@cantoo/pdf-lib';
import { afterEach, describe, expect, it } from 'vitest';
import { zlibSync } from 'fflate';
import { LIMITS } from '../../src/tools/merge-pdf/content.ts';
import { mergePdfs } from '../../src/tools/merge-pdf/merge.ts';
import { organizePdf } from '../../src/tools/organize-pdf/organize.ts';
import { splitPdf } from '../../src/tools/split-pdf/split.ts';

const N = (s: string) => PDFName.of(s);
const latin = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));

/** Three pages. Page n draws "SECRETTEXTn", uncompressed so it can be looked for. `extra` ties the pages together. */
async function makeDoc(extra: (doc: PDFDocument, pages: PDFRef[]) => void): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages: PDFRef[] = [];
  for (let n = 1; n <= 3; n++) {
    const page = doc.addPage([300, 400]);
    page.node.set(N('Resources'), doc.context.obj({ Font: { F1: font.ref } }));
    page.node.set(N('Contents'), doc.context.register(PDFRawStream.of(doc.context.obj({}), latin(`BT /F1 12 Tf 20 300 Td (SECRETTEXT${n}) Tj ET /Im${n} Do`))));
    pages.push(page.ref);
  }
  extra(doc, pages);
  return doc.save({ useObjectStreams: false });
}

function annotate(doc: PDFDocument, page: PDFRef, annot: PDFRef): void {
  const node = doc.context.lookup(page, PDFDict);
  const list = node.lookupMaybe(N('Annots'), PDFArray) ?? doc.context.obj([]);
  list.push(annot);
  node.set(N('Annots'), list);
}

/** What is left of each page, found in the whole new file with its object streams unpacked. */
async function secrets(bytes: Uint8Array): Promise<string[]> {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const plain = new TextDecoder('latin1').decode(await doc.save({ useObjectStreams: false }));
  return [...new Set(plain.match(/SECRET[A-Z]+\d/g))].sort();
}

const input = (bytes: Uint8Array) => ({ name: 'वेतन ₹.pdf', bytes });
const tools: [string, (bytes: Uint8Array) => Promise<Uint8Array>][] = [
  ['Split PDF', async (b) => (await splitPdf(input(b), 0, { mode: 'pick', ranges: [{ from: 1, to: 1 }] }))[0]!.bytes],
  ['Split PDF, one page per file', async (b) => (await splitPdf(input(b), 0, { mode: 'every', size: 1 }))[0]!.bytes],
  ['Organize PDF pages', async (b) => (await organizePdf(input(b), '1')).bytes],
];

describe.each(tools)('%s: a page left out is really gone', (_name, firstPage) => {
  it('when a contents page links to it', async () => {
    const doc = await makeDoc((d, pages) => {
      for (const target of pages.slice(1)) annotate(d, pages[0]!, d.context.register(d.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [0, 0, 9, 9], Dest: [target, 'Fit'] })));
    });
    expect(await secrets(doc)).toEqual(['SECRETTEXT1', 'SECRETTEXT2', 'SECRETTEXT3']);
    expect(await secrets(await firstPage(doc))).toEqual(['SECRETTEXT1']);
  });

  it('when a button jumps to it', async () => {
    const doc = await makeDoc((d, pages) => {
      annotate(d, pages[0]!, d.context.register(d.context.obj({ Type: 'Annot', Subtype: 'Widget', FT: 'Btn', Rect: [0, 0, 9, 9], AA: { U: { S: 'GoTo', D: [pages[2]!, 'Fit'] } } })));
    });
    expect(await secrets(await firstPage(doc))).toEqual(['SECRETTEXT1']);
  });

  it('when the form fields of all pages have one parent', async () => {
    const doc = await makeDoc((d, pages) => {
      const parent = d.context.nextRef();
      const kids = pages.map((page, n) => {
        const kid = d.context.register(
          d.context.obj({ Type: 'Annot', Subtype: 'Widget', FT: 'Tx', Rect: [0, 0, 9, 9], T: PDFString.of(`pan${n + 1}`), V: PDFString.of(`SECRETPAN${n + 1}`), Parent: parent, P: page }),
        );
        annotate(d, page, kid);
        return kid;
      });
      d.context.assign(parent, d.context.obj({ T: PDFString.of('staff'), Kids: kids }));
      d.catalog.set(N('AcroForm'), d.context.obj({ Fields: [parent] }));
    });
    expect(await secrets(doc)).toHaveLength(6);
    expect(await secrets(await firstPage(doc))).toEqual(['SECRETPAN1', 'SECRETTEXT1']);
  });

  it('when all pages share one list of pictures', async () => {
    const doc = await makeDoc((d, pages) => {
      const pictures = Object.fromEntries(
        pages.map((_, n) => [`Im${n + 1}`, d.context.register(PDFRawStream.of(d.context.obj({ Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 9, 9], Resources: {} }), latin(`% SECRETPICTURE${n + 1}`)))]),
      );
      const shared = d.context.register(d.context.obj({ XObject: pictures }));
      for (const page of pages) d.context.lookup(page, PDFDict).set(N('Resources'), shared);
    });
    expect(await secrets(await firstPage(doc))).toEqual(['SECRETPICTURE1', 'SECRETTEXT1']);
  });

  // Each of these hangs the shared list of pictures on something the page draws, not on the page itself.
  const drawing = (d: PDFDocument, commands: string, more: Record<string, PDFObject | string | number[]> = {}) =>
    d.context.register(PDFRawStream.of(d.context.obj({ Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 9, 9], ...more }), latin(commands)));
  const shared = (d: PDFDocument) => d.context.register(d.context.obj({ XObject: Object.fromEntries([1, 2, 3].map((n) => [`Pic${n}`, drawing(d, `% SECRETPICTURE${n}`)])) }));
  const hang: [string, (d: PDFDocument, page: PDFRef, n: number, list: PDFRef) => void][] = [
    ['a drawing with its own list', (d, page, n, list) => d.context.lookup(page, PDFDict).set(N('Resources'), d.context.obj({ XObject: { [`Im${n}`]: drawing(d, `/Pic${n} Do`, { Resources: list }) } }))],
    [
      'a drawing in a drawing',
      (d, page, n, list) => {
        const inner = drawing(d, `/Pic${n} Do`, { Resources: list });
        d.context.lookup(page, PDFDict).set(N('Resources'), d.context.obj({ XObject: { [`Im${n}`]: drawing(d, '/In Do', { Resources: d.context.obj({ XObject: { In: inner } }) }) } }));
      },
    ],
    [
      'a mask',
      (d, page, n, list) => {
        const contents = d.context.register(PDFRawStream.of(d.context.obj({}), latin(`/G1 gs (SECRETTEXT${n}) Tj`)));
        d.context.lookup(page, PDFDict).set(N('Contents'), contents);
        d.context.lookup(page, PDFDict).set(N('Resources'), d.context.obj({ ExtGState: { G1: { SMask: { S: 'Luminosity', G: drawing(d, `/Pic${n} Do`, { Resources: list }) } } } }));
      },
    ],
    [
      'letters that are drawings',
      (d, page, n, list) => {
        const font = d.context.register(d.context.obj({ Type: 'Font', Subtype: 'Type3', CharProcs: { a: drawing(d, `/Pic${n} Do`) }, Resources: list }));
        d.context.lookup(page, PDFDict).set(N('Resources'), d.context.obj({ Font: { F1: font } }));
      },
    ],
    ['the look of a stamp', (d, page, n, list) => annotate(d, page, d.context.register(d.context.obj({ Type: 'Annot', Subtype: 'Stamp', Rect: [0, 0, 9, 9], AP: { N: drawing(d, `/Pic${n} Do`, { Resources: list }) } })))],
  ];
  it.each(hang)('when all pages share one list of pictures through %s', async (_what, add) => {
    const doc = await makeDoc((d, pages) => {
      const list = shared(d);
      for (const [k, page] of pages.entries()) add(d, page, k + 1, list);
    });
    expect(await secrets(doc)).toHaveLength(6);
    expect(await secrets(await firstPage(doc))).toEqual(['SECRETPICTURE1', 'SECRETTEXT1']);
  });
});

describe('Split PDF: reading what a page draws', () => {
  const { contentBytes } = LIMITS;
  afterEach(() => {
    LIMITS.contentBytes = contentBytes;
  });
  /** Three pages with one list of pictures, and page 1 packed as `filter` says. */
  const packed = (filter: string | string[], contents: Uint8Array) =>
    makeDoc((d, pages) => {
      const list = d.context.register(d.context.obj({ XObject: Object.fromEntries([1, 2, 3].map((n) => [`Im${n}`, d.context.register(PDFRawStream.of(d.context.obj({ Subtype: 'Form' }), latin(`% SECRETPICTURE${n}`)))])) }));
      for (const page of pages) d.context.lookup(page, PDFDict).set(N('Resources'), list);
      d.context.lookup(pages[0]!, PDFDict).set(N('Contents'), d.context.register(PDFRawStream.of(d.context.obj({ Filter: filter }), contents)));
    });
  const first = async (bytes: Uint8Array) => secrets((await splitPdf(input(bytes), 0, { mode: 'pick', ranges: [{ from: 1, to: 1 }] }))[0]!.bytes);
  const hex = (bytes: Uint8Array) => latin(`${Buffer.from(bytes).toString('hex')}>`);
  const page = latin('q /Im1 Do Q');

  it('works for packed pages, and for one that is cut off half way', async () => {
    expect(await first(await packed('FlateDecode', zlibSync(page)))).toEqual(['SECRETPICTURE1']);
    expect(await first(await packed(['ASCIIHexDecode', 'FlateDecode'], hex(zlibSync(page))))).toEqual(['SECRETPICTURE1']);
    // Writers often leave a line break behind the packed data.
    expect(await first(await packed('FlateDecode', Uint8Array.from([...zlibSync(page), 13, 10])))).toEqual(['SECRETPICTURE1']);
    const long = zlibSync(latin(`${'0 0 m '.repeat(20)}/Im1 Do ${Array.from({ length: 40_000 }, (_, n) => (n * 7919) % 1000).join(' ')}`));
    expect(await first(await packed('FlateDecode', long.slice(0, long.length / 2)))).toEqual(['SECRETPICTURE1']);
  });

  it('stops with a plain error at a page built to fill up memory, or packed in a way it cannot read', async () => {
    LIMITS.contentBytes = 100_000;
    const bomb = new Uint8Array(5_000_000);
    const run = Uint8Array.from({ length: 4000 }, (_, n) => (n % 2 === 0 ? 129 : 0x20));
    for (const [filter, contents] of [
      ['FlateDecode', zlibSync(bomb)],
      [['ASCIIHexDecode', 'FlateDecode'], hex(zlibSync(bomb))],
      ['RunLengthDecode', run],
      ['Unknown', page],
    ] as const) {
      await expect(first(await packed(filter as string | string[], contents)), String(filter)).rejects.toMatchObject({ code: 'too-complex', fileIndex: 0 });
    }
    // Not packed data at all: no viewer draws this page, and Desk cannot tell what it uses.
    await expect(first(await packed('FlateDecode', page))).rejects.toMatchObject({ code: 'damaged', fileIndex: 0 });
  });
});

describe('Split PDF: a group of buttons over several pages', () => {
  /** One radio group with a button on each page. `names` are the names of the buttons' looks. */
  const group = (names: string[]) =>
    makeDoc((d, pages) => {
      const parent = d.context.nextRef();
      const kids = pages.map((page, n) => {
        const look = d.context.register(PDFRawStream.of(d.context.obj({ Subtype: 'Form' }), latin('0 0 9 9 re f')));
        const kid = d.context.register(d.context.obj({ Type: 'Annot', Subtype: 'Widget', Rect: [0, 0, 9, 9], Parent: parent, AP: { N: { [names[n]!]: look, Off: look } } }));
        annotate(d, page, kid);
        return kid;
      });
      d.context.assign(parent, d.context.obj({ FT: 'Btn', T: PDFString.of('city'), Kids: kids, Opt: [1, 2, 3].map((n) => PDFString.of(`SECRETCITY${n}`)) }));
      d.catalog.set(N('AcroForm'), d.context.obj({ Fields: [parent] }));
    });
  const lastPage = async (bytes: Uint8Array) => {
    const out = await PDFDocument.load((await splitPdf(input(bytes), 0, { mode: 'pick', ranges: [{ from: 3, to: 3 }] }))[0]!.bytes);
    const parent = out.getPage(0).node.lookup(N('Annots'), PDFArray).lookup(0, PDFDict).lookup(N('Parent'), PDFDict);
    return parent.lookup(N('Opt'), PDFArray).asArray().map((v) => (v as PDFString).asString());
  };

  it('keeps the saved value with its button, and no value of a button left out', async () => {
    expect(await lastPage(await group(['a', 'b', 'c']))).toEqual(['SECRETCITY3']);
    // These buttons go by their number in the list, so the places stay.
    expect(await lastPage(await group(['0', '1', '2']))).toEqual(['', '', 'SECRETCITY3']);
  });
});

describe('Split PDF: links inside a part', () => {
  it('still work, and do not add a second copy of the page they open', async () => {
    const doc = await makeDoc((d, pages) => annotate(d, pages[0]!, d.context.register(d.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [0, 0, 9, 9], Dest: [pages[1]!, 'Fit'] }))));
    const [part] = await splitPdf(input(doc), 0, { mode: 'every', size: 2 });
    const out = await PDFDocument.load(part!.bytes);
    const link = out.getPage(0).node.lookup(N('Annots'), PDFArray).lookup(0, PDFDict);
    expect(link.lookup(N('Dest'), PDFArray).get(0)).toBe(out.getPage(1).ref);
    const streams = out.context.enumerateIndirectObjects().filter(([, o]) => o instanceof PDFRawStream);
    expect(streams.filter(([, o]) => new TextDecoder('latin1').decode((o as PDFRawStream).contents).includes('SECRETTEXT2'))).toHaveLength(1);
  });
});

describe('hidden layers stay hidden', () => {
  /** Page 1 has a shown and a hidden layer, page 3 has a hidden one. */
  const layered = (settings: (shown: PDFRef, hidden: PDFRef, third: PDFRef) => Record<string, PDFObject | string | PDFRef[]>) =>
    makeDoc((d, pages) => {
      const layer = (name: string) => d.context.register(d.context.obj({ Type: 'OCG', Name: PDFString.of(name) }));
      const [shown, hidden, third] = [layer('Shown'), layer('Draft stamp'), layer('SECRETLAYER3')];
      const use = (page: PDFRef, layers: Record<string, PDFRef>) => d.context.lookup(page, PDFDict).lookup(N('Resources'), PDFDict).set(N('Properties'), d.context.obj(layers));
      use(pages[0]!, { L1: shown, L2: hidden });
      use(pages[2]!, { L3: third });
      d.catalog.set(N('OCProperties'), d.context.obj({ OCGs: [shown, hidden, third], D: settings(shown, hidden, third) }));
    });

  async function offLayers(bytes: Uint8Array): Promise<string[]> {
    const doc = await PDFDocument.load(bytes);
    const off = doc.catalog.lookup(N('OCProperties'), PDFDict).lookup(N('D'), PDFDict).lookup(N('OFF'), PDFArray);
    // The page and the settings must name the same layer object, or the setting does nothing.
    const onPages = doc.getPages().flatMap((p) => p.node.Resources()?.lookupMaybe(N('Properties'), PDFDict)?.values() ?? []);
    return off.asArray().filter((r) => onPages.includes(r)).map((r) => doc.context.lookup(r, PDFDict).lookup(N('Name'), PDFString).asString());
  }

  const off = () => layered((shown, hidden, third) => ({ OFF: [hidden, third], Order: [shown, hidden, third] }));

  it('after Merge PDF, for both files', async () => {
    const both = await mergePdfs([input(await off()), input(await off())], { fileBookmarks: false });
    expect(await offLayers(both)).toEqual(['Draft stamp', 'SECRETLAYER3', 'Draft stamp', 'SECRETLAYER3']);
  });

  it.each(tools)('after %s, without the names of layers on pages left out', async (_name, firstPage) => {
    const out = await firstPage(await off());
    expect(await offLayers(out)).toEqual(['Draft stamp']);
    expect(await secrets(out)).toEqual(['SECRETTEXT1']);
  });

  it('a list of layers that holds itself is refused, and does not hang', async () => {
    const doc = await layered((shown) => ({ OFF: [shown] }));
    const loop = await PDFDocument.load(doc);
    const list = loop.context.nextRef();
    loop.context.assign(list, loop.context.obj([list, list]));
    loop.catalog.lookup(N('OCProperties'), PDFDict).lookup(N('D'), PDFDict).set(N('Order'), list);
    await expect(organizePdf(input(await loop.save()), '1')).rejects.toMatchObject({ code: 'too-complex' });
  });

  it('when the file hides every layer except those it lists', async () => {
    const doc = await layered((shown) => ({ BaseState: 'OFF', ON: [shown] }));
    expect(await offLayers((await organizePdf(input(doc), '2,1')).bytes)).toEqual(['Draft stamp']);
  });
});
