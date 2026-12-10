// Previews of chosen files (for example the first page of a PDF), made by the tool's own worker.
// One file at a time in one worker, so a hundred files cannot flood the device. A preview that is slow
// or fails is skipped: it never blocks the real job, and the worker is stopped and replaced.
import { sniff, SNIFF_BYTES } from './sniff.ts';
import { workerScriptUrl } from './trusted.ts';
import { cleanFields } from './formfields.ts';
import type { FileInput, FormField, PreviewImageType, PreviewResult, ToMain, ToWorker } from './types.ts';

export interface Preview {
  /** blob: URL of the preview image. Revoked by the queue when the file is removed. */
  url?: string;
  pages?: number;
}

export interface PreviewOptions {
  /** Time limit for one file's preview. */
  timeoutMs?: number;
}

const IMAGE_TYPES: ReadonlySet<PreviewImageType> = new Set(['image/png', 'image/jpeg', 'image/webp']);
/** A preview is a thumbnail: anything bigger than this is not one, so it is dropped. */
const MAX_IMAGE_BYTES = 2_000_000;
/** A large preview (the picture an area is picked on) may be bigger, but not without limit. */
const MAX_BIG_IMAGE_BYTES = 8_000_000;
const MAX_PAGES = 1_000_000;

/** Keep only what ToolShell can safely show. The worker's answer is checked like any other input. */
export function cleanPreview(r: unknown, maxImageBytes = MAX_IMAGE_BYTES): { image?: { bytes: ArrayBuffer; type: PreviewImageType }; pages?: number } {
  const out: { image?: { bytes: ArrayBuffer; type: PreviewImageType }; pages?: number } = {};
  if (typeof r !== 'object' || r === null) return out;
  const { image, pages } = r as PreviewResult;
  if (typeof pages === 'number' && Number.isInteger(pages) && pages >= 0 && pages <= MAX_PAGES) out.pages = pages;
  if (
    image &&
    image.bytes instanceof ArrayBuffer &&
    image.bytes.byteLength > 0 &&
    image.bytes.byteLength <= maxImageBytes &&
    IMAGE_TYPES.has(image.type)
  ) {
    out.image = { bytes: image.bytes, type: image.type };
  }
  return out;
}

export class PreviewQueue {
  private readonly workerUrl: string;
  private readonly input: FileInput;
  private readonly onChange: (file: File) => void;
  private readonly timeoutMs: number;
  private readonly waiting: File[] = [];
  private readonly done = new Map<File, Preview>();
  private worker: Worker | null = null;
  private current: { file: File; finish: () => void } | null = null;
  private paused = false;

  constructor(workerUrl: string, input: FileInput, onChange: (file: File) => void, { timeoutMs = 15_000 }: PreviewOptions = {}) {
    this.workerUrl = workerUrl;
    this.input = input;
    this.onChange = onChange;
    this.timeoutMs = timeoutMs;
  }

  /** The finished preview of a file, if there is one yet. */
  get(file: File): Preview | undefined {
    return this.done.get(file);
  }

  add(files: readonly File[]): void {
    this.waiting.push(...files);
    void this.pump();
  }

  remove(file: File): void {
    const i = this.waiting.indexOf(file);
    if (i >= 0) this.waiting.splice(i, 1);
    if (this.current?.file === file) this.current.finish();
    const p = this.done.get(file);
    if (p?.url) URL.revokeObjectURL(p.url);
    this.done.delete(file);
  }

  clear(): void {
    this.waiting.length = 0;
    this.current?.finish();
    for (const p of this.done.values()) if (p.url) URL.revokeObjectURL(p.url);
    this.done.clear();
    this.stopWorker();
  }

  /** Stop making previews while the real job runs, so the two never compete for memory. */
  pause(): void {
    this.paused = true;
    // The file being previewed goes back to the front of the line, to be done after the job.
    if (this.current) this.waiting.unshift(this.current.file);
    this.current?.finish();
    this.stopWorker();
  }

  resume(): void {
    this.paused = false;
    void this.pump();
  }

  private stopWorker(): void {
    this.worker?.terminate();
    this.worker = null;
  }

  private async pump(): Promise<void> {
    if (this.current || this.paused) return;
    const file = this.waiting.shift();
    if (!file) {
      // Nothing left to do: free the worker and whatever its libraries hold.
      this.stopWorker();
      return;
    }
    let settle!: () => void;
    const finished = new Promise<void>((r) => (settle = r));
    let over = false;
    this.current = {
      file,
      finish: () => {
        if (over) return;
        over = true;
        settle();
      },
    };
    try {
      await this.previewOne(file, finished, () => over);
    } finally {
      this.current?.finish();
      this.current = null;
      void this.pump();
    }
  }

  private async previewOne(file: File, finished: Promise<void>, isOver: () => boolean): Promise<void> {
    if (file.size === 0 || file.size > this.input.maxFileBytes) return;
    const head = new Uint8Array(await file.slice(0, SNIFF_BYTES).arrayBuffer());
    const kind = sniff(head);
    if (kind === 'unknown' || !this.input.accepts.includes(kind) || isOver()) return;
    const bytes = await file.arrayBuffer();
    if (isOver()) return;

    let worker = this.worker;
    if (!worker) {
      try {
        worker = new Worker(workerScriptUrl(this.workerUrl), { type: 'module', name: 'desk-preview' });
      } catch {
        return;
      }
      this.worker = worker;
    }
    const answer = new Promise<ToMain | null>((resolve) => {
      // Only a preview answer counts. Libraries inside the worker may post messages of their own
      // (pdf.js announces itself when it loads), and those must not be taken for the answer.
      worker.onmessage = (e: MessageEvent<ToMain>) => {
        const type = (e.data as { type?: unknown } | null)?.type;
        if (type === 'preview-done' || type === 'preview-error') resolve(e.data);
      };
      worker.onerror = (e) => {
        e.preventDefault();
        resolve(null);
      };
      worker.onmessageerror = () => resolve(null);
    });
    const msg: ToWorker = { type: 'preview', file: { name: file.name, type: file.type, bytes } };
    worker.postMessage(msg, [bytes]);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<'late'>((r) => (timer = setTimeout(() => r('late'), this.timeoutMs)));
    const got = await Promise.race([answer, late, finished.then(() => 'stopped' as const)]);
    clearTimeout(timer);

    if (got === 'late' || got === 'stopped' || got === null || got.type !== 'preview-done') {
      // A stuck or crashed worker is replaced; a clean "no preview" answer keeps it.
      if (got !== null && typeof got === 'object' && got.type === 'preview-error') return;
      if (this.worker === worker) this.stopWorker();
      return;
    }
    if (isOver()) return;
    const clean = cleanPreview(got.result);
    const preview: Preview = {};
    if (clean.pages !== undefined) preview.pages = clean.pages;
    if (clean.image) preview.url = URL.createObjectURL(new Blob([clean.image.bytes], { type: clean.image.type }));
    if (preview.url === undefined && preview.pages === undefined) return;
    this.done.set(file, preview);
    this.onChange(file);
  }
}

/**
 * One large preview of a file (for an area picker: Crop PDF draws its box on page 1), from a worker of its own that
 * stops as soon as it answers. Resolves to null when there is no preview, it fails or it takes too long.
 */
export async function bigPreview(workerUrl: string, input: FileInput, file: File, size: number, page = 1, timeoutMs = 30_000): Promise<Blob | null> {
  if (file.size === 0 || file.size > input.maxFileBytes) return null;
  const head = new Uint8Array(await file.slice(0, SNIFF_BYTES).arrayBuffer());
  const kind = sniff(head);
  if (kind === 'unknown' || !input.accepts.includes(kind)) return null;
  const bytes = await file.arrayBuffer();
  let worker: Worker;
  try {
    worker = new Worker(workerScriptUrl(workerUrl), { type: 'module', name: 'desk-preview' });
  } catch {
    return null;
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const got = await new Promise<ToMain | null>((resolve) => {
      timer = setTimeout(() => resolve(null), timeoutMs);
      worker.onmessage = (e: MessageEvent<ToMain>) => {
        const type = (e.data as { type?: unknown } | null)?.type;
        if (type === 'preview-done' || type === 'preview-error') resolve(e.data);
      };
      worker.onerror = (e) => {
        e.preventDefault();
        resolve(null);
      };
      worker.onmessageerror = () => resolve(null);
      const msg: ToWorker = { type: 'preview', file: { name: file.name, type: file.type, bytes }, size, page };
      worker.postMessage(msg, [bytes]);
    });
    if (got?.type !== 'preview-done') return null;
    const clean = cleanPreview(got.result, MAX_BIG_IMAGE_BYTES);
    return clean.image ? new Blob([clean.image.bytes], { type: clean.image.type }) : null;
  } finally {
    clearTimeout(timer);
    worker.terminate();
  }
}

/** Most page pictures a page grid takes from a worker; more is not a real document. */
const MAX_GRID_PAGES = 10_000;

/**
 * Pictures of every page of one file, for a page grid (Organize pages), from a worker of its own. `onThumb` gets each
 * page as it is drawn: its number, the page count, and a picture unless that page could not be drawn. Resolves true
 * when every page came, false when the file could not be opened, a page took too long, or `signal` stopped it.
 */
export async function pageThumbs(
  workerUrl: string,
  input: FileInput,
  file: File,
  onThumb: (page: number, pages: number, image: Blob | null) => void,
  signal: AbortSignal,
  pageTimeoutMs = 15_000,
): Promise<boolean> {
  if (file.size === 0 || file.size > input.maxFileBytes) return false;
  const head = new Uint8Array(await file.slice(0, SNIFF_BYTES).arrayBuffer());
  const kind = sniff(head);
  if (kind === 'unknown' || !input.accepts.includes(kind) || signal.aborted) return false;
  const bytes = await file.arrayBuffer();
  if (signal.aborted) return false;
  let worker: Worker;
  try {
    worker = new Worker(workerScriptUrl(workerUrl), { type: 'module', name: 'desk-preview' });
  } catch {
    return false;
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await new Promise<boolean>((resolve) => {
      let expected = 1;
      // The first page may take longer: the whole file is parsed first.
      const arm = (ms: number) => {
        clearTimeout(timer);
        timer = setTimeout(() => resolve(false), ms);
      };
      arm(pageTimeoutMs * 2);
      signal.addEventListener('abort', () => resolve(false), { once: true });
      worker.onmessage = (e: MessageEvent<ToMain>) => {
        const msg = e.data as ToMain | null;
        if (msg?.type === 'thumbs-done') resolve(true);
        else if (msg?.type === 'preview-error') resolve(false);
        else if (msg?.type === 'thumb') {
          const { page, pages } = msg;
          // Pages come in order, once each: anything else is not a real answer.
          if (page !== expected || !Number.isInteger(pages) || pages < page || pages > MAX_GRID_PAGES) {
            resolve(false);
            return;
          }
          expected++;
          arm(pageTimeoutMs);
          const clean = cleanPreview({ image: msg.image });
          onThumb(page, pages, clean.image ? new Blob([clean.image.bytes], { type: clean.image.type }) : null);
        }
      };
      worker.onerror = (e) => {
        e.preventDefault();
        resolve(false);
      };
      worker.onmessageerror = () => resolve(false);
      const msg: ToWorker = { type: 'thumbs', file: { name: file.name, type: file.type, bytes } };
      worker.postMessage(msg, [bytes]);
    });
  } finally {
    clearTimeout(timer);
    worker.terminate();
  }
}

/** The fillable fields of a form (Fill PDF form), read by a worker of its own; null when it could not be read. */
export async function readFields(workerUrl: string, input: FileInput, file: File, timeoutMs = 30_000): Promise<FormField[] | null> {
  if (file.size === 0 || file.size > input.maxFileBytes) return null;
  const head = new Uint8Array(await file.slice(0, SNIFF_BYTES).arrayBuffer());
  const kind = sniff(head);
  if (kind === 'unknown' || !input.accepts.includes(kind)) return null;
  const bytes = await file.arrayBuffer();
  let worker: Worker;
  try {
    worker = new Worker(workerScriptUrl(workerUrl), { type: 'module', name: 'desk-preview' });
  } catch {
    return null;
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await new Promise<FormField[] | null>((resolve) => {
      timer = setTimeout(() => resolve(null), timeoutMs);
      worker.onmessage = (e: MessageEvent<ToMain>) => {
        const msg = e.data as ToMain | null;
        if (msg?.type === 'fields-done') resolve(cleanFields(msg.fields));
        else if (msg?.type === 'preview-error') resolve(null);
      };
      worker.onerror = (e) => {
        e.preventDefault();
        resolve(null);
      };
      worker.onmessageerror = () => resolve(null);
      const msg: ToWorker = { type: 'fields', file: { name: file.name, type: file.type, bytes } };
      worker.postMessage(msg, [bytes]);
    });
  } finally {
    clearTimeout(timer);
    worker.terminate();
  }
}
