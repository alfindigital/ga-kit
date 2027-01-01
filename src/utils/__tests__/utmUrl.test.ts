import { describe, expect, it } from 'vitest';
import { formatUtmValue, generateUtmUrl, readUtmUrl, UTMParams } from '../utmUrl';

const empty: UTMParams = { url: '', source: '', medium: '', campaign: '', term: '', content: '', customParams: [] };

describe('generateUtmUrl', () => {
  it('keeps a selected keyword macro literal', () => {
    expect(generateUtmUrl('https://example.com', empty, ['keyword'])).toBe('https://example.com/?keyword={keyword}');
  });
  it('keeps a macro inside a term literal', () => {
    expect(generateUtmUrl('https://example.com', { ...empty, term: 'shoes-{keyword}' })).toBe('https://example.com/?utm_term=shoes-{keyword}');
  });
  it.each(['campaign', 'term', 'content'] as const)('preserves typed braces in %s', field => {
    const value = formatUtmValue('{campaignid}');
    expect(value).toBe('{campaignid}');
    expect(generateUtmUrl('https://example.com', { ...empty, [field]: value })).toContain(`utm_${field}={campaignid}`);
  });
  it('restores only supported macros and keeps everything else encoded', () => {
    expect(generateUtmUrl('https://example.com', { ...empty, customParams: [{ key: 'custom', value: '{keyword}&{unknown} /' }] })).toBe('https://example.com/?custom={keyword}%26%7Bunknown%7D+%2F');
  });
  it('keeps existing query and fragment without decoding their macros', () => {
    expect(generateUtmUrl('https://example.com/?region_id=5&utm_content=hero&old=%7Bkeyword%7D#section?x=%7Bkeyword%7D', { ...empty, term: '{keyword}' })).toBe('https://example.com/?region_id=5&utm_content=hero&old=%7Bkeyword%7D&utm_term={keyword}#section?x=%7Bkeyword%7D');
  });
  it('keeps an explicit HTTP URL', () => {
    expect(generateUtmUrl('http://example.com/page', { ...empty, source: 'google' })).toBe('http://example.com/page?utm_source=google');
  });
  it('collapses only doubled protocols', () => {
    expect(generateUtmUrl('http://https://example.com', empty)).toBe('http://example.com/');
    expect(generateUtmUrl('example.com', empty)).toBe('https://example.com/');
  });
  it('applies the same macros to multiple base URLs', () => {
    expect(['http://example.com', 'https://example.org/path?region_id=5#top'].map(url => generateUtmUrl(url, empty, ['keyword']))).toEqual([
      'http://example.com/?keyword={keyword}', 'https://example.org/path?region_id=5&keyword={keyword}#top',
    ]);
  });
});

describe('readUtmUrl', () => {
  it('splits UTM fields without losing unrelated query or fragment', () => {
    expect(readUtmUrl('http://example.com/?region_id=5&utm_source=google&utm_medium=cpc&utm_campaign=sale&utm_term={keyword}&utm_content=hero#top')).toEqual({
      ...empty, url: 'http://example.com/?region_id=5#top', source: 'google', medium: 'cpc', campaign: 'sale', term: '{keyword}', content: 'hero',
    });
  });
  it('restores metadata and preserves the original base URL', () => {
    expect(readUtmUrl('https://example.com/?utm_source=google', 'https://example.com/?region_id=5#top', { content: 'hero' })).toEqual({ ...empty, url: 'https://example.com/?region_id=5#top', source: 'google', content: 'hero' });
  });
});

describe('readUtmUrl', () => {
  it('fills the fields when the saved original address has no scheme', () => {
    const result = readUtmUrl('https://example.com/p?utm_source=google&utm_content=hero', 'example.com/p');
    expect(result).toMatchObject({ url: 'https://example.com/p', source: 'google', content: 'hero' });
  });
});
