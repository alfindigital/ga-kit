export interface UTMParams {
  url: string;
  source: string;
  medium: string;
  campaign: string;
  term: string;
  content: string;
  customParams: { key: string; value: string }[];
}

export const VALUE_TRACK_MACROS = [
  { id: 'campaignid', label: 'Campaign ID', macro: '{campaignid}', description: 'The campaign ID' },
  { id: 'adgroupid', label: 'Ad Group ID', macro: '{adgroupid}', description: 'The ad group ID' },
  { id: 'creative', label: 'Creative ID', macro: '{creative}', description: 'The creative ID' },
  { id: 'keyword', label: 'Keyword', macro: '{keyword}', description: 'The keyword that triggered the ad' },
  { id: 'matchtype', label: 'Match Type', macro: '{matchtype}', description: 'Keyword match type (e, p, b)' },
  { id: 'device', label: 'Device', macro: '{device}', description: 'Device type (m, t, c)' },
  { id: 'network', label: 'Network', macro: '{network}', description: 'Network type (g, s, d)' },
  { id: 'placement', label: 'Placement', macro: '{placement}', description: 'The placement domain' },
  { id: 'targetid', label: 'Target ID', macro: '{targetid}', description: 'The target ID' },
  { id: 'gclid', label: 'GCLID', macro: '{gclid}', description: 'Google Click Identifier' },
];

const utmFields = ['source', 'medium', 'campaign', 'term', 'content'] as const;

export const formatUtmValue = (value: string): string => value
  .toLowerCase()
  .replace(/\s+/g, '-')
  .replace(/[^a-z0-9-_{}]/g, '');

export function generateUtmUrl(baseUrl: string, params: UTMParams, selectedValueTrack: string[] = []): string {
  if (!baseUrl.trim()) return '';
  let cleanUrl = baseUrl.trim().replace(/^(https?:\/\/)(?:https?:\/\/)+/i, '$1');
  if (!/^https?:\/\//i.test(cleanUrl)) cleanUrl = 'https://' + cleanUrl;
  try {
    const url = new URL(cleanUrl);
    const addedKeys = new Set<string>();
    const add = (key: string, value: string) => {
      if (key && value) {
        url.searchParams.set(key, value);
        addedKeys.add(key);
      }
    };
    utmFields.forEach(field => add(`utm_${field}`, params[field]));
    params.customParams.forEach(({ key, value }) => add(key, value));
    selectedValueTrack.forEach(id => {
      const macro = VALUE_TRACK_MACROS.find(m => m.id === id);
      if (macro) add(id, macro.macro);
    });

    const serialized = url.toString();
    const queryStart = serialized.indexOf('?');
    const fragmentStart = serialized.indexOf('#');
    if (queryStart < 0 || (fragmentStart >= 0 && queryStart > fragmentStart)) return serialized;
    const queryEnd = fragmentStart < 0 ? serialized.length : fragmentStart;
    const query = serialized.slice(queryStart + 1, queryEnd).split('&').map(parameter => {
      const equals = parameter.indexOf('=');
      if (equals < 0 || !addedKeys.has(decodeURIComponent(parameter.slice(0, equals).replace(/\+/g, ' ')))) return parameter;
      const value = parameter.slice(equals + 1).replace(/%7B([a-z0-9]+)%7D/gi, (encoded, name) =>
        VALUE_TRACK_MACROS.some(m => m.id === name) ? `{${name}}` : encoded);
      return parameter.slice(0, equals + 1) + value;
    }).join('&');
    return serialized.slice(0, queryStart + 1) + query + serialized.slice(queryEnd);
  } catch {
    return '';
  }
}

// Separate tool-owned UTM fields without losing unrelated query parameters or fragments.
export function readUtmUrl(value: string, originalUrl?: string, metadata: Partial<UTMParams> = {}): UTMParams {
  // History keeps the address as typed, often without https://.
  const parse = (text: string) => new URL(/^https?:\/\//i.test(text.trim()) ? text.trim() : 'https://' + text.trim());
  const url = parse(value);
  const base = parse(originalUrl || value);
  const fields = Object.fromEntries(utmFields.map(field => {
    base.searchParams.delete(`utm_${field}`);
    return [field, url.searchParams.get(`utm_${field}`) ?? metadata[field] ?? ''];
  })) as Pick<UTMParams, typeof utmFields[number]>;
  return { url: base.toString(), ...fields, customParams: [] };
}