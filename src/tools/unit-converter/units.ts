// Unit converter tables. Every factor is exact by definition (international yard and pound agreement 1959,
// SI, IEC) unless noted. Pure, so it can be tested in Node.

export interface Unit {
  id: string;
  name: string;
  /** How many base units one of this unit is. Temperature uses toBase/fromBase instead. */
  factor?: number;
}

export interface Category {
  id: string;
  name: string;
  base: string;
  units: Unit[];
  defaultFrom: string;
}

export const CATEGORIES: Category[] = [
  {
    id: 'length',
    name: 'Length',
    base: 'metre',
    defaultFrom: 'cm',
    units: [
      { id: 'mm', name: 'millimetres', factor: 0.001 },
      { id: 'cm', name: 'centimetres', factor: 0.01 },
      { id: 'm', name: 'metres', factor: 1 },
      { id: 'km', name: 'kilometres', factor: 1000 },
      { id: 'in', name: 'inches', factor: 0.0254 },
      { id: 'ft', name: 'feet', factor: 0.3048 },
      { id: 'yd', name: 'yards', factor: 0.9144 },
      { id: 'mi', name: 'miles', factor: 1609.344 },
      { id: 'nmi', name: 'nautical miles', factor: 1852 },
    ],
  },
  {
    id: 'weight',
    name: 'Weight',
    base: 'kilogram',
    defaultFrom: 'kg',
    units: [
      { id: 'mg', name: 'milligrams', factor: 0.000001 },
      { id: 'g', name: 'grams', factor: 0.001 },
      { id: 'kg', name: 'kilograms', factor: 1 },
      { id: 't', name: 'tonnes', factor: 1000 },
      { id: 'oz', name: 'ounces', factor: 0.028349523125 },
      { id: 'lb', name: 'pounds', factor: 0.45359237 },
      { id: 'st', name: 'stone', factor: 6.35029318 },
      // Tola: 180 grains, the value fixed in British India and still used for gold: 11.6638038 g.
      { id: 'tola', name: 'tola', factor: 0.0116638038 },
    ],
  },
  {
    id: 'temperature',
    name: 'Temperature',
    base: 'kelvin',
    defaultFrom: 'c',
    units: [
      { id: 'c', name: 'degrees Celsius' },
      { id: 'f', name: 'degrees Fahrenheit' },
      { id: 'k', name: 'kelvin' },
    ],
  },
  {
    id: 'area',
    name: 'Area',
    base: 'square metre',
    defaultFrom: 'sqft',
    units: [
      { id: 'sqcm', name: 'square centimetres', factor: 0.0001 },
      { id: 'sqm', name: 'square metres', factor: 1 },
      { id: 'sqkm', name: 'square kilometres', factor: 1_000_000 },
      { id: 'ha', name: 'hectares', factor: 10_000 },
      { id: 'sqin', name: 'square inches', factor: 0.00064516 },
      { id: 'sqft', name: 'square feet', factor: 0.09290304 },
      { id: 'sqyd', name: 'square yards', factor: 0.83612736 },
      { id: 'acre', name: 'acres', factor: 4046.8564224 },
    ],
  },
  {
    id: 'volume',
    name: 'Volume',
    base: 'litre',
    defaultFrom: 'l',
    units: [
      { id: 'ml', name: 'millilitres', factor: 0.001 },
      { id: 'l', name: 'litres', factor: 1 },
      { id: 'm3', name: 'cubic metres', factor: 1000 },
      { id: 'tsp', name: 'US teaspoons', factor: 0.00492892159375 },
      { id: 'tbsp', name: 'US tablespoons', factor: 0.01478676478125 },
      { id: 'floz', name: 'US fluid ounces', factor: 0.0295735295625 },
      { id: 'cup', name: 'US cups', factor: 0.2365882365 },
      { id: 'gal', name: 'US gallons', factor: 3.785411784 },
      { id: 'impgal', name: 'imperial gallons', factor: 4.54609 },
    ],
  },
  {
    id: 'speed',
    name: 'Speed',
    base: 'metre per second',
    defaultFrom: 'kmh',
    units: [
      { id: 'ms', name: 'metres per second', factor: 1 },
      { id: 'kmh', name: 'kilometres per hour', factor: 1 / 3.6 },
      { id: 'mph', name: 'miles per hour', factor: 0.44704 },
      { id: 'kn', name: 'knots', factor: 1852 / 3600 },
    ],
  },
  {
    id: 'data',
    name: 'Data size',
    base: 'byte',
    defaultFrom: 'mb',
    units: [
      { id: 'bit', name: 'bits', factor: 1 / 8 },
      { id: 'b', name: 'bytes', factor: 1 },
      { id: 'kb', name: 'kilobytes (KB, 1,000 bytes)', factor: 1e3 },
      { id: 'mb', name: 'megabytes (MB)', factor: 1e6 },
      { id: 'gb', name: 'gigabytes (GB)', factor: 1e9 },
      { id: 'tb', name: 'terabytes (TB)', factor: 1e12 },
      { id: 'kib', name: 'KiB (1,024 bytes)', factor: 1024 },
      { id: 'mib', name: 'MiB', factor: 1024 ** 2 },
      { id: 'gib', name: 'GiB', factor: 1024 ** 3 },
      { id: 'tib', name: 'TiB', factor: 1024 ** 4 },
    ],
  },
];

function toKelvin(v: number, unit: string): number {
  return unit === 'c' ? v + 273.15 : unit === 'f' ? ((v - 32) * 5) / 9 + 273.15 : v;
}

function fromKelvin(k: number, unit: string): number {
  return unit === 'c' ? k - 273.15 : unit === 'f' ? ((k - 273.15) * 9) / 5 + 32 : k;
}

export function convert(value: number, category: Category, from: string, to: string): number {
  if (from === to) return value;
  if (category.id === 'temperature') {
    // Adding and taking away 273.15 leaves specks such as 0.00000000000006 where the answer is 0.
    const t = fromKelvin(toKelvin(value, from), to);
    return Math.abs(t) < 1e-10 ? 0 : t;
  }
  const f = category.units.find((u) => u.id === from)?.factor;
  const t = category.units.find((u) => u.id === to)?.factor;
  if (f === undefined || t === undefined) throw new RangeError('unknown unit');
  return (value * f) / t;
}

/** Digits in groups of three (1,000,000) or Indian style (10,00,000), split by the same comma, space or _ throughout. */
const GROUPED = /^[-+]?(?:\d{1,3}([,_ ])\d{3}(?:\1\d{3})*|\d{1,2}([,_ ])(?:\d{2}\2)+\d{3})(?![\d,_ ])/;

/**
 * Read "1,00,000", "2.5", "-40", "५०" or "1e3". Null when it is not a number. "12,5" and "5 6" are refused rather than
 * read as 125 and 56: the comma may be somebody's decimal point.
 */
export function parseNumber(raw: string): number | null {
  let s = raw
    .trim()
    .replace(/[\u00a0\u2009\u202f]/g, ' ')
    .replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 0x966))
    .replace(/^−/, '-');
  s = s.replace(GROUPED, (m) => m.replace(/[,_ ]/g, ''));
  if (!/^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/**
 * 12 significant digits hide floating-point noise (0.1 + 0.2) but keep every digit of real results.
 * Very large or small numbers use powers of ten.
 */
export function formatValue(n: number): string {
  if (n === 0) return '0';
  const abs = Math.abs(n);
  if (abs >= 1e15 || abs < 1e-6) return n.toPrecision(12).replace(/\.?0+e/, 'e').replace('e+', ' × 10^').replace('e-', ' × 10^-');
  return new Intl.NumberFormat('en-IN', { maximumSignificantDigits: 12 }).format(n);
}

/** One line of the result. Past about 1.8 × 10^308 a number can't be stored: say so instead of printing "Infinity". */
export function resultLine(n: number, unit: string): string {
  return Number.isFinite(n) ? `${formatValue(n)} ${unit}` : `${unit}: too large to show`;
}
