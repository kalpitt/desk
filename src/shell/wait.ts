// The wait screen (docs/design/wait-screen.md): the pencil line, the filling stamp and the rotating facts.
// It only shows, hides and moves things that tool-page.ts put on the page at build time.
// CSP and Trusted Types: textContent, hidden, dataset and style.setProperty only. Never innerHTML or style="".
import { copy } from '../site/copy.ts';

/** How long one fact stays before the next one (WCAG 2.2.2: Pause stops it). */
export const FACT_MS = 6000;
/** How long the shown value takes to catch up with the real one. */
const EASE_MS = 300;

type PauseReason = 'user' | 'hover' | 'focus' | 'picked';

export interface Timers {
  setInterval(fn: () => void, ms: number): number;
  clearInterval(id: number): void;
}

/**
 * Which fact is shown, and when the next one comes. No DOM here, so it can be unit tested with fake timers.
 * Rotation runs only while nothing pauses it: the Pause button, the pointer over the facts, focus inside them,
 * or a fact picked with a dot (that one lasts until the job ends).
 */
export class FactRotator {
  private index = 0;
  private timer: number | null = null;
  private readonly reasons = new Set<PauseReason>();
  private running = false;

  private readonly count: number;
  private readonly onShow: (index: number) => void;
  private readonly timers: Timers;
  private readonly ms: number;

  constructor(count: number, onShow: (index: number) => void, timers: Timers = globalThis as unknown as Timers, ms = FACT_MS) {
    this.count = count;
    this.onShow = onShow;
    this.timers = timers;
    this.ms = ms;
  }

  get current(): number {
    return this.index;
  }

  get userPaused(): boolean {
    return this.reasons.has('user') || this.reasons.has('picked');
  }

  start(first: number, paused: boolean): void {
    this.stop();
    if (this.count === 0) return;
    this.running = true;
    this.index = ((first % this.count) + this.count) % this.count;
    if (paused) this.reasons.add('user');
    this.onShow(this.index);
    this.sync();
  }

  stop(): void {
    this.running = false;
    this.reasons.clear();
    this.sync();
  }

  pause(reason: PauseReason): void {
    this.reasons.add(reason);
    this.sync();
  }

  resume(reason: PauseReason): void {
    this.reasons.delete(reason);
    this.sync();
  }

  /** The Pause / Play button. Play also undoes a dot pick. */
  toggle(): void {
    if (this.userPaused) {
      this.reasons.delete('user');
      this.reasons.delete('picked');
    } else {
      this.reasons.add('user');
    }
    this.sync();
  }

  pick(index: number): void {
    if (index < 0 || index >= this.count) return;
    this.reasons.add('picked');
    this.index = index;
    this.onShow(index);
    this.sync();
  }

  private sync(): void {
    const shouldRun = this.running && this.count > 1 && this.reasons.size === 0;
    if (shouldRun && this.timer === null) {
      this.timer = this.timers.setInterval(() => {
        this.index = (this.index + 1) % this.count;
        this.onShow(this.index);
      }, this.ms);
    } else if (!shouldRun && this.timer !== null) {
      this.timers.clearInterval(this.timer);
      this.timer = null;
    }
  }
}

/**
 * Eases the shown value up to a target. It never goes past the target and never goes back.
 */
export function ease(shown: number, target: number, dtMs: number): number {
  if (target <= shown) return shown;
  const next = shown + (target - shown) * Math.min(1, dtMs / (EASE_MS / 5));
  // Snap the last half percent: too small to see, and it lets the loop stop.
  return target - next < 0.005 ? target : next;
}

/** First guesses, before the job has reported two steps: a step is a tenth of the job and takes 1.5 s. */
const FIRST_STEP = 0.1;
const FIRST_STEP_MS = 1500;

/**
 * Keeps the line moving between real progress messages (Kalpit, 15 Dec: "it should not feel stuck").
 * Tools report progress in steps (Compress image: after decoding, then after each quality try), so a plain
 * ease stops, waits, then jumps. Instead the line creeps on towards where the next step will probably land,
 * judged from the size and timing of the steps so far, slowing down as it gets closer and never reaching it.
 * When the real step arrives, the line eases the short rest of the way. It never goes back, never shows a
 * finished job before the job ends (the ceiling stays below 1), and the percent in the text is the real one.
 * No DOM here, so it can be unit tested with a made-up clock.
 */
export class Creep {
  /** What the line shows, 0 to 1. */
  shown = 0;
  private target = 0;
  private lastAt = -1;
  private step = FIRST_STEP;
  private stepMs = FIRST_STEP_MS;

  /** A real progress value arrived at time `now` (ms). */
  report(value: number, now: number): void {
    if (value <= this.target) return;
    if (this.lastAt >= 0) {
      // Average the steps so far, weighting the latest most: tools speed up or slow down part way.
      this.step = (this.step + (value - this.target)) / 2;
      this.stepMs = (this.stepMs + Math.min(30_000, Math.max(100, now - this.lastAt))) / 2;
    }
    this.target = value;
    this.lastAt = now;
  }

  /** Where the line may creep to before the next real step: one probable step ahead, never the finish. */
  get ceiling(): number {
    const left = 1 - this.target;
    return this.target + Math.min(this.step, left * 0.9);
  }

  /** Moves the shown value on by `dtMs`. */
  tick(dtMs: number): number {
    if (this.shown < this.target) {
      this.shown = ease(this.shown, this.target, dtMs);
    } else {
      // Covers about two thirds of the way to the ceiling in the time a step usually takes, then slows right down.
      const k = 1 - Math.exp(-dtMs / this.stepMs);
      this.shown = Math.max(this.shown, this.shown + (this.ceiling - this.shown) * k);
    }
    return this.shown;
  }
}

/** Where the tip of a line drawn clockwise round a w x h box, from the top-left corner, is after `p` (0 to 1) of the way. */
export function pointOnEdge(p: number, w: number, h: number): { x: number; y: number; side: 0 | 1 | 2 | 3 } {
  const d = Math.min(1, Math.max(0, p)) * 2 * (w + h);
  if (d <= w) return { x: d, y: 0, side: 0 };
  if (d <= w + h) return { x: w, y: d - w, side: 1 };
  if (d <= 2 * w + h) return { x: w - (d - w - h), y: h, side: 2 };
  return { x: 0, y: h - (d - 2 * w - h), side: 3 };
}

// Each new job in the same visit starts on the next fact. Kept in memory only: no storage, no cookies.
let nextFact = 0;

export interface Wait {
  /** The busy stage is now visible. */
  start(): void;
  /** A real progress value from the worker (0 to 1), and the file it is on when known. */
  progress(value: number, file?: number): void;
  /** The job ended (result, error or Cancel). */
  stop(): void;
}

export function mountWait(stage: HTMLElement, fileCount: () => number): Wait {
  const line = stage.querySelector<SVGRectElement>('[data-wait-line]');
  const pencil = stage.querySelector<SVGSVGElement>('[data-wait-pencil]');
  const stamp = stage.querySelector<HTMLElement>('[data-wait-stamp]');
  const ink = stage.querySelector<HTMLElement>('[data-wait-ink]');
  const text = stage.querySelector<HTMLElement>('[data-wait-text]');
  const factsBox = stage.querySelector<HTMLElement>('[data-facts]');
  const pauseBtn = stage.querySelector<HTMLButtonElement>('[data-facts-pause]');
  const dots = [...stage.querySelectorAll<HTMLButtonElement>('[data-fact-dot]')];
  const facts = [...stage.querySelectorAll<HTMLElement>('[data-fact]')];

  // The stamp word's length sizes it to fit the stage (site.css, container units).
  if (stamp && ink) stamp.style.setProperty('--len', String(ink.dataset.word?.length ?? 10));

  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const showFact = (i: number) => {
    facts.forEach((f, k) => (f.hidden = k !== i));
    dots.forEach((d, k) => {
      if (k === i) d.setAttribute('aria-current', 'true');
      else d.removeAttribute('aria-current');
    });
  };
  const rotator = new FactRotator(facts.length, showFact);
  const syncPause = () => {
    if (!pauseBtn) return;
    // The icon swaps with CSS (data-paused); the name says what a press will do.
    pauseBtn.setAttribute('aria-label', rotator.userPaused ? copy.factsPlay : copy.factsPause);
    pauseBtn.dataset.paused = String(rotator.userPaused);
  };
  pauseBtn?.addEventListener('click', () => {
    rotator.toggle();
    syncPause();
  });
  dots.forEach((d, k) =>
    d.addEventListener('click', () => {
      rotator.pick(k);
      syncPause();
    }),
  );
  factsBox?.addEventListener('pointerenter', () => rotator.pause('hover'));
  factsBox?.addEventListener('pointerleave', () => rotator.resume('hover'));
  factsBox?.addEventListener('focusin', () => rotator.pause('focus'));
  factsBox?.addEventListener('focusout', (e) => {
    if (!factsBox.contains(e.relatedTarget as Node | null)) rotator.resume('focus');
  });

  let target = 0;
  let shown = 0;
  let creep = new Creep();
  let known = false;
  let file: number | undefined;
  let frame = 0;
  let last = 0;
  let size = { w: 0, h: 0 };
  let observer: ResizeObserver | null = null;

  const draw = () => {
    line?.style.setProperty('stroke-dashoffset', String(1000 * (1 - shown)));
    ink?.style.setProperty('clip-path', `inset(0 ${(100 * (1 - shown)).toFixed(2)}% 0 0)`);
    if (pencil && size.w > 0 && size.h > 0) {
      const { x, y } = pointOnEdge(shown, size.w, size.h);
      pencil.style.setProperty('transform', `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`);
    }
    if (text) {
      const n = fileCount();
      const pct = Math.round(target * 100);
      text.textContent = !known ? copy.waitLine(null) : copy.waitLine(pct, file !== undefined && n > 1 ? { n: file + 1, of: n } : undefined);
    }
  };

  const tick = (now: number) => {
    const before = shown;
    shown = creep.tick(now - last);
    last = now;
    // Skip redraws too small to see; the loop runs until the job ends.
    if (shown - before > 0.0002 || shown === target) draw();
    frame = requestAnimationFrame(tick);
  };

  return {
    start() {
      target = 0;
      shown = 0;
      creep = new Creep();
      known = false;
      file = undefined;
      stage.dataset.waitState = 'unknown';
      observer = new ResizeObserver((entries) => {
        const box = entries[0]?.contentRect;
        // Ignore the 0 x 0 size a hidden stage reports.
        if (box && box.width > 0 && box.height > 0) {
          const frameBox = line?.ownerSVGElement?.getBoundingClientRect();
          size = frameBox ? { w: frameBox.width, h: frameBox.height } : { w: box.width, h: box.height };
          draw();
        }
      });
      observer.observe(stage);
      draw();
      rotator.start(nextFact++, reduced());
      syncPause();
    },
    progress(value, f) {
      if (!known) {
        known = true;
        stage.dataset.waitState = 'known';
      }
      target = Math.max(target, value);
      creep.report(target, performance.now());
      if (f !== undefined) file = f;
      if (reduced()) {
        // No animation at all: jump straight to the real value.
        shown = target;
      } else if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
      draw();
    },
    stop() {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      observer?.disconnect();
      observer = null;
      rotator.stop();
      delete stage.dataset.waitState;
    },
  };
}
