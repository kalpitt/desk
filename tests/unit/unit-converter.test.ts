// Unit converter: known exact conversions, the option lists match the tables, and number formatting.
import { describe, expect, it } from 'vitest';
import tool from '../../src/tools/unit-converter/tool.ts';
import { CATEGORIES, convert, formatValue, parseNumber, resultLine } from '../../src/tools/unit-converter/units.ts';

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

  it('converts temperatures, including -40 where Celsius and Fahrenheit meet', () => {
    expect(conv(100, 'temperature', 'c', 'f')).toBe(212);
    expect(conv(-40, 'temperature', 'c', 'f')).toBe(-40);
    expect(conv(98.6, 'temperature', 'f', 'c')).toBe(37);
    expect(conv(0, 'temperature', 'k', 'c')).toBe(-273.15);
  });

  it('gives a plain 0, not a speck left by the arithmetic', () => {
    const t = CATEGORIES.find((c) => c.id === 'temperature')!;
    for (const [v, from, to] of [[-459.67, 'f', 'k'], [32, 'f', 'c'], [-273.15, 'c', 'k'], [255.37222222222222, 'k', 'f']] as const) expect(convert(v, t, from, to), `${v} ${from}`).toBe(0);
  });

  it('every round trip comes back to the start', () => {
    for (const c of CATEGORIES) {
      for (const a of c.units) for (const b of c.units) expect(Number(convert(convert(123.456, c, a.id, b.id), c, b.id, a.id).toPrecision(10))).toBe(123.456);
    }
  });

  it('offers exactly the units in the tables, one From list per category', () => {
    const category = tool.options.find((o) => o.id === 'category');
    expect(category?.type === 'select' && category.choices.map((c) => c.value)).toEqual(CATEGORIES.map((c) => c.id));
    for (const c of CATEGORIES) {
      const from = tool.options.find((o) => o.id === `${c.id}From`);
      expect(from?.type === 'select' && from.choices.map((x) => x.value), c.id).toEqual(c.units.map((u) => u.id));
      expect(from?.type === 'select' && from.default).toBe(c.defaultFrom);
    }
  });

  it('reads numbers with Indian grouping and minus signs, and formats results', () => {
    expect(parseNumber('1,00,000')).toBe(100000);
    expect(parseNumber(' -2.5 ')).toBe(-2.5);
    expect(parseNumber('−40')).toBe(-40);
    expect(parseNumber('1e3')).toBe(1000);
    for (const bad of ['', 'abc', '1..2', '5 feet', 'Infinity']) expect(parseNumber(bad), bad).toBeNull();
    expect(parseNumber('12,34,567.5')).toBe(1234567.5);
    expect(parseNumber('1 000 000')).toBe(1000000);
    expect(parseNumber('10\u202f000')).toBe(10000);
    expect(parseNumber('५००')).toBe(500);
    // A comma or space that does not make groups may be somebody's decimal point: refuse, never guess.
    for (const bad of ['12,5', '1.234,56', '5 6', '1,2345', '1,00', '1,000 000', '1,000,']) expect(parseNumber(bad), bad).toBeNull();
    expect(formatValue(0.1 + 0.2)).toBe('0.3');
    expect(formatValue(100000)).toBe('1,00,000');
    expect(formatValue(1.5e-9)).toBe('1.5 × 10^-9');
  });
});

describe('Unit converter: numbers too large to store', () => {
  it('says "too large to show" instead of Infinity', () => {
    const length = CATEGORIES.find((c) => c.id === 'length')!;
    const huge = convert(1e308, length, length.units.at(-1)!.id, length.units[0]!.id);
    expect(Number.isFinite(huge)).toBe(false);
    expect(resultLine(huge, 'mm')).toBe('mm: too large to show');
    expect(resultLine(2500, 'm')).toBe('2,500 m');
  });
});
