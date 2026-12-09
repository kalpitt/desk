// A strict JSON (RFC 8259) reader that formats as it reads. It never turns numbers or strings into JavaScript
// values, so 12345678901234567890, 1.10 and "é" come out exactly as they went in. No recursion, so deep
// nesting cannot overflow the stack. Pure, so it can be tested in Node.
import { ToolError } from '../../shell/errors.ts';

/** Indented output grows with depth times lines; past this depth only minify is allowed. */
export const MAX_INDENT_DEPTH = 1_000;

export type Mode = 'format' | 'minify' | 'tree';

export interface JsonOk {
  ok: true;
  text: string;
  values: number;
  depth: number;
}

export interface JsonError {
  ok: false;
  line: number;
  column: number;
  /** The line with the problem and a ^ under it. */
  excerpt: string;
}

export type JsonResult = JsonOk | JsonError;

const WS = new Set([0x20, 0x09, 0x0a, 0x0d]);

class Bad extends Error {
  readonly at: number;
  constructor(at: number) {
    super('bad json');
    this.at = at;
  }
}

/** Line and column (in code points, from 1) of a position, and the line itself with a caret under the column. */
export function locate(text: string, at: number): JsonError {
  let line = 1;
  let lineStart = 0;
  for (let i = 0; i < at && i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c === 0x0a || (c === 0x0d && text.charCodeAt(i + 1) !== 0x0a)) {
      line++;
      lineStart = i + 1;
    }
  }
  let lineEnd = text.slice(lineStart).search(/[\r\n]/);
  lineEnd = lineEnd === -1 ? text.length : lineStart + lineEnd;
  const before = [...text.slice(lineStart, Math.min(at, lineEnd))];
  const column = before.length + 1;
  // Long lines (minified JSON) are cut to 60 characters on each side of the problem.
  const all = [...text.slice(lineStart, lineEnd)];
  const from = Math.max(0, column - 1 - 60);
  const shown = all.slice(from, column - 1 + 60).join('').replace(/\t/g, ' ');
  const lead = from > 0 ? '…' : '';
  const excerpt = `${lead}${shown}${column - 1 + 60 < all.length ? '…' : ''}\n${' '.repeat(lead.length + column - 1 - from)}^`;
  return { ok: false, line, column, excerpt };
}

export function processJson(text: string, mode: Mode, indent: string): JsonResult {
  try {
    return run(text, mode, indent);
  } catch (e) {
    if (e instanceof Bad) return locate(text, e.at);
    throw e;
  }
}

function run(text: string, mode: Mode, indent: string): JsonOk {
  let i = 0;
  const n = text.length;
  // A byte order mark at the very start is allowed and dropped.
  if (text.charCodeAt(0) === 0xfeff) i = 1;
  const out: string[] = [];
  const pretty = mode === 'format';
  // Containers we are inside: '{' or '[', with the item count so far.
  const stack: { type: '{' | '['; count: number }[] = [];
  let values = 0;
  let depth = 0;
  // Tree mode: label of the next value (an object key or an array index).
  let label: string | null = null;

  const skipWs = () => {
    while (i < n && WS.has(text.charCodeAt(i))) i++;
  };
  const nl = () => (pretty ? `\n${indent.repeat(stack.length)}` : '');

  const readString = (): string => {
    const start = i;
    i++; // opening quote
    for (;;) {
      if (i >= n) throw new Bad(n);
      const c = text.charCodeAt(i);
      if (c === 0x22) {
        i++;
        return text.slice(start, i);
      }
      if (c < 0x20) throw new Bad(i);
      if (c === 0x5c) {
        const e = text[i + 1];
        if (e === undefined) throw new Bad(n);
        if ('"\\/bfnrt'.includes(e)) i += 2;
        else if (e === 'u') {
          if (!/^[0-9a-fA-F]{4}$/.test(text.slice(i + 2, i + 6))) throw new Bad(i);
          i += 6;
        } else throw new Bad(i);
      } else i++;
    }
  };

  const NUMBER = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
  const readScalar = (): string => {
    const c = text[i];
    if (c === '"') return readString();
    for (const word of ['true', 'false', 'null']) {
      if (text.startsWith(word, i)) {
        i += word.length;
        return word;
      }
    }
    NUMBER.lastIndex = i;
    const m = NUMBER.exec(text);
    if (!m || m[0] === '' || m[0] === '-') throw new Bad(i);
    i += m[0].length;
    // "01" or "1x" is not a number followed by something else: point at the extra character.
    if (i < n && /[0-9A-Za-z.]/.test(text[i] ?? '')) throw new Bad(i);
    return m[0];
  };

  const describe = (type: '{' | '[', count: number) =>
    type === '{' ? `object, ${count} ${count === 1 ? 'key' : 'keys'}` : `array, ${count} ${count === 1 ? 'item' : 'items'}`;

  // Tree mode writes every line once, in order, into one array. A container's own line is reserved when it opens
  // and filled in when it closes, once its item count is known. No copying, so large files stay linear.
  const treeStack: { head: string; at: number; type: '{' | '[' }[] = [];
  const treeRoot: string[] = [];
  const treeAdd = (line: string) => treeRoot.push(`${'  '.repeat(treeStack.length)}${line}`);

  const value = (): void => {
    skipWs();
    if (i >= n) throw new Bad(n);
    const c = text[i];
    values++;
    if (c === '{' || c === '[') {
      const type = c;
      const close = type === '{' ? '}' : ']';
      i++;
      stack.push({ type, count: 0 });
      depth = Math.max(depth, stack.length);
      if (mode !== 'minify' && stack.length > MAX_INDENT_DEPTH) throw new ToolError('too-complex');
      if (mode === 'tree') {
        treeStack.push({ head: `${'  '.repeat(treeStack.length)}${label ?? '(top)'}`, at: treeRoot.length, type });
        treeRoot.push('');
      }
      label = null;
      skipWs();
      if (text[i] === close) {
        i++;
        stack.pop();
        if (mode === 'tree') endTree(0);
        else out.push(type === '{' ? '{}' : '[]');
        return;
      }
      if (mode !== 'tree') out.push(type);
      // Items are handled by the loop in run(), which calls value() again.
      return;
    }
    const raw = readScalar();
    if (mode === 'tree') treeAdd(`${label ?? '(top)'}: ${raw}`);
    else out.push(raw);
    label = null;
  };

  const endTree = (count: number) => {
    const t = treeStack.pop();
    if (!t) return;
    treeRoot[t.at] = `${t.head} (${describe(t.type, count)})`;
  };

  skipWs();
  if (i >= n) throw new Bad(i);
  const openKey = () => {
    skipWs();
    if (text[i] !== '"') throw new Bad(i);
    const key = readString();
    skipWs();
    if (text[i] !== ':') throw new Bad(i);
    i++;
    if (mode === 'tree') label = key;
    else out.push(key, pretty ? ': ' : ':');
  };

  // Main loop: after each value, decide what comes next from the innermost container.
  value();
  let justOpened = stack.length > 0;
  while (stack.length > 0) {
    const top = stack[stack.length - 1]!;
    if (justOpened) {
      // First item of a container that is not empty.
      if (mode !== 'tree') out.push(nl());
      if (top.type === '{') openKey();
      else if (mode === 'tree') label = '[0]';
    } else {
      skipWs();
      const c = text[i];
      const close = top.type === '{' ? '}' : ']';
      if (c === ',') {
        i++;
        top.count++;
        if (mode !== 'tree') out.push(',', nl());
        if (top.type === '{') openKey();
        else if (mode === 'tree') label = `[${top.count}]`;
      } else if (c === close) {
        i++;
        stack.pop();
        if (mode === 'tree') endTree(top.count + 1);
        else out.push(nl(), close);
        justOpened = false;
        continue;
      } else throw new Bad(i >= n ? n : i);
    }
    const depthBefore = stack.length;
    value();
    justOpened = stack.length > depthBefore;
  }
  skipWs();
  if (i < n) throw new Bad(i);
  return { ok: true, text: mode === 'tree' ? treeRoot.join('\n') : out.join(''), values, depth };
}
