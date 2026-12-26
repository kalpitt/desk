// Sort lines: exact orders for made-up lists in English and Hindi.
import { describe, expect, it } from 'vitest';
import { firstNumber, sortLines, type SortOptions } from '../../src/tools/sort-lines/sort.ts';

const base: SortOptions = { order: 'az', caseSensitive: false, removeEmpty: true };
const sort = (text: string, o: Partial<SortOptions> = {}) => sortLines(text, { ...base, ...o });

describe('sort lines', () => {
  it('sorts A to Z and Z to A with accents next to their letters', () => {
    expect(sort('pear\nÉclair\napple\nzebra\neclipse')).toBe('apple\nÉclair\neclipse\npear\nzebra');
    expect(sort('b\na\nc', { order: 'za' })).toBe('c\nb\na');
  });

  it('sorts Hindi in dictionary order', () => {
    expect(sort('कमल\nआम\nअनार\nगाजर\nखरबूजा')).toBe('अनार\nआम\nकमल\nखरबूजा\nगाजर');
    expect(sort('कमल\nbanana\nअनार\napple')).toBe('apple\nbanana\nअनार\nकमल');
  });

  it('sorts numbers inside text naturally', () => {
    expect(sort('file 10\nfile 2\nfile 1', { order: 'natural' })).toBe('file 1\nfile 2\nfile 10');
    expect(sort('file 10\nfile 2\nfile 1')).toBe('file 1\nfile 10\nfile 2');
  });

  it('sorts by the first number, with Indian grouping, decimals and minus, and lines without numbers last', () => {
    expect(firstNumber('₹1,00,000.50 rent')).toBe(100000.5);
    expect(firstNumber('−4 °C')).toBe(-4);
    expect(firstNumber('none')).toBeNull();
    expect(sort('₹1,00,000\nno price\n₹950\n-3 debt\n₹12.5', { order: 'numberAsc' })).toBe('-3 debt\n₹12.5\n₹950\n₹1,00,000\nno price');
    expect(sort('3\nx\n10\n1', { order: 'numberDesc' })).toBe('10\n3\n1\nx');
  });

  it('a hyphen inside a label is not a minus, and "10,20" is 10, not 1020', () => {
    expect(firstNumber('item-10')).toBe(10);
    expect(firstNumber('item-2')).toBe(2);
    expect(firstNumber('-5 apples')).toBe(-5);
    expect(firstNumber('x (−3)')).toBe(-3);
    expect(firstNumber('10,20')).toBe(10);
    expect(firstNumber('1,234,567 rows')).toBe(1234567);
    expect(firstNumber('₹10,00,000 cost')).toBe(1000000);
    expect(sort('item-10\nitem-2\nitem-1', { order: 'numberAsc' })).toBe('item-1\nitem-2\nitem-10');
  });

  it('reads .5, a minus before the currency sign, and Hindi digits', () => {
    expect(firstNumber('.5 kg')).toBe(0.5);
    expect(firstNumber('-₹1,500.50')).toBe(-1500.5);
    expect(firstNumber('₹-500')).toBe(-500);
    expect(firstNumber('₹५,००० किराया')).toBe(5000);
    expect(firstNumber('Rs.500')).toBe(500);
    expect(firstNumber('v1.2.3')).toBe(1.2);
    expect(sort('₹200\n-₹500\n.5\n₹१००', { order: 'numberAsc' })).toBe('-₹500\n.5\n₹१००\n₹200');
  });

  it('sorts by length in visible characters, keeping ties in order', () => {
    expect(sort('किताब\nabcd\nab\nxy', { order: 'shortest' })).toBe('ab\nxy\nकिताब\nabcd');
    expect(sort('ab\nabcd\nxy', { order: 'longest' })).toBe('abcd\nab\nxy');
  });

  it('puts capitals first only when asked, and can reverse and keep empty lines', () => {
    expect(sort('b\nB\na\nA', { caseSensitive: true })).toBe('A\na\nB\nb');
    expect(sort('b\nB\na\nA')).toBe('a\nA\nb\nB');
    expect(sort('1\n\n2\n3\n', { order: 'reverse', removeEmpty: false })).toBe('3\n2\n\n1');
  });

  it('sorts 100,000 lines quickly', () => {
    const big = Array.from({ length: 100_000 }, (_, i) => `item ${(i * 7919) % 100_000}`).join('\n');
    const start = performance.now();
    const out = sort(big, { order: 'natural' }).split('\n');
    expect(performance.now() - start).toBeLessThan(5_000);
    expect(out[0]).toBe('item 0');
    expect(out.at(-1)).toBe('item 99999');
  });
});
