// Pages for one limit on an exam or job form (src/site/forms.ts): their URLs, links and sources, and the claims
// their text makes about the tools. Every photo is made up (AGENTS.md rule 3).
import { beforeAll, describe, expect, it } from 'vitest';
import { findTools } from '../../scripts/tools.ts';
import { presetFromSearch } from '../../src/shell/preset.ts';
import { CATEGORY_ORDER } from '../../src/site/config.ts';
import { FORM_PAGES, FORMS_HUB, formHref, formPageBody, formsHubBody } from '../../src/site/forms.ts';
import { compressImage } from '../../src/tools/compress-image/compress.ts';
import { imagesToPdf } from '../../src/tools/jpg-to-pdf/images-to-pdf.ts';
import { buf, codecs, decoder, initDecoders } from '../support/image-codecs.ts';
import { photo } from '../support/images.ts';

beforeAll(initDecoders);

describe('form pages', async () => {
  const tools = await findTools(process.cwd(), { includeTestTools: false });
  const bySlug = new Map(tools.map((t) => [t.def.slug, t.def]));

  it('have their own flat URLs that no tool, category or other page uses', () => {
    const taken = new Set<string>([...bySlug.keys(), ...CATEGORY_ORDER, 'privacy', 'licenses', 'offline', '404', FORMS_HUB.path.slice(1)]);
    for (const p of FORM_PAGES) {
      expect(p.slug, p.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(taken.has(p.slug), p.slug).toBe(false);
      taken.add(p.slug);
      expect(p.title, p.slug).toMatch(/ \| Desk$/);
    }
  });

  it('link only to real tools, with options those tools take', () => {
    for (const p of FORM_PAGES) {
      expect(p.links.length, p.slug).toBeGreaterThan(0);
      for (const l of p.links) {
        const href = formHref(l, bySlug);
        const tool = bySlug.get(l.tool)!;
        const read = presetFromSearch(tool.options, new URL(href, 'https://desk.kalpit.me').search);
        expect(Object.fromEntries(read), href).toEqual(l.preset);
      }
    }
  });

  it('cite an official source with the date it was checked whenever they name one', () => {
    for (const p of FORM_PAGES) {
      if (!p.source) continue;
      expect(p.source.url, p.slug).toMatch(/^https:\/\//);
      expect(p.source.checked, p.slug).toMatch(/^\d{1,2} [A-Z][a-z]{2} 20\d\d$/);
      expect(formPageBody(p, bySlug, []).value).toContain(`checked on ${p.source.checked}`);
    }
  });

  it('are all listed on the hub, and each lists the others', () => {
    const hub = formsHubBody(FORM_PAGES).value;
    for (const p of FORM_PAGES) {
      expect(hub).toContain(`href="/${p.slug}"`);
      const body = formPageBody(p, bySlug, FORM_PAGES.filter((o) => o !== p)).value;
      for (const o of FORM_PAGES) if (o !== p) expect(body, p.slug).toContain(`href="/${o.slug}"`);
      expect(body).toContain(`href="${FORMS_HUB.path}"`);
    }
  });
});

describe('claims the form pages make', () => {
  // "Compress image, Size in KB, 45 for two pages, then JPG to PDF": the PDF is only a few KB bigger than the photos.
  it('two photos brought to 45 KB each make a PDF under 100 KB with JPG to PDF', { timeout: 120_000 }, async () => {
    const photos = [];
    for (const [i, [w, h]] of ([[2480, 3508], [3000, 4000]] as const).entries()) {
      const big = await codecs.encodeJpeg(photo(w, h), 92);
      const r = await compressImage(
        { name: `page-${i + 1}.jpg`, bytes: buf(big) },
        i,
        { mode: 'size', quality: 75, targetBytes: 45_000, allowShrink: true, format: 'jpeg' },
        { codecs, decoder },
      );
      expect(r.missedTarget).toBe(false);
      photos.push({ name: `page-${i + 1}.jpg`, bytes: r.file.bytes });
    }
    const together = photos.reduce((s, p) => s + p.bytes.byteLength, 0);
    expect(together).toBeLessThanOrEqual(90_000);
    const pdf = await imagesToPdf(photos, { pageSize: 'a4', orientation: 'auto', marginMm: 10 }, { codecs, decoder });
    expect(pdf.bytes.length).toBeLessThan(100_000);
    expect(pdf.bytes.length - together).toBeLessThan(5_000);
  });

  it('413 × 531 pixels is 3.5 × 4.5 cm at 300 dots per inch', () => {
    expect(Math.round((3.5 / 2.54) * 300)).toBe(413);
    expect(Math.round((4.5 / 2.54) * 300)).toBe(531);
  });
});
