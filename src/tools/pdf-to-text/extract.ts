// PDF to text: the text pdf.js finds on each page, in the order the page draws it, with its line breaks.
// Works on any pdf.js document, so unit tests use pdf.js in Node and the worker uses it in the browser.
import { ToolError } from '../../shell/errors.ts';
import { pickPages, type PageRange } from '../rotate-pdf/pages.ts';

interface TextItem {
  str: string;
  hasEOL?: boolean;
  transform?: number[];
  width?: number;
}

export interface TextSource {
  numPages: number;
  getPage(n: number): Promise<{ getTextContent(): Promise<{ items: readonly (TextItem | { type: string })[] }>; cleanup?: () => void }>;
}

/** Most characters returned, so a hostile file cannot fill memory with text. */
export const MAX_CHARS = 20_000_000;

/** Joins one page's pieces of text: a space where two pieces have a gap between them, a line break where a line ends. */
export function pageText(items: readonly (TextItem | { type: string })[]): string {
  let out = '';
  let lastEnd: number | null = null;
  let lastY: number | null = null;
  for (const it of items) {
    if (!('str' in it)) continue;
    const x = it.transform?.[4];
    const y = it.transform?.[5];
    // A piece that starts on a new baseline without an end-of-line mark still starts a new line.
    if (lastY !== null && y !== undefined && Math.abs(y - lastY) > 2 && !out.endsWith('\n')) out += '\n';
    else if (lastEnd !== null && x !== undefined && x - lastEnd > 1 && !out.endsWith(' ') && !out.endsWith('\n') && it.str !== '' && !it.str.startsWith(' ')) out += ' ';
    out += it.str;
    if (it.hasEOL) out += '\n';
    lastEnd = x !== undefined && it.width !== undefined ? x + it.width : null;
    lastY = y ?? lastY;
  }
  return out
    .split('\n')
    .map(trimLineEnd)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .normalize('NFC');
}

/** Drops spaces and tabs at the end of a line. A plain loop, because /[ \t]+$/ is slow (quadratic) on long runs of spaces. */
export function trimLineEnd(line: string): string {
  let end = line.length;
  while (end > 0 && (line.charCodeAt(end - 1) === 32 || line.charCodeAt(end - 1) === 9)) end--;
  return end === line.length ? line : line.slice(0, end);
}

export async function extractText(doc: TextSource, ranges: readonly PageRange[], markPages: boolean, onPage: (done: number, total: number) => void = () => {}): Promise<string> {
  const pages = pickPages(ranges, doc.numPages, 0);
  const parts: string[] = [];
  let size = 0;
  for (const [n, index] of pages.entries()) {
    let text: string;
    try {
      const page = await doc.getPage(index + 1);
      text = pageText((await page.getTextContent()).items);
      page.cleanup?.();
    } catch {
      throw new ToolError('damaged', 0);
    }
    size += text.length;
    if (size > MAX_CHARS) throw new ToolError('too-complex', 0);
    parts.push(markPages ? `Page ${index + 1}\n\n${text}`.trimEnd() : text);
    onPage(n + 1, pages.length);
  }
  return parts.join(markPages ? '\n\n\n' : '\n\n').trim();
}

/**
 * Opens a pdf.js loading task and returns its text. A password gives `locked`, any other file pdf.js cannot open
 * gives `damaged`. The worker passes its own pdf.js task; unit tests pass pdf.js for Node.
 */
export async function textOfPdf(
  task: { promise: Promise<unknown> },
  ranges: readonly PageRange[],
  markPages: boolean,
  onPage: (done: number, total: number) => void = () => {},
): Promise<string> {
  let doc: TextSource;
  try {
    doc = (await task.promise) as TextSource;
  } catch (err) {
    throw new ToolError(err instanceof Error && err.name === 'PasswordException' ? 'locked' : 'damaged', 0);
  }
  return extractText(doc, ranges, markPages, onPage);
}
