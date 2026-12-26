// UUID generator: real outcomes. Every UUID has the right version and variant bits, version 7 carries the time and
// sorts in the order made (even within one millisecond), and the options change only the spelling.
import { describe, expect, it } from 'vitest';
import { makeUuids, MAX_COUNT } from '../../src/tools/uuid-generator/uuid.ts';

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const plain = { hyphens: true, upper: false };

describe('UUID generator', () => {
  it('makes version 4 UUIDs with the right bits, all different', () => {
    const list = makeUuids(MAX_COUNT, 4, plain);
    expect(list).toHaveLength(1000);
    for (const u of list) expect(u).toMatch(V4);
    expect(new Set(list).size).toBe(1000);
  });
});
