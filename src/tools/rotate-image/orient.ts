// Turns and flips as the eight EXIF orientations. Each is a 2x2 matrix acting on pixel positions (x right, y down,
// measured from the centre): the stored picture times the matrix gives the picture as shown. Combining a turn with
// a photo's own orientation is a matrix product, so a JPG can be turned by changing one number in its EXIF block.
import type { Pixels } from '../compress-image/codecs.ts';

export type Turn = 'cw' | 'ccw' | 'half' | 'mirror' | 'flip';

type Matrix = readonly [number, number, number, number]; // [a, b, c, d]: (x, y) -> (a x + b y, c x + d y)

/** EXIF orientation 1 to 8 as a matrix. */
const ORIENTATION: Record<number, Matrix> = {
  1: [1, 0, 0, 1],
  2: [-1, 0, 0, 1], // mirrored left to right
  3: [-1, 0, 0, -1], // half turn
  4: [1, 0, 0, -1], // flipped top to bottom
  5: [0, 1, 1, 0], // mirrored along the top-left to bottom-right diagonal
  6: [0, -1, 1, 0], // quarter turn clockwise
  7: [0, -1, -1, 0], // mirrored along the other diagonal
  8: [0, 1, -1, 0], // quarter turn anticlockwise
};

const TURN: Record<Turn, Matrix> = { cw: ORIENTATION[6]!, ccw: ORIENTATION[8]!, half: ORIENTATION[3]!, mirror: ORIENTATION[2]!, flip: ORIENTATION[4]! };

function times(m: Matrix, n: Matrix): Matrix {
  return [m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3], m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3]];
}

function orientationOf(m: Matrix): number {
  for (const [k, v] of Object.entries(ORIENTATION)) if (v.every((x, i) => x === m[i])) return Number(k);
  throw new Error('Not an orientation');
}

/** The orientation a photo needs so it shows as it does now, then turned by `turn`. */
export function combine(orientation: number, turn: Turn): number {
  return orientationOf(times(TURN[turn], ORIENTATION[orientation] ?? ORIENTATION[1]!));
}

/** The pixels turned by `turn`. Every pixel is moved, none is changed: the result is exact. */
export function turnPixels(px: Pixels, turn: Turn): Pixels {
  return movePixels(px, TURN[turn]);
}

/** The stored pixels as a viewer shows them with EXIF orientation 1 to 8. */
export function orientPixels(px: Pixels, orientation: number): Pixels {
  return movePixels(px, ORIENTATION[orientation] ?? ORIENTATION[1]!);
}

function movePixels(px: Pixels, [a, b, c, d]: Matrix): Pixels {
  const { width: w, height: h } = px;
  const swap = a === 0;
  const W = swap ? h : w;
  const H = swap ? w : h;
  const aligned = px.data.byteOffset % 4 === 0 ? px.data : px.data.slice();
  const src = new Uint32Array(aligned.buffer, aligned.byteOffset, w * h);
  const out = new Uint8ClampedArray(W * H * 4);
  const dst = new Uint32Array(out.buffer);
  // Source pixel (x, y), measured from the centre, lands at (a x + b y, c x + d y). Twice the coordinates keeps it whole.
  for (let y = 0; y < h; y++) {
    const sy = 2 * y + 1 - h;
    for (let x = 0; x < w; x++) {
      const sx = 2 * x + 1 - w;
      const X = (a * sx + b * sy + W - 1) / 2;
      const Y = (c * sx + d * sy + H - 1) / 2;
      dst[Y * W + X] = src[y * w + x] as number;
    }
  }
  return { data: out, width: W, height: H };
}
