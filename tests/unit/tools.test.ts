import { describe, expect, it } from 'vitest';
import { checkTool, findTools } from '../../scripts/tools.ts';
import testEcho from '../../src/tools/_test-echo/tool.ts';

describe('tool definitions', () => {
  it('every real tool passes the definition checks', async () => {
    const tools = await findTools(process.cwd(), { includeTestTools: false });
    for (const t of tools) expect(t.def.testOnly).toBeFalsy();
  });

  it('the test tool is only found in test builds', async () => {
    const prod = await findTools(process.cwd(), { includeTestTools: false });
    const test = await findTools(process.cwd(), { includeTestTools: true });
    expect(prod.some((t) => t.def.slug === 'test-echo')).toBe(false);
    expect(test.some((t) => t.def.slug === 'test-echo')).toBe(true);
  });

  it('rejects broken definitions', () => {
    const bad = { ...testEcho, slug: 'Bad Slug', stamp: 'done', title: 'No suffix', timeoutMs: 0, testOnly: false, howTo: ['one'] };
    const problems = checkTool(bad, 'bad-slug', false);
    expect(problems.join('\n')).toMatch(/slug/);
    expect(problems.join('\n')).toMatch(/stamp/);
    expect(problems.join('\n')).toMatch(/title/);
    expect(problems.join('\n')).toMatch(/timeoutMs/);
    expect(problems.join('\n')).toMatch(/howTo/);
    expect(checkTool(testEcho, '_test-echo', true)).toEqual([]);
  });
});
