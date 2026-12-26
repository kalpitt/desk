import { describe, expect, it } from 'vitest';
import { html, jsonForScript } from '../../src/site/html.ts';

describe('html', () => {
  it('escapes every interpolated value', () => {
    const name = '<img src=x onerror=alert(1)> "quoted" \'single\' & more';
    expect(html`<p title="${name}">${name}</p>`.value).toBe(
      '<p title="&lt;img src=x onerror=alert(1)&gt; &quot;quoted&quot; &#39;single&#39; &amp; more">&lt;img src=x onerror=alert(1)&gt; &quot;quoted&quot; &#39;single&#39; &amp; more</p>',
    );
  });

  it('cannot close a JSON-LD script tag', () => {
    expect(jsonForScript({ name: '</script><script>alert(1)</script>' }).value).not.toContain('</script>');
  });
});
