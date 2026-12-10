import { ToolError } from '../../shell/errors.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { makeUuids } from './uuid.ts';

defineWorker(async (input, options) => {
  if (input.kind !== 'none') throw new ToolError('no-input');
  const lines = makeUuids(Number(options.count), options.version === 'v7' ? 7 : 4, { hyphens: options.hyphens !== false, upper: options.upper === true });
  return { text: lines.join('\n') + '\n' };
});
