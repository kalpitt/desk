// The live half of ToolShell. It owns every button, message and state change on a tool page.
// Tools never touch the DOM: they give a definition and a worker.
import { copy, type ErrorContext } from '../site/copy.ts';
import { reportLink } from '../site/config.ts';
import { ToolError } from './errors.ts';
import { formatBytes, formatNumber, formatSaving } from './format.ts';
import { bigPreview, pageThumbs, PreviewQueue, readFields } from './previews.ts';
import { runJob } from './runner.ts';
import { droppedEntries, walkEntries } from './folders.ts';
import { cameraAvailable, mountCamera } from './camera.ts';
import { mountMarks } from './marks.ts';
import { mountRegion } from './region.ts';
import { readHeader } from './image-header.ts';
import { mountPageGrid } from './pagegrid.ts';
import { mountFormFields } from './formfields.ts';
import { mountSignature, type SignaturePad } from './signature.ts';
import { SIGNATURE_FONT } from './signature-fonts.ts';
import { fileName, plainName, topFolder } from './names.ts';
import { HANDOFF_HASH, takeFiles } from './handoff.ts';
import { onLaunchFiles } from './launch.ts';
import { presetFromSearch } from './preset.ts';
import { sniff, SNIFF_BYTES } from './sniff.ts';
import { mountWait } from './wait.ts';
import type { ErrorCode, JobInput, OptionValues, ToolDefinition, ToolResult } from './types.ts';
import { validateFiles, validateText } from './validate.ts';
import { entryName, uniqueNames, zipFiles } from './zip.ts';

/** Longest side of the page preview an area is picked on (OptionSpec 'region' with source 'preview'). */
const REGION_PREVIEW_PX = 1600;
/** Same pixel limit as the image tools: a bigger picture is not drawn on the page for an area picker. */
const MAX_PICTURE_PIXELS = 50_000_000;
/** Enough of a file to find a JPEG's size past large photo-data blocks. */
const PICTURE_HEAD_BYTES = 1024 * 1024;

type Stage = 'input' | 'busy' | 'result';

/** Wait this long before showing the busy stage (docs/design/wait-screen.md). */
const BUSY_DELAY_MS = 400;
/** Result files that get a picture preview. */
const PREVIEW_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
/** Most chosen files listed one by one. The rest are counted in one line. */
const MAX_ROWS = 200;

function q<T extends Element>(root: ParentNode, sel: string): T {
  const el = root.querySelector<T>(sel);
  if (!el) throw new Error(`ToolShell markup is missing ${sel}`);
  return el;
}

function opt<T extends Element>(root: ParentNode, sel: string): T | null {
  return root.querySelector<T>(sel);
}

export function mountToolShell(def: ToolDefinition, root: HTMLElement = q(document, '[data-tool-shell]')): void {
  const workerUrl = root.dataset.worker;
  if (!workerUrl) throw new Error('ToolShell markup is missing data-worker');

  const stages = {
    input: q<HTMLElement>(root, '[data-stage="input"]'),
    busy: q<HTMLElement>(root, '[data-stage="busy"]'),
    result: q<HTMLElement>(root, '[data-stage="result"]'),
  };
  // Generators (input kind 'none') run like live tools: on opening, on every option change, and on their own button.
  const generator = def.input.kind === 'none';
  const live = (def.input.kind === 'text' && def.input.live === true) || generator;
  // Live tools have no run or reset button: they run as the user types.
  const runBtn = live ? null : q<HTMLButtonElement>(root, '[data-run]');
  const cancelBtn = q<HTMLButtonElement>(root, '[data-cancel]');
  const resetBtn = live ? null : q<HTMLButtonElement>(root, '[data-reset]');
  const progress = q<HTMLProgressElement>(root, '[data-progress]');
  const status = q<HTMLElement>(root, '[data-status]');
  const error = q<HTMLElement>(root, '[data-error]');
  const report = q<HTMLElement>(root, '[data-report]');
  const reportLinkEl = q<HTMLAnchorElement>(root, '[data-report-link]');
  const resultHeading = q<HTMLElement>(root, '[data-result-heading]');
  const sizes = q<HTMLElement>(root, '[data-sizes]');
  const notice = q<HTMLElement>(root, '[data-notice]');
  const downloads = q<HTMLUListElement>(root, '[data-downloads]');
  const downloadAll = q<HTMLElement>(root, '[data-download-all]');
  const metrics = q<HTMLDListElement>(root, '[data-metrics]');
  const diffBox = q<HTMLElement>(root, '[data-diff]');
  const textOut = q<HTMLTextAreaElement>(root, '[data-text-output]');
  const textActions = q<HTMLElement>(root, '[data-text-actions]');
  const copyBtn = q<HTMLButtonElement>(root, '[data-copy]');
  const downloadText = q<HTMLAnchorElement>(root, '[data-download-text]');
  // Options live in the Options box, and large text options in their own box under the main text box.
  const optionBoxes = [...root.querySelectorAll<HTMLElement>('[data-options]')];
  const optionEl = <T extends Element>(id: string) => root.querySelector<T>(`#opt-${id}`);
  const fileInput = opt<HTMLInputElement>(root, '[data-file-input]');
  const folderInput = opt<HTMLInputElement>(root, '[data-folder-input]');
  const fileList = opt<HTMLUListElement>(root, '[data-file-list]');
  // The drop zone and the chosen files. With files it is a small card (docs/design/file-loaded.md).
  const intake = opt<HTMLElement>(root, '[data-intake]');
  const textInput = opt<HTMLTextAreaElement>(root, '[data-text-input]');
  const textFileInput = opt<HTMLInputElement>(root, '[data-text-file]');
  const textFileName = opt<HTMLElement>(root, '[data-text-file-name]');
  const textFileClear = opt<HTMLButtonElement>(root, '[data-text-file-clear]');
  // Area pickers (OptionSpec 'region') show the first chosen file, or a large preview of its first page.
  // The marks editor (OptionSpec 'marks') draws a chosen page the same way, so it is one of them.
  const regions = [...root.querySelectorAll<HTMLElement>('[data-region], [data-marks]')].map((f) => {
    const marks = f.dataset.marks !== undefined;
    const page = marks || f.dataset.regionSource === 'preview';
    // The number option that says which page to draw (Sign PDF, Annotate PDF), if any.
    const pageId = f.dataset.regionPage ?? f.dataset.marksPage;
    const pageInput = pageId ? root.querySelector<HTMLInputElement>(`#opt-${pageId}`) : null;
    let shownPage = 1;
    const pageNumber = () => {
      const n = Math.floor(Number(pageInput?.value ?? 1));
      return Number.isFinite(n) && n >= 1 ? n : 1;
    };
    return {
      page,
      pageInput,
      pageNumber,
      get shownPage() {
        return shownPage;
      },
      set shownPage(n: number) {
        shownPage = n;
      },
      picker: marks
        ? mountMarks(f, () => shownPage, {
            pageReady: copy.marksPageReady,
            count: copy.marksCount,
            markName: (m) => (m.kind === 'text' ? `${copy.marksName.text}: ${m.text || copy.marksTypeHere}` : copy.marksName[m.kind]),
            typeHere: copy.marksTypeHere,
            full: copy.marksFull,
          })
        : { ...mountRegion(f, page ? (w, h) => copy.regionPageSize(shownPage, w, h) : copy.regionSize), newFile: () => undefined },
    };
  });
  let regionFile: File | null = null;
  let regionDraw = 0;
  /** Draws the chosen page of the first file under a page area picker. A newer call wins over an older one. */
  const drawRegionPage = (r: (typeof regions)[number], file: File | null) => {
    const ticket = ++regionDraw;
    r.picker.setFile(null);
    if (!file || !fileInputDef) return;
    const n = r.pageNumber();
    r.shownPage = n;
    r.picker.wait(copy.regionDrawing(n));
    void bigPreview(workerUrl, fileInputDef, file, REGION_PREVIEW_PX, n).then((blob) => {
      // Another file or page may have been chosen while this one was drawn.
      if (ticket !== regionDraw || regionFile !== file) return;
      if (blob) r.picker.setFile(blob);
      else r.picker.wait(copy.regionNoPreview(n));
    });
  };
  for (const r of regions) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    r.pageInput?.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (regionFile && r.pageNumber() !== r.shownPage) drawRegionPage(r, regionFile);
      }, 300);
    });
  }
  /** A file chosen instead of text, for text tools that also take a file (TextInput.file). */
  let textFile: File | null = null;

  let files: File[] = [];
  /** Paths of files that came inside a dropped folder (FileInput.folders). Files from the folder picker carry their own. */
  const droppedPaths = new WeakMap<File, string>();
  const pathOf = (f: File) => droppedPaths.get(f) ?? (f.webkitRelativePath || f.name);
  // Files in the job that is running, for "File 2 of 4" on the wait screen.
  let jobFileCount = 0;
  const wait = mountWait(stages.busy, () => jobFileCount);
  let controller: AbortController | null = null;
  let running = false;
  let objectUrls: string[] = [];

  const show = (stage: Stage) => {
    for (const [name, el] of Object.entries(stages)) el.hidden = name !== stage;
    root.dataset.state = stage;
  };

  const say = (text: string) => {
    status.textContent = text;
  };
  // Page grids (OptionSpec 'pages') show every page of the first chosen file.
  const grids = [...root.querySelectorAll<HTMLElement>('[data-pages]')].map((f) =>
    mountPageGrid(f, { empty: copy.pagesEmpty, drawing: copy.pagesDrawing, failed: copy.pagesFailed, page: copy.pageName, summary: copy.pagesSummary }, say),
  );
  let gridJob: AbortController | null = null;
  // Form options (OptionSpec 'form') show the fields of the first chosen file.
  const forms = [...root.querySelectorAll<HTMLElement>('[data-form]')].map((f) =>
    mountFormFields(f, { empty: copy.formEmpty, reading: copy.formReading, none: copy.formNone, failed: copy.formFailed, count: copy.formCount, page: copy.formPage, noChoice: copy.formNoChoice }),
  );
  // Signature options: drawn, typed or chosen, read as one PNG when the job starts.
  const signatures = new Map<string, SignaturePad>(
    [...root.querySelectorAll<HTMLElement>('[data-signature]')].map((f) => [f.dataset.signature!, mountSignature(f, SIGNATURE_FONT)]),
  );

  const fail = (code: ErrorCode, fileIndex?: number, list: readonly File[] = files) => {
    const ctx: ErrorContext = { input: def.input, timeoutMs: def.timeoutMs };
    const name = fileIndex === undefined ? undefined : list[fileIndex]?.name;
    if (name !== undefined) ctx.fileName = name;
    say('');
    // With no connection, an unexplained failure is almost always the tool's code that could not be fetched:
    // it loads when the button is pressed, and only a tool saved on the device has a copy.
    error.textContent = code === 'failed' && !navigator.onLine ? copy.offlineFailed : copy.error(code, ctx);
    // An email link with the tool and the message filled in. Nothing is sent unless the visitor sends it.
    reportLinkEl.href = reportLink(def.name, error.textContent);
    report.hidden = false;
  };

  const clearError = () => {
    error.textContent = '';
    report.hidden = true;
  };

  const fileInputDef = def.input.kind === 'files' ? def.input : null;
  const canReorder = Boolean(fileInputDef?.multiple && fileInputDef.reorder);
  const previews =
    fileInputDef && def.preview ? new PreviewQueue(workerUrl, fileInputDef, (f) => updatePreview(f)) : null;
  /** List items by file, so a finished preview can fill in its own row without redrawing the list. */
  const rows = new Map<File, HTMLLIElement>();
  let dragFrom: number | null = null;

  const fillPreview = (li: HTMLLIElement, f: File) => {
    const p = previews?.get(f);
    const thumb = li.querySelector<HTMLElement>('.file-thumb');
    if (thumb && p?.url && !thumb.querySelector('img')) {
      const img = document.createElement('img');
      img.src = p.url;
      img.alt = '';
      img.decoding = 'async';
      // Dragged on its own, a thumbnail would reach a drop target as a picture file.
      img.draggable = false;
      thumb.replaceChildren(img);
    }
    const pages = li.querySelector<HTMLElement>('.file-pages');
    if (pages && p?.pages !== undefined) pages.textContent = copy.pages(p.pages);
  };

  const updatePreview = (f: File) => {
    const li = rows.get(f);
    if (li) fillPreview(li, f);
  };

  /** Move a file to a new position, keep focus on the control that moved it, and say where it went. */
  const moveFile = (from: number, to: number, focus?: 'up' | 'down') => {
    if (to < 0 || to >= files.length || from === to) return;
    const [f] = files.splice(from, 1);
    if (!f) return;
    files.splice(to, 0, f);
    renderFiles();
    say(copy.moved(f.name, to + 1, files.length));
    if (focus) {
      const li = rows.get(f);
      const want = li?.querySelector<HTMLButtonElement>(`[data-move="${focus}"]`);
      const other = li?.querySelector<HTMLButtonElement>(`[data-move="${focus === 'up' ? 'down' : 'up'}"]`);
      (want && !want.disabled ? want : other)?.focus();
    }
  };

  const button = (label: string, aria: string, onClick: () => void) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'button button-quiet';
    b.textContent = label;
    b.setAttribute('aria-label', aria);
    b.addEventListener('click', onClick);
    return b;
  };

  /**
   * Shows the chosen picture under an area picker. The page decodes it, so its size is read from its header first:
   * a picture past the image tools' pixel limit (or one whose header cannot be read) is never handed to the page.
   */
  const showPicture = async (r: (typeof regions)[number], file: File | null) => {
    if (!file) {
      r.picker.setFile(null);
      return;
    }
    let fits = false;
    try {
      const head = readHeader(await file.slice(0, PICTURE_HEAD_BYTES).arrayBuffer(), 0);
      fits = head.width * head.height <= MAX_PICTURE_PIXELS;
    } catch {
      fits = false;
    }
    if (regionFile !== file) return;
    if (fits) r.picker.setFile(file);
    else {
      r.picker.setFile(null);
      r.picker.wait(copy.regionTooBig);
    }
  };

  /** Files are on their way from the home page (src/shell/handoff.ts). */
  let arriving = false;
  /** All the chosen files came from the home page, and none was added or removed since. */
  let fromHome = false;

  /** Fewer files than a run needs: how many are missing (Merge PDF with one file). */
  const missingFiles = () => (files.length === 0 ? 0 : Math.max(0, (fileInputDef?.minFiles ?? 1) - files.length));
  const sayChosen = () => say([copy.selected(files.length), missingFiles() > 0 ? copy.needMore(missingFiles()) : ''].filter(Boolean).join(' '));

  /** No files: the big drop zone. Files: a small card, so the options and the button move up under it. */
  const renderIntake = () => {
    if (!intake || !fileInputDef) return;
    const n = files.length;
    const missing = missingFiles();
    const small = n > 0;
    intake.toggleAttribute('data-filled', small);
    // Files on their way: an empty card of the same size, so the page asks for nothing and does not jump (site.css).
    root.toggleAttribute('data-arriving', arriving && n === 0);
    intake.setAttribute('aria-busy', String(arriving && n === 0));
    intake.toggleAttribute('data-from-home', n > 0 && fromHome);
    const tag = q<HTMLElement>(intake, '[data-intake-tag]');
    tag.hidden = n === 0;
    tag.textContent = n === 0 ? '' : copy.fileCount(n);
    const choose = q<HTMLElement>(intake, '[data-choose]');
    choose.textContent = n === 0 ? copy.chooseFiles(fileInputDef) : fileInputDef.multiple ? copy.addFiles : copy.replaceFile;
    // The main button of the page while files are still needed, a quiet one after that.
    choose.classList.toggle('button-primary', !small || missing > 0);
    choose.classList.toggle('button-quiet', small && missing === 0);
    const folder = opt<HTMLElement>(intake, '[data-choose-folder]');
    if (folder) folder.textContent = n === 0 ? copy.chooseFolder : copy.addFolder;
    for (const b of [folder, opt<HTMLElement>(intake, '[data-camera-start]')]) b?.classList.toggle('button-quiet', small);
    const more = q<HTMLElement>(intake, '[data-intake-more]');
    more.hidden = missing === 0;
    more.textContent = missing === 0 ? '' : copy.needMore(missing);
  };

  const renderFiles = () => {
    renderIntake();
    const first = files[0] ?? null;
    if (first !== regionFile) {
      regionFile = first;
      gridJob?.abort();
      gridJob = null;
      for (const g of grids) g.reset(Boolean(first));
      for (const f of forms) f.reset(Boolean(first));
      if (first && fileInputDef && forms.length > 0) {
        const asked = first;
        void readFields(workerUrl, fileInputDef, first).then((found) => {
          if (regionFile === asked) for (const f of forms) f.show(found);
        });
      }
      if (first && fileInputDef && grids.length > 0) {
        const job = new AbortController();
        gridJob = job;
        void pageThumbs(workerUrl, fileInputDef, first, (page, pages, image) => {
          if (gridJob === job) for (const g of grids) g.thumb(page, pages, image);
        }, job.signal).then((ok) => {
          if (gridJob === job) for (const g of grids) g.done(ok);
        });
      }
      for (const r of regions) {
        r.picker.newFile();
        if (!r.page) {
          void showPicture(r, first);
          continue;
        }
        drawRegionPage(r, first);
      }
    }
    if (!fileList) return;
    rows.clear();
    const reorderable = canReorder && files.length > 1;
    fileList.dataset.reorder = String(reorderable);
    // A whole folder can hold thousands of files: the list shows the first ones and a count of the rest.
    const shown = reorderable || files.length <= MAX_ROWS ? files : files.slice(0, MAX_ROWS);
    const more = files.length - shown.length;
    const moreRow = document.createElement('li');
    moreRow.className = 'file-more';
    moreRow.textContent = copy.moreFiles(more);
    fileList.replaceChildren(
      ...shown.map((f, i) => {
        const li = document.createElement('li');
        rows.set(f, li);
        if (previews) {
          const thumb = document.createElement('span');
          thumb.className = 'file-thumb';
          thumb.setAttribute('aria-hidden', 'true');
          li.append(thumb);
        }
        const main = document.createElement('span');
        main.className = 'file-main';
        const name = document.createElement('span');
        name.className = 'file-name';
        name.textContent = pathOf(f);
        const meta = document.createElement('span');
        meta.className = 'file-meta';
        if (previews) {
          const pages = document.createElement('span');
          pages.className = 'file-pages';
          meta.append(pages);
        }
        const size = document.createElement('span');
        size.className = 'file-size';
        size.textContent = formatBytes(f.size);
        meta.append(size);
        main.append(name, meta);
        const actions = document.createElement('span');
        actions.className = 'file-actions';
        if (reorderable) {
          const up = button(copy.moveUpLabel, copy.moveUp(f.name), () => moveFile(files.indexOf(f), files.indexOf(f) - 1, 'up'));
          up.dataset.move = 'up';
          up.disabled = i === 0;
          const down = button(copy.moveDownLabel, copy.moveDown(f.name), () => moveFile(files.indexOf(f), files.indexOf(f) + 1, 'down'));
          down.dataset.move = 'down';
          down.disabled = i === files.length - 1;
          actions.append(up, down);
          // Drag and drop for a mouse. The buttons do the same for keyboards, screen readers and touch.
          li.draggable = true;
          li.addEventListener('dragstart', (e) => {
            dragFrom = files.indexOf(f);
            li.dataset.dragging = 'true';
            if (e.dataTransfer) {
              e.dataTransfer.effectAllowed = 'move';
              e.dataTransfer.setData('text/plain', String(dragFrom));
            }
          });
          li.addEventListener('dragend', () => {
            dragFrom = null;
            delete li.dataset.dragging;
          });
          li.addEventListener('dragover', (e) => {
            if (dragFrom === null) return;
            e.preventDefault();
            if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
          });
          li.addEventListener('drop', (e) => {
            if (dragFrom === null) return;
            e.preventDefault();
            e.stopPropagation();
            const from = dragFrom;
            dragFrom = null;
            moveFile(from, files.indexOf(f));
          });
        }
        const remove = button(copy.removeLabel, copy.remove(f.name), () => {
          const at = files.indexOf(f);
          if (at >= 0) files.splice(at, 1);
          previews?.remove(f);
          fromHome = false;
          // A message about the removed file would be left under an empty drop zone.
          clearError();
          renderFiles();
          sayChosen();
          fileInput?.focus();
        });
        actions.append(remove);
        li.append(main, actions);
        fillPreview(li, f);
        return li;
      }),
      ...(more > 0 ? [moreRow] : []),
    );
  };

  const addFiles = (incoming: FileList | readonly File[] | null, home = false) => {
    if (!incoming || incoming.length === 0 || def.input.kind !== 'files') return;
    clearError();
    const list = Array.from(incoming);
    const kept = def.input.multiple ? list : list.slice(0, 1);
    if (!def.input.multiple) for (const f of files) previews?.remove(f);
    fromHome = home && files.length === 0;
    files = def.input.multiple ? [...files, ...kept] : kept;
    previews?.add(kept);
    renderFiles();
    sayChosen();
  };

  const readOptions = async (): Promise<OptionValues> => {
    const values: OptionValues = {};
    for (const o of def.options) {
      const el = optionEl<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(o.id);
      if (o.type === 'signature') {
        values[o.id] = (await signatures.get(o.id)?.read()) ?? null;
        continue;
      }
      if (o.type === 'image') {
        // A hidden option (showIf) is not in use, so its picture is not sent.
        const file = el && !el.closest('[hidden]') ? (el as HTMLInputElement).files?.[0] : undefined;
        values[o.id] = file ? { name: file.name, type: file.type, bytes: file.size <= o.maxBytes ? await file.arrayBuffer() : new ArrayBuffer(0) } : null;
        continue;
      }
      if (!el) {
        values[o.id] = o.type === 'region' || o.type === 'pages' || o.type === 'form' || o.type === 'marks' ? '' : o.default;
        continue;
      }
      if (o.type === 'checkbox') values[o.id] = (el as HTMLInputElement).checked;
      else if (o.type === 'text') values[o.id] = el.value.slice(0, o.maxChars);
      else if (o.type === 'region') values[o.id] = /^\d+(,\d+){5}$/.test(el.value) ? el.value : '';
      else if (o.type === 'pages') values[o.id] = /^\d+(,\d+)*$/.test(el.value) ? el.value : '';
      else if (o.type === 'form') values[o.id] = el.value.length <= 2_000_000 ? el.value : '';
      else if (o.type === 'marks') values[o.id] = el.value.length <= 2_000_000 ? el.value : '';
      else if (o.type === 'color') values[o.id] = /^#[0-9a-f]{6}$/i.test(el.value) ? el.value.toLowerCase() : o.default;
      else if (o.type === 'number') {
        // An empty box means the default, not 0 (Number('') is 0, which would then become the smallest value).
        const n = el.value.trim() === '' ? Number.NaN : Number(el.value);
        values[o.id] = Number.isFinite(n) ? Math.min(o.max, Math.max(o.min, n)) : o.default;
      } else values[o.id] = o.choices.some((c) => c.value === el.value) ? el.value : o.default;
    }
    return values;
  };

  const releaseUrls = () => {
    for (const u of objectUrls) URL.revokeObjectURL(u);
    objectUrls = [];
  };

  /** "Download all as ZIP": the ZIP is only made when pressed, so a big batch does not take twice the memory up front. */
  const zipButton = (out: readonly { name: string; bytes: ArrayBuffer; blob?: Blob | undefined }[]): HTMLButtonElement => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'button';
    btn.textContent = copy.downloadAll;
    let url: string | null = null;
    btn.addEventListener('click', async () => {
      if (btn.disabled) return;
      try {
        if (!url) {
          btn.disabled = true;
          url = URL.createObjectURL(await zipFiles(out));
          objectUrls.push(url);
        }
        const a = document.createElement('a');
        a.href = url;
        a.download = plainName(def.stamp, 'zip');
        a.hidden = true;
        downloadAll.append(a);
        a.click();
        a.remove();
      } catch (err) {
        fail(err instanceof RangeError ? 'out-of-memory' : 'failed');
      } finally {
        btn.disabled = false;
      }
    });
    return btn;
  };

  /** One marked piece of a comparison. Text goes in with textContent only, never as HTML. */
  const diffPiece = (kind: 'same' | 'added' | 'removed', text: string): Node => {
    if (kind === 'same') return document.createTextNode(text);
    const el = document.createElement(kind === 'added' ? 'ins' : 'del');
    // Screen readers do not announce <ins> and <del>, so each piece says what it is.
    const label = document.createElement('span');
    label.className = 'visually-hidden';
    label.textContent = kind === 'added' ? copy.diffAdded : copy.diffRemoved;
    el.append(label, document.createTextNode(text));
    return el;
  };

  const renderDiff = (d: NonNullable<ToolResult['diff']>) => {
    const column = (heading: string | null, keep: (k: string) => boolean) => {
      const wrap = document.createElement('div');
      wrap.className = 'diff-column';
      if (heading) {
        const h = document.createElement('h3');
        h.textContent = heading;
        wrap.append(h);
      }
      const pre = document.createElement('pre');
      for (const p of d.parts) if (keep(p.kind)) pre.append(diffPiece(p.kind, p.text));
      wrap.append(pre);
      return wrap;
    };
    diffBox.dataset.layout = d.layout;
    if (d.layout === 'side-by-side') {
      diffBox.append(column(copy.diffFirst, (k) => k !== 'added'), column(copy.diffSecond, (k) => k !== 'removed'));
    } else diffBox.append(column(null, () => true));
  };

  /**
   * Fill the result area. Used by both normal and live runs. `sources` are the names of the chosen files, which go
   * into the download names (src/shell/names.ts); repeats get a number, so the list and the ZIP match.
   */
  const renderResult = (r: ToolResult, sources: readonly string[] = []) => {
    releaseUrls();
    downloads.replaceChildren();
    downloadAll.replaceChildren();
    metrics.replaceChildren();
    diffBox.replaceChildren();
    sizes.hidden = notice.hidden = downloads.hidden = downloadAll.hidden = metrics.hidden = textOut.hidden = textActions.hidden = diffBox.hidden = true;

    if (r.sizes) {
      sizes.textContent = copy.sizes(r.sizes.before, r.sizes.after, formatSaving(r.sizes.before, r.sizes.after));
      sizes.hidden = false;
    }
    if (r.notice) {
      notice.textContent = copy.notice[r.notice];
      notice.hidden = false;
    }
    if (r.files && r.files.length > 0) {
      const names = uniqueNames(r.files.map((f) => {
        // A file's own name (Extract ZIP): entryName drops folders, control characters and leading dots, and turns ".." into "file".
        if (f.name !== undefined) return entryName(f.name);
        const source = sources[f.from ?? 0];
        if (source === undefined) return plainName(def.stamp, f.ext);
        return fileName(f.folder ? topFolder(source) : source, def.stamp, f.ext, f.part);
      }));
      const named = r.files.map((f, i) => ({ ...f, name: names[i] as string }));
      for (const f of named) {
        // A large result arrives as a Blob, which the browser may keep on disk: it is linked as it is, never copied.
        const url = URL.createObjectURL(f.blob ?? new Blob([f.bytes], { type: f.type }));
        objectUrls.push(url);
        const li = document.createElement('li');
        const a = document.createElement('a');
        a.className = 'button button-primary';
        a.href = url;
        a.download = f.name;
        a.textContent = `${copy.download} ${f.name}`;
        const size = document.createElement('span');
        size.className = 'file-size';
        const after = f.blob?.size ?? f.bytes.byteLength;
        // With one file, the line above already says before, after and the saving: the file shows only its size.
        size.textContent =
          f.before === undefined || (r.sizes && named.length === 1)
            ? formatBytes(after)
            : `${formatBytes(after)}, ${copy.fileSaving(f.before, after, formatSaving(f.before, after))}`;
        li.append(a, size);
        // Pictures get a small preview, so the result can be seen before it is downloaded (QR codes, resized images).
        // Only types the browser shows as plain pictures; an SVG could carry script, so it is never previewed here.
        if (PREVIEW_TYPES.has(f.type)) {
          const img = document.createElement('img');
          img.className = 'result-preview';
          img.src = url;
          img.alt = copy.previewOf(f.name);
          // Shown only once the picture is drawn: a large photo takes a few seconds on a phone, and until then the
          // preview was an empty box. If it cannot be drawn, it stays hidden; the download is still there.
          img.hidden = true;
          li.append(img);
          img.decode().then(() => { img.hidden = false; }, () => undefined);
        }
        downloads.append(li);
      }
      if (r.files.length > 1) {
        downloadAll.replaceChildren(zipButton(named));
        downloadAll.hidden = false;
      }
      downloads.hidden = false;
    }
    if (r.metrics && r.metrics.length > 0) {
      for (const m of r.metrics) {
        const dt = document.createElement('dt');
        dt.textContent = m.label;
        const dd = document.createElement('dd');
        dd.textContent = formatNumber(m.value);
        metrics.append(dt, dd);
      }
      metrics.hidden = false;
    }
    if (r.diff) {
      renderDiff(r.diff);
      diffBox.hidden = false;
    }
    if (r.text !== undefined) {
      textOut.value = r.text;
      textOut.hidden = false;
      // Excel reads a CSV as UTF-8 only when it starts with this mark; without it ₹ and Hindi turn into junk letters.
      const mark = r.textExt === 'csv' ? '\uFEFF' : '';
      const url = URL.createObjectURL(new Blob([mark, r.text], { type: 'text/plain;charset=utf-8' }));
      objectUrls.push(url);
      const name = plainName(def.stamp, r.textExt ?? 'txt');
      downloadText.href = url;
      downloadText.download = name;
      downloadText.textContent = `${copy.download} ${name}`;
      textActions.hidden = false;
    }
  };

  // Tells the page the tool has been used, so it can offer to install it (src/app/app.ts).
  const markUsed = () => document.dispatchEvent(new Event('desk:used'));

  const showResult = (r: ToolResult, sources: readonly string[]) => {
    renderResult(r, sources);
    markUsed();
    show('result');
    say(copy.done);
    resultHeading.focus();
  };

  const run = async () => {
    // One job at a time: a second tap while files are still being read must not start a second worker.
    if (running || !runBtn) return;
    running = true;
    // aria-disabled, not disabled: a disabled button would drop keyboard focus to the page while the files are
    // read and during the short wait before the busy stage shows. The running flag already blocks a second run.
    runBtn.setAttribute('aria-disabled', 'true');
    try {
      await runOnce();
    } finally {
      running = false;
      runBtn.removeAttribute('aria-disabled');
    }
  };

  const runOnce = async () => {
    clearError();
    // Work on a snapshot, so a file dropped during the checks cannot skip them.
    const chosen = files.slice();
    let input: JobInput;
    try {
      if (def.input.kind === 'files') {
        await validateFiles(def.input, chosen);
        input = def.input.lazy
          ? { kind: 'blobs', files: chosen.map((f) => ({ path: pathOf(f), size: f.size, modified: f.lastModified, blob: f })) }
          : {
              kind: 'files',
              files: await Promise.all(chosen.map(async (f) => ({ name: f.name, type: f.type, bytes: await f.arrayBuffer() }))),
            };
      } else if (def.input.kind === 'text') {
        const text = textInput?.value ?? '';
        validateText(def.input, text);
        input = { kind: 'text', text };
      } else {
        input = { kind: 'none' };
      }
    } catch (err) {
      if (err instanceof ToolError) fail(err.code, err.fileIndex, chosen);
      // Reading the files can run out of memory on a phone: say so, rather than a vague failure.
      else fail(err instanceof RangeError ? 'out-of-memory' : 'failed');
      return;
    }

    const job = new AbortController();
    controller = job;
    previews?.pause();
    progress.removeAttribute('value');
    jobFileCount = input.kind === 'files' || input.kind === 'blobs' ? input.files.length : 0;
    let lastPct = -1;
    // Jobs that finish within BUSY_DELAY_MS go straight to the result: no flash of the wait screen, and no added delay.
    let busyShown = false;
    const showBusy = () => {
      busyShown = true;
      show('busy');
      say(lastPct < 25 ? copy.working : copy.workingPct(Math.floor(lastPct / 25) * 25));
      wait.start();
      if (lastPct >= 0) wait.progress(lastPct / 100);
      cancelBtn.focus();
    };
    const busyTimer = setTimeout(showBusy, BUSY_DELAY_MS);
    try {
      const result = await runJob(workerUrl, input, await readOptions(), {
        signal: job.signal,
        timeoutMs: def.timeoutMs,
        onProgress: (v, file) => {
          const pct = Math.round(v * 100);
          progress.value = pct;
          // Announce each 25% step passed (25, 50, 75, 100) so screen readers are not flooded, and only once the wait screen is up.
          if (busyShown && Math.floor(pct / 25) !== Math.floor(lastPct / 25)) say(copy.workingPct(Math.floor(pct / 25) * 25));
          lastPct = pct;
          if (busyShown) wait.progress(v, file);
        },
      });
      clearTimeout(busyTimer);
      wait.stop();
      showResult(result, chosen.map(pathOf));
    } catch (err) {
      clearTimeout(busyTimer);
      wait.stop();
      show('input');
      const code = err instanceof ToolError ? err.code : 'failed';
      if (code === 'cancelled') {
        say(copy.cancelled);
        runBtn?.focus();
      } else {
        fail(code, err instanceof ToolError ? err.fileIndex : undefined, chosen);
        runBtn?.focus();
      }
    } finally {
      if (controller === job) controller = null;
      previews?.resume();
    }
  };

  // Live tools: run a moment after the user stops typing. A newer run cancels the one before it,
  // and its worker is terminated, so only the latest text is ever shown.
  let liveTimer: ReturnType<typeof setTimeout> | undefined;
  let liveJob: AbortController | null = null;
  const runLive = async (auto = false) => {
    liveJob?.abort();
    liveJob = null;
    const text = textInput?.value ?? '';
    clearError();
    if (def.input.kind === 'files') return;
    const file = textFile;
    let input: JobInput;
    if (def.input.kind === 'none') {
      input = { kind: 'none' };
    } else if (file) {
      const max = def.input.file?.maxFileBytes ?? 0;
      if (file.size === 0 || file.size > max) {
        stages.result.hidden = true;
        fail(file.size === 0 ? 'empty-file' : 'too-big', 0, [file]);
        return;
      }
      if (def.input.file?.lazy) {
        input = { kind: 'blobs', files: [{ path: file.name, size: file.size, modified: file.lastModified, blob: file }] };
      } else {
        let bytes: ArrayBuffer;
        try {
          bytes = await file.arrayBuffer();
        } catch (err) {
          stages.result.hidden = true;
          fail(err instanceof RangeError ? 'out-of-memory' : 'damaged', 0, [file]);
          return;
        }
        input = { kind: 'files', files: [{ name: file.name, type: file.type, bytes }] };
      }
      // A newer run may have started while the file was read.
      if (textFile !== file) return;
    } else {
      if (text.length === 0) {
        stages.result.hidden = true;
        return;
      }
      if (text.length > def.input.maxChars) {
        stages.result.hidden = true;
        fail('too-long');
        return;
      }
      input = { kind: 'text', text };
    }
    const job = new AbortController();
    liveJob = job;
    try {
      const result = await runJob(workerUrl, input, await readOptions(), { signal: job.signal, timeoutMs: def.timeoutMs });
      if (liveJob !== job) return;
      renderResult(result);
      stages.result.hidden = false;
      // A generator's first result comes on its own when the page opens; that is not a use.
      if (!auto) markUsed();
    } catch (err) {
      if (liveJob !== job) return;
      const code = err instanceof ToolError ? err.code : 'failed';
      if (code === 'cancelled') return;
      stages.result.hidden = true;
      fail(code, file ? 0 : undefined, file ? [file] : files);
    } finally {
      if (liveJob === job) liveJob = null;
    }
  };
  const scheduleLive = () => {
    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => void runLive(), 200);
  };
  const setTextFile = (f: File | null) => {
    textFile = f;
    if (textFileName) textFileName.textContent = f ? copy.textFileChosen(f.name, f.size) : '';
    if (textFileClear) textFileClear.hidden = !f;
  };
  textFileInput?.addEventListener('change', () => {
    const f = textFileInput.files?.[0] ?? null;
    textFileInput.value = '';
    if (!f) return;
    setTextFile(f);
    void runLive();
  });
  textFileClear?.addEventListener('click', () => {
    setTextFile(null);
    textFileInput?.focus();
    void runLive();
  });
  if (live) {
    // Typing in the text box means the text is wanted again, not the file.
    textInput?.addEventListener('input', () => {
      if (textFile) setTextFile(null);
    });
    textInput?.addEventListener('input', scheduleLive);
    for (const box of optionBoxes) {
      box.addEventListener('input', scheduleLive);
      box.addEventListener('change', scheduleLive);
    }
  }

  copyBtn.addEventListener('click', () => {
    const done = () => say(copy.copied);
    const fallback = () => {
      textOut.focus();
      textOut.select();
      say(copy.copyFailed);
    };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(textOut.value).then(done, fallback);
    else fallback();
  });

  runBtn?.addEventListener('click', () => void run());
  cancelBtn.addEventListener('click', () => controller?.abort());
  /** Back to an empty input stage, as Start again does. */
  const startOver = () => {
    releaseUrls();
    files = [];
    previews?.clear();
    renderFiles();
    if (fileInput) fileInput.value = '';
    if (folderInput) folderInput.value = '';
    if (textInput) textInput.value = '';
    textOut.value = '';
    clearError();
    say('');
    show('input');
  };
  resetBtn?.addEventListener('click', () => {
    startOver();
    (fileInput ?? textInput ?? runBtn)?.focus();
  });

  // Use the camera (FileInput.camera): the frame the worker recognised becomes the one chosen file, and the tool runs.
  const cameraBox = opt<HTMLElement>(root, '[data-camera]');
  const cameraBtn = opt<HTMLButtonElement>(root, '[data-camera-start]');
  if (cameraBox && cameraBtn && fileInputDef?.camera && cameraAvailable()) {
    const camera = mountCamera(
      cameraBox,
      workerUrl,
      copy.camera,
      say,
      (file) => {
        startOver();
        addFiles([file]);
        void run();
      },
      (code) => {
        fail(code);
        cameraBtn.focus();
      },
    );
    cameraBtn.hidden = false;
    cameraBtn.addEventListener('click', () => {
      clearError();
      void camera.start();
    });
  }

  if (fileInput) {
    fileInput.addEventListener('change', () => {
      addFiles(fileInput.files);
      fileInput.value = '';
    });
  }
  if (folderInput) {
    // Files from the folder picker carry their path inside the folder (webkitRelativePath).
    folderInput.addEventListener('change', () => {
      addFiles(folderInput.files);
      folderInput.value = '';
    });
  }
  if (intake) {
    // Something dragged from this page itself (a file row, a page tile, a picture) is never a new file. Browsers hand
    // over a dragged picture as a file, so without this its small copy could replace the real one.
    let ownDrag = false;
    window.addEventListener('dragstart', () => (ownDrag = true), true);
    window.addEventListener('dragend', () => (ownDrag = false), true);
    // A moved row is redrawn, so its dragend never gets here: the drop ends the drag too, after the handlers below.
    window.addEventListener('drop', () => setTimeout(() => (ownDrag = false)), true);
    intake.addEventListener('dragover', (e) => {
      if (ownDrag) return;
      e.preventDefault();
      intake.dataset.over = 'true';
    });
    intake.addEventListener('dragleave', (e) => {
      if (!(e.relatedTarget instanceof Node && intake.contains(e.relatedTarget))) delete intake.dataset.over;
    });
    intake.addEventListener('drop', (e) => {
      if (ownDrag) return;
      e.preventDefault();
      delete intake.dataset.over;
      const entries = fileInputDef?.folders ? droppedEntries(e.dataTransfer) : null;
      if (!entries) {
        addFiles(e.dataTransfer?.files ?? null);
        return;
      }
      // A dropped folder: walk it for its files and their paths. One more file than the limit is enough to say "too many".
      walkEntries(entries, fileInputDef?.maxFiles ?? 0).then(
        (found) => {
          for (const d of found) droppedPaths.set(d.file, d.path);
          addFiles(found.map((d) => d.file));
        },
        () => fail('failed'),
      );
    });
  }
  // A file dropped anywhere else would make the browser navigate away from the page.
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => e.preventDefault());
  // Keep download links working when the page is restored from the back/forward cache.
  window.addEventListener('pagehide', (e) => {
    if (!e.persisted) {
      releaseUrls();
      previews?.clear();
    }
  });

  // Options set by the address (src/shell/preset.ts), before sliders and showIf read them.
  for (const [id, v] of presetFromSearch(def.options, location.search)) {
    const el = optionEl<HTMLInputElement | HTMLSelectElement>(id);
    if (!el) continue;
    if (typeof v === 'boolean') (el as HTMLInputElement).checked = v;
    else el.value = String(v);
  }

  // Sliders show their value next to them.
  for (const o of def.options) {
    if (o.type !== 'number' || !o.slider) continue;
    const el = optionEl<HTMLInputElement>(o.id);
    const out = el?.parentElement?.querySelector<HTMLOutputElement>('[data-slider-value]');
    if (!el || !out) continue;
    const update = () => {
      out.textContent = `${formatNumber(Number(el.value))}${o.unit ? ` ${o.unit}` : ''}`;
    };
    el.addEventListener('input', update);
    update();
  }
  // Options that only apply in one mode (OptionSpec.showIf).
  const dependents = [...root.querySelectorAll<HTMLElement>('[data-options] [data-show-if]')];
  const applyShowIf = () => {
    for (const field of dependents) {
      const ctl = optionEl<HTMLSelectElement>(field.dataset.showIf ?? '');
      field.hidden = ctl?.value !== field.dataset.showIfValue;
    }
  };
  if (dependents.length > 0) {
    for (const box of optionBoxes) box.addEventListener('change', applyShowIf);
    applyShowIf();
  }

  show('input');
  // A live tool whose text box was filled before the script loaded (or kept by the browser) shows its result at once.
  if (live && textInput && textInput.value.length > 0) void runLive(true);
  // A generator shows a first result straight away, and makes a new one on its button.
  if (generator) {
    root.querySelector<HTMLButtonElement>('[data-again]')?.addEventListener('click', () => {
      say(copy.generated);
      void runLive();
    });
    void runLive(true);
  }
  // Files chosen on the home page (src/shell/handoff.ts): taken once, then the address loses its mark, so a reload or
  // a visit from history does not look again. They go through the same paths as files chosen here.
  // From here on ToolShell says whether files are on their way (data-arriving), not the early mark that
  // src/shell/handoff-mark.ts put on the page before it was drawn.
  root.dataset.settled = '';
  if (location.hash === HANDOFF_HASH) {
    history.replaceState(history.state, '', location.pathname + location.search);
    // The card waits for the files from the start, so the page never asks for a file that is already on its way.
    arriving = true;
    renderIntake();
    void takeFiles(def.slug)
      .then(useHandedFiles)
      .finally(() => {
        root.dataset.ready = 'true';
      });
  } else {
    root.dataset.ready = 'true';
  }
  // Files opened with the installed app from the computer's menus (src/shell/launch.ts) go the same way.
  onLaunchFiles((handed) => void useHandedFiles(handed));

  async function useHandedFiles(handed: File[]): Promise<void> {
    arriving = false;
    renderIntake();
    // A file chosen here while the others were on their way is the newer choice. Tools that take several keep both.
    if (files.length > 0 && (handed.length === 0 || (def.input.kind === 'files' && !def.input.multiple))) return;
    if (handed.length === 0) {
      say('');
      error.textContent = copy.handoffMissing;
      return;
    }
    if (def.input.kind === 'files') {
      addFiles(handed, true);
      // Say at once if a file will not do (wrong type, too big), instead of after the button is pressed.
      // Too few is not a problem yet: the user can add more.
      try {
        await validateFiles(def.input, files);
      } catch (err) {
        const code = err instanceof ToolError ? err.code : 'failed';
        if (code !== 'too-few') fail(code, err instanceof ToolError ? err.fileIndex : undefined);
      }
      return;
    }
    if (def.input.kind !== 'text' || !textInput) return;
    const f = handed[0]!;
    if (def.input.file) {
      setTextFile(f);
      void runLive();
      return;
    }
    // A text tool without a file option gets the file's text in its box, if it is text.
    // A character takes at most 4 bytes in UTF-8, so a bigger file is too long before it is read.
    if (f.size > def.input.maxChars * 4) {
      fail('too-long');
      return;
    }
    if (sniff(new Uint8Array(await f.slice(0, SNIFF_BYTES).arrayBuffer())) !== 'text') {
      say('');
      error.textContent = copy.handoffNotText;
      return;
    }
    textInput.value = await f.text();
    say(copy.handoffText(f.name));
    if (live) void runLive();
  }
}
