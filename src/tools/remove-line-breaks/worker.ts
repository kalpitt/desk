import { ToolError } from '../../shell/errors.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { cleanText } from './clean.ts';

defineWorker(async (input, options) => {
  if (input.kind !== 'text') throw new ToolError('failed');
  const r = cleanText(input.text, {
    keepParagraphs: options.keepParagraphs === true,
    collapseSpaces: options.collapseSpaces === true,
    joinWith: options.joinWith === 'nothing' ? 'nothing' : 'space',
    joinHyphens: options.joinHyphens === true,
  });
  return { text: r.text, textName: 'text-without-line-breaks.txt', metrics: [{ label: 'Line breaks removed', value: r.breaksRemoved }] };
});
