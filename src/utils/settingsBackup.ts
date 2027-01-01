export const ALL_PREF_KEYS = [
  'ga-toolkit-theme', 'ga-toolkit-font-size', 'ga-toolkit-language',
  'ga-toolkit-tour-completed', 'ga-toolkit-favorite-tools', 'recent-pages',
  'ga-toolkit-url-history', 'yt-finder-search-history', 'ga-toolkit-usage-stats',
  'roas-scenarios', 'ga-toolkit-shortcuts', 'ad-copy-validator-drafts',
  'ad-copy-validator-autosave', 'ad-copy-validator-autosave-enabled',
  'roas-calculator-draft', 'utm-presets', 'utm-use-sample', 'utm-history',
  'ga-toolkit-welcome-dismissed',
] as const;

const RAW_PREFERENCES: Record<string, readonly string[]> = {
  'ga-toolkit-theme': ['light', 'dark', 'system'],
  'ga-toolkit-font-size': ['sm', 'md', 'lg'],
  'ga-toolkit-language': ['en', 'id'],
};

const LEGACY_KEYS: Record<string, string> = {
  'ga-toolkit-roas-scenarios': 'roas-scenarios',
  'ga-toolkit-favorites': 'ga-toolkit-favorite-tools',
  'ga-toolkit-recent-pages': 'recent-pages',
  'ga-toolkit-search-history': 'yt-finder-search-history',
};

type PreferenceStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function collectSettings(storage: PreferenceStorage = localStorage): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  for (const key of ALL_PREF_KEYS) {
    const raw = storage.getItem(key);
    if (raw === null) continue;
    if (RAW_PREFERENCES[key]) {
      data[key] = raw;
    } else {
      try { data[key] = JSON.parse(raw); } catch { data[key] = raw; }
    }
  }
  return data;
}

export function restoreSettings(backup: unknown, storage: PreferenceStorage = localStorage): void {
  if (!backup || typeof backup !== 'object' || Array.isArray(backup)) {
    throw new Error('Invalid settings backup');
  }
  const settings = 'settings' in backup ? backup.settings : backup;
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
    throw new Error('Invalid settings backup');
  }
  for (const [oldKey, value] of Object.entries(settings)) {
    const key = Object.prototype.hasOwnProperty.call(LEGACY_KEYS, oldKey) ? LEGACY_KEYS[oldKey] : oldKey;
    if (!ALL_PREF_KEYS.some(prefKey => prefKey === key)) continue;
    // A current key takes precedence if a file contains both names.
    if (key !== oldKey && Object.prototype.hasOwnProperty.call(settings, key)) continue;
    const allowedValues = RAW_PREFERENCES[key];
    if (allowedValues) {
      if (typeof value === 'string' && allowedValues.includes(value)) storage.setItem(key, value);
    } else {
      const serialized = JSON.stringify(value);
      if (serialized !== undefined) storage.setItem(key, serialized);
    }
  }
}

export function resetSettings(storage: PreferenceStorage = localStorage): void {
  for (const key of ALL_PREF_KEYS) storage.removeItem(key);
}