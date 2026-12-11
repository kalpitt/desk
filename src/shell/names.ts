// Download names, the same for every tool (decided by Kalpit, 9 Dec):
// - a file made from a file: original name + "-<stamp>-by-desk" + the right extension (report.pdf -> report-compressed-by-desk.pdf)
// - typed text or a ZIP of several files, which have no one original name: "<stamp>-by-desk.<ext>" (sorted-by-desk.txt)
// - files taken out of a ZIP keep their own names (decided by Kalpit, 10 Dec): the tool passes OutputFile.name
// Tools never write a name otherwise: they say the extension and which file the result was made from, and ToolShell names it.

/** Longest part of the original name kept, in letters, so the whole name stays far below file system limits. */
const MAX_STEM = 80;

/** "COMPRESSED" -> "compressed-by-desk". */
export function suffix(stamp: string): string {
  return `${stamp.toLowerCase()}-by-desk`;
}

/** The original name without its extension, made safe: no folders, control characters or leading dots, never empty. */
export function stemOf(name: string): string {
  const base = name.replace(/[\u0000-\u001f\u007f]/g, '').split(/[/\\]/).pop() ?? '';
  const dot = base.lastIndexOf('.');
  const stem = (dot > 0 ? base.slice(0, dot) : base).replace(/^\.+/, '').trim();
  // Cut by letters as people see them (graphemes), so a Hindi vowel sign or an emoji is never split off.
  const letters = Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(stem), (g) => g.segment);
  return letters.slice(0, MAX_STEM).join('').trim() || 'file';
}

/**
 * "Holiday.PNG" compressed to JPG -> "Holiday-compressed-by-desk.jpg". A file this tool already made keeps one suffix.
 * `part` tells apart several files made from one, such as the parts of a split PDF: "report-pages-1-3-split-by-desk.pdf".
 */
export function fileName(original: string, stamp: string, ext: string, part?: string): string {
  const stem = stemOf(original);
  const end = `-${suffix(stamp)}`;
  const done = stem.toLowerCase().endsWith(end);
  const label = part ? partLabel(part) : '';
  if (!label) return `${done ? stem : stem + end}.${ext}`;
  return `${done ? stem.slice(0, -end.length) : stem}-${label}${end}.${ext}`;
}

/** Letters, digits and hyphens only, at most 40 characters. */
function partLabel(part: string): string {
  return part.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
}

/** For results with no one original name: typed text, or a ZIP of several files. */
export function plainName(stamp: string, ext: string): string {
  return `${suffix(stamp)}.${ext}`;
}

/** The first folder of a path ("photos" for photos/2024/a.jpg), or the path itself when it has no folder. */
export function topFolder(path: string): string {
  const first = path.split(/[/\\]/).find((p) => p.trim() !== '');
  return first ?? path;
}
