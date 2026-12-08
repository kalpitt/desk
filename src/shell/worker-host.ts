// Used inside tool workers only. A tool's worker.ts calls defineWorker(handler) and nothing else.
// A tool with `preview: true` also passes a preview handler, which makes a small image of one chosen file.
import { toErrorCode } from './errors.ts';
import type { InputFile, JobInput, OptionValues, PreviewResult, ToMain, ToolResult, ToWorker } from './types.ts';

export interface WorkerContext {
  /** Report progress from 0 to 1. Calls are throttled. */
  progress(value: number): void;
}

export type WorkerHandler = (input: JobInput, options: OptionValues, ctx: WorkerContext) => Promise<ToolResult>;

/** Makes a preview of one file. Throw for a file it cannot preview; ToolShell then shows none. */
export type PreviewHandler = (file: InputFile) => Promise<PreviewResult>;

interface WorkerScope {
  postMessage(message: ToMain, transfer?: Transferable[]): void;
  onmessage: ((e: MessageEvent<ToWorker>) => void) | null;
}

function resultTransferables(result: ToolResult): ArrayBuffer[] {
  return (result.files ?? []).map((f) => f.bytes);
}

export function defineWorker(handler: WorkerHandler, preview?: PreviewHandler): void {
  const scope = globalThis as unknown as WorkerScope;
  let lastProgress = 0;
  const ctx: WorkerContext = {
    progress(value) {
      const now = Date.now();
      if (now - lastProgress < 100 && value < 1) return;
      lastProgress = now;
      scope.postMessage({ type: 'progress', value });
    },
  };

  scope.onmessage = async (e) => {
    const msg = e.data;
    if (msg?.type === 'preview') {
      try {
        if (!preview) throw new Error('no preview');
        const result = await preview(msg.file);
        scope.postMessage({ type: 'preview-done', result }, result.image ? [result.image.bytes] : []);
      } catch {
        // A preview is optional. Nothing about the failure is sent: it could contain file content.
        scope.postMessage({ type: 'preview-error' });
      }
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
