export interface ParsedKeyword {
  original: string;
  text: string;
  matchType: 'broad' | 'phrase' | 'exact';
  normalized: string;
}

export interface Conflict {
  negativeKeyword: string;
  positiveKeyword: string;
  type: 'exact' | 'phrase' | 'broad';
  severity: 'critical' | 'warning' | 'caution';
  message: string;
}

export type OutputFormat = 'broad' | 'phrase' | 'exact' | 'keep';

export function detectConflicts(
  negatives: ParsedKeyword[],
  positives: ParsedKeyword[],
  outputFormat: OutputFormat,
  t: (key: string, params?: Record<string, string | number>) => string,
): Conflict[] {
  const conflicts: Conflict[] = [];
  const words = (text: string) => text.trim().toLowerCase().split(/\s+/).filter(Boolean);

  for (const neg of negatives) {
    const matchType = outputFormat === 'keep' ? neg.matchType : outputFormat;
    const negWords = words(neg.text);
    if (negWords.length === 0) continue;
    for (const pos of positives) {
      const posWords = words(pos.text);
      const identical = negWords.length === posWords.length && negWords.every((word, index) => word === posWords[index]);
      const blocked = identical || (matchType === 'broad'
        ? negWords.every(word => posWords.includes(word))
        : matchType === 'phrase' && posWords.some((_, start) =>
          negWords.every((word, offset) => word === posWords[start + offset])));
      if (!blocked) continue;

      if (identical) {
        conflicts.push({
          negativeKeyword: neg.original,
          positiveKeyword: pos.original,
          type: 'exact',
          severity: 'critical',
          message: t('neg.conflictExact', { neg: neg.text, pos: pos.text }),
        });
      } else if (matchType === 'phrase') {
        conflicts.push({
          negativeKeyword: neg.original,
          positiveKeyword: pos.original,
          type: 'phrase',
          severity: 'warning',
          message: t('neg.conflictPhrase', { neg: neg.text, pos: pos.text }),
        });
      } else {
        conflicts.push({
          negativeKeyword: neg.original,
          positiveKeyword: pos.original,
          type: 'broad',
          severity: 'caution',
          message: t('neg.conflictBroad', { neg: neg.text, pos: pos.text, words: negWords.join(', ') }),
        });
      }
    }
  }
  return conflicts;
}