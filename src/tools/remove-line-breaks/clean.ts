// Remove line breaks and extra spaces. Pure functions, so they can be tested in Node. Every pattern here is linear.

export interface CleanOptions {
  /** Keep blank lines as paragraph breaks (one blank line between paragraphs). */
  keepParagraphs: boolean;
  /** Turn runs of spaces and tabs into one space, and trim each line. */
  collapseSpaces: boolean;
  /** What a removed line break becomes: a space, or nothing (for Chinese, Japanese and Thai). */
  joinWith: 'space' | 'nothing';
  /** Join a word split by a hyphen at the end of a line, as in text copied from a PDF: "exam-\nple" becomes "example". */
  joinHyphens: boolean;
}

export interface CleanResult {
  text: string;
  breaksRemoved: number;
}

const BREAK = /\r\n|[\r\n\u2028\u2029]/u;

export function cleanText(text: string, o: CleanOptions): CleanResult {
  const lines = text.split(BREAK);
  const join = o.joinWith === 'space' ? ' ' : '';
  // Group lines into paragraphs: a line with only spaces ends a paragraph when paragraphs are kept.
  const paragraphs: string[][] = [[]];
  for (const line of lines) {
    if (o.keepParagraphs && line.trim() === '') {
      if ((paragraphs.at(-1) ?? []).length > 0) paragraphs.push([]);
      continue;
    }
    paragraphs.at(-1)?.push(line);
  }
  const joined = paragraphs
    .filter((p) => p.length > 0)
    .map((p) => {
      // Pieces are kept in a list and joined once: cutting the end off a growing string copies it every time.
      const parts: string[] = [];
      let tail = ''; // the last few characters of the text so far
      for (const [i, raw] of p.entries()) {
        const line = o.collapseSpaces ? raw.trim() : raw;
        if (i > 0 && o.joinHyphens && /\p{L}-$/u.test(tail) && /^\p{Ll}/u.test(line)) {
          while (parts.at(-1) === '') parts.pop();
          parts[parts.length - 1] = (parts.at(-1) ?? '').slice(0, -1);
          tail = tail.slice(0, -1);
        } else if (i > 0 && tail !== '' && line !== '') {
          parts.push(join);
          tail += join;
        }
        parts.push(line);
        tail = (tail + line).slice(-4);
      }
      const out = parts.join('');
      return o.collapseSpaces ? out.replace(/[^\S\r\n]+/gu, ' ').trim() : out;
    });
  const result = joined.join(o.keepParagraphs ? '\n\n' : join);
  const before = lines.length - 1;
  const after = result.length === 0 ? 0 : result.split(BREAK).length - 1;
  return { text: result, breaksRemoved: Math.max(0, before - after) };
}
