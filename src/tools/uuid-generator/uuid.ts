// UUIDs (RFC 9562): version 4 is 122 random bits; version 7 starts with the time in milliseconds, so UUIDs made
// later sort later, followed by 74 random bits. Every random bit comes from crypto.getRandomValues.

export type Version = 4 | 7;

/** Most UUIDs made in one run. */
export const MAX_COUNT = 1000;

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

/** One UUID as 16 bytes. `now` is the time in milliseconds since 1970 (version 7 only). */
export function uuidBytes(version: Version, random: (b: Uint8Array<ArrayBuffer>) => void, now: number): Uint8Array {
  const b = new Uint8Array(16);
  random(b);
  if (version === 7) {
    // 48-bit big-endian milliseconds. Done with division, as bit operators in JavaScript stop at 32 bits.
    let t = Math.max(0, Math.floor(now));
    for (let i = 5; i >= 0; i--) {
      b[i] = t % 256;
      t = Math.floor(t / 256);
    }
  }
  b[6] = (b[6]! & 0x0f) | (version << 4);
  // The variant: the two top bits of byte 8 are 1 0.
  b[8] = (b[8]! & 0x3f) | 0x80;
  return b;
}

export function formatUuid(b: Uint8Array, { hyphens, upper }: { hyphens: boolean; upper: boolean }): string {
  const h = hex(b);
  const s = hyphens ? `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}` : h;
  return upper ? s.toUpperCase() : s;
}

/**
 * Several UUIDs, one per line. Version 7 UUIDs made in the same millisecond still sort in the order they were made:
 * each is the one before it plus one (RFC 9562, section 6.2, method 2), with fresh random bits only when the time moves on.
 */
export function makeUuids(
  count: number,
  version: Version,
  opts: { hyphens: boolean; upper: boolean },
  random: (b: Uint8Array<ArrayBuffer>) => void = (b) => crypto.getRandomValues(b),
  clock: () => number = () => Date.now(),
): string[] {
  const n = Math.min(MAX_COUNT, Math.max(1, Math.floor(count) || 1));
  const out: string[] = [];
  let last: Uint8Array | null = null;
  let lastTime = -1;
  for (let i = 0; i < n; i++) {
    const now = clock();
    let b: Uint8Array;
    if (version === 7 && last && now <= lastTime) b = nextAfter(last);
    else b = uuidBytes(version, random, now);
    // Read back from the UUID, not the clock: a carry can move its time on by one millisecond.
    lastTime = timeOf(b);
    last = b;
    out.push(formatUuid(b, opts));
  }
  return out;
}

/** The time in a version 7 UUID, in milliseconds since 1970. */
function timeOf(b: Uint8Array): number {
  let t = 0;
  for (let i = 0; i < 6; i++) t = t * 256 + b[i]!;
  return t;
}

/** The UUID after `b`: its random part plus one, skipping the version and variant bits. */
function nextAfter(b: Uint8Array): Uint8Array {
  const next = Uint8Array.from(b);
  // The random part, as one counter: bytes 15 down to 9, then the low 6 bits of byte 8, then byte 7, then the low 4 bits of byte 6.
  for (let i = 15; i >= 9; i--) {
    if (next[i] !== 0xff) {
      next[i]! += 1;
      return next;
    }
    next[i] = 0;
  }
  if ((next[8]! & 0x3f) !== 0x3f) {
    next[8]! += 1;
    return next;
  }
  next[8] = 0x80;
  if (next[7] !== 0xff) {
    next[7]! += 1;
    return next;
  }
  next[7] = 0;
  if ((next[6]! & 0x0f) !== 0x0f) {
    next[6]! += 1;
    return next;
  }
  // All 74 bits used up within one millisecond: move the time on by one millisecond instead.
  next[6] = 0x70;
  for (let i = 5; i >= 0; i--) {
    if (next[i] !== 0xff) {
      next[i]! += 1;
      return next;
    }
    next[i] = 0;
  }
  return next;
}
