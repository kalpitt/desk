import { ToolError } from '../../shell/errors.ts';
import { defineWorker } from '../../shell/worker-host.ts';

// Text starting with "hang" never finishes (like a runaway regex), "slow" takes 600 ms, "damaged" reports an error.
defineWorker(async (input, options) => {
  if (input.kind === 'files') {
    const f = input.files[0];
    if (!f || input.files.length !== 1) throw new ToolError('failed');
    if (f.name.startsWith('damaged')) throw new ToolError('damaged', 0);
    return { text: `file ${f.name}, ${f.bytes.byteLength} bytes, ${String(options.mode)}` };
  }
  if (input.kind !== 'text') throw new ToolError('failed');
  const { text } = input;
  if (text.startsWith('hang')) {
    for (;;) {
      /* spin */
    }
  }
  if (text.startsWith('damaged')) throw new ToolError('damaged');
  if (text.startsWith('pattern')) throw new ToolError('bad-pattern');
  if (text.startsWith('diff')) {
    // A comparison with markup-looking text, which must show as text and never as HTML.
    if (text === 'diff same') return { notice: 'identical', diff: { parts: [{ kind: 'same', text }], layout: 'inline' } };
    return {
      diff: {
        parts: [
          { kind: 'same', text: 'कि ' },
          { kind: 'removed', text: '<b>old</b>' },
          { kind: 'added', text: '<img src=x>new ₹' },
        ],
        layout: options.second === 'side' ? 'side-by-side' : 'inline',
      },
    };
  }
  if (text.startsWith('invalid')) return { notice: 'invalid-input', metrics: [{ label: 'Line', value: 1 }], text: `${text}\n^` };
  if (text.startsWith('slow')) await new Promise((r) => setTimeout(r, 600));
  const out = (options.mode === 'lower' ? text.toLowerCase() : text.toUpperCase()) + String(options.suffix ?? '');
  return {
    text: out,
    metrics: [
      { label: 'Characters', value: [...text].length },
      { label: 'Second text characters', value: [...String(options.second ?? '')].length },
    ],
  };
});
