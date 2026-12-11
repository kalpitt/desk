import { ToolError } from '../../shell/errors.ts';
import { locate } from '../../shell/locate.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { decodeUrl, encodeUrl } from './url.ts';

defineWorker(async (input, options) => {
  if (input.kind !== 'text') throw new ToolError('failed');
  if (options.mode === 'decode') {
    const r = decodeUrl(input.text, options.plus === true);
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
    return { text: r.text };
  }
  const scope = options.scope === 'full' ? 'full' : 'component';
  return { text: encodeUrl(input.text, scope, options.plus === true) };
});
