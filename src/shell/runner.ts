import { ToolError } from './errors.ts';
import { workerScriptUrl } from './trusted.ts';
import type { JobInput, OptionValues, ToMain, ToolResult, ToWorker } from './types.ts';

export interface RunOptions {
  signal: AbortSignal;
  timeoutMs: number;
  /** `file` is the index of the input file being worked on, only when the worker says so and it is a real index. */
  onProgress?: (value: number, file?: number) => void;
}

/** Buffers in the input, so they can be moved to the worker instead of copied. Blobs are passed by reference, never copied. */
function transferables(input: JobInput): ArrayBuffer[] {
  return input.kind === 'files' ? input.files.map((f) => f.bytes) : [];
}

/**
 * Run one job in a fresh worker (AGENTS.md rule 6). The worker is always terminated at the end,
 * so a stuck or runaway job (for example a regex that never ends) cannot keep running.
 * Cancel and the time limit both terminate the worker at once.
 */
export function runJob(
  workerUrl: string,
  input: JobInput,
  options: OptionValues,
  { signal, timeoutMs, onProgress }: RunOptions,
): Promise<ToolResult> {
  return new Promise<ToolResult>((resolve, reject) => {
    if (signal.aborted) {
      reject(new ToolError('cancelled'));
      return;
    }
    let worker: Worker;
    try {
      worker = new Worker(workerScriptUrl(workerUrl), { type: 'module', name: 'desk-tool' });
    } catch {
      reject(new ToolError('failed'));
      return;
    }
    let settled = false;
    const fileCount = input.kind === 'files' || input.kind === 'blobs' ? input.files.length : 0;

    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
      worker.terminate();
      fn();
    };
    const onAbort = () => finish(() => reject(new ToolError('cancelled')));
    const timer = setTimeout(() => finish(() => reject(new ToolError('timeout'))), timeoutMs);
    signal.addEventListener('abort', onAbort, { once: true });

    worker.onmessage = (e: MessageEvent<ToMain>) => {
      const msg = e.data;
      if (msg.type === 'progress') {
        if (!settled && Number.isFinite(msg.value)) {
          const value = Math.min(1, Math.max(0, msg.value));
          const f = msg.file;
          const valid = Number.isInteger(f) && (f as number) >= 0 && (f as number) < fileCount;
          if (valid) onProgress?.(value, f);
          else onProgress?.(value);
        }
      } else if (msg.type === 'done') {
        finish(() => resolve(msg.result));
      } else if (msg.type === 'error') {
        finish(() => reject(new ToolError(msg.code, msg.fileIndex)));
      }
    };
    // An uncaught error or a crash inside the worker (often running out of memory).
    worker.onerror = (e) => {
      e.preventDefault();
      finish(() => reject(new ToolError('failed')));
    };
    worker.onmessageerror = () => finish(() => reject(new ToolError('failed')));

    const msg: ToWorker = { type: 'run', input, options };
    worker.postMessage(msg, transferables(input));
  });
}
