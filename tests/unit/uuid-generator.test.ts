// UUID generator: real outcomes. Every UUID has the right version and variant bits, version 7 carries the time and
// sorts in the order made (even within one millisecond), and the options change only the spelling.
import { describe, expect, it } from 'vitest';
import { formatUuid, makeUuids, MAX_COUNT, uuidBytes } from '../../src/tools/uuid-generator/uuid.ts';

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const plain = { hyphens: true, upper: false };

describe('UUID generator', () => {
  it('makes version 4 UUIDs with the right bits, all different', () => {
    const list = makeUuids(MAX_COUNT, 4, plain);
    expect(list).toHaveLength(1000);
    for (const u of list) expect(u).toMatch(V4);
    expect(new Set(list).size).toBe(1000);
  });

  it('puts the time first in version 7, in milliseconds', () => {
    const t = Date.UTC(2026, 11, 10, 12, 0, 0, 123);
    const [u] = makeUuids(1, 7, plain, (b) => crypto.getRandomValues(b), () => t);
    expect(u).toMatch(V7);
    expect(parseInt(u!.replace(/-/g, '').slice(0, 12), 16)).toBe(t);
  });

  it('keeps version 7 UUIDs in the order made within one millisecond, also when the counter carries over', () => {
    const t = 1_765_000_000_000;
    // All random bits set: the very next UUID must carry into the higher bytes and still sort later.
    const list = makeUuids(50, 7, plain, (b) => b.fill(0xff), () => t);
    for (const u of list) expect(u).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect([...list].sort()).toEqual(list);
    expect(new Set(list).size).toBe(50);
    const real = makeUuids(500, 7, plain, (b) => crypto.getRandomValues(b), () => t);
    expect([...real].sort()).toEqual(real);
  });

  it('stays in order when a carry has moved the time on and the clock then catches up', () => {
    const t = 1_765_000_000_000;
    const clock = [t, t, t + 1, t + 1, t + 2];
    let calls = 0;
    // The first UUID has every random bit set, so the second carries into the time. Later random bits are all zero.
    const list = makeUuids(5, 7, plain, (b) => b.fill(calls++ === 0 ? 0xff : 0), () => clock.shift()!);
    expect(new Set(list).size).toBe(5);
    expect([...list].sort()).toEqual(list);
  });

  it('spells UUIDs with or without hyphens, in small or capital letters', () => {
    const b = uuidBytes(4, (x) => x.fill(0xab), 0);
    expect(formatUuid(b, plain)).toBe('abababab-abab-4bab-abab-abababababab');
    expect(formatUuid(b, { hyphens: false, upper: true })).toBe('ABABABABABAB4BABABABABABABABABAB');
  });

  it('keeps the count between 1 and 1,000', () => {
    expect(makeUuids(0, 4, plain)).toHaveLength(1);
    expect(makeUuids(5000, 4, plain)).toHaveLength(1000);
    expect(makeUuids(Number.NaN, 4, plain)).toHaveLength(1);
  });
});
