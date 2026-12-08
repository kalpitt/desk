import { ToolError } from '../../shell/errors.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { CASES, convertCase, type CaseName } from './convert.ts';

defineWorker(async (input, options) => {
  if (input.kind !== 'text') throw new ToolError('failed');
  const to = CASES.includes(options.to as CaseName) ? (options.to as CaseName) : 'upper';
  return { text: convertCase(input.text, to), textName: `${to}-case.txt` };
});
