import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'unix-timestamp',
  name: 'Unix timestamp converter',
  category: 'developer',
  stamp: 'CONVERTED',
  title: 'Unix timestamp converter: epoch to date, IST and UTC | Desk',
  description:
    'Turn a Unix timestamp into a date in UTC, IST and your time zone, or a date into a timestamp. Seconds and milliseconds are detected for you. Free, works offline, nothing is sent anywhere.',
  lead: 'Turn a Unix timestamp into a date in IST and UTC, or a date into a timestamp.',
  action: 'Convert',
  input: { kind: 'text', label: 'Timestamp or date, such as 1800000000 or 2027-01-15 13:30', maxChars: 100, live: true },
  options: [
    {
      type: 'select',
      id: 'unit',
      label: 'Numbers are in',
      default: 'auto',
      choices: [
        { value: 'auto', label: 'Detect from the size' },
        { value: 'seconds', label: 'Seconds' },
        { value: 'milliseconds', label: 'Milliseconds' },
      ],
    },
    {
      type: 'select',
      id: 'zone',
      label: 'A date without a time zone is in',
      default: 'local',
      choices: [
        { value: 'local', label: 'My time zone' },
        { value: 'ist', label: 'India (IST)' },
        { value: 'utc', label: 'UTC' },
      ],
    },
  ],
  timeoutMs: 5_000,
  howTo: [
    'Type or paste a timestamp such as 1800000000, or a date such as 2027-01-15 13:30. Type now for the current time.',
    'The date in UTC, India time and your own time zone appears under the box, with the timestamp in seconds and milliseconds.',
    'Copy whichever line you need.',
  ],
  whatHappens: [
    'A Unix timestamp counts seconds since 1 January 1970, 00:00 UTC. Desk detects the unit from the size: 10 digits are seconds, 13 are milliseconds (JavaScript, Java), and 16 or 19 are microseconds or nanoseconds.',
    'Dates are read in the ISO 8601 style: year-month-day, then an optional time and time zone, such as 2027-01-15T08:00:00Z or 2027-01-15 13:30+05:30. A date without a zone uses the zone you pick.',
    'Impossible dates such as 30 February are refused instead of being moved to March.',
    'Commas between digits are ignored, so 1,80,00,00,000 works.',
  ],
  privacyNote: 'The conversion runs in this tab, on your device, with your browser\'s own time zone data.',
  questions: [
    {
      q: 'Is my timestamp in seconds or milliseconds?',
      a: 'Count the digits. Timestamps from now until the year 2286 have 10 digits in seconds and 13 in milliseconds. Desk detects this for you.',
    },
    {
      q: 'What is IST in UTC?',
      a: 'India Standard Time is UTC plus 5 hours 30 minutes all year, with no daylight saving. 08:00 UTC is 13:30 IST.',
    },
    {
      q: 'What happens in 2038?',
      a: 'Systems that store seconds in a signed 32-bit number overflow on 19 January 2038 at 03:14:07 UTC. Timestamps here have no such limit.',
    },
  ],
  related: ['json-formatter'],
};

export default tool;
