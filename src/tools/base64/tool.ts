import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'base64',
  name: 'Base64 encode and decode',
  category: 'developer',
  stamp: 'CONVERTED',
  title: 'Base64 encode and decode text or files, UTF-8 safe | Desk',
  description:
    'Encode text or a file to Base64, or decode Base64 back to text or a file. UTF-8 safe, so Hindi and ₹ survive. Standard or URL-safe. Free, and nothing leaves your device.',
  lead: 'Encode text or a file to Base64, or decode it back, with Hindi and ₹ intact.',
  action: 'Convert',
  input: { kind: 'text', label: 'Text or Base64', maxChars: 15_000_000, live: true, file: { maxFileBytes: 10_000_000 } },
  options: [
    {
      type: 'select',
      id: 'mode',
      label: 'Do',
      default: 'encode',
      choices: [
        { value: 'encode', label: 'Encode to Base64' },
        { value: 'decode', label: 'Decode from Base64' },
      ],
    },
    {
      type: 'select',
      id: 'variant',
      label: 'Alphabet',
      default: 'standard',
      choices: [
        { value: 'standard', label: 'Standard (+ and /, with = padding)' },
        { value: 'url', label: 'URL-safe (- and _, no padding)' },
      ],
      showIf: { option: 'mode', value: 'encode' },
    },
  ],
  timeoutMs: 15_000,
  howTo: [
    'Type or paste text, or choose a file such as an image or a PDF.',
    'Pick Encode or Decode. The result appears under the box straight away.',
    'Copy the Base64 text, or download the decoded file.',
  ],
  whatHappens: [
    'Text is turned into UTF-8 bytes before encoding, so Hindi, ₹ and emoji decode back exactly, in any language and on any system.',
    'Decoding accepts both alphabets, with or without = padding, and skips spaces and line breaks. If something else is in the way, Desk shows its line and column.',
    'When the decoded bytes are text, you see the text. Any other bytes, such as an image or a PDF, come back as a download, named by what they really are.',
    'URL-safe Base64 uses - and _ instead of + and / and drops the padding, so it can go in a web address or a file name. JSON Web Tokens use it.',
  ],
  privacyNote: "Text and files are encoded and decoded by code running in this tab, on your device. Desk doesn't upload them, so keys and private files are safe to convert.",
  questions: [
    {
      q: 'Is Base64 a kind of encryption?',
      a: 'No. Anyone can decode Base64, with this page or any other. It only turns bytes into letters so they can travel in e-mail, JSON or a web address. Never use it to hide a password.',
    },
    {
      q: 'Why is the Base64 longer than my text?',
      a: 'Base64 uses 4 characters for every 3 bytes, so it is about a third longer. Hindi letters take 3 bytes each in UTF-8, so Hindi text grows more.',
    },
    {
      q: 'How do I turn a Base64 string back into an image?',
      a: 'Pick Decode and paste the string. If it starts with data:image and ;base64, remove everything up to and including the comma first. Desk then offers the image as a download.',
    },
  ],
  related: ['json-formatter'],
};

export default tool;
