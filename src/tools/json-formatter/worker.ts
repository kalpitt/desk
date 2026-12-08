import { ToolError } from '../../shell/errors.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { processJson, type Mode } from './json.ts';

const EXT: Record<Mode, string> = { format: 'json', minify: 'json', tree: 'txt' };

defineWorker(async (input, options) => {
  if (input.kind !== 'text') throw new ToolError('failed');
  const mode: Mode = options.mode === 'minify' || options.mode === 'tree' ? options.mode : 'format';
  const indent = options.indent === 'tab' ? '\t' : options.indent === '4' ? '    ' : '  ';
  const r = processJson(input.text, mode, indent);
  if (!r.ok) {
    return {
      notice: 'invalid-input',
      metrics: [
        { label: 'Line', value: r.line },
        { label: 'Column', value: r.column },
      ],
      text: r.excerpt,
    };
  }
  return {
    text: r.text,
    textExt: EXT[mode],
    metrics: [
      { label: 'Values', value: r.values },
      { label: 'Deepest nesting', value: r.depth },
    ],
  };
});
