// Used inside tool workers only. A tool's worker.ts calls defineWorker(handler) and nothing else.
// A tool with `preview: true` also passes a preview handler, which makes a small image of one chosen file.
import { toErrorCode } from './errors.ts';
import type { FormField, InputFile, JobInput, OptionValues, PreviewResult, ToMain, ToolResult, ToWorker } from './types.ts';

export interface WorkerContext {
  /**
   * Report progress from 0 to 1. Calls are throttled.
   * Pass `{ file }` (the index of the input file being worked on) so ToolShell can show "File 2 of 4".
   */
  progress(value: number, info?: { file?: number }): void;
}

export type WorkerHandler = (input: JobInput, options: OptionValues, ctx: WorkerContext) => Promise<ToolResult>;

/**
 * Makes a preview of one file. Throw for a file it cannot preview; ToolShell then shows none.
 * `size` asks for a large preview (longest side in pixels) for an area picker; without it, a thumbnail.
 */
export type PreviewHandler = (file: InputFile, size?: number, page?: number) => Promise<PreviewResult>;

/** One page picture, as a page grid shows it. Page numbers start at 1. */
export interface PageThumb {
  page: number;
  pages: number;
  image?: PreviewResult['image'];
}

/**
 * Draws every page of one file, in order, for a page grid (Organize pages), calling `emit` once per page.
 * Throw for a file it cannot open; ToolShell then shows no grid.
 */
export type ThumbsHandler = (file: InputFile, emit: (thumb: PageThumb) => void) => Promise<void>;

interface WorkerScope {
  postMessage(message: ToMain, transfer?: Transferable[]): void;
  onmessage: ((e: MessageEvent<ToWorker>) => void) | null;
}

function resultTransferables(result: ToolResult): ArrayBuffer[] {
  return (result.files ?? []).map((f) => f.bytes);
}

/** Reads the fillable fields of a form (Fill PDF form). Throw for a file it cannot open. */
export type FieldsHandler = (file: InputFile) => Promise<FormField[]>;

/** Says whether one camera frame holds what the tool looks for (FileInput.camera). Must be quick: it runs a few times a second. */
export type FrameHandler = (frame: ImageData) => Promise<boolean>;

export function defineWorker(handler: WorkerHandler, preview?: PreviewHandler, thumbs?: ThumbsHandler, fields?: FieldsHandler, frame?: FrameHandler): void {
  const scope = globalThis as unknown as WorkerScope;
  let lastProgress = 0;
  let lastFile: number | undefined;
  const ctx: WorkerContext = {
    progress(value, info) {
      const now = Date.now();
      const file = info?.file;
      // A new file always gets through, so "File N of M" never skips a file.
      if (now - lastProgress < 100 && value < 1 && file === lastFile) return;
      lastProgress = now;
      lastFile = file;
      scope.postMessage(file === undefined ? { type: 'progress', value } : { type: 'progress', value, file });
    },
  };

  scope.onmessage = async (e) => {
    const msg = e.data;
    if (msg?.type === 'preview') {
      try {
        if (!preview) throw new Error('no preview');
        const size = typeof msg.size === 'number' && Number.isFinite(msg.size) ? msg.size : undefined;
        const page = typeof msg.page === 'number' && Number.isInteger(msg.page) && msg.page >= 1 ? msg.page : undefined;
        const result = await preview(msg.file, size, page);
        scope.postMessage({ type: 'preview-done', result }, result.image ? [result.image.bytes] : []);
      } catch {
        // A preview is optional. Nothing about the failure is sent: it could contain file content.
        scope.postMessage({ type: 'preview-error' });
      }
      return;
    }
    if (msg?.type === 'thumbs') {
      try {
        if (!thumbs) throw new Error('no thumbs');
        await thumbs(msg.file, (t) => scope.postMessage({ type: 'thumb', ...t }, t.image ? [t.image.bytes] : []));
        scope.postMessage({ type: 'thumbs-done' });
      } catch {
        scope.postMessage({ type: 'preview-error' });
      }
      return;
    }
    if (msg?.type === 'fields') {
      try {
        if (!fields) throw new Error('no fields');
        scope.postMessage({ type: 'fields-done', fields: await fields(msg.file) });
      } catch {
        scope.postMessage({ type: 'preview-error' });
      }
      return;
    }
    if (msg?.type === 'frame') {
      let found = false;
      let failed = false;
      try {
        found = frame ? (await frame(msg.frame)) === true : false;
      } catch {
        // Not a match. The camera gives up after a few of these in a row, because the reader itself is not working.
        failed = true;
      }
      scope.postMessage({ type: 'frame-done', found, failed });
      return;
    }
    if (msg?.type !== 'run') return;
    try {
      const result = await handler(msg.input, msg.options, ctx);
      scope.postMessage({ type: 'done', result }, resultTransferables(result));
    } catch (err) {
      // Only a code crosses back. Error text could contain file content, so it is never sent or logged.
      scope.postMessage({ type: 'error', ...toErrorCode(err) });
    }
  };
}
