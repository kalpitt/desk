import { ToolError } from '../../shell/errors.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { compareTexts, sameText, type Unit } from './compare.ts';

defineWorker(async (input, options) => {
  if (input.kind !== 'text') throw new ToolError('failed');
  const second = String(options.second ?? '');
  const unit: Unit = options.unit === 'lines' || options.unit === 'characters' ? options.unit : 'words';
  const r = compareTexts(input.text, second, {
    unit,
    ignoreCase: options.ignoreCase === true,
    ignoreWhitespace: options.ignoreWhitespace === true,
  });
  const label = r.fellBackToLines || unit === 'lines' ? 'lines' : unit;
  const same = r.added === 0 && r.removed === 0;
  // Word by word leaves out changes to spaces and line breaks without being asked: do not call those texts the same.
  const spacing = same && label === 'words' && !sameText(input.text, second, options.ignoreCase === true);
  return {
    diff: { parts: r.parts, layout: options.layout === 'side-by-side' ? 'side-by-side' : 'inline' },
    metrics: [
      { label: `Removed ${label}`, value: r.removed },
      { label: `Added ${label}`, value: r.added },
    ],
    ...(same ? { notice: spacing ? ('only-spacing' as const) : ('identical' as const) } : {}),
  };
});
