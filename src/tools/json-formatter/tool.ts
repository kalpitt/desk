import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'json-formatter',
  name: 'JSON formatter',
  category: 'developer',
  stamp: 'FORMATTED',
  title: 'JSON formatter and validator: format, minify, check | Desk',
  description:
    'Format, minify or validate JSON as you type. Shows the line and column of the first error. Big numbers and escapes are kept exactly. Free, and the JSON stays on your device.',
  lead: 'Format, minify and check JSON as you type, with the line and column of any error.',
  action: 'Format JSON',
  input: { kind: 'text', label: 'Your JSON', maxChars: 5_000_000, live: true },
  options: [
    {
      type: 'select',
      id: 'mode',
      label: 'Show',
      default: 'format',
      choices: [
        { value: 'format', label: 'Formatted, with indents' },
        { value: 'minify', label: 'Minified, on one line' },
        { value: 'tree', label: 'Tree outline' },
      ],
    },
    {
      type: 'select',
      id: 'indent',
      label: 'Indent with',
      default: '2',
      choices: [
        { value: '2', label: '2 spaces' },
        { value: '4', label: '4 spaces' },
        { value: 'tab', label: 'Tabs' },
      ],
      showIf: { option: 'mode', value: 'format' },
    },
  ],
  timeoutMs: 10_000,
  howTo: [
    'Paste JSON from an API response, a log or a config file.',
    'If it is valid, the formatted JSON appears under the box. If not, Desk shows the line and column of the first problem, marked with ^.',
    'Pick minified to put it on one line, or tree outline to see how it nests. Copy the result or download it.',
  ],
  whatHappens: [
    'Desk reads the JSON with its own strict reader that follows the JSON standard (RFC 8259). Trailing commas, comments, single quotes and NaN are errors, as they are in JSON.parse.',
    'Numbers and strings are copied exactly as written. 12345678901234567890 stays as it is instead of being rounded, and \\u00e9 stays as typed. Keys keep their order, duplicates included.',
    'The tree outline lists every key and array item with its value, and shows how many keys or items each object and array has.',
    'The reader does not use recursion, so deep nesting cannot crash it. Minified output works at any depth. Indented output and the tree stop at 1,000 levels, because the indents alone would fill gigabytes.',
  ],
  privacyNote: 'The JSON is read by code running in this tab, on your device. API responses with tokens or customer data are not sent or saved anywhere.',
  questions: [
    {
      q: 'Why is my JSON invalid when it works in JavaScript?',
      a: 'JavaScript objects allow things JSON does not: comments, trailing commas, single quotes and keys without quotes. Remove them, and the line and column shown tell you where to start.',
    },
    {
      q: 'Will formatting change my numbers?',
      a: 'No. Most online formatters run JSON.parse, which rounds numbers with more than 15 or so digits, such as long IDs. Desk copies every number as written.',
    },
    {
      q: 'How big a file can it handle?',
      a: 'Up to 5,000,000 characters of JSON, about 5 MB. Formatting that much takes about a second on a laptop.',
    },
  ],
  related: ['regex-tester'],
};

export default tool;
