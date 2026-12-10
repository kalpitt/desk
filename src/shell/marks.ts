// The marks editor (OptionSpec type 'marks', Annotate PDF): text, white boxes, boxes and lines placed over a page of
// the chosen PDF. Each mark is kept as fractions of the page as seen (from its top left), so the worker can put it on
// a page of any size or turn. Marks on other pages are kept while another page is shown, and cleared with a new file.
// Everything is drawn with DOM elements and CSSOM positions (the CSP allows no inline styles in markup).

export type MarkKind = 'text' | 'white' | 'box' | 'line';
export type MarkSize = 's' | 'm' | 'l' | 'xl';
export type MarkColor = 'black' | 'blue' | 'red';

/**
 * One mark. x, y, w, h are fractions of the page as seen. For a line, (x, y) is one end and (x + w, y + h) the other,
 * so w and h may be below 0. For text, h is only how tall it looked on screen: the worker lays the text out itself.
 */
export interface Mark {
  page: number;
  kind: MarkKind;
  x: number;
  y: number;
  w: number;
  h: number;
  text: string;
  size: MarkSize;
  color: MarkColor;
}

export const MARK_KINDS: readonly MarkKind[] = ['text', 'white', 'box', 'line'];
export const MARK_SIZES: readonly MarkSize[] = ['s', 'm', 'l', 'xl'];
export const MARK_COLORS: readonly MarkColor[] = ['black', 'blue', 'red'];
export const MAX_MARKS = 500;
export const MAX_MARK_TEXT = 2_000;

/** Text size in points on an A4 page (short side 595 points); other pages scale with their short side. */
export const TEXT_POINTS: Record<MarkSize, number> = { s: 10, m: 14, l: 20, xl: 32 };
/** Line and box outline thickness in points on an A4 page. */
export const LINE_POINTS: Record<MarkSize, number> = { s: 1, m: 2, l: 3, xl: 5 };
/** Short side of an A4 page in points. */
export const A4_SHORT = 595;
/** Colours as 0 to 1 red, green, blue, and as CSS hex for the editor. */
export const MARK_RGB: Record<MarkColor, [number, number, number]> = { black: [0, 0, 0], blue: [0.1, 0.25, 0.62], red: [0.78, 0.16, 0.16] };
export const MARK_HEX: Record<MarkColor, string> = { black: '#000000', blue: '#1a409e', red: '#c72929' };

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const round = (n: number) => Math.round(n * 100_000) / 100_000;

/**
 * Reads the option's JSON back, keeping only well-formed marks: fractions kept on the page, known kinds, sizes and
 * colours, text cut to MAX_MARK_TEXT and at most MAX_MARKS marks. Text marks with no text and boxes with no size are
 * left out. Anything that is not a JSON list gives no marks.
 */
export function parseMarks(value: unknown): Mark[] {
  if (typeof value !== 'string' || value === '' || value.length > 2_000_000) return [];
  let list: unknown;
  try {
    list = JSON.parse(value);
  } catch {
    return [];
  }
  if (!Array.isArray(list)) return [];
  const out: Mark[] = [];
  for (const item of list.slice(0, MAX_MARKS)) {
    if (!item || typeof item !== 'object') continue;
    const m = item as Record<string, unknown>;
    const kind = MARK_KINDS.find((k) => k === m.kind);
    const page = Number(m.page);
    const nums = [m.x, m.y, m.w, m.h].map(Number);
    if (!kind || !Number.isInteger(page) || page < 1 || nums.some((n) => !Number.isFinite(n))) continue;
    let [x, y, w, h] = nums as [number, number, number, number];
    x = clamp01(x);
    y = clamp01(y);
    if (kind === 'line') {
      w = clamp01(x + w) - x;
      h = clamp01(y + h) - y;
      if (w === 0 && h === 0) continue;
    } else {
      w = Math.min(clamp01(w), 1 - x);
      h = Math.min(clamp01(h), 1 - y);
      if (w <= 0 || (kind !== 'text' && h <= 0)) continue;
    }
    const text = kind === 'text' && typeof m.text === 'string' ? m.text.slice(0, MAX_MARK_TEXT).replace(/\r\n?/g, '\n') : '';
    if (kind === 'text' && text.trim() === '') continue;
    out.push({
      page,
      kind,
      x,
      y,
      w,
      h,
      text,
      size: MARK_SIZES.find((s) => s === m.size) ?? 'm',
      color: MARK_COLORS.find((c) => c === m.color) ?? 'black',
    });
  }
  return out;
}

/** The option's value: JSON for the worker, or "" when there are no marks. */
export function marksValue(marks: readonly Mark[]): string {
  if (marks.length === 0) return '';
  return JSON.stringify(marks.map((m) => ({ ...m, x: round(m.x), y: round(m.y), w: round(m.w), h: round(m.h) })));
}

/** Where a new mark of a kind starts: near the top left, a little lower for each mark already on the page. */
export function newMark(kind: MarkKind, page: number, onPage: number, size: MarkSize, color: MarkColor): Mark {
  const step = (onPage % 10) * 0.04;
  const base = { page, kind, text: '', size, color: kind === 'white' ? ('black' as MarkColor) : color };
  switch (kind) {
    case 'text':
      return { ...base, x: 0.1 + step / 2, y: 0.1 + step, w: 0.4, h: 0.04 };
    case 'white':
      return { ...base, x: 0.1 + step / 2, y: 0.1 + step, w: 0.3, h: 0.05 };
    case 'box':
      return { ...base, x: 0.1 + step / 2, y: 0.1 + step, w: 0.3, h: 0.12 };
    default:
      return { ...base, x: 0.1 + step / 2, y: 0.15 + step, w: 0.4, h: 0 };
  }
}

/** Moves a mark by dx, dy (fractions) without letting any part leave the page. */
export function moveMark(m: Mark, dx: number, dy: number): Mark {
  const x0 = Math.min(m.x, m.x + m.w);
  const x1 = Math.max(m.x, m.x + m.w);
  const y0 = Math.min(m.y, m.y + m.h);
  const y1 = Math.max(m.y, m.y + m.h);
  const ddx = Math.min(1 - x1, Math.max(-x0, dx));
  const ddy = Math.min(1 - y1, Math.max(-y0, dy));
  return { ...m, x: m.x + ddx, y: m.y + ddy };
}

/** Smallest box side, as a fraction of the page. */
const MIN_SIDE = 0.01;

/**
 * Drags a corner of a box or text mark, or an end of a line ('a' is (x, y), 'b' is (x + w, y + h)), to the point
 * (px, py) in fractions. Boxes keep at least MIN_SIDE on each side, and every point stays on the page.
 */
export function dragHandle(m: Mark, handle: 'nw' | 'ne' | 'sw' | 'se' | 'a' | 'b', px: number, py: number): Mark {
  const x = clamp01(px);
  const y = clamp01(py);
  if (handle === 'a') return { ...m, x, y, w: m.x + m.w - x, h: m.y + m.h - y };
  if (handle === 'b') return { ...m, w: x - m.x, h: y - m.y };
  const left = handle === 'nw' || handle === 'sw';
  const top = handle === 'nw' || handle === 'ne';
  const right = m.x + m.w;
  const bottom = m.y + m.h;
  const x0 = left ? Math.min(x, right - MIN_SIDE) : m.x;
  const x1 = left ? right : Math.max(x, m.x + MIN_SIDE);
  const y0 = top ? Math.min(y, bottom - MIN_SIDE) : m.y;
  const y1 = top ? bottom : Math.max(y, m.y + MIN_SIDE);
  return { ...m, x: x0, y: y0, w: x1 - x0, h: m.kind === 'text' ? m.h : y1 - y0 };
}

export interface MarksCopy {
  /** The line under the editor once a page is drawn. */
  pageReady: (page: number) => string;
  /** How many marks there are, on this page and in all. */
  count: (onPage: number, all: number) => string;
  /** The accessible name of a mark on the page. */
  markName: (m: Mark) => string;
  /** Text shown in a text mark that has no text yet. */
  typeHere: string;
  /** Said when there is no room for another mark. */
  full: string;
}

/** What ToolShell calls: the same as an area picker, plus newFile when another PDF is chosen. */
export interface MarksEditor {
  setFile(file: Blob | null): void;
  wait(text: string): void;
  newFile(): void;
}

type Handle = 'nw' | 'ne' | 'sw' | 'se' | 'a' | 'b';
const SVG = 'http://www.w3.org/2000/svg';

export function mountMarks(field: HTMLElement, pageOf: () => number, copy: MarksCopy): MarksEditor {
  const doc = field.ownerDocument;
  const stage = field.querySelector<HTMLElement>('[data-marks-stage]')!;
  const img = doc.createElement('img');
  img.alt = stage.dataset.marksAlt ?? '';
  img.draggable = false;
  stage.prepend(img);
  // Lines are drawn in one SVG over the page; its user units are fractions of the page times 1000.
  const svg = doc.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'marks-lines');
  svg.setAttribute('viewBox', '0 0 1000 1000');
  svg.setAttribute('preserveAspectRatio', 'none');
  stage.append(svg);
  const empty = field.querySelector<HTMLElement>('[data-marks-empty]')!;
  const status = field.querySelector<HTMLElement>('[data-marks-count]')!;
  const hidden = field.querySelector<HTMLInputElement>('input[type="hidden"]')!;
  const addButtons = [...field.querySelectorAll<HTMLButtonElement>('[data-marks-add]')];
  const textBox = field.querySelector<HTMLTextAreaElement>('[data-marks-text]')!;
  const sizeSelect = field.querySelector<HTMLSelectElement>('[data-marks-size]')!;
  const colorSelect = field.querySelector<HTMLSelectElement>('[data-marks-color]')!;
  const deleteButton = field.querySelector<HTMLButtonElement>('[data-marks-delete]')!;
  const emptyText = empty.textContent;

  let url: string | null = null;
  let ready = false;
  let page = 1;
  let marks: Mark[] = [];
  let selected = -1;
  // The element drawn for each mark on the shown page, by its index in `marks`.
  const shown = new Map<number, { el: Element; ends?: [HTMLElement, HTMLElement] }>();

  const save = () => {
    hidden.value = marksValue(marks);
    const onPage = marks.filter((m) => m.page === page).length;
    status.textContent = ready || marks.length > 0 ? copy.count(onPage, marks.length) : '';
    for (const b of addButtons) b.disabled = !ready;
  };

  /** Font size and outline width in screen pixels for a mark, from the page as drawn now. */
  const scale = () => {
    const r = img.getBoundingClientRect();
    return Math.min(r.width, r.height) / A4_SHORT;
  };

  const place = (i: number) => {
    const m = marks[i]!;
    const item = shown.get(i);
    if (!item) return;
    if (m.kind === 'line') {
      const line = item.el as SVGLineElement;
      for (const l of [line, line.firstElementChild as SVGLineElement | null]) {
        if (!l) continue;
        l.setAttribute('x1', String(m.x * 1000));
        l.setAttribute('y1', String(m.y * 1000));
        l.setAttribute('x2', String((m.x + m.w) * 1000));
        l.setAttribute('y2', String((m.y + m.h) * 1000));
      }
      const [a, b] = item.ends!;
      a.style.left = `${m.x * 100}%`;
      a.style.top = `${m.y * 100}%`;
      b.style.left = `${(m.x + m.w) * 100}%`;
      b.style.top = `${(m.y + m.h) * 100}%`;
      return;
    }
    const el = item.el as HTMLElement;
    el.style.left = `${m.x * 100}%`;
    el.style.top = `${m.y * 100}%`;
    el.style.width = `${m.w * 100}%`;
    if (m.kind !== 'text') el.style.height = `${m.h * 100}%`;
  };

  /** Sizes that depend on how large the page is drawn: text size and outline width. */
  const restyle = () => {
    const s = scale();
    for (const [i, item] of shown) {
      const m = marks[i]!;
      if (m.kind === 'text') (item.el as HTMLElement).style.fontSize = `${TEXT_POINTS[m.size] * s}px`;
      else if (m.kind === 'box') (item.el as HTMLElement).style.borderWidth = `${Math.max(1, LINE_POINTS[m.size] * s)}px`;
      else if (m.kind === 'line') {
        const r = img.getBoundingClientRect();
        // The SVG is stretched to the page, so a width in its units is set from the page's drawn size.
        const units = (LINE_POINTS[m.size] * s * 1000) / Math.max(1, Math.min(r.width, r.height));
        (item.el as SVGLineElement).style.strokeWidth = String(Math.max(units, 1));
      }
      if (m.kind === 'text') {
        // Keep the height the text took on screen, so the box clamps and moves as it looks.
        const el = item.el as HTMLElement;
        const r = img.getBoundingClientRect();
        if (r.height > 0) m.h = Math.min(1 - m.y, el.getBoundingClientRect().height / r.height);
      }
    }
  };

  const selectMark = (i: number, focus: boolean) => {
    selected = i;
    for (const [k, item] of shown) {
      const on = k === i;
      if (item.el instanceof HTMLElement) item.el.classList.toggle('is-selected', on);
      else item.el.classList.toggle('is-selected', on);
      for (const e of item.ends ?? []) e.hidden = !on;
    }
    // The settings stay in place and are switched off when they do not apply, so the page never jumps under a drag.
    const m = marks[i];
    textBox.disabled = m?.kind !== 'text';
    sizeSelect.disabled = !m || m.kind === 'white';
    colorSelect.disabled = !m || m.kind === 'white';
    deleteButton.disabled = !m;
    if (!m) {
      textBox.value = '';
      return;
    }
    textBox.value = m.text;
    sizeSelect.value = m.size;
    if (m.kind !== 'white') colorSelect.value = m.color;
    if (focus) {
      const item = shown.get(i);
      (item?.el as HTMLElement | SVGElement | undefined)?.focus();
    }
  };

  /** Pointer dragging: on a mark moves it, on a handle resizes it or moves a line's end. */
  const startDrag = (i: number, handle: Handle | null, e: PointerEvent, target: Element) => {
    e.preventDefault();
    e.stopPropagation();
    selectMark(i, false);
    (shown.get(i)?.el as HTMLElement | SVGElement | undefined)?.focus();
    const r = img.getBoundingClientRect();
    const start = marks[i]!;
    const sx = e.clientX;
    const sy = e.clientY;
    target.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      const fx = (ev.clientX - r.left) / r.width;
      const fy = (ev.clientY - r.top) / r.height;
      marks[i] = handle ? dragHandle(start, handle, fx, fy) : moveMark(start, (ev.clientX - sx) / r.width, (ev.clientY - sy) / r.height);
      place(i);
    };
    const end = () => {
      target.removeEventListener('pointermove', move as EventListener);
      target.removeEventListener('pointerup', end);
      target.removeEventListener('pointercancel', end);
      restyle();
      save();
    };
    target.addEventListener('pointermove', move as EventListener);
    target.addEventListener('pointerup', end);
    target.addEventListener('pointercancel', end);
  };

  const keys = (i: number, e: KeyboardEvent) => {
    const m = marks[i]!;
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      remove(i);
      return;
    }
    const step = 0.01;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key] as [number, number] | undefined;
    if (!d) return;
    e.preventDefault();
    // Shift with the arrows: resize a box from its bottom right corner, or move the far end of a line.
    marks[i] = e.shiftKey
      ? m.kind === 'line'
        ? dragHandle(m, 'b', m.x + m.w + d[0], m.y + m.h + d[1])
        : dragHandle(m, 'se', m.x + m.w + d[0], m.y + m.h + d[1])
      : moveMark(m, d[0], d[1]);
    place(i);
    restyle();
    save();
  };

  const draw = () => {
    for (const item of shown.values()) {
      item.el.remove();
      for (const e of item.ends ?? []) e.remove();
    }
    shown.clear();
    if (!ready) return;
    marks.forEach((m, i) => {
      if (m.page !== page) return;
      if (m.kind === 'line') {
        const line = doc.createElementNS(SVG, 'line');
        line.setAttribute('class', 'mark-line');
        line.setAttribute('stroke', MARK_HEX[m.color]);
        line.setAttribute('tabindex', '0');
        line.setAttribute('role', 'button');
        line.setAttribute('aria-label', copy.markName(m));
        // A wide clear line on top, so a thin line is easy to grab.
        const hit = doc.createElementNS(SVG, 'line');
        hit.setAttribute('class', 'mark-line-hit');
        line.append(hit);
        svg.append(line);
        const ends = (['a', 'b'] as const).map((h) => {
          const end = doc.createElement('span');
          end.className = 'mark-end';
          end.hidden = true;
          end.addEventListener('pointerdown', (e) => startDrag(i, h, e, end));
          stage.append(end);
          return end;
        }) as [HTMLElement, HTMLElement];
        line.addEventListener('pointerdown', (e) => startDrag(i, null, e as PointerEvent, line));
        line.addEventListener('keydown', (e) => keys(i, e as KeyboardEvent));
        line.addEventListener('focus', () => selectMark(i, false));
        shown.set(i, { el: line, ends });
      } else {
        const el = doc.createElement('div');
        el.className = `mark mark-${m.kind}`;
        el.tabIndex = 0;
        el.setAttribute('role', 'button');
        el.setAttribute('aria-label', copy.markName(m));
        if (m.kind === 'text') {
          const t = doc.createElement('span');
          t.className = 'mark-words';
          t.textContent = m.text || copy.typeHere;
          t.classList.toggle('is-empty', !m.text);
          el.style.color = MARK_HEX[m.color];
          el.append(t);
        }
        if (m.kind === 'box') el.style.borderColor = MARK_HEX[m.color];
        for (const h of m.kind === 'text' ? (['se'] as const) : (['nw', 'ne', 'sw', 'se'] as const)) {
          const handle = doc.createElement('span');
          handle.className = 'region-handle';
          handle.dataset.handle = h;
          el.append(handle);
        }
        el.addEventListener('pointerdown', (e) => {
          const h = (e.target as HTMLElement).dataset.handle as Handle | undefined;
          startDrag(i, h ?? null, e, el);
        });
        el.addEventListener('keydown', (e) => keys(i, e));
        el.addEventListener('focus', () => selectMark(i, false));
        stage.append(el);
        shown.set(i, { el });
      }
      place(i);
    });
    restyle();
    selectMark(marks[selected]?.page === page ? selected : -1, false);
  };

  const remove = (i: number) => {
    marks.splice(i, 1);
    selected = -1;
    draw();
    save();
    stage.focus();
  };

  for (const b of addButtons) {
    b.addEventListener('click', () => {
      if (!ready) return;
      if (marks.length >= MAX_MARKS) {
        status.textContent = copy.full;
        return;
      }
      const kind = MARK_KINDS.find((k) => k === b.dataset.marksAdd) ?? 'text';
      const onPage = marks.filter((m) => m.page === page).length;
      marks.push(newMark(kind, page, onPage, MARK_SIZES.find((s) => s === sizeSelect.value) ?? 'm', MARK_COLORS.find((c) => c === colorSelect.value) ?? 'black'));
      selected = marks.length - 1;
      draw();
      save();
      if (kind === 'text') textBox.focus();
      else (shown.get(selected)?.el as HTMLElement | SVGElement | undefined)?.focus();
    });
  }

  textBox.addEventListener('input', () => {
    const m = marks[selected];
    if (!m || m.kind !== 'text') return;
    m.text = textBox.value.slice(0, MAX_MARK_TEXT);
    const item = shown.get(selected);
    const words = item?.el.querySelector('.mark-words');
    if (words) {
      words.textContent = m.text || copy.typeHere;
      words.classList.toggle('is-empty', !m.text);
      item!.el.setAttribute('aria-label', copy.markName(m));
    }
    restyle();
    save();
  });
  sizeSelect.addEventListener('change', () => {
    const m = marks[selected];
    if (!m) return;
    m.size = MARK_SIZES.find((s) => s === sizeSelect.value) ?? 'm';
    restyle();
    save();
  });
  colorSelect.addEventListener('change', () => {
    const m = marks[selected];
    if (!m || m.kind === 'white') return;
    m.color = MARK_COLORS.find((c) => c === colorSelect.value) ?? 'black';
    draw();
    save();
  });
  deleteButton.addEventListener('click', () => {
    if (marks[selected]) remove(selected);
  });
  // A press on the page itself, away from any mark, puts the selection down.
  stage.addEventListener('pointerdown', (e) => {
    if (e.target === stage || e.target === img || e.target === svg) selectMark(-1, false);
  });

  img.addEventListener('load', () => {
    ready = true;
    stage.hidden = false;
    empty.textContent = copy.pageReady(page);
    draw();
    save();
  });
  img.addEventListener('error', () => {
    ready = false;
    stage.hidden = true;
    save();
  });
  new ResizeObserver(() => {
    if (ready) restyle();
  }).observe(img);

  save();
  return {
    setFile(file) {
      if (url) URL.revokeObjectURL(url);
      url = null;
      ready = false;
      stage.hidden = true;
      empty.textContent = emptyText;
      draw();
      save();
      if (!file) {
        img.removeAttribute('src');
        return;
      }
      page = pageOf();
      url = URL.createObjectURL(file);
      img.src = url;
    },
    wait(text) {
      if (!ready) empty.textContent = text;
    },
    newFile() {
      marks = [];
      selectMark(-1, false);
      save();
    },
  };
}
