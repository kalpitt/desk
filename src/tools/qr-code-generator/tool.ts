import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'qr-code-generator',
  name: 'QR code generator',
  category: 'converters',
  stamp: 'CREATED',
  title: 'QR code generator: links, text, Wi-Fi and contact cards, PNG and SVG | Desk',
  description:
    'Make a QR code for a link, text, Wi-Fi network or contact card, and download it as PNG or SVG. The code never expires and has no tracking link in it. Free, and the text stays on your device.',
  lead: 'Make a QR code for a link, text, Wi-Fi network or contact card. It never expires.',
  action: 'Create',
  input: { kind: 'text', label: 'Link or text (for Wi-Fi: the network name; for a contact: the name)', maxChars: 4_000, live: true },
  options: [
    {
      type: 'select',
      id: 'kind',
      label: 'Code for',
      default: 'text',
      choices: [
        { value: 'text', label: 'A link or text' },
        { value: 'wifi', label: 'A Wi-Fi network' },
        { value: 'contact', label: 'A contact card' },
      ],
    },
    { type: 'text', id: 'wifiPassword', label: 'Wi-Fi password', default: '', maxChars: 63, showIf: { option: 'kind', value: 'wifi' } },
    {
      type: 'select',
      id: 'wifiSecurity',
      label: 'Wi-Fi security',
      default: 'WPA',
      choices: [
        { value: 'WPA', label: 'WPA, WPA2 or WPA3' },
        { value: 'WEP', label: 'WEP (old)' },
        { value: 'nopass', label: 'No password' },
      ],
      showIf: { option: 'kind', value: 'wifi' },
    },
    { type: 'checkbox', id: 'wifiHidden', label: 'Hidden network', default: false, showIf: { option: 'kind', value: 'wifi' } },
    { type: 'text', id: 'phone', label: 'Phone', default: '', maxChars: 40, showIf: { option: 'kind', value: 'contact' } },
    { type: 'text', id: 'email', label: 'Email', default: '', maxChars: 200, showIf: { option: 'kind', value: 'contact' } },
    {
      type: 'select',
      id: 'size',
      label: 'PNG size',
      default: 'medium',
      choices: [
        { value: 'small', label: 'Small (6 pixels a square)' },
        { value: 'medium', label: 'Medium (10 pixels a square)' },
        { value: 'large', label: 'Large, for print (20 pixels a square)' },
      ],
    },
    {
      type: 'select',
      id: 'level',
      label: 'Error correction',
      default: 'M',
      choices: [
        { value: 'L', label: 'Low (holds the most)' },
        { value: 'M', label: 'Medium' },
        { value: 'Q', label: 'High' },
        { value: 'H', label: 'Highest (still scans when partly covered)' },
      ],
    },
  ],
  timeoutMs: 10_000,
  howTo: [
    'Pick what the code is for. It starts on a link or text. Wi-Fi and contact cards are in the same list.',
    'Type the link or text. For Wi-Fi, type the network name and its password. For a contact, type the name, then the phone and email.',
    'The code appears as you type. Download it as PNG for screens and documents, or SVG for print at any size.',
  ],
  whatHappens: [
    'The text is turned into UTF-8 bytes and stored in the smallest QR code that fits, with the error correction you pick. Hindi and ₹ work, though they take more room than English letters.',
    'A Wi-Fi code uses the format phone cameras read to join a network: WIFI:T:WPA;S:name;P:password;;. A contact card uses the standard contact format that phones offer to save.',
    'The code holds your text itself, not a link to a website. So it never expires and nobody can count or redirect the scans.',
    'Both pictures are black on white with the light border scanners need. SVG keeps sharp edges at any size.',
  ],
  privacyNote: 'The code is made by code running in this tab, on your device. Your Wi-Fi password and contact details are not sent or saved anywhere.',
  questions: [
    {
      q: 'Will this QR code stop working?',
      a: 'No. Many QR sites put their own short link in the code and switch it off later. This code holds your text or link directly, so it works as long as the link itself works.',
    },
    {
      q: 'Which error correction should I pick?',
      a: 'Medium suits most uses. Pick Highest for print that may get scratched or if you put a small logo over the middle. Pick Low to fit long text.',
    },
  ],
  related: ['url-encode'],
};

export default tool;
