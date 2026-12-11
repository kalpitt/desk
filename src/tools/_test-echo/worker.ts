import { ToolError } from '../../shell/errors.ts';
import { defineWorker } from '../../shell/worker-host.ts';
// A 41-byte WebAssembly module with one function, add(a, b). Shipped by the build's file loader, like a real codec.
import addWasmUrl from './add.wasm';

const PNG = [0x89, 0x50, 0x4e, 0x47];

/** The same extension back: "report.pdf" -> "pdf". */
const extOf = (name: string) => (name.includes('.') ? name.slice(name.lastIndexOf('.') + 1) : 'bin');

// Like pdf.js, which posts a "ready" message when it loads: ToolShell must ignore messages that are not its own.
(globalThis as unknown as { postMessage(m: unknown): void }).postMessage({ sourceName: 'worker', targetName: 'main', action: 'ready' });

defineWorker(
  async (input, options, ctx) => {
    if (input.kind !== 'files') throw new ToolError('failed');
    const mode = options.mode;
    if (mode === 'hang') {
      // Busy loop: only terminating the worker can stop this, like a runaway regex.
      for (;;) {
        /* spin */
      }
    }
    if (mode === 'wasm') {
      // Proves the site can ship and run WASM: served as application/wasm, compiled under the CSP, in a worker.
      const { instance } = await WebAssembly.instantiateStreaming(fetch(addWasmUrl), {});
      const add = instance.exports.add as (a: number, b: number) => number;
      const files = input.files.map((f, i) => ({ ext: extOf(f.name), from: i, type: f.type || 'application/octet-stream', bytes: f.bytes }));
      const n = input.files.reduce((t, f) => t + f.bytes.byteLength, 0);
      return { files, sizes: { before: n, after: n }, metrics: [{ label: 'WASM 2 + 3', value: add(2, 3) }] };
    }
    if (mode === 'shrink') {
      // One file back per file in, each smaller, with its original size: ToolShell shows the saving and offers a ZIP.
      const keep = Number(options.keep);
      const files = input.files.map((f, i) => ({
        ext: extOf(f.name),
        from: i,
        type: f.type || 'application/octet-stream',
        bytes: f.bytes.slice(0, Math.min(keep, f.bytes.byteLength)),
        before: f.bytes.byteLength,
      }));
      const before = input.files.reduce((n, f) => n + f.bytes.byteLength, 0);
      return { files, sizes: { before, after: files.reduce((n, f) => n + f.bytes.byteLength, 0) }, metrics: [{ label: 'Level', value: Number(options.level) }] };
    }
    if (mode === 'damaged') throw new ToolError('damaged', input.files.length - 1);
    if (mode === 'locked') throw new ToolError('locked', 0);
    if (mode === 'crash') throw new Error('unexpected: secret file text must never be shown');
    if (mode === 'oom') {
      const hog: Uint8Array[] = [];
      for (;;) hog.push(new Uint8Array(256 * 1024 * 1024).fill(1));
    }
    if (mode === 'slow') {
      for (let i = 1; i <= 10; i++) {
        await new Promise((r) => setTimeout(r, 150));
        // Says which file it is on, so ToolShell can show "File N of M".
        ctx.progress(i / 10, { file: Math.min(input.files.length - 1, Math.floor(((i - 1) / 10) * input.files.length)) });
      }
    }
    const before = input.files.reduce((n, f) => n + f.bytes.byteLength, 0);
    const files = input.files.map((f, i) => ({ ext: extOf(f.name), from: i, type: f.type || 'application/octet-stream', bytes: f.bytes }));
    return {
      files,
      sizes: { before, after: before },
      ...(mode === 'not-smaller' ? { notice: 'not-smaller' as const } : {}),
      ...(options.metrics ? { metrics: [{ label: 'Bytes', value: before }] } : {}),
    };
  },
  // Preview: a PNG is its own preview; a PDF reports how many /Type /Page objects it has.
  // A file whose name starts with "hang" never finishes, and one starting with "junk" answers with nonsense.
  async (file) => {
    if (file.name.startsWith('hang')) {
      for (;;) {
        /* spin */
      }
    }
    const bytes = new Uint8Array(file.bytes);
    if (file.name.startsWith('junk')) return { image: { bytes: file.bytes, type: 'text/html' as 'image/png' }, pages: -3 };
    if (PNG.every((v, i) => bytes[i] === v)) return { image: { bytes: file.bytes, type: 'image/png' } };
    const text = new TextDecoder('latin1').decode(bytes);
    return { pages: (text.match(/\/Type\s*\/Page\b/g) ?? []).length };
  },
);
