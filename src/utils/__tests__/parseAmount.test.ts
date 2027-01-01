import { describe, expect, it } from 'vitest';
import { parseDecimal, parseMoney } from '../parseAmount';

describe('parseMoney', () => {
  it.each([
    ['500.000', 500000],
    ['2.000.000', 2000000],
    ['500,000', 500000],
    ['2,000,000', 2000000],
    ['1.500.000,50', 1500000.5],
    ['1,500,000.50', 1500000.5],
    ['2.50', 2.5],
    ['2,50', 2.5],
    ['1500', 1500],
    ['0.125', 0.125],
    ['.50', 0.5],
    ['1500.50', 1500.5],
    ['500.', 500],
    ['2.000.', 2000],
  ])('parses %s as %s', (input, expected) => {
    expect(parseMoney(input)).toBe(expected);
  });

  it.each([
    ['Rp 500.000', 500000],
    ['IDR 2.000.000', 2000000],
    ['$ 500,000', 500000],
    ['USD 1,500,000.50', 1500000.5],
  ])('ignores currency prefixes and spaces in %s', (input, expected) => {
    expect(parseMoney(input)).toBe(expected);
  });

  it.each(['500.0000', '1500.000', '2500,000', '1234.567', '12.34.567', '500abc', '-500', 'Rp -500', '', '1.234,56.789'])(
    'rejects invalid money input %s',
    (input) => {
      expect(parseMoney(input)).toBeNull();
    },
  );
});

describe('parseDecimal', () => {
  it.each([
    ['4', 4],
    ['4.5', 4.5],
    ['4,5', 4.5],
    ['2.500', 2.5],
    ['2,500', 2.5],
    ['4%', 4],
    ['4x', 4],
    ['4,5 %', 4.5],
    ['4,', 4],
    ['.5', 0.5],
  ])('parses %s as %s', (input, expected) => {
    expect(parseDecimal(input)).toBe(expected);
  });

  it.each(['1.000.000', '1,000,000', 'abc', '-4', '4$', '', '4.5.6'])(
    'rejects invalid decimal input %s',
    (input) => {
      expect(parseDecimal(input)).toBeNull();
    },
  );
});
