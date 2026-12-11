import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'password-generator',
  name: 'Password generator',
  category: 'security',
  stamp: 'GENERATED',
  title: 'Password generator with honest strength, made on your device | Desk',
  description:
    'Make strong random passwords from your browser\'s secure random numbers. Pick the length and the kinds of characters, and see the strength as real bits of randomness. Free, and the passwords are made on your device, not on a server.',
  lead: 'Make strong random passwords, and see how strong they really are.',
  action: 'Make new passwords',
  input: { kind: 'none' },
  options: [
    { type: 'number', id: 'length', label: 'Length', min: 8, max: 128, step: 1, default: 20, slider: true },
    { type: 'checkbox', id: 'upper', label: 'Capital letters (A to Z)', default: true },
    { type: 'checkbox', id: 'lower', label: 'Small letters (a to z)', default: true },
    { type: 'checkbox', id: 'digits', label: 'Digits (0 to 9)', default: true },
    { type: 'checkbox', id: 'symbols', label: 'Symbols, such as # % @', default: true },
    { type: 'checkbox', id: 'avoidLookAlikes', label: 'Leave out look-alikes (0, O, o, 1, l, I, |)', default: false },
    { type: 'number', id: 'count', label: 'How many', min: 1, max: 50, step: 1, default: 1 },
  ],
  timeoutMs: 10_000,
  howTo: [
    'A password is ready as soon as the page opens. Press Copy text, then paste it into the sign-up form or your password manager.',
    'Change the length or the kinds of characters to fit the rules of the sign-up form. A new password appears at once.',
    'Press Make new passwords for a fresh one.',
  ],
  whatHappens: [
    'Every character comes from crypto.getRandomValues, the secure random number source built into your browser. Each allowed character is equally likely.',
    'Each password has at least one character of every kind you ticked.',
    'The strength is the exact count of passwords these settings can make, written as bits: each extra bit doubles the guesses needed. Desk says so when it is under 80 bits.',
    'Desk does not send or store the passwords. They exist only in this tab until you copy them.',
  ],
  privacyNote: 'The passwords are made by code running in this tab, on your device. Desk never sees them, and they are gone when you close the tab.',
  questions: [
    {
      q: 'How strong is strong enough?',
      a: 'For an account that matters, aim for 80 bits or more: 14 characters with all four kinds of character gets there. A password manager can remember it for you.',
    },
    {
      q: 'Why does the strength not change when I press the button again?',
      a: 'Strength depends on the length and the characters allowed, not on which password came out. Every password these settings make is equally hard to guess.',
    },
    {
      q: 'Is it safe to make a password on a website?',
      a: 'Here the password is made in your browser and never sent anywhere. You can check this yourself. Once the page has loaded, Desk keeps working with the internet switched off.',
    },
  ],
  related: ['uuid-generator', 'protect-pdf', 'hash-generator'],
};

export default tool;
