import * as Notifications from 'expo-notifications';
import { AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications';
import { Linking, Platform } from 'react-native';
import { navigationRef } from '../navigation/navigationRef';
import type { Role } from './types';

/*
 * Local notifications for Veridex.
 * Events (new message, status change, new request, certificate revoked) arrive over the
 * Supabase Realtime socket; we turn them into a local notification on this phone.
 * Limitation (deliberate, documented): local notifications fire while the app is open or
 * recently backgrounded. Alerts for a fully closed app would need remote push (FCM).
 */

export type NotifTarget = 'chat' | 'request';
export interface NotifData {
  requestId: string;
  target: NotifTarget;
  [key: string]: unknown;
}

// Show alerts even while the app is in the foreground
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

let channelReady: Promise<boolean> | null = null;
let channelOk = false;

/**
 * Android 13+ shows the permission prompt only after a channel exists.
 * Every option is passed explicitly: on some devices/runtimes the native side throws a
 * NullPointerException when an optional field is left empty. If creating our channel still
 * fails, we fall back to Expo's default channel instead of blocking notifications entirely.
 */
export function ensureChannel(): Promise<boolean> {
  if (Platform.OS !== 'android') return Promise.resolve(true);
  channelReady ??= Notifications.setNotificationChannelAsync('veridex', {
    name: 'Verification updates',
    description: 'Messages and status changes for your verification requests',
    importance: AndroidImportance.HIGH,
    sound: 'default',
    vibrationPattern: [0, 250, 250, 250],
    enableVibrate: true,
    enableLights: true,
    lightColor: '#1D3B8B',
    showBadge: true,
    lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
    bypassDnd: false,
  })
    .then(() => {
      channelOk = true;
      return true;
    })
    .catch((e) => {
      channelOk = false;
      console.warn('Custom notification channel failed, using the default channel:', e?.message ?? e);
      return false;
    });
  return channelReady;
}

// 'unavailable' = the notifications module itself failed on this device/runtime
export type PermState = 'granted' | 'undetermined' | 'denied' | 'blocked' | 'unavailable';
export let lastPermError: string | null = null;

export async function getPermState(): Promise<PermState> {
  try {
    const p = await Notifications.getPermissionsAsync();
    lastPermError = null;
    if (p.granted) return 'granted';
    if (p.status === 'undetermined') return 'undetermined';
    return p.canAskAgain ? 'denied' : 'blocked'; // blocked = only fixable in system Settings
  } catch (e) {
    lastPermError = (e as Error)?.message ?? String(e);
    console.warn('Notification permission check failed:', lastPermError);
    return 'unavailable';
  }
}

export async function requestPermission(): Promise<PermState> {
  try {
    await ensureChannel();
    await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } });
  } catch (e) {
    lastPermError = (e as Error)?.message ?? String(e);
    console.warn('Notification permission request failed:', lastPermError);
    return 'unavailable';
  }
  return getPermState();
}

export function openSystemSettings() {
  Linking.openSettings();
}

/** Is the user already looking at the content this alert is about? Then don't alert. */
export function isViewing(requestId: string, target: NotifTarget): boolean {
  if (!navigationRef.isReady()) return false;
  const route = navigationRef.getCurrentRoute();
  const params = route?.params as { requestId?: string } | undefined;
  if (params?.requestId !== requestId) return false;
  if (target === 'chat') return route?.name === 'RequestChat';
  return route?.name === 'StudentRequest' || route?.name === 'InoRequest' || route?.name === 'RequestChat';
}

export async function notify(title: string, body: string, data: NotifData) {
  if (isViewing(data.requestId, data.target)) {
    if (__DEV__) console.log(`[notify] skipped (already viewing): ${title}`);
    return; // avoid redundant alert
  }
  const perm = await getPermState();
  if (perm !== 'granted') {
    if (__DEV__) console.log(`[notify] skipped (permission ${perm}): ${title}`);
    return;
  }
  if (__DEV__) console.log(`[notify] showing: ${title}`);
  try {
    await ensureChannel();
    await Notifications.scheduleNotificationAsync({
      // Only target our channel if it was created — otherwise Android's default channel is used
      content: { title, body, data, ...(Platform.OS === 'android' && channelOk ? { channelId: 'veridex' } : {}) },
      trigger: null,
    });
  } catch (e) {
    // Never crash the app because an alert couldn't be shown — the in-app data is already live
    console.warn('Could not show notification:', e);
  }
}

/** Deep-link from a tapped notification to the exact screen + data */
export function openTarget(data: Partial<NotifData> | undefined, role: Role | undefined, attempt = 0) {
  if (!data?.requestId || !data.target) return;
  if (!navigationRef.isReady()) {
    if (attempt < 20) setTimeout(() => openTarget(data, role, attempt + 1), 250); // cold start: wait for navigator
    return;
  }
  const nav = navigationRef as unknown as { navigate: (name: string, params: object) => void };
  if (data.target === 'chat') nav.navigate('RequestChat', { requestId: data.requestId });
  else nav.navigate(role === 'ino' ? 'InoRequest' : 'StudentRequest', { requestId: data.requestId });
}
