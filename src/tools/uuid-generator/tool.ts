import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'uuid-generator',
  name: 'UUID generator',
  category: 'developer',
  stamp: 'GENERATED',
  title: 'UUID generator: version 4 and version 7, one or a thousand | Desk',
  description:
    'Make random version 4 UUIDs or time-ordered version 7 UUIDs, up to 1,000 at once, with or without hyphens. Made with your browser\'s secure random numbers. Free, and nothing leaves your device.',
  lead: 'Make random or time-ordered UUIDs, one or up to a thousand at once.',
  action: 'Make new UUIDs',
  input: { kind: 'none' },
  options: [
    {
      type: 'select',
      id: 'version',
      label: 'Version',
      default: 'v4',
      choices: [
        { value: 'v4', label: 'Version 4, random' },
        { value: 'v7', label: 'Version 7, ordered by time' },
      ],
    },
    { type: 'number', id: 'count', label: 'How many', min: 1, max: 1000, step: 1, default: 1 },
    { type: 'checkbox', id: 'hyphens', label: 'With hyphens', default: true },
    { type: 'checkbox', id: 'upper', label: 'Capital letters', default: false },
  ],
  timeoutMs: 10_000,
  howTo: [
    'A UUID is ready as soon as the page opens. Press Copy text to use it.',
    'Pick version 7 for database keys that should sort by when they were made. Set How many for a list, one per line.',
    'Press Make new UUIDs for a fresh set.',
  ],
  whatHappens: [
    'Every random bit comes from crypto.getRandomValues, the secure random number source built into your browser.',
    'Version 4 UUIDs have 122 random bits. Making a billion every second, it would take about 86 years to reach an even chance of any two matching.',
    'Version 7 UUIDs start with the current time in milliseconds, then 74 random bits. Ones made in the same millisecond still sort in the order they were made.',
    'Desk does not send or store the UUIDs. Each set exists only in this tab until you copy it.',
  ],
  privacyNote: 'The UUIDs are made by code running in this tab, on your device. Desk never sees them.',
  questions: [
    {
      q: 'Version 4 or version 7?',
      a: 'Version 4 for IDs that should not give away anything. Version 7 for database keys. Each new key goes at the end of the index, so databases insert them faster. But anyone can read roughly when each was made.',
    },
    {
      q: 'Is a UUID the same as a GUID?',
      a: 'Yes. Microsoft calls them GUIDs, often written in capital letters. Tick Capital letters for that style.',
    },
    {
      q: 'Can I use a UUID as a password or secret token?',
      a: 'Use the Password generator for secrets. A version 4 UUID is random, but version 7 gives away the time it was made.',
    },
  ],
  related: ['password-generator', 'hash-generator'],
};

export default tool;
