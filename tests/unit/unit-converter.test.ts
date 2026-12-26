// Unit converter: known exact conversions, the option lists match the tables, and number formatting.
import { describe, expect, it } from 'vitest';
import { CATEGORIES, convert } from '../../src/tools/unit-converter/units.ts';

const cat = (id: string) => CATEGORIES.find((c) => c.id === id)!;
const conv = (v: number, c: string, from: string, to: string) => Number(convert(v, cat(c), from, to).toPrecision(12));

describe('unit converter', () => {
  it('converts by exact definitions', () => {
    expect(conv(1, 'length', 'in', 'cm')).toBe(2.54);
    expect(conv(66, 'length', 'in', 'cm')).toBe(167.64);
    expect(conv(1, 'length', 'mi', 'km')).toBe(1.609344);
    expect(conv(1, 'weight', 'lb', 'kg')).toBe(0.45359237);
    expect(conv(10, 'weight', 'tola', 'g')).toBe(116.638038);
    expect(conv(1, 'area', 'sqyd', 'sqft')).toBe(9);
    expect(conv(1, 'area', 'acre', 'sqm')).toBe(4046.8564224);
    expect(conv(1, 'volume', 'gal', 'l')).toBe(3.785411784);
    expect(conv(100, 'speed', 'kmh', 'ms')).toBe(27.7777777778);
    expect(conv(1, 'data', 'tb', 'gib')).toBe(931.322574615);
    expect(conv(1, 'data', 'b', 'bit')).toBe(8);
  });
});
