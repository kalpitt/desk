import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'regex-tester',
  name: 'Regex tester',
  category: 'developer',
  stamp: 'MATCHED',
  title: 'Regex tester: test JavaScript regular expressions online | Desk',
  description:
    'Test a JavaScript regular expression against your text and see every match with its line, column and groups as you type. Flags i, m, s and u. A pattern that never ends is stopped. Free and private.',
  lead: 'See every match of a JavaScript regular expression, with groups, as you type.',
  action: 'Test',
  input: { kind: 'text', label: 'Text to search', maxChars: 1_000_000, live: true },
  options: [
    { type: 'text', id: 'pattern', label: 'Regular expression (without the slashes)', default: '', maxChars: 2_000 },
    { type: 'checkbox', id: 'ignoreCase', label: 'i (ignore case)', default: false },
    { type: 'checkbox', id: 'multiline', label: 'm (^ and $ match at every line)', default: false },
    { type: 'checkbox', id: 'dotAll', label: 's (. also matches line breaks)', default: false },
    { type: 'checkbox', id: 'unicode', label: 'u (Unicode mode)', default: true },
  ],
  timeoutMs: 2_000,
  howTo: [
    'Paste the text you want to search.',
    'Type the pattern without the slashes around it, and tick the flags you need. Matches appear under the box as you type.',
    'Each match shows its line and column and what each group in brackets caught. Copy the list or download it.',
  ],
  whatHappens: [
    'The pattern runs with your browser\'s own JavaScript engine, so a match here is a match in your JavaScript or TypeScript code. Other languages, such as Python or PHP, differ in some details.',
    'The tester lists every match, because the g flag is always on. Lines and columns count from 1, and an emoji or a Hindi letter counts as one column.',
    'Unicode mode is on to start with. It makes \\p{L} and other Unicode classes work and treats an emoji as one character.',
    'Some patterns, such as (a+)+$, can run for hours on some inputs. Each test runs in a separate worker that is shut down after 2 seconds. The tab never freezes. Only the first 1,000 matches are listed, with the full count shown.',
  ],
  privacyNote: 'The pattern and the text are tested by code running in this tab, on your device. Desk does not send or save either of them, so log lines and real data are safe to paste.',
  questions: [
    {
      q: 'Why does my pattern stop with a time limit message?',
      a: 'It backtracks too much: nested repeats like (a+)+ or (\\w+\\s?)* try a huge number of ways to match when the text almost matches. Rewrite it without a repeat inside a repeat.',
    },
    {
      q: 'Is the g flag supported?',
      a: 'It is always on, because the tester lists every match. In your own code, add g when you want every match, not only the first.',
    },
    {
      q: 'Does it support named groups and look-behind?',
      a: 'Yes. Named groups such as (?<year>\\d{4}) are listed by name, and look-behind such as (?<=₹)\\d+ works, as in every current browser.',
    },
  ],
  related: [],
};

export default tool;
