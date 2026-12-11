import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Runs the real check against a temporary file inside tests/, then removes it.
function runWith(line: string): number {
  const dir = mkdtempSync(join(process.cwd(), 'tests/tmp-'));
  writeFileSync(join(dir, 'probe.ts'), `${line}\n`);
  try {
    execFileSync('node', ['scripts/checks/no-ignores.ts'], { stdio: 'pipe' });
    return 0;
  } catch (e) {
    return (e as { status: number }).status;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('no-ignores check', () => {
  // Markers are built from parts so this file does not trip the check itself.
  const j = (...parts: string[]) => parts.join('');
  const markers = [
    j('it.', "skipIf(true)('x', () => {})"),
    j('test.', "only('x', () => {})"),
    j('// @ts-', 'ignore'),
    j('/* v8 ', 'ignore next */'),
    j('<!-- vale ', 'off -->'),
    j('describe.', "skip('x', () => {})"),
  ];
  for (const marker of markers) {
    it(`fails on ${marker}`, () => {
      expect(runWith(marker)).toBe(1);
    });
  }
  it('passes on clean code', () => {
    expect(runWith("test('real test', () => {});")).toBe(0);
  });
});
