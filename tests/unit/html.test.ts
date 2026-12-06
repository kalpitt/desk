import { describe, expect, it } from 'vitest';
import { html, jsonForScript, trusted } from '../../src/site/html.ts';

describe('html', () => {
  it('escapes every interpolated value', () => {
    const name = '<img src=x onerror=alert(1)> "quoted" \'single\' & more';
    expect(html`<p title="${name}">${name}</p>`.value).toBe(
      '<p title="&lt;img src=x onerror=alert(1)&gt; &quot;quoted&quot; &#39;single&#39; &amp; more">&lt;img src=x onerror=alert(1)&gt; &quot;quoted&quot; &#39;single&#39; &amp; more</p>',
    );
  });

  it('nests safe fragments and drops empty values', () => {
    expect(html`<ul>${['a', 'b'].map((x) => html`<li>${x}</li>`)}${false}${null}</ul>`.value).toBe('<ul><li>a</li><li>b</li></ul>');
    expect(html`${trusted('<br>')}`.value).toBe('<br>');
  });

  it('cannot close a JSON-LD script tag', () => {
    expect(jsonForScript({ name: '</script><script>alert(1)</script>' }).value).not.toContain('</script>');
  });
});
