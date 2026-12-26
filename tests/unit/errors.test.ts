import { describe, expect, it } from 'vitest';
import { toErrorCode } from '../../src/shell/errors.ts';

describe('toErrorCode', () => {
  it('never passes on the text of an unexpected error', () => {
    const result = toErrorCode(new Error('contents of the secret file'));
    expect(result).toEqual({ code: 'failed' });
    expect(JSON.stringify(result)).not.toContain('secret');
  });
});
