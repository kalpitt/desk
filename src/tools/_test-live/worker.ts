import { ToolError } from '../../shell/errors.ts';
import { defineWorker } from '../../shell/worker-host.ts';

// Text starting with "hang" never finishes (like a runaway regex), "slow" takes 600 ms, "damaged" reports an error.
defineWorker(async (input, options) => {
  if (input.kind !== 'text') throw new ToolError('failed');
  const { text } = input;
  if (text.startsWith('hang')) {
    for (;;) {
      /* spin */
    }
  }
  if (text.startsWith('damaged')) throw new ToolError('damaged');
  if (text.startsWith('slow')) await new Promise((r) => setTimeout(r, 600));
  const out = options.mode === 'lower' ? text.toLowerCase() : text.toUpperCase();
  return { text: out, textName: 'changed.txt', metrics: [{ label: 'Characters', value: [...text].length }] };
});
