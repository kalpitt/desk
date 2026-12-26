// Sort lines: exact orders for made-up lists in English and Hindi.
import { describe, expect, it } from 'vitest';
import { firstNumber, sortLines, type SortOptions } from '../../src/tools/sort-lines/sort.ts';

const base: SortOptions = { order: 'az', caseSensitive: false, removeEmpty: true };
const sort = (text: string, o: Partial<SortOptions> = {}) => sortLines(text, { ...base, ...o });

describe('sort lines', () => {
  it('sorts Hindi in dictionary order', () => {
    expect(sort('कमल\nआम\nअनार\nगाजर\nखरबूजा')).toBe('अनार\nआम\nकमल\nखरबूजा\nगाजर');
    expect(sort('कमल\nbanana\nअनार\napple')).toBe('apple\nbanana\nअनार\nकमल');
  });

  it('sorts by the first number, with Indian grouping, decimals and minus, and lines without numbers last', () => {
    expect(firstNumber('₹1,00,000.50 rent')).toBe(100000.5);
    expect(firstNumber('−4 °C')).toBe(-4);
    expect(firstNumber('none')).toBeNull();
    expect(sort('₹1,00,000\nno price\n₹950\n-3 debt\n₹12.5', { order: 'numberAsc' })).toBe('-3 debt\n₹12.5\n₹950\n₹1,00,000\nno price');
    expect(sort('3\nx\n10\n1', { order: 'numberDesc' })).toBe('10\n3\n1\nx');
  });
});
