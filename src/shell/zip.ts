// "Download all as ZIP" for tools that give back several files. Runs on the page, only when the button is pressed.
// Files are stored, not compressed again: tool outputs (images, PDFs) are already compressed, so storing is fast
// and the ZIP is barely bigger than the files added together.
import { zipSync, type Zippable } from 'fflate';
import type { OutputFile } from './types.ts';

/** A safe name for a ZIP entry: no folders, no ".." tricks, no control characters, never empty. */
export function entryName(name: string): string {
  const base = name.replace(/[\u0000-\u001f\u007f]/g, '').split(/[/\\]/).pop() ?? '';
  const trimmed = base.replace(/^\.+/, '').trim();
  return trimmed === '' ? 'file' : trimmed;
}

/** Gives repeated names a number, the way a computer does: photo.jpg, photo (2).jpg, photo (3).jpg. */
export function uniqueNames(names: readonly string[]): string[] {
  const used = new Set<string>();
  return names.map((raw) => {
    const name = entryName(raw);
    if (!used.has(name.toLowerCase())) {
      used.add(name.toLowerCase());
      return name;
    }
    const dot = name.lastIndexOf('.');
    const stem = dot > 0 ? name.slice(0, dot) : name;
    const ext = dot > 0 ? name.slice(dot) : '';
    for (let n = 2; ; n++) {
      const candidate = `${stem} (${n})${ext}`;
      if (!used.has(candidate.toLowerCase())) {
        used.add(candidate.toLowerCase());
        return candidate;
      }
    }
  });
}

export function zipFiles(files: readonly OutputFile[]): Uint8Array {
  const names = uniqueNames(files.map((f) => f.name));
  const entries: Zippable = {};
  files.forEach((f, i) => {
    entries[names[i] as string] = [new Uint8Array(f.bytes), { level: 0 }];
  });
  return zipSync(entries);
}
