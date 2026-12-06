const UNITS = ['bytes', 'KB', 'MB', 'GB'] as const;

/** 1 KB = 1,000 bytes, matching what phones and Windows Explorer show for "under 50 KB" forms. */
export function formatBytes(n: number): string {
  if (!Number.isFinite(n) || n < 0) throw new RangeError(`Not a byte count: ${n}`);
  if (n === 1) return '1 byte';
  let value = n;
  let unit = 0;
  while (value >= 1000 && unit < UNITS.length - 1) {
    value /= 1000;
    unit++;
  }
  let digits = unit === 0 || value >= 100 ? 0 : 1;
  // 999,999 bytes rounds to "1000 KB": move up a unit after rounding.
  if (Number(value.toFixed(digits)) >= 1000 && unit < UNITS.length - 1) {
    value /= 1000;
    unit++;
    digits = 1;
  }
  const text = value.toFixed(digits).replace(/\.0$/, '');
  return `${text} ${UNITS[unit]}`;
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat('en-IN').format(n);
}

/** "62% smaller", or "" when the file did not get smaller. */
export function formatSaving(before: number, after: number): string {
  if (before <= 0 || after >= before) return '';
  const pct = Math.floor(((before - after) / before) * 100);
  return pct < 1 ? 'less than 1% smaller' : `${pct}% smaller`;
}
