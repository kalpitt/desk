// Parses a unified diff into the lines each file adds or changes, so review findings can be checked
// against real lines. Shared by the Hydrogen review and its tests.
// Hunk bodies are read by their line counts, so an added line whose text starts with "++ " or "-- "
// can never be mistaken for a file header.
export interface ChangedFile {
  path: string;
  /** New-side line number -> text, for added lines only. */
  added: Map<number, string>;
  deleted: boolean;
}

/** Undo git's C-style quoting of unusual paths ("b/caf\303\251.md"). */
export function unquotePath(p: string): string {
  if (!p.startsWith('"') || !p.endsWith('"')) return p;
  const bytes: number[] = [];
  const inner = p.slice(1, -1);
  for (let i = 0; i < inner.length; i++) {
    const c = inner[i]!;
    if (c !== '\\') {
      bytes.push(...new TextEncoder().encode(c));
      continue;
    }
    const n = inner[i + 1] ?? '';
    if (/[0-7]/.test(n)) {
      bytes.push(parseInt(inner.slice(i + 1, i + 4), 8));
      i += 3;
    } else {
      const map: Record<string, string> = { n: '\n', t: '\t', '"': '"', '\\': '\\' };
      bytes.push(...new TextEncoder().encode(map[n] ?? n));
      i += 1;
    }
  }
  return new TextDecoder().decode(new Uint8Array(bytes));
}

export function parseDiff(diff: string): Map<string, ChangedFile> {
  const files = new Map<string, ChangedFile>();
  const lines = diff.split('\n');
  let current: ChangedFile | null = null;
  let oldPath = '';
  let i = 0;
  while (i < lines.length) {
    const raw = lines[i]!;
    if (raw.startsWith('diff --git ')) {
      current = null;
      oldPath = '';
      i++;
      continue;
    }
    if (raw.startsWith('--- ') && !current) {
      oldPath = unquotePath(raw.slice(4).trim()).replace(/^a\//, '');
      i++;
      continue;
    }
    if (raw.startsWith('+++ ') && !current) {
      const p = unquotePath(raw.slice(4).trim());
      if (p === '/dev/null') {
        current = { path: oldPath, added: new Map(), deleted: true };
        files.set(oldPath, current);
      } else {
        const path = p.replace(/^b\//, '');
        current = { path, added: new Map(), deleted: false };
        files.set(path, current);
      }
      i++;
      continue;
    }
    const hunk = raw.match(/^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/);
    if (hunk && current) {
      let oldLeft = hunk[1] === undefined ? 1 : Number(hunk[1]);
      let newLeft = hunk[3] === undefined ? 1 : Number(hunk[3]);
      let line = Number(hunk[2]);
      i++;
      while (i < lines.length && (oldLeft > 0 || newLeft > 0)) {
        const body = lines[i]!;
        if (body.startsWith('\\')) {
          i++;
          continue; // "\ No newline at end of file"
        }
        const tag = body[0];
        if (tag === '+') {
          current.added.set(line++, body.slice(1));
          newLeft--;
        } else if (tag === '-') {
          oldLeft--;
        } else {
          line++;
          oldLeft--;
          newLeft--;
        }
        i++;
      }
      continue;
    }
    i++;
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
