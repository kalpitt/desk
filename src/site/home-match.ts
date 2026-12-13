// Which tools the home page offers for the files the user chose, and in what order. No DOM here, so it can be unit
// tested (tests/unit/home-match.test.ts). src/site/home.ts reads the tool list from the directory cards on the page.
import type { FileKind } from '../shell/types.ts';

export type Kind = FileKind | 'unknown';

export interface ToolCard {
  slug: string;
  /** What the tool takes, from the card's data-accepts: file kinds, 'any', 'text', or 'none' for generators. */
  accepts: readonly string[];
  /** Takes more than one file at once. */
  multiple: boolean;
}

export interface Offer {
  /** Tools that open every chosen file, most likely first. The first is shown as the main action. */
  match: string[];
  /** Tools that take any type of file (Create ZIP, Hash generator), offered when no tool opens the files. */
  any: string[];
}

/**
 * The tools most people want first for each kind of file, in order. Everything else that can open the file follows
 * in directory order. These are a guess at usefulness, not usage numbers: Desk counts nothing.
 */
const FIRST: Partial<Record<FileKind, readonly string[]>> = {
  pdf: ['compress-pdf', 'merge-pdf', 'split-pdf', 'sign-pdf', 'pdf-to-jpg', 'organize-pdf'],
  jpeg: ['compress-image', 'resize-image', 'jpg-to-pdf', 'crop-image', 'jpg-to-png'],
  png: ['compress-image', 'resize-image', 'png-to-jpg', 'jpg-to-pdf', 'crop-image'],
  webp: ['webp-to-jpg', 'compress-image', 'resize-image', 'webp-to-png'],
  text: ['word-counter', 'find-and-replace', 'text-compare', 'json-formatter', 'remove-duplicate-lines'],
  zip: ['extract-zip'],
};

/** With several files the tools that combine them come first. */
const FIRST_MANY: Partial<Record<FileKind, readonly string[]>> = {
  pdf: ['merge-pdf', 'compress-pdf'],
  jpeg: ['jpg-to-pdf', 'compress-image', 'resize-image'],
  png: ['jpg-to-pdf', 'compress-image', 'resize-image'],
  webp: ['jpg-to-pdf', 'compress-image', 'webp-to-jpg'],
};

/** Tools that take any type of file, in the order offered. Others that also take any file (CSV and JSON converter)
 *  only make sense for text, so they are not offered for files no tool opens. */
const ANY_ORDER: readonly string[] = ['create-zip', 'hash-generator', 'base64'];

/** The tool takes the chosen files as files (a text-only tool takes one text file into its box). */
export function takesFiles(card: ToolCard, kinds: ReadonlySet<Kind>, count: number): boolean {
  if (card.accepts.includes('none')) return false;
  if (card.accepts.length === 1 && card.accepts[0] === 'text') return count === 1 && kinds.size === 1 && kinds.has('text');
  return true;
}

/** The tool can open every chosen file, at once. */
export function canOpen(card: ToolCard, kinds: ReadonlySet<Kind>, count: number): boolean {
  if (count === 0 || kinds.size === 0) return false;
  if (count > 1 && !card.multiple) return false;
  return [...kinds].every((k) => k !== 'unknown' && card.accepts.includes(k));
}

function takesAny(card: ToolCard, count: number): boolean {
  return card.accepts.includes('any') && (count === 1 || card.multiple);
}

export function offer(cards: readonly ToolCard[], kinds: ReadonlySet<Kind>, count: number): Offer {
  const usable = cards.filter((c) => takesFiles(c, kinds, count));
  const matches = usable.filter((c) => canOpen(c, kinds, count)).map((c) => c.slug);
  // Mixed images (JPG and PNG together) use the order of the first kind; the filter above keeps it honest.
  const kind = [...kinds][0];
  const first = (kind && kind !== 'unknown' ? ((count > 1 ? FIRST_MANY[kind] : undefined) ?? FIRST[kind]) : undefined) ?? [];
  const ordered = [...first.filter((s) => matches.includes(s)), ...matches.filter((s) => !first.includes(s))];
  const any = ANY_ORDER.filter((s) => usable.some((c) => c.slug === s && !matches.includes(s) && takesAny(c, count)));
  return { match: ordered, any };
}

/** "PDF 1.7" from the first bytes of a PDF, or null. */
export function pdfVersion(head: Uint8Array): string | null {
  const text = String.fromCharCode(...head.subarray(0, 1024));
  const m = /%PDF-(\d\.\d)/.exec(text);
  return m ? m[1]! : null;
}

/** Counts of each kind, most first, for "2 PDF, 1 JPG". */
export function kindCounts(kinds: readonly Kind[]): [Kind, number][] {
  const counts = new Map<Kind, number>();
  for (const k of kinds) counts.set(k, (counts.get(k) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]);
}
