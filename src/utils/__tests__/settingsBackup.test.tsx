import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LanguageProvider } from '@/contexts/LanguageContext';
import { useTranslation } from '@/hooks/useTranslation';
import { ALL_PREF_KEYS, collectSettings, resetSettings, restoreSettings } from '../settingsBackup';

const storedValues: Record<string, string> = {
  'ga-toolkit-theme': 'dark',
  'ga-toolkit-font-size': 'lg',
  'ga-toolkit-language': 'id',
  'ga-toolkit-tour-completed': 'true',
  'ga-toolkit-favorite-tools': JSON.stringify(['utm-builder', 'qr-generator']),
  'recent-pages': JSON.stringify(['/utm-builder']),
  'ga-toolkit-url-history': JSON.stringify([{ url: 'https://example.com/?utm_content=hero&region_id=5' }]),
  'yt-finder-search-history': JSON.stringify([{ query: 'marketing' }]),
  'ga-toolkit-usage-stats': JSON.stringify({ utmsCreated: 7, lastUpdated: '2027-01-01' }),
  'roas-scenarios': JSON.stringify([{ name: 'Scenario', data: { roasAdSpend: '500.000' } }]),
  'ga-toolkit-shortcuts': JSON.stringify({ 'global.search': { key: 'k', ctrl: true } }),
  'ad-copy-validator-drafts': JSON.stringify([{ name: 'Draft', headlines: ['Sale'] }]),
  'ad-copy-validator-autosave': JSON.stringify({ headlines: ['Sale'] }),
  'ad-copy-validator-autosave-enabled': 'true',
  'roas-calculator-draft': JSON.stringify({ roasAdSpend: '500.000' }),
  'utm-presets': JSON.stringify([{ id: '1', name: 'Promo' }]),
  'utm-use-sample': 'false',
  'utm-history': JSON.stringify([]),
  'ga-toolkit-welcome-dismissed': 'true',
};

beforeEach(() => localStorage.clear());
afterEach(() => { localStorage.clear(); vi.unstubAllGlobals(); });

describe('settings backup', () => {
  it('exports and restores identical storage values for every real key', () => {
    expect([...ALL_PREF_KEYS].sort()).toEqual(Object.keys(storedValues).sort());
    for (const [key, value] of Object.entries(storedValues)) localStorage.setItem(key, value);
    localStorage.setItem('unrelated', 'not backed up');
    const file = JSON.stringify({ version: 1, settings: collectSettings() });
    expect(Object.keys(JSON.parse(file).settings).sort()).toEqual(Object.keys(storedValues).sort());
    localStorage.clear();
    restoreSettings(JSON.parse(file));
    for (const [key, value] of Object.entries(storedValues)) expect(localStorage.getItem(key), key).toBe(value);
    expect(localStorage.length).toBe(ALL_PREF_KEYS.length);
  });

  it('restores Indonesian from an old-format backup without extra quotes', () => {
    restoreSettings(JSON.parse(JSON.stringify({ version: 1, settings: { 'ga-toolkit-language': 'id' } })));
    expect(localStorage.getItem('ga-toolkit-language')).toBe('id');
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    const container = document.createElement('div');
    const root = createRoot(container);
    function Probe() {
      const { language } = useTranslation();
      return <span>{language}</span>;
    }
    try {
      act(() => root.render(<LanguageProvider><Probe /></LanguageProvider>));
      expect(container.textContent).toBe('id');
    } finally {
      act(() => root.unmount());
    }
  });

  it.each([
    ['ga-toolkit-roas-scenarios', 'roas-scenarios'],
    ['ga-toolkit-favorites', 'ga-toolkit-favorite-tools'],
    ['ga-toolkit-recent-pages', 'recent-pages'],
    ['ga-toolkit-search-history', 'yt-finder-search-history'],
  ])('maps the old key %s to %s', (oldKey, key) => {
    const value = JSON.parse(storedValues[key]);
    restoreSettings({ version: 1, settings: { [oldKey]: value } });
    expect(localStorage.getItem(key)).toBe(storedValues[key]);
    expect(localStorage.getItem(oldKey)).toBeNull();
  });

  it('accepts a bare settings object and prefers real keys to aliases', () => {
    restoreSettings({ 'ga-toolkit-favorite-tools': ['qr-generator'], 'ga-toolkit-favorites': ['utm-builder'] });
    expect(localStorage.getItem('ga-toolkit-favorite-tools')).toBe('["qr-generator"]');
  });

  it.each([
    ['ga-toolkit-theme', ['light', 'dark', 'system']],
    ['ga-toolkit-font-size', ['sm', 'md', 'lg']],
    ['ga-toolkit-language', ['en', 'id']],
  ] as const)('writes known %s values raw and skips unknown values', (key, values) => {
    for (const value of values) {
      restoreSettings({ [key]: value });
      expect(localStorage.getItem(key)).toBe(value);
    }
    for (const value of ['unknown', '"id"', null, 123, {}, []]) {
      restoreSettings({ [key]: value });
      expect(localStorage.getItem(key)).toBe(values[values.length - 1]);
    }
  });

  it('resets all backed-up keys without clearing unrelated data', () => {
    for (const [key, value] of Object.entries(storedValues)) localStorage.setItem(key, value);
    localStorage.setItem('unrelated', 'keep');
    resetSettings();
    for (const key of ALL_PREF_KEYS) expect(localStorage.getItem(key)).toBeNull();
    expect(localStorage.getItem('unrelated')).toBe('keep');
    expect(collectSettings()).toEqual({});
  });

  it.each([null, [], 'id', { settings: null }, { settings: [] }])('rejects malformed backups: %j', backup => {
    expect(() => restoreSettings(backup)).toThrow('Invalid settings backup');
    expect(localStorage.length).toBe(0);
  });
});