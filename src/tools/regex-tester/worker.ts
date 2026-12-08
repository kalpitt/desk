import { ToolError } from '../../shell/errors.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { testRegex } from './test-regex.ts';

defineWorker(async (input, options) => {
  if (input.kind !== 'text') throw new ToolError('failed');
  const r = testRegex(input.text, {
    pattern: String(options.pattern ?? ''),
    ignoreCase: options.ignoreCase === true,
    multiline: options.multiline === true,
    dotAll: options.dotAll === true,
    unicode: options.unicode === true,
  });
  return { text: r.report, textName: 'regex-matches.txt', metrics: [{ label: 'Matches', value: r.count }] };
});
