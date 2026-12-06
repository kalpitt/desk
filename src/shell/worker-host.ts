// Used inside tool workers only. A tool's worker.ts calls defineWorker(handler) and nothing else.
import { toErrorCode } from './errors.ts';
import type { JobInput, OptionValues, ToMain, ToolResult, ToWorker } from './types.ts';

export interface WorkerContext {
  /** Report progress from 0 to 1. Calls are throttled. */
  progress(value: number): void;
}

export type WorkerHandler = (input: JobInput, options: OptionValues, ctx: WorkerContext) => Promise<ToolResult>;

interface WorkerScope {
  postMessage(message: ToMain, transfer?: Transferable[]): void;
  onmessage: ((e: MessageEvent<ToWorker>) => void) | null;
}

function resultTransferables(result: ToolResult): ArrayBuffer[] {
  return (result.files ?? []).map((f) => f.bytes);
}

export function defineWorker(handler: WorkerHandler): void {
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
    if (e.data?.type !== 'run') return;
    try {
      const result = await handler(e.data.input, e.data.options, ctx);
      scope.postMessage({ type: 'done', result }, resultTransferables(result));
    } catch (err) {
      // Only a code crosses back. Error text could contain file content, so it is never sent or logged.
      scope.postMessage({ type: 'error', ...toErrorCode(err) });
    }
  };
}
