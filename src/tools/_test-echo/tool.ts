// Test-only tool. Built only with DESK_TEST_TOOLS=1 and never shipped.
// It exercises every ToolShell path (success, errors, cancel, time limit, crash) without a real library.
import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'test-echo',
  name: 'Test echo',
  category: 'converters',
  stamp: 'ECHOED',
  title: 'Test echo: ToolShell test page | Desk',
  description: 'Test page for ToolShell. Not part of the site.',
  lead: 'Gives your file back unchanged.',
  action: 'Echo files',
  input: { kind: 'files', accepts: ['pdf', 'png', 'text'], multiple: true, maxFiles: 3, maxFileBytes: 1_000_000, maxTotalBytes: 2_000_000, reorder: true },
  options: [
    {
      type: 'select',
      id: 'mode',
      label: 'Behaviour',
      default: 'echo',
      choices: [
        { value: 'echo', label: 'Echo' },
        { value: 'slow', label: 'Echo slowly with progress' },
        { value: 'hang', label: 'Never finish' },
        { value: 'damaged', label: 'Report damaged file' },
        { value: 'locked', label: 'Report locked file' },
        { value: 'crash', label: 'Throw an unexpected error' },
        { value: 'oom', label: 'Run out of memory' },
        { value: 'not-smaller', label: 'Report not smaller' },
        { value: 'wasm', label: 'Run a WebAssembly function' },
        { value: 'shrink', label: 'Give back the first half of each file' },
      ],
    },
    { type: 'checkbox', id: 'metrics', label: 'Also count bytes', default: false },
    { type: 'number', id: 'level', label: 'Level', min: 1, max: 100, step: 1, default: 40, unit: '%', slider: true },
    { type: 'number', id: 'keep', label: 'Bytes to keep', min: 1, max: 1000, step: 1, default: 10, showIf: { option: 'mode', value: 'shrink' } },
  ],
  timeoutMs: 3_000,
  howTo: ['Choose a file.', 'Pick a behaviour.', 'Press Echo files.'],
  whatHappens: ['The file comes back unchanged.'],
  privacyNote: 'This page exists only for automated tests.',
  questions: [{ q: 'Is this a real tool?', a: 'No. It only exists in test builds.' }],
  related: [],
  preview: true,
  testOnly: true,
};

export default tool;
