// Options set by the page address, such as /compress-image?mode=size&targetKb=20, so a link (for example from a page
// about one limit on an exam form) can open a tool ready for the job. Only choices, numbers and tick boxes can be set,
// and only to values the option allows: anything else in the address is ignored. Typed text is never taken from it.
import type { OptionSpec } from './types.ts';

export type PresetValue = string | number | boolean;

export function presetFromSearch(options: readonly OptionSpec[], search: string): Map<string, PresetValue> {
  const params = new URLSearchParams(search);
  const out = new Map<string, PresetValue>();
  for (const o of options) {
    const raw = params.get(o.id);
    if (raw === null) continue;
    if (o.type === 'select') {
      if (o.choices.some((c) => c.value === raw)) out.set(o.id, raw);
    } else if (o.type === 'number') {
      if (!/^\d{1,9}(\.\d{1,4})?$/.test(raw)) continue;
      const n = Number(raw);
      const steps = (n - o.min) / o.step;
      if (n >= o.min && n <= o.max && Math.abs(steps - Math.round(steps)) < 1e-9) out.set(o.id, n);
    } else if (o.type === 'checkbox') {
      if (raw === '1' || raw === '0') out.set(o.id, raw === '1');
    }
  }
  return out;
}

/** Builds the address of a tool with options set, for links from other pages. Throws on a value the tool would ignore. */
export function presetHref(slug: string, options: readonly OptionSpec[], preset: Readonly<Record<string, PresetValue>>): string {
  const params = new URLSearchParams();
  for (const [id, v] of Object.entries(preset)) params.set(id, typeof v === 'boolean' ? (v ? '1' : '0') : String(v));
  const query = params.toString();
  const read = presetFromSearch(options, query);
  for (const [id, v] of Object.entries(preset)) {
    if (read.get(id) !== v) throw new Error(`/${slug} has no option ${id} that takes ${String(v)}`);
  }
  return query ? `/${slug}?${query}` : `/${slug}`;
}
