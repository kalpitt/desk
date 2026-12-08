// Test-only tool. Built only with DESK_TEST_TOOLS=1 and never shipped.
// It exercises ToolShell's live text mode: results as you type, Copy, Download, errors and the time limit.
import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'test-live',
  name: 'Test live',
  category: 'text',
  stamp: 'LIVE',
  title: 'Test live: ToolShell live text test page | Desk',
  description: 'Test page for ToolShell live text tools. Not part of the site.',
  lead: 'Changes your text as you type.',
  action: 'Not shown',
  input: { kind: 'text', label: 'Your text', maxChars: 50, live: true, file: { maxFileBytes: 100 } },
  options: [
    {
      type: 'select',
      id: 'mode',
      label: 'Change to',
      default: 'upper',
      choices: [
        { value: 'upper', label: 'Upper case' },
        { value: 'lower', label: 'Lower case' },
      ],
    },
    { type: 'text', id: 'suffix', label: 'Add at the end', default: '', maxChars: 10 },
    { type: 'text', id: 'second', label: 'Second text', default: '', maxChars: 20, multiline: true },
  ],
  timeoutMs: 2_000,
  howTo: ['Type some text.', 'Read the result under it.'],
  whatHappens: ['The text is changed to upper or lower case.'],
  privacyNote: 'This page exists only for automated tests.',
  questions: [{ q: 'Is this a real tool?', a: 'No. It only exists in test builds.' }],
  related: [],
  testOnly: true,
};

export default tool;
