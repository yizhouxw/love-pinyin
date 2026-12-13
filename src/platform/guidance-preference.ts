import { readDevice, savePreference } from './device-preferences';

export type GuidancePreference = { enabled: boolean; familyDefault: boolean };
const KEY = 'love-pinyin.guidance';

export function resolveGuidance(defaultEnabled: boolean, preference: GuidancePreference | null) {
  return preference?.familyDefault === defaultEnabled ? preference.enabled : defaultEnabled;
}

export function readGuidancePreference(): GuidancePreference | null {
  try {
    const value: unknown = JSON.parse(readDevice('guidance', KEY) ?? 'null');
    if (
      value &&
      typeof value === 'object' &&
      'enabled' in value &&
      'familyDefault' in value &&
      typeof value.enabled === 'boolean' &&
      typeof value.familyDefault === 'boolean'
    ) {
      return value as GuidancePreference;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveGuidancePreference(value: GuidancePreference) {
  savePreference('guidance', KEY, JSON.stringify(value));
}
