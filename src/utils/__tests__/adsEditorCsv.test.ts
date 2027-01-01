import { describe, expect, it } from 'vitest';
import { buildAdsEditorCsv, isValidFinalUrl } from '../adsEditorCsv';

const target = { campaign: ' Promo, Januari ', adGroup: 'Sepatu', finalUrl: 'https://toko.id/sepatu' };
const content = {
  headlines: ['Sepatu Lari', 'Gratis Ongkir', 'Diskon "Besar"'],
  descriptions: ['Sepatu ringan, nyaman.', 'Pesan hari ini.'],
  sitelinks: [{ title: 'Promo', description1: 'Diskon', description2: 'Terbatas' }],
  callouts: ['Garansi 1 Tahun'],
  snippets: [{ header: 'Types', values: ['Lari', 'Futsal', 'Jalan'] }],
  prices: ['A', 'B', 'C'].map(header => ({ header, price: 'Rp 50.000', unit: 'None', description: 'Hemat' })),
};

function cells(line: string): string[] {
  const out = [''];
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"' && quoted && line[i + 1] === '"') out[out.length - 1] += line[++i];
    else if (line[i] === '"') quoted = !quoted;
    else if (line[i] === ',' && !quoted) out.push('');
    else out[out.length - 1] += line[i];
  }
  return out;
}

describe('buildAdsEditorCsv', () => {
  const csv = buildAdsEditorCsv(target, content);
  const [head, ...body] = csv.split('\r\n').map(cells);
  const rows = body.map(r => Object.fromEntries(head.map((h, i) => [h, r[i]])));

  it('writes one table without placeholders, comments or blank lines', () => {
    expect(csv).not.toMatch(/CAMPAIGN_NAME|AD_GROUP_NAME|example\.com|^#/m);
    expect(body).toHaveLength(5);
    expect(body.every(r => r.length === head.length)).toBe(true);
    expect(new Set(head.map(h => h.toLowerCase())).size).toBe(head.length);
  });

  it('puts the chosen campaign on every row and the URL where needed', () => {
    expect(rows.every(r => r.Campaign === 'Promo, Januari')).toBe(true);
    expect(rows[0]).toMatchObject({
      'Ad group': 'Sepatu', 'Final URL': 'https://toko.id/sepatu',
      'Headline 3': 'Diskon "Besar"', 'Description 1': 'Sepatu ringan, nyaman.',
    });
    expect(rows[1]).toMatchObject({
      'Link text': 'Promo', 'Final URL': 'https://toko.id/sepatu', 'Description 2': 'Terbatas', 'Headline 1': '',
    });
    expect(rows[2]['Callout text']).toBe('Garansi 1 Tahun');
    expect(rows[3]).toMatchObject({ Header: 'Types', 'Snippet Values': 'Lari;Futsal;Jalan' });
    expect(rows[4]).toMatchObject({
      'Header 3': 'C', 'Price 1': 'Rp 50.000', 'Unit 1': '', 'Final URL 3': 'https://toko.id/sepatu',
    });
  });

  it('leaves out a price asset with fewer than three items', () => {
    const short = buildAdsEditorCsv(target, { ...content, prices: content.prices.slice(0, 2) });
    expect(short.split('\r\n')).toHaveLength(5);
  });
});

it('accepts only complete web addresses', () => {
  expect(isValidFinalUrl(' https://toko.id/a ')).toBe(true);
  for (const bad of ['', 'toko.id', 'ftp://toko.id', 'https://toko', 'https://toko.id/a b', 'javascript:alert(1)']) {
    expect(isValidFinalUrl(bad)).toBe(false);
  }
});
