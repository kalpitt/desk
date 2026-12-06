// Parses a unified diff into the lines each file adds or changes, so review findings can be checked
// against real lines. Shared by the Hydrogen review and its tests.
export interface ChangedFile {
  path: string;
  /** New-side line number -> text, for added lines only. */
  added: Map<number, string>;
}

export function parseDiff(diff: string): Map<string, ChangedFile> {
  const files = new Map<string, ChangedFile>();
  let current: ChangedFile | null = null;
  let line = 0;
  for (const raw of diff.split('\n')) {
    if (raw.startsWith('diff --git ')) {
      current = null;
      continue;
    }
    if (raw.startsWith('+++ ')) {
      const p = raw.slice(4).trim();
      if (p === '/dev/null') {
        current = null;
        continue;
      }
      const path = p.replace(/^b\//, '');
      current = { path, added: new Map() };
      files.set(path, current);
      continue;
    }
    const hunk = raw.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
    if (hunk) {
      line = Number(hunk[1]);
      continue;
    }
    if (!current || raw.startsWith('--- ')) continue;
    if (raw.startsWith('+')) {
      current.added.set(line, raw.slice(1));
      line++;
    } else if (raw.startsWith(' ')) {
      line++;
    }
    // '-' lines and '\ No newline' do not move the new-side counter.
  }
  return files;
}

const squash = (s: string) => s.replace(/\s+/g, ' ').trim();

/** A finding is verified when its file and line are an added line and its evidence matches that line. */
export function verifyFinding(files: Map<string, ChangedFile>, f: { file: string; line: number; evidence: string }): boolean {
  const changed = files.get(f.file.replace(/^\.?\//, ''));
  if (!changed) return false;
  const text = changed.added.get(f.line);
  if (text === undefined) return false;
  const ev = squash(f.evidence);
  const at = squash(text);
  if (ev.length === 0 || at.length === 0) return false;
  return at.includes(ev) || (ev.includes(at) && at.length >= 8);
}
