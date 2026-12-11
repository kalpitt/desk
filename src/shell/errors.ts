import type { ErrorCode } from './types.ts';

/**
 * The only error a tool should throw on purpose. It carries a code, never free text:
 * ToolShell turns the code into wording (AGENTS.md rule 5), and no file content can leak into a message.
 */
export class ToolError extends Error {
  readonly code: ErrorCode;
  readonly fileIndex: number | undefined;

  constructor(code: ErrorCode, fileIndex?: number) {
    super(code);
    this.name = 'ToolError';
    this.code = code;
    this.fileIndex = fileIndex;
  }
}

/** Map anything thrown inside a worker to a code. Unknown errors become 'failed'. */
export function toErrorCode(err: unknown): { code: ErrorCode; fileIndex?: number } {
  if (err instanceof ToolError) {
    return err.fileIndex === undefined ? { code: err.code } : { code: err.code, fileIndex: err.fileIndex };
  }
  if (err instanceof RangeError && /allocation|memory|invalid array length/i.test(err.message)) {
    return { code: 'out-of-memory' };
  }
  return { code: 'failed' };
}
