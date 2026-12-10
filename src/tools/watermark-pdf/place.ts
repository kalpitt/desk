// Where watermark copies go on a PDF page, as pdf-lib drawImage options. The layout is worked out on the page as
// shown (its crop box, turned by its /Rotate value), the same layout as Add watermark to image, then mapped back
// to the page's own coordinates, so a turned page gets its marks the right way up too.
import { layout, type Place } from '../watermark-image/layout.ts';

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Draw {
  /** Bottom-left corner of the image before it is turned, in page coordinates. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Turn in degrees, anticlockwise, around (x, y). */
  rotate: number;
}

/** A point on the page as shown (y up, from the bottom-left of the crop box) in the page's own coordinates. */
export function toPage(box: Box, rotation: number, u: number, v: number): [number, number] {
  switch (rotation) {
    case 90:
      return [box.x + box.width - v, box.y + u];
    case 180:
      return [box.x + box.width - u, box.y + box.height - v];
    case 270:
      return [box.x + v, box.y + box.height - u];
    default:
      return [box.x + u, box.y + v];
  }
}

/**
 * Copies of a mark `share` of the shown page's width wide, keeping the mark's own `aspect` (height / width).
 */
export function marksOnPage(box: Box, rotation: number, share: number, aspect: number, place: Place): Draw[] {
  const turned = rotation === 90 || rotation === 270;
  const W = turned ? box.height : box.width;
  const H = turned ? box.width : box.height;
  const w = Math.max(1, W * Math.min(1, Math.max(0.02, share)));
  const h = w * aspect;
  return layout(W, H, w, h, place).map((m) => {
    // layout() measures y downwards (as a canvas does); the shown page measures it upwards.
    const cu = m.x;
    const cv = H - m.y;
    const angle = -m.angle;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    // Bottom-left corner of the turned image, relative to its centre.
    const du = (-w / 2) * cos - (-h / 2) * sin;
    const dv = (-w / 2) * sin + (-h / 2) * cos;
    const [x, y] = toPage(box, rotation, cu + du, cv + dv);
    return { x, y, width: w, height: h, rotate: ((angle * 180) / Math.PI + rotation) % 360 };
  });
}
