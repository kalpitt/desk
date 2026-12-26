// The words shown for what was found in each photo.
import type { Report } from './strip.ts';

const fixed = (n: number) => n.toFixed(5);

/** EXIF dates look like "2026:03:14 10:22:01". */
function date(d: string): string {
  const m = /^(\d{4}):(\d{2}):(\d{2})(?: (\d{2}):(\d{2}))?/.exec(d);
  return m ? `${m[1]}-${m[2]}-${m[3]}${m[4] ? ` ${m[4]}:${m[5]}` : ''}` : d;
}

export function lines(name: string, r: Report): string[] {
  const found: string[] = [];
  if (r.location) found.push(`Location where it was taken: ${fixed(r.location.lat)}, ${fixed(r.location.lon)}`);
  if (r.camera) found.push(`Camera: ${r.camera}`);
  if (r.lens) found.push(`Lens: ${r.lens}`);
  if (r.serial) found.push(`Camera serial number: ${r.serial}`);
  if (r.date) found.push(`Date and time: ${date(r.date)}`);
  if (r.software) found.push(`Software: ${r.software}`);
  if (r.owner) found.push(`Owner or copyright: ${r.owner}`);
  if (r.unnamed) found.push('Also: other details written by the camera or an editor (EXIF)');
  for (const o of r.other) found.push(`Also: ${o}`);
  if (found.length === 0 && r.orientation === 1) return [`${name}: no hidden data found.`];
  const out = [`${name}: removed`, ...found.map((f) => `  ${f}`)];
  if (r.orientation !== 1) out.push('  Kept: which way up the photo goes, so it still shows the right way round.');
  return out;
}
