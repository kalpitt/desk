// The contract between ToolShell and each tool (AGENTS.md rule 5).
// A tool supplies data (name, options, limits, page text) and a worker that does the processing.
// ToolShell owns layout, buttons, wording and errors.

export type Category = 'pdf' | 'images' | 'text' | 'developer' | 'security' | 'converters';

/**
 * File kinds ToolShell can recognise from the first bytes of a file (not from its name).
 * 'any' is for tools that take every file as it is without opening it (Create ZIP): no type check is made.
 */
export type FileKind = 'pdf' | 'png' | 'jpeg' | 'webp' | 'gif' | 'zip' | 'svg' | 'text' | 'any';

export interface FileInput {
  kind: 'files';
  accepts: readonly FileKind[];
  multiple: boolean;
  /** Fewest files a run needs, for example 2 for Merge PDF. Default 1. */
  minFiles?: number;
  maxFiles: number;
  maxFileBytes: number;
  maxTotalBytes: number;
  /** The order of the files matters: ToolShell lets the user reorder them (drag, or Move up / Move down). */
  reorder?: boolean;
  /** Whole folders can be chosen or dropped too. Each file then carries its path inside the folder. */
  folders?: boolean;
  /** Empty files are fine (they are copied as they are), instead of being refused. */
  allowEmpty?: boolean;
  /**
   * The files are not read into memory on the page. The worker gets { kind: 'blobs' } and reads each file in pieces,
   * so a run can take more data than fits in memory at once (Create ZIP).
   */
  lazy?: boolean;
  /**
   * A "Use the camera" button as well (QR code scanner). Frames go to the tool's worker, which needs a FrameHandler
   * (defineWorker's fifth argument). The first frame in which it finds something becomes the chosen file, and the
   * tool runs. Only pages whose Permissions-Policy allows the camera (public/_headers) can use it.
   */
  camera?: boolean;
}

export interface TextInput {
  kind: 'text';
  label: string;
  maxChars: number;
  /**
   * Run as the user types or changes an option, a moment after they stop (word counts, case changes).
   * The result shows under the text box; there is no run button, stamp or busy stage.
   * Every run is still a fresh worker with the time limit, and a newer run cancels an older one.
   */
  live?: boolean;
  /**
   * Also accept one file of any type instead of text (Base64, Hash generator). The job then gets
   * { kind: 'files' } with that one file. Only for live tools: choosing a file runs the tool at once.
   * With `lazy`, the file is not read on the page: the job gets { kind: 'blobs' } and the worker reads it in pieces
   * (Hash generator, up to 500 MB). Clearing the file or typing cancels a running job.
   */
  file?: { maxFileBytes: number; lazy?: boolean };
}

/**
 * No input at all: the tool makes something from its options alone (UUID generator, Password generator).
 * It runs when the page opens and whenever an option changes, like a live tool; the action button runs it again.
 * The worker gets { kind: 'none' }.
 */
export interface NoInput {
  kind: 'none';
}

/** Show an option only while a select option has a given value, for example a size box only in "By size" mode. */
export interface ShowIf {
  option: string;
  value: string;
}

export type OptionSpec = (
  | {
      type: 'select';
      id: string;
      label: string;
      choices: readonly { value: string; label: string }[];
      default: string;
    }
  | {
      type: 'number';
      id: string;
      label: string;
      min: number;
      max: number;
      step: number;
      default: number;
      unit?: string;
      /** Show a slider with its value next to it, instead of a number box. */
      slider?: boolean;
    }
  | { type: 'checkbox'; id: string; label: string; default: boolean }
  | {
      /** Text the user types, such as a search term or a pattern. Longer text is cut at maxChars. */
      type: 'text';
      id: string;
      label: string;
      default: string;
      maxChars: number;
      /**
       * A large box shown next to the main text box instead of among the options, for tools that need
       * two texts (Text compare: the original and the changed text).
       */
      multiline?: boolean;
      /** A password: the box hides what is typed and the browser never offers to save or fill it. Never kept anywhere. */
      secret?: boolean;
    }
  | {
      /**
       * One extra picture chosen next to the main files, such as a logo to stamp on them. The worker gets it as an
       * OptionImage and checks its type itself (ErrorCode 'bad-logo'); a file over maxBytes arrives with no bytes.
       */
      type: 'image';
      id: string;
      label: string;
      maxBytes: number;
    }
  | {
      /**
       * An area of the chosen picture, picked by dragging a box over it or by typing its position and size in pixels
       * (Crop image). The value is "left,top,width,height,pictureWidth,pictureHeight" in the picture's own pixels,
       * upright, or "" for the whole picture (read it with parseRegion or regionFractions from src/shell/region.ts).
       * `ratio` names a select option whose values are "free" or "W:H" (such as "16:9"); the box keeps that shape.
       * `source: 'preview'` draws the box on a large preview of the first chosen file instead of the file itself
       * (Crop PDF: page 1), made by the tool's preview handler; the tool needs `preview: true`.
       */
      type: 'region';
      id: string;
      label: string;
      ratio?: string;
      source?: 'file' | 'preview';
      /** With source 'preview': the id of a number option holding the page to draw (Sign PDF). Default page 1. */
      page?: string;
      /** Where the box starts, as fractions of the picture [left, top, width, height]. Default: the whole picture. */
      initial?: readonly [number, number, number, number];
    }
  | {
      /**
       * The fields of the PDF form in the first chosen file (Fill PDF form), read by the tool's worker (a FieldsHandler,
       * defineWorker's fourth argument) and shown as boxes to fill in. The value is JSON: {"field name": "text" or
       * true/false} for the fields that were changed, or "" when none was.
       */
      type: 'form';
      id: string;
      label: string;
    }
  | {
      /**
       * A signature (Sign PDF): drawn with a mouse, finger or pen, typed in a handwriting font, or chosen as a picture.
       * The worker gets an OptionImage: a PNG with a clear background cut to the ink, or null when there is none.
       */
      type: 'signature';
      id: string;
      label: string;
    }
  | {
      /**
       * A grid of every page of the first chosen file (Organize pages): drag pages or tick them and use the buttons to
       * move or delete them, with undo. The value is the new order as page numbers from 1, such as "3,1,2" (pages left
       * out are deleted), or "" when nothing changed; read it with parseOrder from src/shell/pagegrid.ts. The tool's
       * worker draws the pages: pass a ThumbsHandler as defineWorker's third argument.
       */
      type: 'pages';
      id: string;
      label: string;
    }
  | {
      /**
       * Text, white boxes, boxes and lines placed over a page of the first chosen PDF (Annotate PDF), with an editor
       * from src/shell/marks.ts. `page` names a number option holding the page to show; marks on other pages are kept.
       * The value is JSON (read it with parseMarks from src/shell/marks.ts), or "" when there are no marks.
       * The tool needs `preview: true`: its preview handler draws the page.
       */
      type: 'marks';
      id: string;
      label: string;
      page: string;
    }
  | {
      /** A colour picker. The value is always 6-digit hex such as #ffffff: anything else falls back to the default. */
      type: 'color';
      id: string;
      label: string;
      default: string;
    }
) & { showIf?: ShowIf };

/** An `image` option's picture: null when none was chosen. Bytes are empty when the file was over the option's limit. */
export type OptionImage = InputFile | null;

export type OptionValues = Record<string, string | number | boolean | OptionImage>;

export interface Question {
  q: string;
  a: string;
}

export interface ToolDefinition {
  /** Flat URL: /<slug>. Lowercase, hyphens only. Never change after launch. */
  slug: string;
  /** Tool name, used in the h1 and the breadcrumb. */
  name: string;
  category: Category;
  /** Word on the rubber stamp when the work is done, for example MERGED. */
  stamp: string;
  /** <title> text before " | Desk". */
  title: string;
  /** Meta description: facts only. */
  description: string;
  /** One-line lead under the h1, before the shared privacy line. */
  lead: string;
  /** Label of the main button, for example "Merge PDFs". */
  action: string;
  input: FileInput | TextInput | NoInput;
  options: readonly OptionSpec[];
  /** Hard time limit for one run, in milliseconds. The worker is stopped after this. */
  timeoutMs: number;
  /** Tool-specific page text (search-pages.md section 3). */
  howTo: readonly string[];
  whatHappens: readonly string[];
  privacyNote: string;
  questions: readonly Question[];
  related: readonly string[];
  /** The worker also makes a small preview of each chosen file (defineWorker's preview handler). */
  preview?: boolean;
  /** Built only for tests (DESK_TEST_TOOLS=1). Never shipped. */
  testOnly?: boolean;
}

export interface InputFile {
  name: string;
  type: string;
  bytes: ArrayBuffer;
}

export interface OutputFile {
  /** Extension without the dot, for example "pdf". ToolShell names the file (src/shell/names.ts). */
  ext: string;
  /**
   * Index of the chosen file this one was made from; its name goes into the download name. Default 0 (the first file).
   * -1 means it was made from all the chosen files together (a ZIP of them): it gets a plain name such as zipped-by-desk.zip.
   */
  from?: number;
  type: string;
  bytes: ArrayBuffer;
  /** Tells apart several files made from one original, such as "pages-1-3" for a part of a split PDF. Goes into the name. */
  part?: string;
  /** Size of the file this one was made from, for tools that give one file back per file in (ToolShell shows the saving). */
  before?: number;
  /**
   * The file's own name, used as is instead of a made-up one (ToolShell still drops folders and unsafe characters).
   * Only for files taken out of a ZIP, which keep their names (decided by Kalpit, 10 Dec).
   */
  name?: string;
  /** Named after the top folder of the `from` file's path instead of the file (photos/a.jpg -> photos-zipped-by-desk.zip). */
  folder?: boolean;
  /**
   * The file as a Blob, for results too big to hold in memory as one piece (Create ZIP). `bytes` is then empty.
   * The browser can keep a Blob on disk, so a 2 GB ZIP never has to sit in memory whole.
   */
  blob?: Blob;
}

/** Notices ToolShell knows how to word. Tools pick a code, never write their own text. */
export type NoticeCode = 'not-smaller' | 'barely-smaller' | 'photos-skipped' | 'target-missed' | 'identical' | 'nearly-identical' | 'invalid-input' | 'first-frame' | 'no-text' | 'left-out' | 'no-files' | 'cover-only' | 'not-locked' | 'turn-setting' | 'whole-picture' | 'whole-page' | 'weak-password' | 'no-changes' | 'viewer-font' | 'text-picture';

/** One piece of a comparison of two texts: unchanged, only in the second text, or only in the first. */
export interface DiffPart {
  kind: 'same' | 'added' | 'removed';
  text: string;
}

export interface ToolResult {
  files?: OutputFile[];
  /** Text result. ToolShell shows it with Copy and Download buttons. */
  text?: string;
  /** Extension for downloading `text`, without the dot. Default "txt". ToolShell names the file (src/shell/names.ts). */
  textExt?: string;
  metrics?: { label: string; value: number }[];
  /** A comparison of two texts. ToolShell shows removed and added text marked, inline or side by side. */
  diff?: { parts: DiffPart[]; layout: 'inline' | 'side-by-side' };
  sizes?: { before: number; after: number };
  notice?: NoticeCode;
}

/** A chosen file that is not read yet (FileInput.lazy). The worker reads `blob` in pieces. */
export interface LazyFile {
  /** The file's path inside a chosen folder, such as photos/2024/a.jpg, or just its name. */
  path: string;
  size: number;
  /** Last change time, in milliseconds since 1970. */
  modified: number;
  blob: Blob;
}

export type JobInput =
  | { kind: 'files'; files: InputFile[] }
  | { kind: 'blobs'; files: LazyFile[] }
  | { kind: 'text'; text: string }
  | { kind: 'none' };

export type ErrorCode =
  | 'no-input'
  | 'too-few'
  | 'empty-file'
  | 'empty-text'
  | 'wrong-type'
  | 'too-big'
  | 'too-big-total'
  | 'too-many'
  | 'too-long'
  | 'damaged'
  | 'locked'
  | 'too-complex'
  | 'bad-pattern'
  | 'bad-pages'
  | 'over-capacity'
  | 'zip-bomb'
  | 'bad-logo'
  | 'no-area'
  | 'no-characters'
  | 'no-signature'
  | 'no-marks'
  | 'no-fields'
  | 'cannot-flatten'
  | 'passwords-differ'
  | 'wrong-password'
  | 'camera-blocked'
  | 'no-camera'
  | 'timeout'
  | 'cancelled'
  | 'out-of-memory'
  | 'failed';

/** Image types a preview may use. ToolShell drops anything else. */
export type PreviewImageType = 'image/png' | 'image/jpeg' | 'image/webp';

/** A small preview of one chosen file: an image (for example the first page) and, for documents, the page count. */
export interface PreviewResult {
  image?: { bytes: ArrayBuffer; type: PreviewImageType };
  pages?: number;
}

/** One fillable field of a PDF form, as the form option shows it (Fill PDF form). */
export interface FormField {
  name: string;
  /** What people see as the field's name: its tooltip text when it has one, else its name. */
  label: string;
  kind: 'text' | 'checkbox' | 'radio' | 'dropdown' | 'list';
  value: string | boolean;
  /** Choices of a radio group, dropdown or list. */
  options?: string[];
  multiline?: boolean;
  maxLength?: number;
  readOnly?: boolean;
  /** Page the field is on, from 1, when known. */
  page?: number;
}

/** Messages between ToolShell (main thread) and a tool worker. */
export type ToMain =
  | { type: 'progress'; value: number; file?: number }
  | { type: 'done'; result: ToolResult }
  | { type: 'error'; code: ErrorCode; fileIndex?: number }
  | { type: 'preview-done'; result: PreviewResult }
  | { type: 'preview-error' }
  /** One page picture for a page grid (OptionSpec 'pages'); `image` is missing for a page that could not be drawn. */
  | { type: 'thumb'; page: number; pages: number; image?: PreviewResult['image'] }
  | { type: 'thumbs-done' }
  | { type: 'fields-done'; fields: FormField[] }
  | { type: 'frame-done'; found: boolean; /** The tool could not look at the frame at all, not just found nothing. */ failed?: boolean };

export type ToWorker =
  | { type: 'run'; input: JobInput; options: OptionValues }
  /** size: longest side of the preview image in pixels, for a large preview (an area picker); omitted for a thumbnail. */
  | { type: 'preview'; file: InputFile; size?: number; page?: number }
  /** Pictures of every page, one 'thumb' answer each, for a page grid. */
  | { type: 'thumbs'; file: InputFile }
  /** The fillable fields of a form, for the form option. */
  | { type: 'fields'; file: InputFile }
  /** One camera frame (FileInput.camera): does it hold what the tool looks for? */
  | { type: 'frame'; frame: ImageData };
