import { ToolError } from '../../shell/errors.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { findAndReplace } from './replace.ts';

defineWorker(async (input, options) => {
  if (input.kind !== 'text') throw new ToolError('failed');
  const r = findAndReplace(input.text, {
    find: String(options.find ?? ''),
    replace: String(options.replace ?? ''),
    regex: options.regex === true,
    caseSensitive: options.caseSensitive === true,
    wholeWords: options.wholeWords === true,
  });
  return { text: r.text, textName: 'replaced.txt', metrics: [{ label: 'Replacements', value: r.count }] };
});
