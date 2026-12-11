import { describe, expect, it } from 'vitest';
import { toErrorCode, ToolError } from '../../src/shell/errors.ts';

describe('toErrorCode', () => {
  it('keeps the code and file of a ToolError', () => {
    expect(toErrorCode(new ToolError('locked', 2))).toEqual({ code: 'locked', fileIndex: 2 });
    expect(toErrorCode(new ToolError('damaged'))).toEqual({ code: 'damaged' });
  });

  it('maps memory failures to out-of-memory', () => {
    expect(toErrorCode(new RangeError('Array buffer allocation failed'))).toEqual({ code: 'out-of-memory' });
    expect(toErrorCode(new RangeError('Invalid array length'))).toEqual({ code: 'out-of-memory' });
  });

  it('never passes on the text of an unexpected error', () => {
    const result = toErrorCode(new Error('contents of the secret file'));
    expect(result).toEqual({ code: 'failed' });
    expect(JSON.stringify(result)).not.toContain('secret');
  });
});
