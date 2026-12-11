// What every PDF tool must answer for each file of the hostile set (tests/fixtures/hostile.ts), called straight
// (ToolShell's type check is skipped, so photo.png, a real PDF with a wrong name, opens and gives `whole`).
// Exact, so a test fails if a broken file ever comes back as a result.
export function pdfToolOutcome(name: string, index = 0, whole = 'ok'): string {
  const bad = `damaged@${index}`;
  const outcomes: Record<string, string> = {
    'empty.pdf': bad,
    'truncated.pdf': bad,
    'locked.pdf': `locked@${index}`,
    'notes.pdf': bad,
    'photo.png': whole,
    'huge.png': bad,
    'bomb.zip': bad,
    'random.bin': bad,
  };
  const out = outcomes[name];
  if (out === undefined) throw new Error(`No expected outcome for hostile file ${name}: add one`);
  return out;
}
