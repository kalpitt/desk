// The area picker (OptionSpec type 'region'): a box over the chosen picture, moved and resized with a mouse, a finger
// or the keyboard, kept in step with four number boxes. All positions are in the picture's own pixels, upright, as the
// browser shows it (the photo's orientation tag applied), which is how the tools decode it too.
// The picture is shown from a blob: URL of the chosen file: it never leaves the page.

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Handle = 'nw' | 'ne' | 'sw' | 'se';

/** "16:9" -> 16/9; "free", "" or anything else -> null. */
export function parseRatio(value: string | undefined): number | null {
  const m = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(value ?? '');
  if (!m) return null;
  const r = Number(m[1]) / Number(m[2]);
  return Number.isFinite(r) && r > 0 ? r : null;
}

/** Whole pixels, at least 1 by 1, inside the picture. */
export function clampRect(r: Rect, width: number, height: number): Rect {
  const w = Math.min(width, Math.max(1, Math.round(r.w)));
  const h = Math.min(height, Math.max(1, Math.round(r.h)));
  const x = Math.min(width - w, Math.max(0, Math.round(r.x)));
  const y = Math.min(height - h, Math.max(0, Math.round(r.y)));
  return { x, y, w, h };
}

/** The largest box of a given shape, centred on the old box's centre and kept inside the picture. */
export function fitRatio(r: Rect, ratio: number | null, width: number, height: number): Rect {
  if (ratio === null) return clampRect(r, width, height);
  let w = r.w;
  let h = w / ratio;
  if (h > r.h) {
    h = r.h;
    w = h * ratio;
  }
  // Grow to the whole picture when the old box was the whole picture (the usual start).
  if (r.w >= width && r.h >= height) {
    w = Math.min(width, height * ratio);
    h = w / ratio;
  }
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  return clampRect({ x: cx - w / 2, y: cy - h / 2, w, h }, width, height);
}

/** Move the box by dx, dy pixels without leaving the picture. */
export function moveRect(r: Rect, dx: number, dy: number, width: number, height: number): Rect {
  return clampRect({ ...r, x: r.x + dx, y: r.y + dy }, width, height);
}

/** Drag one corner. The opposite corner stays put; with a ratio, the width leads and the height follows. */
export function resizeRect(r: Rect, handle: Handle, dx: number, dy: number, ratio: number | null, width: number, height: number): Rect {
  const left = handle === 'nw' || handle === 'sw';
  const top = handle === 'nw' || handle === 'ne';
  // The fixed corner.
  const fx = left ? r.x + r.w : r.x;
  const fy = top ? r.y + r.h : r.y;
  // Room from the fixed corner to the picture's edge, in the direction being dragged.
  const roomX = left ? fx : width - fx;
  const roomY = top ? fy : height - fy;
  let w = Math.min(roomX, Math.max(1, r.w + (left ? -dx : dx)));
  let h = Math.min(roomY, Math.max(1, r.h + (top ? -dy : dy)));
  if (ratio !== null) {
    h = w / ratio;
    if (h > roomY) {
      h = roomY;
      w = h * ratio;
    }
  }
  return clampRect({ x: left ? fx - w : fx, y: top ? fy - h : fy, w, h }, width, height);
}

/**
 * "x,y,w,h,W,H" for the worker, or "" for the whole picture (nothing to cut). W and H are the size of the picture the
 * box was drawn on, so a worker can scale the box to a picture of another size (a PDF page drawn as a preview).
 */
export function regionValue(r: Rect, width: number, height: number): string {
  if (r.x === 0 && r.y === 0 && r.w === width && r.h === height) return '';
  return `${r.x},${r.y},${r.w},${r.h},${width},${height}`;
}

/** The box as fractions of the picture it was drawn on (0 to 1, from the top left); null for "" or anything malformed. */
export function regionFractions(value: unknown): Rect | null {
  if (typeof value !== 'string') return null;
  const parts = value.split(',').map(Number);
  if (parts.length !== 6 || parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
  const [x, y, w, h, W, H] = parts as [number, number, number, number, number, number];
  if (W <= 0 || H <= 0 || w <= 0 || h <= 0 || x >= W || y >= H) return null;
  const fw = Math.min(w, W - x) / W;
  const fh = Math.min(h, H - y) / H;
  return { x: x / W, y: y / H, w: fw, h: fh };
}

/** Reads "x,y,w,h,W,H" back, scaled to a picture of width by height and clamped to it; null means the whole picture. */
export function parseRegion(value: unknown, width: number, height: number): Rect | null {
  const f = regionFractions(value);
  if (!f) return null;
  const x = Math.round(f.x * width);
  const y = Math.round(f.y * height);
  if (x >= width || y >= height) return null;
  return clampRect({ x, y, w: Math.round((f.x + f.w) * width) - x, h: Math.round((f.y + f.h) * height) - y }, width, height);
}

/**
 * One area picker on the page. ToolShell calls setFile whenever the chosen picture changes: the file itself, or for
 * `source: 'preview'` a picture of its first page. wait() shows a line while that picture is being made.
 */
export interface RegionPicker {
  setFile(file: Blob | null): void;
  wait(text: string): void;
}

export function mountRegion(field: HTMLElement, sizeText: (w: number, h: number) => string): RegionPicker {
  const stage = field.querySelector<HTMLElement>('[data-region-stage]')!;
  // Made here, not in the page's HTML: an <img> without a picture would be a broken image until a file is chosen.
  const img = field.ownerDocument.createElement('img');
  img.dataset.regionImg = '';
  img.alt = stage.dataset.regionAlt ?? '';
  img.draggable = false;
  stage.prepend(img);
  const box = field.querySelector<HTMLElement>('[data-region-box]')!;
  const empty = field.querySelector<HTMLElement>('[data-region-empty]')!;
  const hidden = field.querySelector<HTMLInputElement>('input[type="hidden"]')!;
  const nums = {
    x: field.querySelector<HTMLInputElement>('[data-region-n="x"]')!,
    y: field.querySelector<HTMLInputElement>('[data-region-n="y"]')!,
    w: field.querySelector<HTMLInputElement>('[data-region-n="w"]')!,
    h: field.querySelector<HTMLInputElement>('[data-region-n="h"]')!,
  };
  const ratioSelect = field.dataset.regionRatio
    ? field.ownerDocument.querySelector<HTMLSelectElement>(`#opt-${field.dataset.regionRatio}`)
    : null;
  const emptyText = empty.textContent;
  let url: string | null = null;
  let width = 0;
  let height = 0;
  let rect: Rect = { x: 0, y: 0, w: 0, h: 0 };

  const ratio = () => parseRatio(ratioSelect?.value);
  // Where the box starts, as fractions (RegionOption.initial); the whole picture when not given.
  const initial = (field.dataset.regionInitial ?? '').split(',').map(Number);
  const start = (): Rect =>
    initial.length === 4 && initial.every((n) => Number.isFinite(n) && n >= 0 && n <= 1)
      ? { x: initial[0]! * width, y: initial[1]! * height, w: initial[2]! * width, h: initial[3]! * height }
      : { x: 0, y: 0, w: width, h: height };

  const draw = () => {
    hidden.value = width > 0 ? regionValue(rect, width, height) : '';
    for (const k of ['x', 'y', 'w', 'h'] as const) {
      // Leave the box being typed in alone, so typing "12" is not interrupted after the "1".
      if (field.ownerDocument.activeElement !== nums[k]) nums[k].value = String(rect[k]);
    }
    nums.x.max = String(width - 1);
    nums.y.max = String(height - 1);
    nums.w.max = String(width);
    nums.h.max = String(height);
    // CSSOM, not style attributes: the CSP allows no inline styles in markup.
    box.style.left = `${(rect.x / width) * 100}%`;
    box.style.top = `${(rect.y / height) * 100}%`;
    box.style.width = `${(rect.w / width) * 100}%`;
    box.style.height = `${(rect.h / height) * 100}%`;
  };

  const reset = () => {
    rect = fitRatio(start(), ratio(), width, height);
    draw();
  };

  img.addEventListener('load', () => {
    width = img.naturalWidth;
    height = img.naturalHeight;
    stage.hidden = false;
    empty.textContent = sizeText(width, height);
    reset();
  });
  img.addEventListener('error', () => {
    width = height = 0;
    stage.hidden = true;
    hidden.value = '';
  });

  ratioSelect?.addEventListener('change', () => {
    if (width === 0) return;
    rect = fitRatio({ x: 0, y: 0, w: width, h: height }, ratio(), width, height);
    draw();
  });

  for (const k of ['x', 'y', 'w', 'h'] as const) {
    nums[k].addEventListener('input', () => {
      if (width === 0) return;
      const v = Number(nums[k].value);
      if (!Number.isFinite(v) || nums[k].value === '') return;
      let next = { ...rect, [k]: v };
      const r = ratio();
      if (r !== null && k === 'w') next.h = v / r;
      if (r !== null && k === 'h') next.w = v * r;
      next = clampRect(next, width, height);
      rect = next;
      draw();
    });
    nums[k].addEventListener('change', draw);
  }

  // Pointer dragging: on the box moves it, on a corner resizes it. Pixel deltas are scaled from screen to picture.
  let drag: { handle: Handle | null; startX: number; startY: number; start: Rect; scale: number } | null = null;
  box.addEventListener('pointerdown', (e) => {
    if (width === 0) return;
    // preventDefault stops text selection while dragging, but also the focus a click gives: give it back here,
    // so the arrow keys work after a click.
    e.preventDefault();
    box.focus();
    const handle = (e.target as HTMLElement).dataset.handle as Handle | undefined;
    drag = { handle: handle ?? null, startX: e.clientX, startY: e.clientY, start: rect, scale: width / img.getBoundingClientRect().width };
    box.setPointerCapture(e.pointerId);
  });
  box.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = (e.clientX - drag.startX) * drag.scale;
    const dy = (e.clientY - drag.startY) * drag.scale;
    rect = drag.handle ? resizeRect(drag.start, drag.handle, dx, dy, ratio(), width, height) : moveRect(drag.start, dx, dy, width, height);
    draw();
  });
  const end = () => {
    drag = null;
  };
  box.addEventListener('pointerup', end);
  box.addEventListener('pointercancel', end);

  // Keyboard: arrows move by 1% of the picture; Shift with arrows resizes from the bottom-right corner.
  box.addEventListener('keydown', (e) => {
    if (width === 0) return;
    const step = Math.max(1, Math.round(Math.max(width, height) / 100));
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!d) return;
    e.preventDefault();
    const [dx, dy] = d as [number, number];
    rect = e.shiftKey ? resizeRect(rect, 'se', dx, dy, ratio(), width, height) : moveRect(rect, dx, dy, width, height);
    draw();
  });

  return {
    setFile(file) {
      if (url) URL.revokeObjectURL(url);
      url = null;
      width = height = 0;
      hidden.value = '';
      stage.hidden = true;
      empty.textContent = emptyText;
      if (!file) {
        img.removeAttribute('src');
        return;
      }
      url = URL.createObjectURL(file);
      img.src = url;
    },
    wait(text) {
      if (width === 0) empty.textContent = text;
    },
  };
}
