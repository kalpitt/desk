import { ToolError } from '../../shell/errors.ts';
import { locate } from '../../shell/locate.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { decodeJwt } from './jwt.ts';

defineWorker(async (input) => {
  if (input.kind !== 'text') throw new ToolError('failed');
  const r = decodeJwt(input.text);
  if (!r.ok) {
    const p = locate(input.text, r.at);
    return {
      notice: 'invalid-input',
      text: p.excerpt,
      metrics: [
        { label: 'Line', value: p.line },
        { label: 'Column', value: p.column },
      ],
    };
  }
  return { text: r.report };
});
