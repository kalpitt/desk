import { ToolError } from '../../shell/errors.ts';
import { defineWorker } from '../../shell/worker-host.ts';

defineWorker(async (input, options, ctx) => {
  if (input.kind !== 'files') throw new ToolError('failed');
  const mode = options.mode;
  if (mode === 'hang') {
    // Busy loop: only terminating the worker can stop this, like a runaway regex.
    for (;;) {
      /* spin */
    }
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
      ctx.progress(i / 10);
    }
  }
  const before = input.files.reduce((n, f) => n + f.bytes.byteLength, 0);
  const files = input.files.map((f) => ({ name: `echo-${f.name}`, type: f.type || 'application/octet-stream', bytes: f.bytes }));
  return {
    files,
    sizes: { before, after: before },
    ...(mode === 'not-smaller' ? { notice: 'not-smaller' as const } : {}),
    ...(options.metrics ? { metrics: [{ label: 'Bytes', value: before }] } : {}),
  };
});
