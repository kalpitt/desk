// Keeps a PDF's hidden layers hidden. Which layers (optional content groups) are switched off is written once for the
// whole file, not on the pages, so copied pages alone would show everything: a hidden draft stamp, a second language,
// a price list. pdf-lib copies the layers that the pages use; this carries the on and off list over to them.
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNull, PDFNumber, PDFRef, type PDFObject } from '@cantoo/pdf-lib';
import { ToolError } from '../../shell/errors.ts';

const N = (s: string) => PDFName.of(s);
/** Written on each layer before copying, to find its copy. Never saved. */
const TAG = N('DeskLayer');
/** The lists of layers in the file's settings that are kept, and how deep the layer tree in /Order may go. */
const LISTS = ['OFF', 'Order', 'RBGroups', 'Locked', 'AS'] as const;
const MAX_DEPTH = 32;
/** Most entries copied from one file's settings. A hostile list can hold itself twice, which would never end. */
const MAX_ENTRIES = 100_000;

/** Tags the layers of an opened file. Returns their references; the tag is the place in this list. */
export function markLayers(doc: PDFDocument): PDFRef[] {
  const ctx = doc.context;
  const groups = ctx.lookup((ctx.lookup(doc.catalog.get(N('OCProperties'))) as PDFDict | undefined)?.get?.(N('OCGs')));
  if (!(groups instanceof PDFArray)) return [];
  const refs = [...new Set(groups.asArray().filter((g) => g instanceof PDFRef))];
  for (const [n, ref] of refs.entries()) {
    const layer = ctx.lookup(ref);
    if (layer instanceof PDFDict) layer.set(TAG, PDFNumber.of(n));
  }
  return refs;
}

const holdsLayer = (list: PDFArray): boolean => list.asArray().some((v) => v instanceof PDFRef || (v instanceof PDFArray && holdsLayer(v)));

/** After copying pages of `doc` into `out`: adds the copied layers, and which of them are off, to the settings of `out`. */
export function carryLayers(out: PDFDocument, doc: PDFDocument, layers: readonly PDFRef[]): void {
  if (layers.length === 0) return;
  const from = doc.context;
  const to = out.context;
  const copyOf = new Map<PDFRef, PDFRef>();
  for (const [ref, obj] of to.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFDict)) continue;
    const tag = obj.get(TAG);
    if (!(tag instanceof PDFNumber)) continue;
    copyOf.set(layers[tag.asNumber()]!, ref);
    obj.delete(TAG);
  }
  if (copyOf.size === 0) return;

  const settings = from.lookup((from.lookup(doc.catalog.get(N('OCProperties'))) as PDFDict).get(N('D')));
  const read = (key: string): PDFObject | undefined => (settings instanceof PDFDict ? from.lookup(settings.get(N(key))) : undefined);

  let entries = 0;
  // Copies a list, dropping layers that no copied page uses.
  const copy = (obj: PDFObject | undefined, depth: number, tree = false): PDFObject | undefined => {
    if (obj instanceof PDFRef && copyOf.has(obj)) return copyOf.get(obj);
    if (++entries > MAX_ENTRIES) throw new ToolError('too-complex');
    const value = from.lookup(obj);
    if (value === undefined || value === PDFNull || depth > MAX_DEPTH) return undefined;
    if (value instanceof PDFArray) {
      const list = to.obj(value.asArray().flatMap((v) => copy(v, depth + 1, tree) ?? []));
      // A heading in the layer tree whose layers are all on left-out pages goes too: its words may be about them.
      return tree && !holdsLayer(list) ? undefined : list;
    }
    if (value instanceof PDFDict) {
      if (value.has(TAG)) return undefined;
      const dict = to.obj({}) as PDFDict;
      for (const [k, v] of value.entries()) {
        const c = copy(v, depth + 1);
        if (c) dict.set(k, c);
      }
      return dict;
    }
    return value.clone(to);
  };

  let all = to.lookup(out.catalog.get(N('OCProperties')));
  if (!(all instanceof PDFDict)) {
    all = to.obj({ OCGs: [], D: Object.fromEntries(LISTS.map((key) => [key, []])) });
    out.catalog.set(N('OCProperties'), to.register(all));
  }
  const groups = (all as PDFDict).lookup(N('OCGs'), PDFArray);
  for (const ref of copyOf.values()) groups.push(ref);

  const target = (all as PDFDict).lookup(N('D'), PDFDict);
  for (const key of LISTS) {
    const list = copy(read(key), 0, key === 'Order');
    if (list instanceof PDFArray) for (const item of list.asArray()) target.lookup(N(key), PDFArray).push(item);
  }
  // A file can also say "everything is off, except these". The new file lists those layers as off one by one.
  if (read('BaseState') === N('OFF')) {
    const on = read('ON');
    const shown = new Set(on instanceof PDFArray ? on.asArray() : []);
    const off = target.lookup(N('OFF'), PDFArray);
    for (const [source, ref] of copyOf) if (!shown.has(source)) off.push(ref);
  }
}
