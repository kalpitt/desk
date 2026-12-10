// The page grid (OptionSpec type 'pages', Organize pages): a picture of every page of the chosen file, in a grid that
// can be reordered by dragging or with buttons, with ticked pages moved or deleted together and every step undoable.
// The value is the new page order, such as "3,1,2" (page numbers from 1; a page left out is deleted), or "" when
// nothing changed. Pictures are drawn by the tool's own worker (src/shell/previews.ts pageThumbs).

/** Move the ticked pages one place earlier (-1) or later (1), as a block where they touch. */
export function moveStep(order: readonly number[], picked: ReadonlySet<number>, dir: -1 | 1): number[] {
  const out = [...order];
  const indexes = out.map((_, i) => i);
  if (dir === 1) indexes.reverse();
  for (const i of indexes) {
    const j = i + dir;
    if (j < 0 || j >= out.length) continue;
    if (picked.has(out[i]!) && !picked.has(out[j]!)) [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Move the ticked pages to the start or the end, keeping their order. */
export function moveToEdge(order: readonly number[], picked: ReadonlySet<number>, edge: 'start' | 'end'): number[] {
  const moving = order.filter((p) => picked.has(p));
  const rest = order.filter((p) => !picked.has(p));
  return edge === 'start' ? [...moving, ...rest] : [...rest, ...moving];
}

/** Move pages so they sit just before `target` (or at the end when target is null), keeping their order. */
export function moveBefore(order: readonly number[], moving: ReadonlySet<number>, target: number | null): number[] {
  if (target !== null && moving.has(target)) return [...order];
  const block = order.filter((p) => moving.has(p));
  const rest = order.filter((p) => !moving.has(p));
  const at = target === null ? rest.length : rest.indexOf(target);
  if (at < 0) return [...order];
  return [...rest.slice(0, at), ...block, ...rest.slice(at)];
}

/** Leave out the ticked pages. Never all of them: a PDF needs at least one page. */
export function deletePicked(order: readonly number[], picked: ReadonlySet<number>): number[] {
  const out = order.filter((p) => !picked.has(p));
  return out.length === 0 ? [...order] : out;
}

/** The value for the worker: "" when the order is still 1, 2, 3 ... with nothing left out. */
export function orderValue(order: readonly number[], count: number): string {
  if (order.length === count && order.every((p, i) => p === i + 1)) return '';
  return order.join(',');
}

/** Reads a value back as 0-based page indexes for a file of `count` pages; null means every page as it is. */
export function parseOrder(value: unknown, count: number): number[] | null {
  if (typeof value !== 'string' || value === '') return null;
  if (!/^\d+(,\d+)*$/.test(value)) return null;
  const pages = value.split(',').map((n) => Number(n) - 1);
  const seen = new Set<number>();
  for (const p of pages) {
    if (p < 0 || p >= count || seen.has(p)) return null;
    seen.add(p);
  }
  return pages;
}

export interface PageGridText {
  empty: string;
  drawing: string;
  failed: string;
  page: (n: number) => string;
  summary: (kept: number, total: number, picked: number) => string;
}

export interface PageGrid {
  /** A new file was chosen (or none): the grid empties and says it is drawing. */
  reset(file: boolean): void;
  /** One page picture (or null when the page could not be drawn) arrived. */
  thumb(page: number, pages: number, image: Blob | null): void;
  /** Drawing ended; false when the file could not be shown. */
  done(ok: boolean): void;
}

type Act = 'earlier' | 'later' | 'start' | 'end' | 'delete' | 'undo';

export function mountPageGrid(field: HTMLElement, text: PageGridText, say: (s: string) => void): PageGrid {
  const doc = field.ownerDocument;
  const grid = field.querySelector<HTMLOListElement>('[data-pages-grid]')!;
  const status = field.querySelector<HTMLElement>('[data-pages-status]')!;
  const tools = field.querySelector<HTMLElement>('[data-pages-tools]')!;
  const hidden = field.querySelector<HTMLInputElement>('input[type="hidden"]')!;
  const buttons = new Map<Act, HTMLButtonElement>(
    [...field.querySelectorAll<HTMLButtonElement>('[data-pages-act]')].map((b) => [b.dataset.pagesAct as Act, b]),
  );
  let count = 0;
  let order: number[] = [];
  const picked = new Set<number>();
  let history: number[][] = [];
  const tiles = new Map<number, { li: HTMLLIElement; box: HTMLInputElement; frame: HTMLElement }>();
  const urls: string[] = [];
  let dragging: Set<number> | null = null;

  const summary = () => text.summary(order.length, count, picked.size);

  const sync = () => {
    hidden.value = count > 0 ? orderValue(order, count) : '';
    const none = picked.size === 0;
    for (const a of ['earlier', 'later', 'start', 'end'] as const) buttons.get(a)!.disabled = none;
    buttons.get('delete')!.disabled = none || picked.size >= order.length;
    buttons.get('undo')!.disabled = history.length === 0;
    if (count > 0) status.textContent = summary();
  };

  const render = () => {
    const focused = doc.activeElement;
    // Appending moves each tile into place; tiles of deleted pages are taken out.
    for (const t of tiles.values()) if (!order.includes(Number(t.li.dataset.page))) t.li.remove();
    for (const p of order) grid.append(tiles.get(p)!.li);
    if (focused instanceof HTMLElement && grid.contains(focused)) focused.focus();
    sync();
  };

  const change = (next: number[]) => {
    if (next.length === order.length && next.every((p, i) => p === order[i])) return;
    history.push(order);
    order = next;
    for (const p of [...picked]) if (!order.includes(p)) picked.delete(p);
    for (const [p, t] of tiles) t.box.checked = picked.has(p);
    render();
    say(summary());
  };

  const makeTiles = (pages: number) => {
    count = pages;
    order = Array.from({ length: pages }, (_, i) => i + 1);
    for (let p = 1; p <= pages; p++) {
      const li = doc.createElement('li');
      li.className = 'page-tile';
      li.dataset.page = String(p);
      li.draggable = true;
      const label = doc.createElement('label');
      const box = doc.createElement('input');
      box.type = 'checkbox';
      box.dataset.pagePick = '';
      const frame = doc.createElement('span');
      frame.className = 'page-frame';
      const name = doc.createElement('span');
      name.className = 'page-name';
      name.textContent = text.page(p);
      label.append(box, frame, name);
      li.append(label);
      box.addEventListener('change', () => {
        if (box.checked) picked.add(p);
        else picked.delete(p);
        li.dataset.picked = String(box.checked);
        sync();
      });
      tiles.set(p, { li, box, frame });
    }
    tools.hidden = false;
    render();
  };

  // Dragging: a ticked page drags every ticked page with it; an unticked one moves alone.
  grid.addEventListener('dragstart', (e) => {
    const li = (e.target as HTMLElement).closest<HTMLLIElement>('.page-tile');
    if (!li) return;
    const p = Number(li.dataset.page);
    dragging = picked.has(p) ? new Set(picked) : new Set([p]);
    e.dataTransfer?.setData('text/plain', '');
    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
  });
  const dropTarget = (e: DragEvent): { page: number | null } | null => {
    const li = (e.target as HTMLElement).closest<HTMLLIElement>('.page-tile');
    if (!li) return (e.target as HTMLElement).closest('[data-pages-grid]') ? { page: null } : null;
    const r = li.getBoundingClientRect();
    const p = Number(li.dataset.page);
    if (e.clientX < r.left + r.width / 2) return { page: p };
    const next = order[order.indexOf(p) + 1];
    return { page: next ?? null };
  };
  grid.addEventListener('dragover', (e) => {
    if (!dragging) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
  });
  grid.addEventListener('drop', (e) => {
    if (!dragging) return;
    e.preventDefault();
    const t = dropTarget(e);
    if (t) change(moveBefore(order, dragging, t.page));
    dragging = null;
  });
  grid.addEventListener('dragend', () => {
    dragging = null;
  });

  for (const [act, b] of buttons) {
    b.addEventListener('click', () => {
      if (act === 'undo') {
        const prev = history.pop();
        if (!prev) return;
        order = prev;
        render();
        say(summary());
        return;
      }
      if (picked.size === 0) return;
      if (act === 'earlier' || act === 'later') change(moveStep(order, picked, act === 'earlier' ? -1 : 1));
      else if (act === 'start' || act === 'end') change(moveToEdge(order, picked, act));
      else change(deletePicked(order, picked));
    });
  }

  const emptyText = text.empty;
  return {
    reset(file) {
      for (const u of urls.splice(0)) URL.revokeObjectURL(u);
      tiles.clear();
      grid.replaceChildren();
      picked.clear();
      history = [];
      order = [];
      count = 0;
      tools.hidden = true;
      hidden.value = '';
      status.textContent = file ? text.drawing : emptyText;
      sync();
    },
    thumb(page, pages, image) {
      if (count === 0) makeTiles(pages);
      const t = tiles.get(page);
      if (!t || !image) return;
      const url = URL.createObjectURL(image);
      urls.push(url);
      const img = doc.createElement('img');
      img.alt = '';
      img.draggable = false;
      img.src = url;
      t.frame.append(img);
    },
    done(ok) {
      if (!ok && count === 0) status.textContent = text.failed;
    },
  };
}
