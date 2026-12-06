import { describe, expect, it } from 'vitest';
import { ALLOWED, spdxAllowed } from '../../scripts/checks/licenses.ts';
import { similarity, toolText } from '../../scripts/checks/similarity.ts';
import { pointsToDesk } from '../../scripts/checks/redirect.ts';

describe('licence expressions', () => {
  const ok = (id: string) => ALLOWED.has(id);
  it('accepts allowed licences and OR choices that include one', () => {
    expect(spdxAllowed('MIT', ok)).toBe(true);
    expect(spdxAllowed('(MIT OR GPL-3.0)', ok)).toBe(true);
    expect(spdxAllowed('MIT OR Apache-2.0', ok)).toBe(true);
  });
  it('rejects copyleft, unknown and AND with a disallowed part', () => {
    expect(spdxAllowed('GPL-3.0', ok)).toBe(false);
    expect(spdxAllowed('AGPL-3.0-only', ok)).toBe(false);
    expect(spdxAllowed('UNKNOWN', ok)).toBe(false);
    expect(spdxAllowed('MIT AND LGPL-2.1', ok)).toBe(false);
    expect(spdxAllowed('OFL-1.1', ok)).toBe(false);
  });
});

describe('tool text similarity', () => {
  it('only counts text marked as tool-specific', () => {
    const html = '<section data-shared-text><p>shared words here</p></section><section data-tool-text><p>Merge PDF files in order</p></section><p>Privacy <span data-tool-text>own note</span></p>';
    expect(toolText(html)).toBe('Merge PDF files in order own note');
  });
  it('scores identical text as 1 and unrelated text as 0', () => {
    const a = new Set(['a b c d', 'b c d e']);
    expect(similarity(a, a)).toBe(1);
    expect(similarity(a, new Set(['x y z w']))).toBe(0);
    expect(similarity(a, new Set())).toBe(0);
  });
});

describe('kalpit.me/desk redirect page', () => {
  it('accepts a meta refresh or canonical link to desk.kalpit.me only', () => {
    expect(pointsToDesk('<meta http-equiv="refresh" content="0; url=https://desk.kalpit.me/">')).toBe(true);
    expect(pointsToDesk("<meta http-equiv='refresh' content='0;URL=https://desk.kalpit.me'>")).toBe(true);
    expect(pointsToDesk('<link rel="canonical" href="https://desk.kalpit.me/">')).toBe(false); // sends nobody anywhere
    expect(pointsToDesk(`<meta content="0; url='https://desk.kalpit.me/'" http-equiv="refresh">`)).toBe(true);
    expect(pointsToDesk('<meta http-equiv="refresh" content="0; url=https://desk.kalpit.me.evil.example/">')).toBe(false);
    expect(pointsToDesk('<a href="https://desk.kalpit.me/">Desk</a>')).toBe(false);
    expect(pointsToDesk('<p>Coming soon</p>')).toBe(false);
  });
});
