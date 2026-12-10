import { ToolError } from '../../shell/errors.ts';
import type { ToolResult } from '../../shell/types.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { LIMITS, makePassword, strengthBits, type PasswordOptions, type SetName } from './password.ts';

/** Below this, a password can be guessed by a determined attacker with a stolen password file. */
const STRONG_BITS = 80;

defineWorker(async (input, options) => {
  if (input.kind !== 'none') throw new ToolError('no-input');
  const sets = (['upper', 'lower', 'digits', 'symbols'] as const).filter((s: SetName) => options[s] === true);
  const o: PasswordOptions = { length: Number(options.length), sets, avoidLookAlikes: options.avoidLookAlikes === true };
  const count = Math.min(LIMITS.maxCount, Math.max(1, Math.floor(Number(options.count)) || 1));
  const lines: string[] = [];
  for (let i = 0; i < count; i++) lines.push(makePassword(o));
  const bits = Math.floor(strengthBits(o));
  const result: ToolResult = { text: lines.join('\n') + '\n', metrics: [{ label: 'Strength, in bits of randomness', value: bits }] };
  if (bits < STRONG_BITS) result.notice = 'weak-password';
  return result;
});
