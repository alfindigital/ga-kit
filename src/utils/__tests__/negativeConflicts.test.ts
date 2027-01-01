import { describe, expect, it } from 'vitest';
import { detectConflicts, type OutputFormat, type ParsedKeyword } from '../negativeConflicts';

function keyword(original: string): ParsedKeyword {
  const matchType = original.startsWith('[') ? 'exact' : original.startsWith('"') ? 'phrase' : 'broad';
  const text = matchType === 'broad' ? original : original.slice(1, -1);
  return { original, text, matchType, normalized: text.toLowerCase() };
}

const translate = (key: string) => key;
const conflicts = (negative: string, positive: string, format: OutputFormat) =>
  detectConflicts([keyword(negative)], [keyword(positive)], format, translate);

describe('negative keyword conflict rules', () => {
  it('checks a typed exact negative as broad when broad will be exported', () => {
    expect(conflicts('[cheap shoes]', '"buy cheap shoes online"', 'broad')).toMatchObject([
      { type: 'broad', severity: 'caution' },
    ]);
    expect(conflicts('[cheap shoes]', '"buy cheap shoes online"', 'exact')).toEqual([]);
  });

  it('does not match phrase art inside smart watch', () => {
    expect(conflicts('"art"', 'smart watch', 'phrase')).toEqual([]);
  });

  it('requires every broad negative word, not just some', () => {
    expect(conflicts('running shoes free', 'running shoes', 'broad')).toEqual([]);
  });

  it('allows broad words in any order with extra words between them', () => {
    expect(conflicts('running shoes', 'buy shoes for running online', 'broad')).toHaveLength(1);
  });

  it('requires phrase words to be consecutive and in the same order', () => {
    expect(conflicts('"running shoes"', 'buy running shoes online', 'phrase')).toMatchObject([
      { type: 'phrase', severity: 'warning' },
    ]);
    expect(conflicts('"running shoes"', 'buy shoes running online', 'phrase')).toEqual([]);
    expect(conflicts('"running shoes"', 'buy running new shoes online', 'phrase')).toEqual([]);
  });

  it.each(['broad', 'phrase', 'exact'] as const)('flags identical keywords as critical in %s output', format => {
    expect(conflicts('"cheap shoes"', '[cheap shoes]', format)).toMatchObject([
      { type: 'exact', severity: 'critical' },
    ]);
  });

  it('exact output only blocks the identical keyword, not extra or reordered words', () => {
    expect(conflicts('cheap shoes', 'buy cheap shoes online', 'exact')).toEqual([]);
    expect(conflicts('cheap shoes', 'shoes cheap', 'exact')).toEqual([]);
  });

  it.each(['broad', 'phrase', 'exact'] as const)('compares %s case-insensitively without plural or close variants', format => {
    expect(conflicts('Cheap Shoes', 'CHEAP SHOES', format)).toHaveLength(1);
    expect(conflicts('cheap shoe', 'cheap shoes', format)).toEqual([]);
    expect(conflicts('run shoes', 'running shoes', format)).toEqual([]);
  });

  it('keep output uses each typed match type', () => {
    expect(conflicts('[cheap shoes]', 'buy cheap shoes online', 'keep')).toEqual([]);
    expect(conflicts('"cheap shoes"', 'buy cheap shoes online', 'keep')).toHaveLength(1);
    expect(conflicts('"cheap shoes"', 'buy shoes cheap online', 'keep')).toEqual([]);
    expect(conflicts('cheap shoes', 'buy shoes cheap online', 'keep')).toHaveLength(1);
  });

  it('does not match broad word fragments or empty negatives', () => {
    expect(conflicts('art', 'smart watch', 'broad')).toEqual([]);
    expect(conflicts('""', 'smart watch', 'phrase')).toEqual([]);
  });
});