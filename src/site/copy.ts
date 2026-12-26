// Every shared word on the site lives here (AGENTS.md rule 5 and "Voice").
// Plain, short, specific. No exclamation marks, no emoji, no "Oops", no fake numbers.
import { formatBytes, formatNumber } from '../shell/format.ts';
import type { ErrorCode, FileInput, FileKind, NoInput, NoticeCode, TextInput } from '../shell/types.ts';

export const KIND_LABEL: Record<FileKind, string> = {
  pdf: 'PDF',
  png: 'PNG',
  jpeg: 'JPG',
  webp: 'WebP',
  gif: 'GIF',
  zip: 'ZIP',
  svg: 'SVG',
  text: 'text',
  any: 'any',
};

export function listKinds(kinds: readonly FileKind[]): string {
  const labels = kinds.map((k) => KIND_LABEL[k]);
  if (labels.length <= 1) return labels.join('');
  return `${labels.slice(0, -1).join(', ')} or ${labels.at(-1)}`;
}

export const copy = {
  siteName: 'Desk',
  promise: 'Your files never leave your device.',
  runsHere: 'Runs on this device. Your files stay here.',
  homeLine: 'Drop a file on the desk.',
  homeFind: 'You will see the tools that can open it.',
  popular: 'Popular',
  // Find a tool on the home page (src/site/home.ts).
  findLabel: 'Find a tool',
  findResults: 'Matching tools',
  findPlaceholder: 'For example: shrink photo',
  findCount: (count: number) => (count === 1 ? '1 tool matches.' : `${formatNumber(count)} tools match.`),
  findPartial: 'No tool matches every word. These match some of them.',
  findNone: (query: string) => `No tool matches “${query}”. Try another word, or see all tools below.`,
  findShowAll: (count: number) => `Show all ${formatNumber(count)} matches`,
  findGap: {
    heic: "Desk can't open HEIC photos yet. Save the photo as JPG first.",
    office: "Desk can't open Word, Excel or PowerPoint files yet.",
    ocr: "Desk can't read text from scanned pages yet.",
    media: "Desk doesn't work with audio or video.",
  },
  ogImageAlt: 'Desk: everyday tools that run in your browser. Your files never leave your device.',
  footerBuilt: 'Built by Kalpit',
  footerRest: ' at his desk in Bengaluru',
  reportProblem: 'Report a problem',
  footerMore: 'More things Kalpit built with AI',
  // The file card on the home page (src/site/home.ts). Nothing is uploaded, so never say "uploaded".
  homeReading: 'Reading on this device',
  homeLocal: 'Read in this browser only. Your files stay on this device.',
  homeTag: (kind: FileKind) => `${kind === 'text' ? 'Text' : KIND_LABEL[kind]} file`,
  homeTagUnknown: 'Unknown type',
  homeTagMany: (count: number, kind: FileKind | null) => `${formatNumber(count)} ${kind ? `${kind === 'text' ? 'text' : KIND_LABEL[kind]} ` : ''}files`,
  homeManyTitle: (count: number) => `${formatNumber(count)} files`,
  homeKindUnknown: 'Unknown type',
  homeSizeAll: (bytes: number) => `${formatBytes(bytes)} in all`,
  homeMixed: (parts: string) => `Mixed: ${parts}`,
  homeMore: (count: number) => `and ${formatNumber(count)} more`,
  homeOpenWith: 'Open with',
  homeAlsoAny: 'Tools that take any file',
  homeShowAll: (count: number, kind: FileKind | null, many: boolean) =>
    `Show all ${formatNumber(count)} tools for ${kind ? `${kind === 'text' ? 'text' : KIND_LABEL[kind]} files` : many ? 'these files' : 'this file'}`,
  homeShowFewer: 'Show fewer',
  homeChange: 'Change file',
  homeChangeMany: 'Change files',
  homeNoTool: 'No tool here opens this type of file yet.',
  homeNoToolMany: 'No single tool opens all of these files together. Choose files of one type, or put them all in a ZIP.',
  homeReady: (what: string, many: boolean, count: number) =>
    `${what} ${many ? 'are' : 'is'} ready. ${count === 0 ? `No tool here opens ${many ? 'them all together' : 'it'} yet.` : `${formatNumber(count)} ${count === 1 ? 'tool' : 'tools'} can open ${many ? 'them' : 'it'}.`}`,
  homeOpening: (tool: string) => `Opening ${tool} with your file.`,
  handoffMissing: 'The file you chose on the home page did not reach this page. Some browsers block site storage, such as in some private windows. Choose the file again here.',
  handoffNotText: 'The file you chose on the home page is not plain text, so it was not put in the box. Paste the text or choose another file.',
  handoffText: (name: string) => `The text of ${name} is in the box.`,

  // The file card at the top of a tool once it has files (docs/design/file-loaded.md).
  replaceFile: 'Replace file',
  addFiles: 'Add more files',
  addFolder: 'Add a folder',
  fileCount: (n: number) => (n === 1 ? '1 file' : `${formatNumber(n)} files`),
  needMore: (n: number) => `Add at least ${formatNumber(n)} more ${n === 1 ? 'file' : 'files'}.`,

  // Installable apps (src/app/app.ts). The offer is a sheet shown on a tool page only after the tool has worked once.
  installLabel: 'Install as an app',
  installTitle: (tool: string) => `Use ${tool} often?`,
  installLead: 'Install it as an app on this device.',
  installPoints: (tool: string): readonly string[] => [`Opens straight to ${tool}, in its own window`, 'Works without internet once installed', 'Your files still never leave this device'],
  installButton: 'Install app',
  installLater: 'Not now',
  installClose: 'Close',
  installIosLead: 'Add it to your Home Screen.',
  installIosShare: 'Share',
  installIosAdd: 'Add to Home Screen',
  installStepTap: 'Tap',
  installStepIosShare: "in Safari's toolbar",
  installStepChoose: 'Choose',
  installMacLead: 'Add it to your Dock.',
  installMacFile: 'File',
  installMacFileWhere: 'in the menu bar',
  installMacAdd: 'Add to Dock',
  installManualNote: (tool: string) => `Then open ${tool} once from there while you are online. After that it works without internet.`,
  installInAppLead: (app: string | null, browser: string) =>
    `${app ? `You are in ${app}'s browser.` : 'You are in an app\'s own browser.'} To install it, tap ⋯ and open this page in ${browser}.`,
  offlineReady: (tool: string) => `Saved on this device. ${tool} now works without internet.`,
  offlineReadyDesk: 'Saved on this device. Desk opens without internet, and each tool is saved the first time you open it here.',
  offlineSaveFailed: 'This app could not be saved for use without internet. Open it again while you are online.',
  offlineFailed: 'You are offline, and this tool is not saved on this device yet. Connect to the internet, reload this page and try again. After that it works without internet.',
  offlineHeading: 'This page is not saved on this device',
  offlineLead: 'There is no internet connection, and this page has not been opened in the app before.',
  offlineHow: 'A tool opened once with internet, in this browser or as an installed app, works without internet. In the Desk app, each tool works without internet once you have opened it there.',

  chooseFiles: (input: FileInput) => (input.multiple ? 'Choose files' : 'Choose a file'),
  /** "or drop it here." Not shown on touch screens, which cannot drop files. */
  dropOnly: (input: FileInput) => (input.multiple ? 'or drop them here.' : 'or drop it here.'),
  kindsHint: (input: FileInput) =>
    input.accepts.includes('any') ? (input.folders ? 'Any type of file, and whole folders.' : 'Any type of file.') : `${listKinds(input.accepts)} only.`,
  dropHint: (input: FileInput) => `${copy.dropOnly(input)} ${copy.kindsHint(input)}`,
  fileLimits: (input: FileInput) =>
    input.multiple
      ? `Limits on this tool: ${(input.minFiles ?? 1) > 1 ? `${formatNumber(input.minFiles ?? 1)} to ${formatNumber(input.maxFiles)} files` : `${formatNumber(input.maxFiles)} files at most`}, each up to ${formatBytes(input.maxFileBytes)} and ${formatBytes(input.maxTotalBytes)} together.`
      : `Limit on this tool: ${formatBytes(input.maxFileBytes)} per file.`,
  textLimits: (input: TextInput) =>
    `Limit on this tool: ${formatNumber(input.maxChars)} characters${input.file ? `, or one file up to ${formatBytes(input.file.maxFileBytes)}` : ''}.`,
  chooseTextFile: 'Or choose a file',
  textFileChosen: (name: string, size: number) => `Using the file ${name} (${formatBytes(size)}) instead of the text box.`,
  remove: (name: string) => `Remove ${name}`,
  removeLabel: 'Remove',
  chooseFolder: 'Choose a folder',
  cameraStart: 'Use the camera',
  cameraStop: 'Stop the camera',
  cameraPlay: 'Show the camera',
  cameraLabel: 'Camera view',
  camera: {
    starting: 'Starting the camera. Your browser may ask you to allow it.',
    looking: 'Point the camera at the code, with its light border showing. Desk doesn\'t record video.',
    tapToStart: 'The camera is ready. Press Show the camera to start.',
    found: 'Found it. Reading the code now.',
  },
  regionEmpty: 'Choose a picture to see it here.',
  regionImage: 'The chosen picture',
  regionBox: 'Area to keep. Arrow keys move it; Shift with the arrow keys changes its size.',
  regionField: { x: 'From left', y: 'From top', w: 'Width', h: 'Height' },
  regionSize: (w: number, h: number) => `Picture size: ${formatNumber(w)} × ${formatNumber(h)} pixels.`,
  pagesEmpty: 'Choose a PDF to see its pages here.',
  pagesDrawing: 'Drawing the pages.',
  pagesFailed: 'The pages of this PDF could not be drawn, so they cannot be arranged here.',
  pagesHelp: 'Drag a page to its new place, or tick pages and use the buttons.',
  pageName: (n: number) => `Page ${formatNumber(n)}`,
  pagesSummary: (kept: number, total: number, picked: number) =>
    `${kept === total ? `${formatNumber(total)} ${total === 1 ? 'page' : 'pages'}` : `${formatNumber(kept)} of ${formatNumber(total)} pages kept`}, ${formatNumber(picked)} ticked.`,
  pagesAct: { earlier: 'Move earlier', later: 'Move later', start: 'Move to start', end: 'Move to end', delete: 'Delete', undo: 'Undo' },
  sigModes: { draw: 'Draw', type: 'Type', picture: 'Picture' },
  sigPad: 'Signature drawing area. Draw with a mouse, a finger or a pen. To use the keyboard, pick Type instead.',
  sigClear: 'Clear',
  sigName: 'Your name, as you sign it',
  sigPicture: 'A photo or scan of your signature (PNG or JPG)',
  sigClearBg: 'Make a light background clear',
  sigInk: 'Ink',
  sigInks: { black: 'Black', blue: 'Blue' },
  marksEmpty: 'Choose a PDF to see a page of it here.',
  marksImage: 'A page of the chosen PDF, with your marks on it',
  marksAdd: { text: 'Add text', white: 'Add white box', box: 'Add box', line: 'Add line' },
  marksHelp: 'Drag a mark to move it, or drag its corner to change its size. With a mark picked, the arrow keys move it, Shift with the arrow keys changes its size, and Delete removes it.',
  marksText: 'Text',
  marksSize: 'Size',
  marksSizes: { s: 'Small', m: 'Medium', l: 'Large', xl: 'Very large' },
  marksColor: 'Colour',
  marksColors: { black: 'Black', blue: 'Blue', red: 'Red' },
  marksDelete: 'Delete this mark',
  marksPageReady: (page: number) => `Page ${formatNumber(page)}. Add marks with the buttons, then drag them into place.`,
  marksCount: (onPage: number, all: number) =>
    `${formatNumber(onPage)} ${onPage === 1 ? 'mark' : 'marks'} on this page${all !== onPage ? `, ${formatNumber(all)} in all` : ''}.`,
  marksName: { text: 'Text', white: 'White box', box: 'Box', line: 'Line' },
  marksTypeHere: 'Type in the Text box',
  marksFull: 'That is the most marks one run can add. Download this file, then choose it again to add more.',
  formEmpty: 'Choose a PDF form to see its fields here.',
  formReading: 'Reading the form fields.',
  formNone: 'This PDF has no fields to fill in. It may be a scan or a plain document.',
  formFailed: 'The fields of this PDF could not be read.',
  formCount: (n: number) => `${formatNumber(n)} ${n === 1 ? 'field' : 'fields'} to fill in.`,
  formPage: (n: number) => `page ${formatNumber(n)}`,
  formNoChoice: 'Nothing picked',
  generated: 'Made a new one. It is in the result box.',
  regionPageEmpty: 'Choose a PDF to see a page of it here.',
  regionPageImage: 'A page of the chosen PDF',
  regionPageSize: (page: number, w: number, h: number) =>
    `Page ${formatNumber(page)}, drawn at ${formatNumber(w)} × ${formatNumber(h)} pixels. The numbers below use these pixels.`,
  regionDrawing: (page: number) => `Drawing page ${formatNumber(page)} of the PDF.`,
  regionTooBig: 'This picture is too big or too damaged to show here, so no area can be picked. Try a smaller copy of it.',
  regionNoPreview: (page: number) => `Page ${formatNumber(page)} of this PDF could not be drawn, so no area can be picked here.`,
  moreFiles: (n: number) => (n === 1 ? 'and 1 more file' : `and ${formatNumber(n)} more files`),
  moveUpLabel: 'Up',
  moveDownLabel: 'Down',
  moveUp: (name: string) => `Move ${name} up`,
  moveDown: (name: string) => `Move ${name} down`,
  moved: (name: string, position: number, total: number) => `${name} is now number ${formatNumber(position)} of ${formatNumber(total)}.`,
  pages: (n: number) => (n === 1 ? '1 page' : `${formatNumber(n)} pages`),
  selected: (n: number) => (n === 1 ? '1 file chosen.' : `${formatNumber(n)} files chosen.`),
  working: 'Working on it.',
  workingPct: (pct: number) => `Working on it: ${pct}%.`,
  /** The line under the filling stamp while a job runs. Shown only, never announced: the status line does that. */
  waitLine: (pct: number | null, file?: { n: number; of: number }) =>
    pct === null ? 'Working on it.' : file ? `File ${formatNumber(file.n)} of ${formatNumber(file.of)} · ${pct}%` : `${pct}%`,
  factsLabel: 'While you wait',
  factsPause: 'Pause facts',
  factsPlay: 'Play facts',
  factDot: (n: number, of: number) => `Fact ${n} of ${of}`,
  /** Facts on the wait screen. Every number in them must be counted, never typed (AGENTS.md "Voice": no fake numbers). */
  facts: [
    { hero: 'Your files', line: 'never leave this device. Your browser does all the work.' },
    { hero: 'Built by AI', line: 'agents, then checked by tests before every release.' },
    { hero: 'Kalpit', line: 'made Desk in Bengaluru to show AI-built tools can be trusted.' },
  ] as readonly { hero: string; line: string }[],
  /** The tool's own test count, from src/site/facts.json (counted by scripts/facts.ts, checked in CI). */
  testFact: (tests: number, tool: string) => ({
    hero: `${formatNumber(tests)} tests`,
    line: `check ${tool} in Chrome, Firefox and Safari before every release.`,
  }),
  cancel: 'Cancel',
  cancelled: 'Stopped. Nothing was saved.',
  done: 'Done.',
  download: 'Download',
  copyText: 'Copy text',
  previewOf: (name: string) => `Preview of ${name}`,
  diffRemoved: 'Removed: ',
  diffAdded: 'Added: ',
  diffFirst: 'First text',
  diffSecond: 'Second text',
  copied: 'Copied.',
  copyFailed: 'Your browser did not allow copying. Select the text and copy it yourself.',
  downloadAll: 'Download all as ZIP',
  /** Next to one download, for tools that give one file back per file in. */
  fileSaving: (before: number, after: number, saving: string) =>
    saving ? `was ${formatBytes(before)}, ${saving}` : after === before ? 'unchanged, it could not be made smaller' : `was ${formatBytes(before)}`,
  startAgain: 'Start again',
  resultHeading: 'Your result',
  sizes: (before: number, after: number, saving: string) =>
    `${formatBytes(before)} before, ${formatBytes(after)} after${saving ? `, ${saving}` : ''}.`,

  notice: {
    'not-smaller': 'This file could not be made smaller, so you get the original back, unchanged.',
    'barely-smaller': 'This PDF was already stored tightly, so there was almost nothing left to save.',
    'photos-skipped': 'Some photos are stored in a way Desk cannot shrink, such as CMYK colour or JPEG 2000, so they were left as they are. The rest of the file was still packed tighter.',
    identical: 'The two texts are the same.',
    'nearly-identical': 'The words are the same. The texts differ only in spaces, line breaks or capital letters. Compare letter by letter to see spaces and line breaks.',
    'invalid-input': 'This is not valid. The first problem is at the line and column shown below, marked with ^.',
    'target-missed': 'At least one file could not get down to the size you asked for, so you get the smallest version Desk could make of it.',
    'first-frame': 'At least one picture was animated. The new file keeps only its first frame, because this format cannot move.',
    'no-text': 'No text was found. The pages may be scanned pictures of text, which this tool cannot read.',
    'left-out': 'At least one item could not be unpacked here, so it was left out. The list below says which, and why.',
    'no-files': 'This ZIP has no files in it, only empty folders or nothing at all.',
    'not-locked': 'At least one PDF had no password, so it comes back unchanged.',
    'whole-picture': 'The box covers the whole picture, so you get the original back, unchanged. Make the box smaller to crop.',
    'weak-password': 'Under 80 bits: fine for low-value logins, but make it longer or allow more kinds of character for accounts that matter.',
    'viewer-font': 'Some answers use letters the form\'s font cannot write, such as Hindi. Your PDF viewer shows them in its own font.',
    'text-picture': 'Text in Hindi or other scripts that need joined letters was added as a picture of the text. It looks right but cannot be selected or searched.',
    'no-changes': 'No page was moved or deleted, so you get the original PDF back, unchanged.',
    'whole-page': 'The box covers the whole page, so you get the original PDF back, unchanged. Make the box smaller to crop.',
    'turn-setting': 'JPG photos were turned by changing their turn setting, so their quality is untouched. If a website still shows one sideways, run it again with "Turn the pixels too".',
    'cover-only': 'At least one PDF has only one page, which was left without a number as you asked, so it comes back unchanged.',
  } satisfies Record<NoticeCode, string>,

  error(code: ErrorCode, ctx: ErrorContext): string {
    const file = ctx.fileName ?? 'This file';
    switch (code) {
      case 'no-input':
        return ctx.input?.kind === 'text' ? 'Paste or type some text first.' : 'Choose a file first.';
      case 'too-few':
        return ctx.input?.kind === 'files'
          ? `Choose at least ${formatNumber(ctx.input.minFiles ?? 1)} files.`
          : 'Choose more files.';
      case 'empty-file':
        return `${file} is empty (0 bytes). Choose another file.`;
      case 'empty-text':
        return 'Paste or type some text first.';
      case 'wrong-type':
        return ctx.input?.kind === 'files'
          ? `${file} is not a ${listKinds(ctx.input.accepts)} file, whatever its name says.`
          : `${file} is not a file this tool can open.`;
      case 'too-big':
        if (ctx.input?.kind === 'files') return `${file} is too big. The limit here is ${formatBytes(ctx.input.maxFileBytes)} per file.`;
        if (ctx.input?.kind === 'text' && ctx.input.file) return `${file} is too big. The limit here is ${formatBytes(ctx.input.file.maxFileBytes)}.`;
        return `${file} is too big for this tool.`;
      case 'too-big-total':
        return ctx.input?.kind === 'files'
          ? `These files add up to more than ${formatBytes(ctx.input.maxTotalBytes)}, the limit here. Remove some and try again.`
          : 'These files are too big together.';
      case 'too-many':
        return ctx.input?.kind === 'files'
          ? `That is more than ${formatNumber(ctx.input.maxFiles)} files, the limit here. Remove some and try again.`
          : 'That is too many files.';
      case 'too-long':
        return ctx.input?.kind === 'text'
          ? `That text is longer than ${formatNumber(ctx.input.maxChars)} characters, the limit here.`
          : 'That text is too long.';
      case 'damaged':
        return `${file} looks damaged, so it could not be read. Try another copy of it.`;
      case 'locked':
        return `${file} is password-protected. Unlock it first, then try again.`;
      case 'too-complex':
        return `${file} is too complex to handle safely in a browser. Try a smaller or simpler file.`;
      case 'passwords-differ':
        return 'The two passwords are not the same. Type the password again in both boxes.';
      case 'camera-blocked':
        return 'Desk is not allowed to use the camera. Allow it for this page in your browser\'s settings, or choose a photo instead.';
      case 'no-camera':
        return 'No camera could be started. Another app may be using it. Choose a photo instead.';
      case 'wrong-password':
        return `That is not the password for ${file === 'This file' ? 'this file' : file}. Check it and try again. Desk cannot find or guess a password.`;
      case 'bad-logo':
        return 'Choose a logo first: a PNG, JPG or WebP picture within the size limit shown under the box.';
      case 'no-fields':
        return `${file} has no fields to fill in. It may be a scan or a plain document.`;
      case 'cannot-flatten':
        return 'Desk cannot lock answers written in Hindi, or with emoji or other letters its fonts lack. One may already be in the form. Turn off Lock the answers, and the PDF viewer will show them in its own font.';
      case 'no-marks':
        return 'Add something to a page first: text, a white box, a box or a line.';
      case 'no-signature':
        return 'Draw, type or choose your signature first.';
      case 'no-characters':
        return 'Tick at least one kind of character.';
      case 'no-area':
        return 'Move or resize the box over the part to hide first. Right now it covers the whole picture.';
      case 'zip-bomb':
        return `${file} would unpack to far more data than a browser can safely hold, so Desk stopped before unpacking it. ZIP files built to fill up memory look like this.`;
      case 'over-capacity':
        return 'That is more than one QR code can hold. Shorten it, or pick a lower error correction level.';
      case 'bad-pattern':
        return 'That pattern is not a valid regular expression. Check for a bracket or a backslash that is not closed or escaped.';
      case 'bad-pages':
        return ctx.fileName
          ? `${ctx.fileName} does not have all the pages in your list. Check the page numbers, then try again.`
          : 'The page list could not be read. Write page numbers and ranges like 1, 3-5, 8.';
      case 'timeout':
        return `This took longer than ${Math.round((ctx.timeoutMs ?? 0) / 1000)} seconds, so it was stopped. ${ctx.input?.kind === 'text' ? 'Try shorter text or a simpler pattern.' : 'Try a smaller file.'}`;
      case 'cancelled':
        return 'Stopped. Nothing was saved.';
      case 'out-of-memory':
        return 'This needs more memory than your browser allows. Try a smaller file, or a computer instead of a phone.';
      case 'failed':
        return 'Something went wrong, and nothing was saved. Your file did not leave your device. Try again or try another file.';
    }
  },
};

export interface ErrorContext {
  input?: FileInput | TextInput | NoInput;
  fileName?: string;
  timeoutMs?: number;
}
