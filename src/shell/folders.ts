// Folders dropped on a tool that takes them (FileInput.folders). The browser hands over a dropped folder as an entry
// tree, not as files, so this walks it and gives back each file with its path inside the folder.
// Nothing is read here: only names and File handles.

/** The parts of the browser's FileSystemEntry API used here. */
interface Entry {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
}
interface FileEntry extends Entry {
  file(ok: (f: File) => void, fail: (e: unknown) => void): void;
}
interface DirEntry extends Entry {
  createReader(): { readEntries(ok: (list: Entry[]) => void, fail: (e: unknown) => void): void };
}

export interface DroppedFile {
  file: File;
  path: string;
}

/**
 * Take the entries out of a drop. This must run inside the drop event: the browser empties the list once it ends.
 * Returns null when the drop holds no folder, so the plain file list can be used as before.
 */
export function droppedEntries(data: DataTransfer | null): Entry[] | null {
  if (!data?.items) return null;
  const entries: Entry[] = [];
  for (const item of Array.from(data.items)) {
    const entry = (item as DataTransferItem & { webkitGetAsEntry?: () => Entry | null }).webkitGetAsEntry?.();
    if (entry) entries.push(entry);
  }
  return entries.some((e) => e.isDirectory) ? entries : null;
}

/** Folders inside folders deeper than this are not read. */
const MAX_DEPTH = 64;

/** Walk dropped entries, stopping once `limit` files are found (a drop of a whole disk must not hang the tab). */
export async function walkEntries(entries: readonly Entry[], limit: number): Promise<DroppedFile[]> {
  const out: DroppedFile[] = [];
  // Folders count too, so a drop of thousands of empty or deeply nested folders also ends.
  let seen = 0;
  const visit = async (entry: Entry, prefix: string, depth: number): Promise<void> => {
    if (out.length > limit || ++seen > limit * 10 || depth > MAX_DEPTH) return;
    const path = prefix + entry.name;
    if (entry.isFile) {
      const file = await new Promise<File>((ok, fail) => (entry as FileEntry).file(ok, fail));
      out.push({ file, path });
    } else if (entry.isDirectory) {
      const reader = (entry as DirEntry).createReader();
      // readEntries gives back the folder in batches (100 at a time in Chrome) until it returns an empty one.
      for (;;) {
        const batch = await new Promise<Entry[]>((ok, fail) => reader.readEntries(ok, fail));
        if (batch.length === 0 || out.length > limit) break;
        for (const child of batch) await visit(child, `${path}/`, depth + 1);
      }
    }
  };
  for (const e of entries) await visit(e, '', 0);
  return out;
}
