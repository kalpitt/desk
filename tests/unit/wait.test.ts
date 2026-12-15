import { describe, expect, it } from 'vitest';
import { copy } from '../../src/site/copy.ts';
import { Creep, ease, FactRotator, pointOnEdge, type Timers } from '../../src/shell/wait.ts';
import { readFileSync } from 'node:fs';

// Same rules as tests/unit/copy.test.ts (AGENTS.md "Voice").
const BANNED = /\b(seamless(ly)?|effortless(ly)?|powerful|supercharge[ds]?|elevate[ds]?|oops)\b|!/i;
const EMOJI = /\p{Extended_Pictographic}/u;

/** Timers driven by hand, so rotation can be checked without waiting. */
function fakeTimers() {
  let nextId = 1;
  const live = new Map<number, { fn: () => void; ms: number; due: number }>();
  let now = 0;
  const timers: Timers = {
    setInterval(fn, ms) {
      const id = nextId++;
      live.set(id, { fn, ms, due: now + ms });
      return id;
    },
    clearInterval(id) {
      live.delete(id);
    },
  };
  const advance = (ms: number) => {
    const end = now + ms;
    for (;;) {
      const next = [...live.values()].sort((a, b) => a.due - b.due)[0];
      if (!next || next.due > end) break;
      now = next.due;
      next.due += next.ms;
      next.fn();
    }
    now = end;
  };
  return { timers, advance, count: () => live.size };
}

function rotator(count = 3) {
  const t = fakeTimers();
  const shown: number[] = [];
  const r = new FactRotator(count, (i) => shown.push(i), t.timers, 6000);
  return { r, t, shown };
}

describe('fact rotation', () => {
  it('shows the first fact at once, then the next one every 6 s, wrapping round', () => {
    const { r, t, shown } = rotator();
    r.start(1, false);
    expect(shown).toEqual([1]);
    t.advance(5999);
    expect(shown).toEqual([1]);
    t.advance(1);
    expect(shown).toEqual([1, 2]);
    t.advance(12_000);
    expect(shown).toEqual([1, 2, 0, 1]);
  });

  it('starts on the right fact for any job number', () => {
    const { r, shown } = rotator();
    r.start(7, false);
    expect(shown).toEqual([1]);
  });

  it('Pause stops it and Play starts it again (WCAG 2.2.2)', () => {
    const { r, t, shown } = rotator();
    r.start(0, false);
    r.toggle();
    expect(r.userPaused).toBe(true);
    t.advance(60_000);
    expect(shown).toEqual([0]);
    r.toggle();
    expect(r.userPaused).toBe(false);
    t.advance(6000);
    expect(shown).toEqual([0, 1]);
  });

  it('pauses while the pointer is over the facts or focus is inside them', () => {
    const { r, t, shown } = rotator();
    r.start(0, false);
    r.pause('hover');
    r.pause('focus');
    t.advance(30_000);
    r.resume('hover');
    t.advance(30_000);
    expect(shown).toEqual([0]);
    r.resume('focus');
    t.advance(6000);
    expect(shown).toEqual([0, 1]);
  });

  it('a picked fact stays until Play is pressed', () => {
    const { r, t, shown } = rotator();
    r.start(0, false);
    r.pick(2);
    expect(r.userPaused).toBe(true);
    t.advance(60_000);
    expect(shown).toEqual([0, 2]);
    r.toggle();
    t.advance(6000);
    expect(shown).toEqual([0, 2, 0]);
  });

  it('starts paused with reduced motion, and stop leaves no timer running', () => {
    const { r, t, shown } = rotator();
    r.start(0, true);
    expect(t.count()).toBe(0);
    t.advance(60_000);
    expect(shown).toEqual([0]);
    r.toggle();
    expect(t.count()).toBe(1);
    r.stop();
    expect(t.count()).toBe(0);
  });

  it('never rotates a single fact', () => {
    const { r, t } = rotator(1);
    r.start(0, false);
    expect(t.count()).toBe(0);
  });
});

describe('progress smoothing', () => {
  it('never goes past the real value and never goes back', () => {
    let shown = 0;
    for (let i = 0; i < 100; i++) {
      const next = ease(shown, 0.5, 16);
      expect(next).toBeGreaterThanOrEqual(shown);
      expect(next).toBeLessThanOrEqual(0.5);
      shown = next;
    }
    expect(shown).toBe(0.5);
    expect(ease(0.5, 0.3, 16)).toBe(0.5);
  });

  it('reaches the real value within about 300 ms', () => {
    let shown = 0;
    for (let t = 0; t < 400; t += 16) shown = ease(shown, 1, 16);
    expect(shown).toBe(1);
  });
});

describe('creeping between progress steps', () => {
  // Runs `ms` of 60 fps frames and returns every shown value.
  const frames = (c: Creep, ms: number) => {
    const out: number[] = [];
    for (let t = 0; t < ms; t += 16) out.push(c.tick(16));
    return out;
  };

  it('keeps moving while no new progress arrives, slowing down, and never reaches the next probable step', () => {
    const c = new Creep();
    c.report(0.15, 0);
    frames(c, 400); // catch up with 15%
    const ceiling = c.ceiling;
    const halves = [frames(c, 500), frames(c, 500), frames(c, 500)];
    const moved = halves.map((h) => h[h.length - 1]! - h[0]!);
    expect(moved.every((m) => m > 0)).toBe(true);
    expect(moved[2]).toBeLessThan(moved[0]!);
    expect(c.shown).toBeGreaterThan(0.15);
    frames(c, 60_000);
    expect(c.shown).toBeLessThan(ceiling);
  });

  it('never goes back and never shows the job finished before it is', () => {
    const c = new Creep();
    let last = 0;
    let now = 0;
    for (const v of [0.2, 0.21, 0.6, 0.62, 0.9, 0.95]) {
      c.report(v, now);
      for (const shown of frames(c, 3000)) {
        expect(shown).toBeGreaterThanOrEqual(last);
        last = shown;
      }
      now += 3000;
    }
    frames(c, 120_000);
    expect(c.shown).toBeLessThan(1);
    c.report(1, now);
    frames(c, 400);
    expect(c.shown).toBe(1);
  });

  it('turns stop-then-jump into small steady moves once it has seen how the job goes', () => {
    const c = new Creep();
    let biggest = 0;
    for (let i = 1; i <= 8; i++) {
      c.report(i / 10, i * 1000);
      const shown = frames(c, 1000);
      if (i > 2) for (let k = 1; k < shown.length; k++) biggest = Math.max(biggest, shown[k]! - shown[k - 1]!);
    }
    // A plain ease would move about 0.027 in one frame when each 0.1 step lands.
    expect(biggest).toBeLessThan(0.015);
  });
});

describe('pencil position', () => {
  it('goes clockwise from the top-left corner round the edge', () => {
    expect(pointOnEdge(0, 300, 100)).toEqual({ x: 0, y: 0, side: 0 });
    expect(pointOnEdge(0.25, 300, 100)).toMatchObject({ x: 200, y: 0 });
    expect(pointOnEdge(0.5, 300, 100)).toMatchObject({ x: 300, y: 100 });
    expect(pointOnEdge(0.75, 300, 100)).toMatchObject({ x: 100, y: 100 });
    expect(pointOnEdge(0.95, 300, 100)).toMatchObject({ x: 0, y: 40 });
    expect(pointOnEdge(1, 300, 100)).toMatchObject({ x: 0, y: 0 });
    expect(pointOnEdge(2, 300, 100)).toMatchObject({ x: 0, y: 0 });
  });
});

describe('wait screen wording', () => {
  it('has facts in the house voice, with no made-up numbers', () => {
    expect(copy.facts.length).toBeGreaterThan(1);
    for (const f of copy.facts) {
      for (const s of [f.hero, f.line]) {
        expect(s, s).not.toMatch(BANNED);
        expect(s, s).not.toMatch(EMOJI);
        expect(s, s).not.toMatch(/\{|\}/);
        // Numbers must come from a count (docs/design/wait-screen.md). None is counted yet.
        expect(s, s).not.toMatch(/\d/);
      }
      expect(f.hero.length, f.hero).toBeLessThanOrEqual(12);
    }
  });

  it('says what the line under the stamp shows', () => {
    expect(copy.waitLine(null)).toBe('Working on it.');
    expect(copy.waitLine(45)).toBe('45%');
    expect(copy.waitLine(45, { n: 2, of: 4 })).toBe('File 2 of 4 · 45%');
    expect(copy.factDot(1, 3)).toBe('Fact 1 of 3');
  });
});

/** WCAG relative luminance and contrast ratio. */
function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * bl!;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

describe('wait screen colours', () => {
  const css = readFileSync('src/styles/site.css', 'utf8');
  const token = (name: string) => css.match(new RegExp(`--${name}: (#[0-9a-f]{6});`))![1]!;

  it('keeps ink text readable on the highlighter (4.5:1)', () => {
    expect(contrast(token('ink'), token('marker'))).toBeGreaterThanOrEqual(4.5);
  });

  it('draws the fact dots at 3:1 or more against white (WCAG 1.4.11)', () => {
    expect(contrast(token('ink-soft'), token('sheet'))).toBeGreaterThanOrEqual(3);
  });
});

describe('test-count fact', async () => {
  const { toolFacts } = await import('../../src/site/tool-page.ts');
  const counted = (await import('../../src/site/facts.json', { with: { type: 'json' } })).default as Record<string, { tests: number }>;
  const mergePdf = (await import('../../src/tools/merge-pdf/tool.ts')).default;

  it('uses the counted number for a tool, second in the list', () => {
    const n = counted['merge-pdf']?.tests;
    expect(n).toBeGreaterThan(0);
    const facts = toolFacts(mergePdf);
    expect(facts).toHaveLength(copy.facts.length + 1);
    expect(facts[1]).toEqual({ hero: `${n} tests`, line: 'check Merge PDF in Chrome, Firefox and Safari before every release.' });
  });

  it('leaves the fact out for a tool that has not been counted', () => {
    expect(toolFacts({ ...mergePdf, slug: 'not-counted' })).toEqual(copy.facts);
  });
});
