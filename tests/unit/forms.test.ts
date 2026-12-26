// Pages for one limit on an exam or job form (src/site/forms.ts): their URLs, links and sources, and the claims
// their text makes about the tools. Every photo is made up (AGENTS.md rule 3).
import { beforeAll, describe, expect, it } from 'vitest';
import { findTools } from '../../scripts/tools.ts';
import { FORM_PAGES, formPageBody } from '../../src/site/forms.ts';
import { initDecoders } from '../support/image-codecs.ts';

beforeAll(initDecoders);

describe('form pages', async () => {
  const tools = await findTools(process.cwd(), { includeTestTools: false });
  const bySlug = new Map(tools.map((t) => [t.def.slug, t.def]));

  it('cite an official source with the date it was checked whenever they name one', () => {
    for (const p of FORM_PAGES) {
      if (!p.source) continue;
      expect(p.source.url, p.slug).toMatch(/^https:\/\//);
      expect(p.source.checked, p.slug).toMatch(/^\d{1,2} [A-Z][a-z]{2} 20\d\d$/);
      expect(formPageBody(p, bySlug, []).value).toContain(`checked on ${p.source.checked}`);
    }
  });
});
