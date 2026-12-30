// The settings window lives in the URL hash, so it opens over any page, survives
// a reload and can be linked to: `#settings/network` or `#settings/general/<key>`.
export const settingsSectionIds = [
  'general',
  'rules',
  'integrations',
  'ai',
  'network',
  'workers',
  'maintenance',
  'history',
] as const;
export type SettingsSectionId = (typeof settingsSectionIds)[number];
export interface SettingsTarget {
  section: SettingsSectionId;
  field?: string | undefined;
}

const defaultSection: SettingsSectionId = 'general';

export const settingsHash = (
  section: SettingsSectionId = defaultSection,
  field?: string
) => `#settings/${section}${field ? `/${encodeURIComponent(field)}` : ''}`;

const decode = (value: string) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

export function parseSettingsHash(hash: string): SettingsTarget | null {
  const match = /^#settings(?:\/([^/]*)(?:\/(.+))?)?$/.exec(hash);
  if (!match) return null;
  return {
    section: settingsSectionIds.find(id => id === match[1]) ?? defaultSection,
    field: match[2] ? decode(match[2]) : undefined,
  };
}

/** The hash when it opens the settings window. Other hashes may hold tokens. */
export const keepSettingsHash = (hash: string) =>
  parseSettingsHash(hash) ? hash : '';
