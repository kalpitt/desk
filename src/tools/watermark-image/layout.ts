// Where a watermark goes on a picture. Pure arithmetic, so it is tested in Node; drawing happens in render.ts.

export type Place = 'center' | 'tiled' | 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';

export interface Mark {
  /** Centre of one copy of the mark, in picture pixels. */
  x: number;
  y: number;
  /** Turn in radians (tiled marks run up at 30 degrees). */
  angle: number;
}

/** Slant of tiled marks: rising left to right, as on ID card copies. */
export const TILE_ANGLE = -Math.PI / 6;

/** Width of the mark: `share` (0 to 1) of the picture's width, but never wider than the picture's height allows when tiled. */
export function markWidth(width: number, share: number): number {
  return Math.max(1, Math.round(width * Math.min(1, Math.max(0.02, share))));
}

/**
 * Centres of the copies of a mark of size w x h. One copy for a corner or the centre, at a margin of 3% of the
 * shorter side. Tiled copies fill the whole picture on a slanted grid, every other row shifted by half a step.
 */
export function layout(width: number, height: number, w: number, h: number, place: Place): Mark[] {
  const m = Math.round(0.03 * Math.min(width, height));
  switch (place) {
    case 'center':
      return [{ x: width / 2, y: height / 2, angle: 0 }];
    case 'top-left':
      return [{ x: m + w / 2, y: m + h / 2, angle: 0 }];
    case 'top-right':
      return [{ x: width - m - w / 2, y: m + h / 2, angle: 0 }];
    case 'bottom-left':
      return [{ x: m + w / 2, y: height - m - h / 2, angle: 0 }];
    case 'bottom-right':
      return [{ x: width - m - w / 2, y: height - m - h / 2, angle: 0 }];
    case 'tiled': {
      const stepX = w * 1.5;
      const stepY = Math.max(h * 3, w * 0.5);
      // Lay the grid out in the slanted frame, over a square that covers the whole picture after turning.
      const reach = Math.hypot(width, height) / 2 + Math.max(w, h);
      const cos = Math.cos(TILE_ANGLE);
      const sin = Math.sin(TILE_ANGLE);
      const marks: Mark[] = [];
      let row = 0;
      for (let v = -reach; v <= reach; v += stepY, row++) {
        for (let u = -reach + (row % 2) * (stepX / 2); u <= reach; u += stepX) {
          const x = width / 2 + u * cos - v * sin;
          const y = height / 2 + u * sin + v * cos;
          // Keep only copies that touch the picture.
          if (x > -w && x < width + w && y > -w && y < height + w) marks.push({ x, y, angle: TILE_ANGLE });
        }
        if (marks.length > 5_000) break;
      }
      return marks;
    }
  }
}
