// The signature option (OptionSpec type 'signature', Sign PDF): draw it with a mouse, finger or pen, type it in a
// handwriting font, or choose a picture of it. Whichever is used becomes one PNG with a clear background, cut to the
// ink, which the tool's worker gets as an OptionImage. Everything happens in this tab.
import { readHeader } from './image-header.ts';
import { jpegOrientation } from './jpeg-orientation.ts';
import type { OptionImage } from './types.ts';

/** The smallest box holding every pixel with some ink (alpha above `min`), or null for a blank picture. */
export function inkBox(data: Uint8ClampedArray, width: number, height: number, min = 8): { x: number; y: number; w: number; h: number } | null {
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3]! > min) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/**
 * Makes a light background clear, for a photo of a signature on paper: the lighter a pixel, the clearer it becomes,
 * from fully kept at `dark` to fully clear at `light` (brightness 0 to 255).
 */
export function clearLight(data: Uint8ClampedArray, dark = 150, light = 215): void {
  for (let i = 0; i < data.length; i += 4) {
    const lum = 0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!;
    const keep = lum <= dark ? 1 : lum >= light ? 0 : (light - lum) / (light - dark);
    data[i + 3] = Math.round(data[i + 3]! * keep);
  }
}

/** Longest side of the signature picture sent to the worker. */
export const MAX_SIDE = 1600;

/**
 * Decodes a picture already shrunk so its longest side is at most `maxSide`, so a 50-megapixel photo never sits
 * full size in the page's memory. `size` is the picture as seen (after its orientation number). Browsers that size
 * the picture before turning it give the wrong shape: then it is decoded full size instead, as before.
 */
export async function decodeAtMost(file: Blob, size: { width: number; height: number }, maxSide: number): Promise<ImageBitmap> {
  const scale = Math.min(1, maxSide / Math.max(size.width, size.height));
  if (scale === 1) return createImageBitmap(file, { imageOrientation: 'from-image' });
  const width = Math.max(1, Math.round(size.width * scale));
  const height = Math.max(1, Math.round(size.height * scale));
  const small = await createImageBitmap(file, { imageOrientation: 'from-image', resizeWidth: width, resizeHeight: height, resizeQuality: 'high' });
  if (Math.abs(small.width / small.height - size.width / size.height) < 0.02) return small;
  small.close();
  return createImageBitmap(file, { imageOrientation: 'from-image' });
}
/** Largest signature picture, in pixels, the same cap as the image tools (a 48-megapixel phone photo). */
export const MAX_PICTURE_PIXELS = 50_000_000;

const INK: Record<string, string> = { black: '#111111', blue: '#1a3d8f' };

export interface SignaturePad {
  /** The signature as a PNG, or null when nothing was drawn, typed or chosen. */
  read(): Promise<OptionImage>;
}

export function mountSignature(field: HTMLElement, font: { family: string; faces: readonly { url: string; range: string }[] }): SignaturePad {
  const doc = field.ownerDocument;
  const modes = [...field.querySelectorAll<HTMLInputElement>('[data-sig-mode]')];
  const panels = [...field.querySelectorAll<HTMLElement>('[data-sig-panel]')];
  const pad = field.querySelector<HTMLCanvasElement>('[data-sig-pad]')!;
  const clearBtn = field.querySelector<HTMLButtonElement>('[data-sig-clear]')!;
  const nameInput = field.querySelector<HTMLInputElement>('[data-sig-name]')!;
  const fileInput = field.querySelector<HTMLInputElement>('[data-sig-file]')!;
  const clearBg = field.querySelector<HTMLInputElement>('[data-sig-clear-bg]')!;
  const inkSelect = field.querySelector<HTMLSelectElement>('[data-sig-ink]')!;
  const ctx = pad.getContext('2d')!;
  let drawn = false;
  let fontReady: Promise<void> | null = null;

  const mode = () => modes.find((m) => m.checked)?.value ?? 'draw';
  const showPanel = () => {
    for (const p of panels) p.hidden = p.dataset.sigPanel !== mode();
  };
  for (const m of modes) m.addEventListener('change', showPanel);
  showPanel();

  // Drawing: strokes in the pad's own pixels, scaled from the screen.
  let last: { x: number; y: number } | null = null;
  const point = (e: PointerEvent) => {
    const r = pad.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * pad.width, y: ((e.clientY - r.top) / r.height) * pad.height };
  };
  pad.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    pad.setPointerCapture(e.pointerId);
    last = point(e);
    ctx.strokeStyle = INK[inkSelect.value] ?? INK.black!;
    ctx.fillStyle = ctx.strokeStyle;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // A tap leaves a dot.
    ctx.beginPath();
    ctx.arc(last.x, last.y, 2.5, 0, Math.PI * 2);
    ctx.fill();
    drawn = true;
  });
  pad.addEventListener('pointermove', (e) => {
    if (!last) return;
    const p = point(e);
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    last = p;
  });
  const end = () => {
    last = null;
  };
  pad.addEventListener('pointerup', end);
  pad.addEventListener('pointercancel', end);
  clearBtn.addEventListener('click', () => {
    ctx.clearRect(0, 0, pad.width, pad.height);
    drawn = false;
  });

  const loadFont = () => {
    fontReady ??= (async () => {
      for (const f of font.faces) {
        const face = new FontFace(font.family, `url(${f.url})`, { unicodeRange: f.range });
        doc.fonts.add(await face.load());
      }
    })();
    return fontReady;
  };

  /** A canvas cut to its ink, as PNG bytes; null when it is blank. */
  const toPng = async (canvas: HTMLCanvasElement): Promise<OptionImage> => {
    const c2 = canvas.getContext('2d')!;
    const img = c2.getImageData(0, 0, canvas.width, canvas.height);
    const box = inkBox(img.data, canvas.width, canvas.height);
    if (!box) return null;
    const pad8 = 8;
    const scale = Math.min(1, MAX_SIDE / Math.max(box.w + pad8 * 2, box.h + pad8 * 2));
    const out = doc.createElement('canvas');
    out.width = Math.max(1, Math.round((box.w + pad8 * 2) * scale));
    out.height = Math.max(1, Math.round((box.h + pad8 * 2) * scale));
    out.getContext('2d')!.drawImage(canvas, box.x - pad8, box.y - pad8, box.w + pad8 * 2, box.h + pad8 * 2, 0, 0, out.width, out.height);
    const blob = await new Promise<Blob | null>((r) => out.toBlob(r, 'image/png'));
    return blob ? { name: 'signature.png', type: 'image/png', bytes: await blob.arrayBuffer() } : null;
  };

  return {
    async read() {
      const m = mode();
      if (m === 'draw') return drawn ? toPng(pad) : null;
      if (m === 'type') {
        const name = nameInput.value.trim().slice(0, 80);
        if (!name) return null;
        try {
          await loadFont();
        } catch {
          // Without the font the name is still written, in the page's own handwriting-free font.
        }
        const c = doc.createElement('canvas');
        const size = 120;
        const g = c.getContext('2d')!;
        const css = `${size}px "${font.family}", cursive`;
        g.font = css;
        c.width = Math.min(4000, Math.ceil(g.measureText(name).width + size));
        c.height = Math.ceil(size * 1.8);
        g.font = css;
        g.fillStyle = INK[inkSelect.value] ?? INK.black!;
        g.textBaseline = 'middle';
        g.fillText(name, size / 2, c.height / 2);
        return toPng(c);
      }
      const file = fileInput.files?.[0];
      if (!file || file.size > 20_000_000) return null;
      // Read the size from the header first: a small file can claim 50,000 x 50,000 pixels, and decoding that on the
      // page would use gigabytes.
      let size: { width: number; height: number };
      try {
        const bytes = await file.arrayBuffer();
        const header = readHeader(bytes, 0);
        if (header.width * header.height > MAX_PICTURE_PIXELS) return null;
        // A phone photo is often stored sideways with an orientation number; the browser turns it while decoding.
        const turned = header.kind === 'jpeg' && jpegOrientation(bytes) >= 5;
        size = turned ? { width: header.height, height: header.width } : { width: header.width, height: header.height };
      } catch {
        return null;
      }
      let bitmap: ImageBitmap;
      try {
        bitmap = await decodeAtMost(file, size, MAX_SIDE);
      } catch {
        return null;
      }
      const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
      const c = doc.createElement('canvas');
      c.width = Math.max(1, Math.round(bitmap.width * scale));
      c.height = Math.max(1, Math.round(bitmap.height * scale));
      const g = c.getContext('2d', { willReadFrequently: true })!;
      g.drawImage(bitmap, 0, 0, c.width, c.height);
      bitmap.close();
      if (clearBg.checked) {
        const img = g.getImageData(0, 0, c.width, c.height);
        clearLight(img.data);
        g.putImageData(img, 0, 0);
      }
      return toPng(c);
    },
  };
}
