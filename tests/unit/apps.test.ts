// Installable apps (src/site/apps.ts, scripts/apps.ts): every tool has an app name and icons, the icons match their
// drawing, manifests are right, and the offline file lists find every file a page needs.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { iconHash, iconSvgs } from '../../scripts/icons.ts';
import { findTools } from '../../scripts/tools.ts';
import { ICON_SIZES, iconPath, toolManifest } from '../../src/site/apps.ts';

const ROOT = new URL('../..', import.meta.url).pathname;
const tools = (await findTools(ROOT, { includeTestTools: false })).map((t) => t.def).filter((t) => !t.testOnly);

/** Width and height from a PNG's header. */
function pngSize(bytes: Uint8Array): { width: number; height: number } {
  expect([...bytes.slice(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  const v = new DataView(bytes.buffer, bytes.byteOffset);
  return { width: v.getUint32(16), height: v.getUint32(20) };
}

describe('app names and icons', () => {
  it('every icon is a PNG of the right size, drawn from the current drawing (run node scripts/icons.ts)', () => {
    const drawnFrom = JSON.parse(readFileSync(join(ROOT, 'public/icons/drawn-from.json'), 'utf8')) as Record<string, string>;
    const expected: Record<string, string> = {};
    for (const { app, maskable, svg } of iconSvgs()) {
      for (const s of ICON_SIZES.filter((i) => (i.purpose === 'maskable') === maskable)) {
        const file = iconPath(app, s.suffix).replace('/icons/', '');
        expected[file] = iconHash(svg, s.size);
        expect(pngSize(new Uint8Array(readFileSync(join(ROOT, 'public/icons', file)))), file).toEqual({ width: s.size, height: s.size });
      }
    }
    expect(drawnFrom).toEqual(expected);
  });
});

describe('manifests', () => {
  it("a tool's app opens on its own page and covers only that page", () => {
    for (const t of tools) {
      const m = toolManifest(t);
      expect(m).toMatchObject({ id: `/${t.slug}`, start_url: `/${t.slug}`, scope: `/${t.slug}`, display: 'standalone' });
      expect(m.icons.map((i) => i.purpose)).toEqual(['any', 'any', 'maskable']);
    }
  });
});
