// Google Ads Editor reads one table: a single header row, one entity per row.
// Column names: https://support.google.com/google-ads/editor/answer/57747
export interface AdsEditorTarget {
  campaign: string;
  adGroup: string;
  finalUrl: string;
}

export interface AdsEditorContent {
  headlines: string[];
  descriptions: string[];
  sitelinks: { title: string; description1: string; description2: string }[];
  callouts: string[];
  snippets: { header: string; values: string[] }[];
  prices: { header: string; price: string; unit: string; description: string }[];
}

/** Google needs at least three items in a price asset. */
export const MIN_PRICE_ITEMS = 3;

const range = (count: number) => Array.from({ length: count }, (_, i) => i + 1);

const COLUMNS = [
  'Campaign', 'Ad group', 'Ad type', 'Status', 'Final URL',
  ...range(15).map(i => `Headline ${i}`),
  // Shared by ads (1-4), sitelinks (1-2) and price items (1-8).
  ...range(8).map(i => `Description ${i}`),
  'Link text', 'Callout text', 'Header', 'Snippet Values',
  ...range(8).flatMap(i => [`Header ${i}`, `Price ${i}`, `Unit ${i}`, `Final URL ${i}`]),
];

export function isValidFinalUrl(value: string): boolean {
  const text = value.trim();
  if (/\s/.test(text)) return false;
  try {
    const url = new URL(text);
    return /^https?:$/.test(url.protocol) && url.hostname.includes('.');
  } catch {
    return false;
  }
}

const escapeCell = (value: string) => (/[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);

const numbered = (name: string, values: string[]): Record<string, string> =>
  Object.fromEntries(values.map((value, i) => [`${name} ${i + 1}`, value]));

export function buildAdsEditorCsv(target: AdsEditorTarget, content: AdsEditorContent): string {
  const campaign = target.campaign.trim();
  const finalUrl = target.finalUrl.trim();

  const rows: Record<string, string>[] = [
    {
      'Ad group': target.adGroup.trim(),
      'Ad type': 'Responsive search ad',
      Status: 'Enabled',
      'Final URL': finalUrl,
      ...numbered('Headline', content.headlines.slice(0, 15)),
      ...numbered('Description', content.descriptions.slice(0, 4)),
    },
    ...content.sitelinks.map(s => ({
      'Link text': s.title,
      'Final URL': finalUrl,
      ...numbered('Description', [s.description1, s.description2]),
    })),
    ...content.callouts.map(text => ({ 'Callout text': text })),
    ...content.snippets.map(s => ({ Header: s.header, 'Snippet Values': s.values.join(';') })),
  ];

  if (content.prices.length >= MIN_PRICE_ITEMS) {
    const items = content.prices.slice(0, 8);
    rows.push({
      ...numbered('Header', items.map(p => p.header)),
      ...numbered('Price', items.map(p => p.price)),
      ...numbered('Unit', items.map(p => (p.unit === 'None' ? '' : p.unit))),
      ...numbered('Description', items.map(p => p.description)),
      ...numbered('Final URL', items.map(() => finalUrl)),
    });
  }

  return [
    COLUMNS.join(','),
    ...rows.map(row =>
      COLUMNS.map(column => escapeCell(column === 'Campaign' ? campaign : row[column] ?? '')).join(','),
    ),
  ].join('\r\n');
}
