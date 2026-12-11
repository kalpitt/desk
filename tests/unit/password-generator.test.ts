// Password generator: real outcomes. Passwords have the length and characters asked for, every allowed character
// is equally likely, each chosen kind appears, and the strength shown is the exact count of possible passwords.
import { describe, expect, it } from 'vitest';
import { ToolError } from '../../src/shell/errors.ts';
import { LOOK_ALIKES, makePassword, SETS, strengthBits } from '../../src/tools/password-generator/password.ts';

const all = ['upper', 'lower', 'digits', 'symbols'] as const;

describe('Password generator', () => {
  it('makes passwords of the asked length from only the chosen characters, with each kind present', () => {
    for (let i = 0; i < 300; i++) {
      const p = makePassword({ length: 12, sets: all, avoidLookAlikes: false });
      expect(p).toHaveLength(12);
      for (const s of all) expect([...p].some((c) => SETS[s].includes(c)), `${p} has ${s}`).toBe(true);
    }
    const digits = makePassword({ length: 40, sets: ['digits'], avoidLookAlikes: false });
    expect(digits).toMatch(/^[0-9]{40}$/);
  });

  it('leaves out look-alikes when asked', () => {
    for (let i = 0; i < 100; i++) {
      const p = makePassword({ length: 64, sets: all, avoidLookAlikes: true });
      for (const c of LOOK_ALIKES) expect(p).not.toContain(c);
    }
  });

  it('keeps the length between 8 and 128', () => {
    expect(makePassword({ length: 3, sets: ['lower'], avoidLookAlikes: false })).toHaveLength(8);
    expect(makePassword({ length: 1000, sets: ['lower'], avoidLookAlikes: false })).toHaveLength(128);
  });

  it('picks every character equally often (random numbers that would favour some are thrown away)', () => {
    const counts = new Map<string, number>();
    const n = 2000;
    for (let i = 0; i < n; i++) for (const c of makePassword({ length: 26, sets: ['lower'], avoidLookAlikes: false })) counts.set(c, (counts.get(c) ?? 0) + 1);
    // 52,000 draws over 26 letters: 2,000 each expected. A chi-square over 25 degrees of freedom stays far under 70.
    let chi = 0;
    for (const c of SETS.lower) chi += ((counts.get(c) ?? 0) - n) ** 2 / n;
    expect(chi).toBeLessThan(70);
  });

  it('throws away random numbers above the last even multiple', () => {
    // 0xFFFFFFFF is above the even limit for 10 digits, so it is skipped; 3 then gives "3".
    const seq = [0xffffffff, 3];
    let i = 0;
    const p = makePassword({ length: 8, sets: ['digits'], avoidLookAlikes: false }, (b) => {
      b[0] = seq[Math.min(i++, seq.length - 1)]!;
    });
    expect(p).toBe('33333333');
  });

  it('reports strength as the exact count of possible passwords, in bits', () => {
    expect(strengthBits({ length: 8, sets: ['lower'], avoidLookAlikes: false })).toBeCloseTo(8 * Math.log2(26), 9);
    // Capital and small letters, 8 long, at least one of each: 52^8 - 2 x 26^8.
    expect(strengthBits({ length: 8, sets: ['upper', 'lower'], avoidLookAlikes: false })).toBeCloseTo(Math.log2(52 ** 8 - 2 * 26 ** 8), 9);
    // The defaults: 20 characters from all four kinds is far over 80 bits; 128 characters works too.
    expect(strengthBits({ length: 20, sets: all, avoidLookAlikes: false })).toBeGreaterThan(120);
    expect(strengthBits({ length: 128, sets: all, avoidLookAlikes: false })).toBeGreaterThan(800);
  });

  it('asks for at least one kind of character', () => {
    expect(() => makePassword({ length: 10, sets: [], avoidLookAlikes: false })).toThrow(expect.objectContaining({ code: 'no-characters' }));
    expect(() => strengthBits({ length: 10, sets: [], avoidLookAlikes: false })).toThrow(ToolError);
  });
});
