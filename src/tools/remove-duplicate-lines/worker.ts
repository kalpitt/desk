import { ToolError } from '../../shell/errors.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { dedupeLines } from './dedupe.ts';

defineWorker(async (input, options) => {
  if (input.kind !== 'text') throw new ToolError('failed');
  const r = dedupeLines(input.text, {
    caseSensitive: options.caseSensitive === true,
    ignoreEdgeSpaces: options.ignoreEdgeSpaces === true,
    removeEmpty: options.removeEmpty === true,
  });
  return {
    text: r.text,
    textName: 'unique-lines.txt',
    metrics: [
      { label: 'Lines removed', value: r.removed },
      { label: 'Lines kept', value: r.kept },
    ],
  };
});
