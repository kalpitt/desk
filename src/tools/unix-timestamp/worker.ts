import { ToolError } from '../../shell/errors.ts';
import { locate } from '../../shell/locate.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { parseInput, report, type Unit, type Zone } from './time.ts';

defineWorker(async (input, options) => {
  if (input.kind !== 'text') throw new ToolError('failed');
  const unit: Unit = options.unit === 'seconds' || options.unit === 'milliseconds' ? options.unit : 'auto';
  const zone: Zone = options.zone === 'ist' || options.zone === 'utc' ? options.zone : 'local';
  const now = Date.now();
  const p = parseInput(input.text, unit, zone, now);
  const text = p.ok ? report(p, now, Intl.DateTimeFormat().resolvedOptions().timeZone) : null;
  if (!p.ok || text === null) {
    const where = locate(input.text, input.text.length - input.text.trimStart().length);
    return { notice: 'invalid-input', text: where.excerpt };
  }
  return { text };
});
