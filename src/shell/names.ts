// Download names, the same for every tool (decided by Kalpit, 9 Dec):
// - a file made from a file: original name + "-<stamp>-by-desk" + the right extension (report.pdf -> report-compressed-by-desk.pdf)
// - typed text or a ZIP of several files, which have no one original name: "<stamp>-by-desk.<ext>" (sorted-by-desk.txt)
// Tools never write a name: they say the extension and which file the result was made from, and ToolShell names it.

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

/** "Holiday.PNG" compressed to JPG -> "Holiday-compressed-by-desk.jpg". A file this tool already made keeps one suffix. */
export function fileName(original: string, stamp: string, ext: string): string {
  const stem = stemOf(original);
  const end = `-${suffix(stamp)}`;
  return `${stem.toLowerCase().endsWith(end) ? stem : stem + end}.${ext}`;
}

/** For results with no one original name: typed text, or a ZIP of several files. */
export function plainName(stamp: string, ext: string): string {
  return `${suffix(stamp)}.${ext}`;
}
