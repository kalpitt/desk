import { ToolError } from './errors.ts';
import { sniff, SNIFF_BYTES } from './sniff.ts';
import type { FileInput, TextInput } from './types.ts';

/** The parts of a browser File that validation needs. Lets tests pass plain objects. */
export interface FileLike {
  name: string;
  size: number;
  slice(start: number, end: number): { arrayBuffer(): Promise<ArrayBuffer> };
}

/**
 * Check files against a tool's limits before any work starts.
 * Order matters: cheap checks first, and the first problem found is reported.
 */
export async function validateFiles(input: FileInput, files: readonly FileLike[]): Promise<void> {
  if (files.length === 0) throw new ToolError('no-input');
  if (files.length < (input.minFiles ?? 1)) throw new ToolError('too-few');
  if (files.length > input.maxFiles) throw new ToolError('too-many');
  let total = 0;
  for (const [i, f] of files.entries()) {
    if (f.size === 0 && !input.allowEmpty) throw new ToolError('empty-file', i);
    if (f.size > input.maxFileBytes) throw new ToolError('too-big', i);
    total += f.size;
  }
  if (total > input.maxTotalBytes) throw new ToolError('too-big-total');
  // A tool that takes any file never opens it, so there is nothing to check the type for.
  if (input.accepts.includes('any')) return;
  for (const [i, f] of files.entries()) {
    const head = new Uint8Array(await f.slice(0, SNIFF_BYTES).arrayBuffer());
    const kind = sniff(head);
    if (kind === 'unknown' || !input.accepts.includes(kind)) throw new ToolError('wrong-type', i);
  }
}

export function validateText(input: TextInput, text: string): void {
  if (text.trim().length === 0) throw new ToolError('empty-text');
  if (text.length > input.maxChars) throw new ToolError('too-long');
}
