import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'jwt-decoder',
  name: 'JWT decoder',
  category: 'developer',
  stamp: 'DECODED',
  title: 'JWT decoder: read a JSON Web Token\'s header, payload and expiry | Desk',
  description:
    'Paste a JSON Web Token to see its header and payload as formatted JSON, and when it was issued and when it expires, in UTC and IST. Does not check the signature. The token stays on your device.',
  lead: 'See the header, payload and expiry of a JSON Web Token. The signature is not checked.',
  action: 'Decode',
  input: { kind: 'text', label: 'Your token (JWT)', maxChars: 100_000, live: true },
  options: [],
  timeoutMs: 5_000,
  howTo: [
    'Paste the token, with or without "Bearer " in front, as copied from a request header or a cookie.',
    'The header and payload appear under the box as formatted JSON, with the issue and expiry times in plain words.',
    'Copy the result, or download it as a .txt file.',
  ],
  whatHappens: [
    'A JWT is three parts joined by dots: header, payload and signature. The first two are only URL-safe Base64 of JSON, so anyone can read them. Desk decodes them and formats the JSON.',
    'The expiry, issue and not-before times are shown in UTC and in Indian time, with how long ago or how far ahead they are, and whether the token has expired.',
    'The signature is not checked, because that needs the secret or public key of whoever made the token. A token that decodes here can still be fake, so never trust its contents without checking the signature in your own code.',
    'Encrypted tokens (JWE, five parts) cannot be read without the key, so Desk points at the problem instead.',
  ],
  privacyNote: 'The token is decoded by code running in this tab, on your device. It is not sent anywhere, which matters because a live token works like a password until it expires.',
  questions: [
    {
      q: 'Is it safe to paste a real token here?',
      a: 'Desk never sends it anywhere, but treat a live token like a password anyway: a token that has not expired lets anyone who has it act as you. Prefer an expired token for debugging.',
    },
    {
      q: 'Why does it say the signature is not checked?',
      a: 'Checking needs the key that signed the token, which you should not paste into any website. Check signatures in your own server code with a JWT library.',
    },
  ],
  related: ['base64', 'json-formatter'],
};

export default tool;
