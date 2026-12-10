// Passwords from crypto.getRandomValues only. Each character is picked evenly from the chosen characters (random
// numbers that would favour some characters are thrown away), and a password missing a chosen kind of character is
// thrown away whole, so every password that has each kind is equally likely. The strength shown is the exact number
// of such passwords, as bits.
import { ToolError } from '../../shell/errors.ts';

export const SETS = {
  upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  lower: 'abcdefghijklmnopqrstuvwxyz',
  digits: '0123456789',
  // No quotes, backslash, backtick or space: they often break forms and command lines.
  symbols: '!#$%&()*+,-./:;<=>?@[]^_{|}~',
} as const;

/** Characters easy to mix up when read or typed from paper. */
export const LOOK_ALIKES = '0Oo1lI|';

export type SetName = keyof typeof SETS;

export interface PasswordOptions {
  length: number;
  sets: readonly SetName[];
  avoidLookAlikes: boolean;
}

export const LIMITS = { minLength: 8, maxLength: 128, maxCount: 50 } as const;

/** The characters of each chosen set, look-alikes removed if asked. Throws 'no-characters' when none is chosen. */
export function charSets(o: PasswordOptions): string[] {
  const order: SetName[] = ['upper', 'lower', 'digits', 'symbols'];
  const chosen = order.filter((s) => o.sets.includes(s));
  if (chosen.length === 0) throw new ToolError('no-characters');
  return chosen.map((s) => [...SETS[s]].filter((c) => !(o.avoidLookAlikes && LOOK_ALIKES.includes(c))).join(''));
}

/** An even random whole number from 0 to n - 1. */
function below(n: number, random: (b: Uint32Array<ArrayBuffer>) => void, buf: Uint32Array<ArrayBuffer>): number {
  const limit = Math.floor(0x1_0000_0000 / n) * n;
  for (;;) {
    random(buf);
    if (buf[0]! < limit) return buf[0]! % n;
  }
}

export function makePassword(o: PasswordOptions, random: (b: Uint32Array<ArrayBuffer>) => void = (b) => crypto.getRandomValues(b)): string {
  const sets = charSets(o);
  const all = sets.join('');
  const length = Math.min(LIMITS.maxLength, Math.max(LIMITS.minLength, Math.floor(o.length)));
  const buf: Uint32Array<ArrayBuffer> = new Uint32Array(1);
  // With 8 or more characters, a password lacks a chosen kind only rarely; give up only if the random source is broken.
  for (let attempt = 0; attempt < 10_000; attempt++) {
    let p = '';
    for (let i = 0; i < length; i++) p += all[below(all.length, random, buf)];
    if (sets.every((s) => [...p].some((c) => s.includes(c)))) return p;
  }
  throw new ToolError('failed');
}

/** log2 of a positive BigInt. */
function log2Big(n: bigint): number {
  const bits = n.toString(2).length;
  if (bits <= 53) return Math.log2(Number(n));
  return bits - 53 + Math.log2(Number(n >> BigInt(bits - 53)));
}

/**
 * Bits of randomness: log2 of how many passwords of this length use only the chosen characters and include each
 * chosen kind (inclusion and exclusion over the kinds left out).
 */
export function strengthBits(o: PasswordOptions): number {
  const sets = charSets(o);
  const length = BigInt(Math.min(LIMITS.maxLength, Math.max(LIMITS.minLength, Math.floor(o.length))));
  let total = 0n;
  for (let mask = 0; mask < 1 << sets.length; mask++) {
    let size = 0;
    let removed = 0;
    for (let i = 0; i < sets.length; i++) {
      if (mask & (1 << i)) removed++;
      else size += sets[i]!.length;
    }
    const term = BigInt(size) ** length;
    total += removed % 2 === 0 ? term : -term;
  }
  return log2Big(total);
}
