import { ToolError } from '../../shell/errors.ts';
import { locate } from '../../shell/locate.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { CATEGORIES, convert, formatValue, parseNumber, resultLine } from './units.ts';

defineWorker(async (input, options) => {
  if (input.kind !== 'text') throw new ToolError('failed');
  const category = CATEGORIES.find((c) => c.id === options.category) ?? CATEGORIES[0]!;
  const fromId = String(options[`${category.id}From`] ?? category.defaultFrom);
  const from = category.units.find((u) => u.id === fromId) ?? category.units[0]!;
  const value = parseNumber(input.text);
  if (value === null) return { notice: 'invalid-input', text: locate(input.text, 0).excerpt };
  // Below absolute zero (0 K) is not a temperature.
  if (category.id === 'temperature' && convert(value, category, from.id, 'k') < 0) return { notice: 'invalid-input', text: locate(input.text, 0).excerpt };
  const lines = [`${formatValue(value)} ${from.name} is:`, ''];
  for (const u of category.units) {
    if (u.id === from.id) continue;
    lines.push(resultLine(convert(value, category, from.id, u.id), u.name));
  }
  return { text: lines.join('\n') };
});
