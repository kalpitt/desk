// Tiny HTML builder for pre-rendering pages at build time. Every interpolated value is escaped
// unless it is already a Safe value made by html`` or trusted().
export class Safe {
  readonly value: string;
  constructor(value: string) {
    this.value = value;
  }
  toString(): string {
    return this.value;
  }
}

type Part = string | number | Safe | null | undefined | false | readonly Part[];

export function esc(s: string): string {
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function render(part: Part): string {
  if (part === null || part === undefined || part === false) return '';
  if (part instanceof Safe) return part.value;
  if (Array.isArray(part)) return part.map(render).join('');
  return esc(String(part));
}

export function html(strings: TemplateStringsArray, ...values: Part[]): Safe {
  let out = strings[0] ?? '';
  values.forEach((v, i) => {
    out += render(v) + (strings[i + 1] ?? '');
  });
  return new Safe(out);
}

/** Mark build-time markup we wrote ourselves as safe. Never pass user or file content. */
export function trusted(s: string): Safe {
  return new Safe(s);
}

/** JSON for a <script type="application/ld+json"> block. '<' is escaped so it cannot close the tag. */
export function jsonForScript(data: unknown): Safe {
  return new Safe(JSON.stringify(data).replaceAll('<', '\\u003c'));
}
