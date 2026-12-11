import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'hash-generator',
  name: 'Hash generator',
  category: 'developer',
  stamp: 'HASHED',
  title: 'Hash generator: MD5, SHA-1, SHA-256, SHA-512 for text or files | Desk',
  description:
    'Get the MD5, SHA-1, SHA-256 and SHA-512 hash of text or a file, and check a download against the hash its website gives. Files up to 500 MB. Free, and the file stays on your device.',
  lead: 'Get the MD5, SHA-1, SHA-256 and SHA-512 of text or a file, and check it against an expected hash.',
  action: 'Hash',
  input: { kind: 'text', label: 'Text to hash', maxChars: 10_000_000, live: true, file: { maxFileBytes: 500_000_000, lazy: true } },
  options: [{ type: 'text', id: 'expected', label: 'Expected hash, to check (optional)', default: '', maxChars: 200 }],
  timeoutMs: 120_000,
  howTo: [
    'Type or paste text, or choose a file, such as an installer you downloaded.',
    'MD5, SHA-1, SHA-256 and SHA-512 appear under the box. A file takes a few seconds for every few hundred MB.',
    'To check a download, paste the hash from its website into "Expected hash". Desk says which hash it matches, if any.',
  ],
  whatHappens: [
    'Text is hashed as UTF-8 bytes, the way command-line tools and most programming languages hash it. Hindi and ₹ give the same hash here as in sha256sum.',
    'A file is hashed byte for byte, exactly as it is on your disk. Its name and date do not count.',
    'MD5 and SHA-1 are broken for security: people can make two different files with the same hash. They are still fine for spotting a damaged download. Use SHA-256 for anything that matters.',
    'The expected hash may be in capitals or small letters, with spaces or colons between the pairs of digits.',
  ],
  privacyNote: 'Text and files are hashed by code running in this tab, on your device. A 500 MB file is read from your disk into this tab, never uploaded.',
  questions: [
    {
      q: 'How do I check that a download is not damaged or changed?',
      a: 'Find the SHA-256 on the website you downloaded from, paste it into "Expected hash" and choose the file. If Desk says it matches SHA-256, the file is exactly the one the website published.',
    },
    {
      q: 'Can a hash be turned back into the text?',
      a: 'No. A hash is a one-way fingerprint. Short, common text can still be guessed by trying many inputs. For that reason passwords need special slow hashes instead of these.',
    },
    {
      q: 'Why is my hash different from another website\'s?',
      a: 'Usually a line break at the end, or a space. Desk hashes exactly what is in the box. Another site may add or remove a final line break.',
    },
  ],
  related: ['base64'],
};

export default tool;
