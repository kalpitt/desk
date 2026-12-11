// Add watermark to image: where the marks go. Drawing itself is checked in a real browser (tests/e2e).
import { describe, expect, it } from 'vitest';
import { layout, markWidth, TILE_ANGLE } from '../../src/tools/watermark-image/layout.ts';
import { outlineFor } from '../../src/tools/watermark-image/render.ts';

describe('placing one mark', () => {
  it('puts it in each corner and the middle, inside a small margin', () => {
    const [W, H, w, h] = [1000, 800, 200, 50];
    const m = 24; // 3% of 800
    expect(layout(W, H, w, h, 'center')).toEqual([{ x: 500, y: 400, angle: 0 }]);
    expect(layout(W, H, w, h, 'top-left')).toEqual([{ x: m + 100, y: m + 25, angle: 0 }]);
    expect(layout(W, H, w, h, 'bottom-right')).toEqual([{ x: W - m - 100, y: H - m - 25, angle: 0 }]);
    for (const place of ['top-right', 'bottom-left'] as const) {
      const [p] = layout(W, H, w, h, place);
      expect(p!.x - w / 2).toBeGreaterThanOrEqual(0);
      expect(p!.x + w / 2).toBeLessThanOrEqual(W);
    }
  });

  it('sizes the mark as a share of the picture width, within sensible bounds', () => {
    expect(markWidth(1000, 0.3)).toBe(300);
    expect(markWidth(1000, 5)).toBe(1000);
    expect(markWidth(1000, 0)).toBe(20);
  });
});

describe('repeating marks', () => {
  it('covers the whole picture: every point is close to a mark', () => {
    const [W, H, w, h] = [1200, 900, 240, 40];
    const marks = layout(W, H, w, h, 'tiled');
    expect(marks.length).toBeGreaterThan(8);
    for (const m of marks) expect(m.angle).toBe(TILE_ANGLE);
    for (let y = 0; y <= H; y += 100) {
      for (let x = 0; x <= W; x += 100) {
        const nearest = Math.min(...marks.map((m) => Math.hypot(m.x - x, m.y - y)));
        expect(nearest, `${x},${y}`).toBeLessThan(w * 1.2);
      }
    }
  });

  it('stays bounded for a tiny mark on a huge picture', () => {
    expect(layout(8000, 6000, 4, 2, 'tiled').length).toBeLessThanOrEqual(5_200);
  });
});

describe('outline colour', () => {
  it('is dark around light text and light around dark text', () => {
    expect(outlineFor('#ffffff')).toBe('#000000');
    expect(outlineFor('#ffd400')).toBe('#000000');
    expect(outlineFor('#000000')).toBe('#ffffff');
    expect(outlineFor('#c00000')).toBe('#ffffff');
  });
});
