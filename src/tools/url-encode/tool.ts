import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'url-encode',
  name: 'URL encode and decode',
  category: 'developer',
  stamp: 'ENCODED',
  title: 'URL encode and decode online, UTF-8 safe | Desk',
  description:
    'Percent-encode text for a web address, or decode %20-style text back. Encode one value or a whole URL. UTF-8 safe, so Hindi and ₹ work. Free, and the text stays on your device.',
  lead: 'Percent-encode text for a web address, or decode it back.',
  action: 'Convert',
  input: { kind: 'text', label: 'Text or encoded URL', maxChars: 2_000_000, live: true },
  options: [
    {
      type: 'select',
      id: 'mode',
      label: 'Do',
      default: 'encode',
      choices: [
        { value: 'encode', label: 'Encode' },
        { value: 'decode', label: 'Decode' },
      ],
    },
    {
      type: 'select',
      id: 'scope',
      label: 'Encode as',
      default: 'component',
      choices: [
        { value: 'component', label: 'One value (also encodes / ? & = #)' },
        { value: 'full', label: 'A whole URL (keeps / ? & = #)' },
      ],
      showIf: { option: 'mode', value: 'encode' },
    },
    { type: 'checkbox', id: 'plus', label: 'Spaces as + (form data)', default: false },
  ],
  timeoutMs: 10_000,
  howTo: [
    'Paste the text or the web address.',
    'Pick Encode or Decode. For a search term or one value in a link, encode it as one value. For a full link with spaces or Hindi in it, encode it as a whole URL.',
    'Copy the result. It changes as you type.',
  ],
  whatHappens: [
    'Each character that is not allowed in a web address is turned into UTF-8 bytes, written as % and two hex digits. "₹" becomes %E2%82%B9, and a space becomes %20.',
    'As one value, the characters / ? & = # and : are encoded too, so the value cannot break the link around it. As a whole URL, they are kept and the link keeps working.',
    'Decoding turns every %XX back into its character. If a % is not followed by two hex digits, or the bytes are not valid UTF-8, Desk shows the line and column instead of guessing.',
    'Forms send spaces as +. Tick "Spaces as +" to write or read them that way.',
  ],
  privacyNote: 'The text is converted by code running in this tab, on your device. Links with tokens or personal details in them are not sent or saved anywhere.',
  questions: [
    {
      q: 'What is the difference between encoding one value and a whole URL?',
      a: 'They match the two encoding functions built into JavaScript. Use one value for a search term like "a&b" going after ?q=. Use a whole URL when the link itself has spaces or Hindi in it.',
    },
    {
      q: 'Why does my link look different after decoding?',
      a: 'Decoding shows the characters the % codes stand for, which is how a browser\'s address bar shows them. The link points to the same page.',
    },
  ],
  related: ['base64'],
};

export default tool;
