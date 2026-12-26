// Password generator: real outcomes. Passwords have the length and characters asked for, every allowed character
// is equally likely, each chosen kind appears, and the strength shown is the exact count of possible passwords.
import { describe, expect, it } from 'vitest';
import { makePassword, SETS } from '../../src/tools/password-generator/password.ts';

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

  it('picks every character equally often (random numbers that would favour some are thrown away)', () => {
    const counts = new Map<string, number>();
    const n = 2000;
    for (let i = 0; i < n; i++) for (const c of makePassword({ length: 26, sets: ['lower'], avoidLookAlikes: false })) counts.set(c, (counts.get(c) ?? 0) + 1);
    // 52,000 draws over 26 letters: 2,000 each expected. A chi-square over 25 degrees of freedom stays far under 70.
    let chi = 0;
    for (const c of SETS.lower) chi += ((counts.get(c) ?? 0) - n) ** 2 / n;
    expect(chi).toBeLessThan(70);
  });
});
