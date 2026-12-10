// The form option (OptionSpec type 'form', Fill PDF form): the fillable fields of the chosen PDF, read by the tool's
// worker, shown as ordinary boxes, ticks and lists. The value is JSON of the fields that were changed.
import type { FormField } from './types.ts';

/** Most fields shown, and the longest name, label, choice list and choice accepted from the worker. */
export const FORM_LIMITS = { fields: 500, name: 300, options: 300, option: 300 } as const;

/** Keeps only well-formed fields from the worker's answer, within the limits. Anything else is dropped. */
export function cleanFields(raw: unknown): FormField[] {
  if (!Array.isArray(raw)) return [];
  const out: FormField[] = [];
  const names = new Set<string>();
  for (const f of raw.slice(0, FORM_LIMITS.fields)) {
    if (typeof f !== 'object' || f === null) continue;
    const r = f as Partial<FormField>;
    if (typeof r.name !== 'string' || r.name === '' || r.name.length > FORM_LIMITS.name || names.has(r.name)) continue;
    if (!['text', 'checkbox', 'radio', 'dropdown', 'list'].includes(r.kind as string)) continue;
    const kind = r.kind!;
    const options = Array.isArray(r.options) ? r.options.filter((o): o is string => typeof o === 'string').slice(0, FORM_LIMITS.options).map((o) => o.slice(0, FORM_LIMITS.option)) : undefined;
    const value = kind === 'checkbox' ? r.value === true : typeof r.value === 'string' ? r.value.slice(0, 100_000) : '';
    const field: FormField = { name: r.name, label: typeof r.label === 'string' && r.label.trim() ? r.label.slice(0, FORM_LIMITS.name) : r.name, kind, value };
    if (options && kind !== 'text' && kind !== 'checkbox') field.options = options;
    if (r.multiline === true) field.multiline = true;
    if (typeof r.maxLength === 'number' && Number.isInteger(r.maxLength) && r.maxLength > 0) field.maxLength = r.maxLength;
    if (r.readOnly === true) field.readOnly = true;
    if (typeof r.page === 'number' && Number.isInteger(r.page) && r.page > 0) field.page = r.page;
    names.add(r.name);
    out.push(field);
  }
  return out;
}

/** The changed fields as JSON, or "" when nothing changed. */
export function formValue(fields: readonly FormField[], current: ReadonlyMap<string, string | boolean>): string {
  const changed: Record<string, string | boolean> = {};
  for (const f of fields) {
    const v = current.get(f.name);
    if (v !== undefined && v !== f.value && !f.readOnly) changed[f.name] = v;
  }
  return Object.keys(changed).length === 0 ? '' : JSON.stringify(changed);
}

export interface FormText {
  empty: string;
  reading: string;
  none: string;
  failed: string;
  count: (n: number) => string;
  page: (n: number) => string;
  noChoice: string;
}

export interface FormPanel {
  reset(file: boolean): void;
  show(fields: FormField[] | null): void;
}

export function mountFormFields(field: HTMLElement, text: FormText): FormPanel {
  const doc = field.ownerDocument;
  const list = field.querySelector<HTMLElement>('[data-form-fields]')!;
  const status = field.querySelector<HTMLElement>('[data-form-status]')!;
  const hidden = field.querySelector<HTMLInputElement>('input[type="hidden"]')!;
  let fields: FormField[] = [];
  const current = new Map<string, string | boolean>();
  const sync = () => {
    hidden.value = formValue(fields, current);
  };

  const control = (f: FormField, i: number): HTMLElement => {
    const wrap = doc.createElement('div');
    wrap.className = f.kind === 'checkbox' ? 'field field-check' : 'field';
    const id = `form-field-${i}`;
    const label = doc.createElement('label');
    label.htmlFor = id;
    label.textContent = f.page ? `${f.label} (${text.page(f.page)})` : f.label;
    let input: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
    if (f.kind === 'checkbox') {
      const box = doc.createElement('input');
      box.type = 'checkbox';
      box.checked = f.value === true;
      box.addEventListener('change', () => {
        current.set(f.name, box.checked);
        sync();
      });
      input = box;
      wrap.append(box, label);
    } else if (f.kind === 'text') {
      input = f.multiline ? doc.createElement('textarea') : doc.createElement('input');
      if (input instanceof HTMLTextAreaElement) input.rows = 3;
      else input.type = 'text';
      input.value = String(f.value);
      if (f.maxLength) input.maxLength = f.maxLength;
      const el = input;
      el.addEventListener('input', () => {
        current.set(f.name, el.value);
        sync();
      });
      wrap.append(label, input);
    } else {
      const select = doc.createElement('select');
      const options = f.options ?? [];
      // A radio group or list with nothing picked yet starts on "none".
      const none = doc.createElement('option');
      none.value = '';
      none.textContent = text.noChoice;
      select.append(none);
      for (const o of options) {
        const opt = doc.createElement('option');
        opt.value = o;
        opt.textContent = o;
        select.append(opt);
      }
      select.value = options.includes(String(f.value)) ? String(f.value) : '';
      select.addEventListener('change', () => {
        current.set(f.name, select.value);
        sync();
      });
      input = select;
      wrap.append(label, select);
    }
    input.id = id;
    if (f.readOnly) input.disabled = true;
    return wrap;
  };

  return {
    reset(file) {
      fields = [];
      current.clear();
      list.replaceChildren();
      hidden.value = '';
      status.textContent = file ? text.reading : text.empty;
    },
    show(found) {
      if (found === null) {
        status.textContent = text.failed;
        return;
      }
      fields = found;
      if (found.length === 0) {
        status.textContent = text.none;
        return;
      }
      status.textContent = text.count(found.length);
      list.replaceChildren(...found.map((f, i) => control(f, i)));
      sync();
    },
  };
}
