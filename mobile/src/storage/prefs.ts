import AsyncStorage from '@react-native-async-storage/async-storage';

/** Device-level preferences + per-user notification cursor. Demo-grade: local only. */
const PREFIX = 'pp.pref.';

export async function getPref(key: string): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(PREFIX + key);
  } catch {
    return null;
  }
}

export async function setPref(key: string, value: string): Promise<void> {
  try {
    await AsyncStorage.setItem(PREFIX + key, value);
  } catch {
    // Preferences are best-effort; the app works without them.
  }
}

export async function getBool(key: string, fallback: boolean): Promise<boolean> {
  const raw = await getPref(key);
  if (raw === null) {
    return fallback;
  }
  return raw === '1';
}

export async function setBool(key: string, value: boolean): Promise<void> {
  await setPref(key, value ? '1' : '0');
}

export const PREF_NOTIFICATIONS = 'notifications.enabled';
export const PREF_BIOMETRICS = 'biometrics.enabled';

export function lastSeenKey(userId: string): string {
  return `notifications.lastSeen.${userId}`;
}
