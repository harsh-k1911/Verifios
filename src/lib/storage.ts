import AsyncStorage from '@react-native-async-storage/async-storage';

/*
 * Small typed wrapper around AsyncStorage.
 * AsyncStorage only stores strings, so every value is serialised with JSON.stringify
 * on write and restored with JSON.parse on read. A corrupted value falls back safely
 * instead of crashing the app.
 */

export async function getJSON<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw == null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export async function setJSON<T>(key: string, value: T): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage full / unavailable — non-fatal, the app keeps working without persistence
  }
}

export async function removeKey(key: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export const KEYS = {
  outbox: (requestId: string) => `veridex:outbox:${requestId}`,
  notifPrompt: 'veridex:notif-prompt',
  requestDraft: (userId: string) => `veridex:new-request-draft:${userId}`,
  navState: (userId: string) => `veridex:nav-state:${userId}`,
};
