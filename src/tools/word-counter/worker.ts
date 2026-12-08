import { ToolError } from '../../shell/errors.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { countAll } from './count.ts';

defineWorker(async (input) => {
  if (input.kind !== 'text') throw new ToolError('failed');
  const c = countAll(input.text);
  return {
    metrics: [
      { label: 'Words', value: c.words },
      { label: 'Characters', value: c.characters },
      { label: 'Characters without spaces', value: c.charactersNoSpaces },
      { label: 'Sentences', value: c.sentences },
      { label: 'Paragraphs', value: c.paragraphs },
      { label: 'Reading time (minutes)', value: c.readingMinutes },
    ],
  };
});
