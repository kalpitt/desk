import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'csv-json',
  name: 'CSV and JSON converter',
  category: 'developer',
  stamp: 'CONVERTED',
  title: 'CSV to JSON and JSON to CSV converter, free | Desk',
  description:
    'Convert CSV to JSON or JSON to CSV as you type. Detects comma, semicolon, tab or pipe, handles quoted fields and line breaks inside cells. Free, and the data stays on your device.',
  lead: 'Convert CSV to JSON or JSON to CSV, with quoted fields handled properly.',
  action: 'Convert',
  input: { kind: 'text', label: 'CSV or JSON', maxChars: 20_000_000, live: true, file: { maxFileBytes: 20_000_000 } },
  options: [
    {
      type: 'select',
      id: 'direction',
      label: 'Convert',
      default: 'csv-to-json',
      choices: [
        { value: 'csv-to-json', label: 'CSV to JSON' },
        { value: 'json-to-csv', label: 'JSON to CSV' },
      ],
    },
    {
      type: 'select',
      id: 'delimiter',
      label: 'Separator',
      default: 'auto',
      choices: [
        { value: 'auto', label: 'Detect (comma for JSON to CSV)' },
        { value: 'comma', label: 'Comma ,' },
        { value: 'semicolon', label: 'Semicolon ;' },
        { value: 'tab', label: 'Tab' },
        { value: 'pipe', label: 'Pipe |' },
      ],
    },
    { type: 'checkbox', id: 'header', label: 'First row is column names', default: true, showIf: { option: 'direction', value: 'csv-to-json' } },
    { type: 'checkbox', id: 'types', label: 'Turn numbers, true and false into JSON values', default: false, showIf: { option: 'direction', value: 'csv-to-json' } },
  ],
  timeoutMs: 15_000,
  howTo: [
    'Paste CSV copied from a spreadsheet, or choose a .csv file. Or paste JSON to go the other way.',
    'Pick the direction. The result appears under the box as you type.',
    'Copy it, or download it as data.json or data.csv.',
  ],
  whatHappens: [
    'CSV is read by RFC 4180, the rules most spreadsheets use. A cell in double quotes may hold the separator, line breaks and "" for a quote mark. Desk shows the line and column of any quote left open.',
    'With column names, each row becomes an object. Empty or repeated names get a number, so no value is lost. Without them, each row becomes a list.',
    'Values stay as text unless you ask for JSON values, so 007 and +91 keep their leading characters. With JSON values on, only text that JSON would write back exactly becomes a number.',
    'JSON to CSV takes a list of objects. Every key becomes a column, in the order it first appears, and nested objects are written into one cell as JSON.',
  ],
  privacyNote: 'The data is converted by code running in this tab, on your device. Customer lists and exports are not uploaded anywhere.',
  questions: [
    {
      q: 'My CSV from Excel uses semicolons. Will it work?',
      a: 'Yes. Excel uses semicolons in countries where the comma is the decimal mark. Desk detects the separator from the first lines, or you can pick it.',
    },
    {
      q: 'Why are my numbers in quotes in the JSON?',
      a: 'CSV has no types, so Desk keeps every value as text to avoid changing IDs and phone numbers. Tick "Turn numbers, true and false into JSON values" to get numbers.',
    },
    {
      q: 'How big a file can it convert?',
      a: 'Up to 20 MB. Larger exports are better split into parts first.',
    },
  ],
  related: ['json-formatter'],
};

export default tool;
