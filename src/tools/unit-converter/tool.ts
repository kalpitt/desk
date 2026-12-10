import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'unit-converter',
  name: 'Unit converter',
  category: 'converters',
  stamp: 'CONVERTED',
  title: 'Unit converter: length, weight, temperature, area, volume, speed, data | Desk',
  description:
    'Convert length, weight, temperature, area, volume, speed and data size, including feet to cm, kg to pounds, acres to square feet, tola and GB to GiB. Exact factors, worked out on your device.',
  lead: 'Convert length, weight, temperature, area, volume, speed and data size, with exact factors.',
  action: 'Convert',
  input: { kind: 'text', label: 'Value', maxChars: 60, live: true },
  options: [
    {
      type: 'select',
      id: 'category',
      label: 'Convert',
      default: 'length',
      choices: [{ value: 'length', label: 'Length' }, { value: 'weight', label: 'Weight' }, { value: 'temperature', label: 'Temperature' }, { value: 'area', label: 'Area' }, { value: 'volume', label: 'Volume' }, { value: 'speed', label: 'Speed' }, { value: 'data', label: 'Data size' }],
    },
    { type: 'select', id: 'lengthFrom', label: 'From', default: 'cm', choices: [{ value: 'mm', label: 'Millimetres' }, { value: 'cm', label: 'Centimetres' }, { value: 'm', label: 'Metres' }, { value: 'km', label: 'Kilometres' }, { value: 'in', label: 'Inches' }, { value: 'ft', label: 'Feet' }, { value: 'yd', label: 'Yards' }, { value: 'mi', label: 'Miles' }, { value: 'nmi', label: 'Nautical miles' }], showIf: { option: 'category', value: 'length' } },
    { type: 'select', id: 'weightFrom', label: 'From', default: 'kg', choices: [{ value: 'mg', label: 'Milligrams' }, { value: 'g', label: 'Grams' }, { value: 'kg', label: 'Kilograms' }, { value: 't', label: 'Tonnes' }, { value: 'oz', label: 'Ounces' }, { value: 'lb', label: 'Pounds' }, { value: 'st', label: 'Stone' }, { value: 'tola', label: 'Tola' }], showIf: { option: 'category', value: 'weight' } },
    { type: 'select', id: 'temperatureFrom', label: 'From', default: 'c', choices: [{ value: 'c', label: 'Degrees Celsius' }, { value: 'f', label: 'Degrees Fahrenheit' }, { value: 'k', label: 'Kelvin' }], showIf: { option: 'category', value: 'temperature' } },
    { type: 'select', id: 'areaFrom', label: 'From', default: 'sqft', choices: [{ value: 'sqcm', label: 'Square centimetres' }, { value: 'sqm', label: 'Square metres' }, { value: 'sqkm', label: 'Square kilometres' }, { value: 'ha', label: 'Hectares' }, { value: 'sqin', label: 'Square inches' }, { value: 'sqft', label: 'Square feet' }, { value: 'sqyd', label: 'Square yards' }, { value: 'acre', label: 'Acres' }], showIf: { option: 'category', value: 'area' } },
    { type: 'select', id: 'volumeFrom', label: 'From', default: 'l', choices: [{ value: 'ml', label: 'Millilitres' }, { value: 'l', label: 'Litres' }, { value: 'm3', label: 'Cubic metres' }, { value: 'tsp', label: 'US teaspoons' }, { value: 'tbsp', label: 'US tablespoons' }, { value: 'floz', label: 'US fluid ounces' }, { value: 'cup', label: 'US cups' }, { value: 'gal', label: 'US gallons' }, { value: 'impgal', label: 'Imperial gallons' }], showIf: { option: 'category', value: 'volume' } },
    { type: 'select', id: 'speedFrom', label: 'From', default: 'kmh', choices: [{ value: 'ms', label: 'Metres per second' }, { value: 'kmh', label: 'Kilometres per hour' }, { value: 'mph', label: 'Miles per hour' }, { value: 'kn', label: 'Knots' }], showIf: { option: 'category', value: 'speed' } },
    { type: 'select', id: 'dataFrom', label: 'From', default: 'mb', choices: [{ value: 'bit', label: 'Bits' }, { value: 'b', label: 'Bytes' }, { value: 'kb', label: 'Kilobytes (KB, 1,000 bytes)' }, { value: 'mb', label: 'Megabytes (MB)' }, { value: 'gb', label: 'Gigabytes (GB)' }, { value: 'tb', label: 'Terabytes (TB)' }, { value: 'kib', label: 'KiB (1,024 bytes)' }, { value: 'mib', label: 'MiB' }, { value: 'gib', label: 'GiB' }, { value: 'tib', label: 'TiB' }], showIf: { option: 'category', value: 'data' } },
  ],
  timeoutMs: 5_000,
  howTo: [
    'Pick what to convert, such as Length, and the unit you have, such as Feet.',
    'Type the number. It is shown in every other unit of that kind under the box, as you type.',
    'Copy the line you need.',
  ],
  whatHappens: [
    'Every factor is exact by its legal definition: an inch is 2.54 cm, a pound is 0.45359237 kg, an acre is 4,046.8564224 square metres. Desk rounds only the final result.',
    'Results show up to 12 digits, which removes the tiny errors computers make with decimals, such as 0.30000000000000004, without losing any real digit.',
    'A tola is 11.6638038 grams, the value fixed in British India and used for gold today. A square yard is 0.83612736 square metres. Local land units whose size differs from state to state are left out.',
    'KB, MB and GB are powers of 1,000, as on phones, Windows Explorer and hard disk boxes. KiB, MiB and GiB are powers of 1,024. Cups, teaspoons and fluid ounces are US units.',
  ],
  privacyNote: 'The conversion runs in this tab, on your device, and works without an internet connection once the page has loaded.',
  questions: [
    {
      q: 'How many centimetres is 5 feet 6 inches?',
      a: 'Convert 66 inches (5 × 12 + 6) to centimetres: 167.64 cm. Or convert 5.5 feet, which gives the same.',
    },
    {
      q: 'Why does my 1 TB drive show as 931 GB?',
      a: 'The drive is 1,000,000,000,000 bytes. Some computers count in powers of 1,024 and call 931 GiB "931 GB". Both describe the same number of bytes.',
    },
    {
      q: 'How many square feet are in a square yard?',
      a: 'Exactly 9, because a yard is 3 feet and 3 × 3 is 9.',
    },
  ],
  related: [],
};

export default tool;
