// Parses a unified diff into the lines each file adds or changes, so review findings can be checked
// against real lines. Shared by the Hydrogen review and its tests.
// Hunk bodies are read by their line counts, so an added line whose text starts with "++ " or "-- "
// can never be mistaken for a file header.
export interface ChangedFile {
  path: string;
  /** New-side line number -> text, for added lines only. */
  added: Map<number, string>;
  /** Old-side line number -> text, for removed lines only (the protected files review checks what a PR takes out). */
  removed: Map<number, string>;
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
        current = { path: oldPath, added: new Map(), removed: new Map(), deleted: true };
        files.set(oldPath, current);
      } else {
        const path = p.replace(/^b\//, '');
        current = { path, added: new Map(), removed: new Map(), deleted: false };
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
      let oldLine = Number(raw.match(/^@@ -(\d+)/)![1]);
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
          current.removed.set(oldLine++, body.slice(1));
          oldLeft--;
        } else {
          line++;
          oldLine++;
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

const matches = (text: string | undefined, evidence: string) => {
  if (text === undefined) return false;
  // The prompt numbers lines ("+ 13: ", "- old 9: "); a model may copy that prefix into the evidence.
  const ev = squash(evidence.trimStart().replace(/^(?:[+-]\s*)?(?:old\s+)?\d+:\s?/, ''));
  const at = squash(text);
  if (ev.length === 0 || at.length === 0) return false;
  return at.includes(ev) || (ev.includes(at) && at.length >= 8);
};

/**
 * A finding is verified when its file and line are an added line (new-side number) and its evidence matches
 * that line. With allowRemoved, a removed line (old-side number) counts too: taking a check out is the main
 * thing the protected files review looks for.
 */
export function verifyFinding(
  files: Map<string, ChangedFile>,
  f: { file: string; line: number; evidence: string },
  opts: { allowRemoved?: boolean } = {},
): boolean {
  const changed = files.get(f.file.replace(/^\.?\//, ''));
  if (!changed) return false;
  if (matches(changed.added.get(f.line), f.evidence)) return true;
  return opts.allowRemoved === true && matches(changed.removed.get(f.line), f.evidence);
}

/**
 * Rewrites a unified diff so every hunk line carries its own line number, so the model can cite lines
 * exactly without whole files: "+ 13: text" (added, new-file line 13), "  13: text" (unchanged, new-file
 * line 13), "- old 9: text" (removed, old-file line 9). Header lines are kept as they are.
 */
export function numberDiff(diff: string): string {
  const out: string[] = [];
  const lines = diff.split('\n');
  let i = 0;
  while (i < lines.length) {
    const raw = lines[i]!;
    const hunk = raw.match(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/);
    if (!hunk) {
      out.push(raw);
      i++;
      continue;
    }
    out.push(raw);
    let oldLine = Number(hunk[1]);
    let oldLeft = hunk[2] === undefined ? 1 : Number(hunk[2]);
    let newLine = Number(hunk[3]);
    let newLeft = hunk[4] === undefined ? 1 : Number(hunk[4]);
    i++;
    while (i < lines.length && (oldLeft > 0 || newLeft > 0)) {
      const body = lines[i]!;
      const tag = body[0];
      if (body.startsWith('\\')) {
        out.push(body);
      } else if (tag === '+') {
        out.push(`+ ${newLine++}: ${body.slice(1)}`);
        newLeft--;
      } else if (tag === '-') {
        out.push(`- old ${oldLine++}: ${body.slice(1)}`);
        oldLeft--;
      } else {
        out.push(`  ${newLine++}: ${body.slice(1)}`);
        oldLine++;
        oldLeft--;
        newLeft--;
      }
      i++;
    }
  }
  return out.join('\n');
}
