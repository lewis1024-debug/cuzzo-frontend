export const PRIVACY_STORAGE_KEY = 'cuzzo-privacy-v1';

export function readPrivacyPreferences(storage) {
  const saved = storage.getItem(PRIVACY_STORAGE_KEY);
  if (!saved) return null;
  try {
    const value = JSON.parse(saved);
    return value?.version === 1 && typeof value.externalMedia === 'boolean' ? value : null;
  } catch {
    console.warn('Ignoring invalid saved privacy preferences.');
    return null;
  }
}

export function savePrivacyPreferences(storage, externalMedia) {
  const value = { version: 1, externalMedia };
  storage.setItem(PRIVACY_STORAGE_KEY, JSON.stringify(value));
  return value;
}
