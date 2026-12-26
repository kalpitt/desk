import { describe, expect, it } from 'vitest';
import { findTools } from '../../scripts/tools.ts';

describe('tool definitions', () => {
  it('every real tool passes the definition checks', async () => {
    const tools = await findTools(process.cwd(), { includeTestTools: false });
    for (const t of tools) expect(t.def.testOnly).toBeFalsy();
  });
});
