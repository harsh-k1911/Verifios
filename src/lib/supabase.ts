import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
export const SUPABASE_KEY = process.env.EXPO_PUBLIC_SUPABASE_KEY ?? '';
const url = SUPABASE_URL;
const key = SUPABASE_KEY;

if (!url || !key || key.startsWith('PASTE_')) {
  console.warn('Supabase URL/key missing — set them in .env (local) and eas.json (APK builds).');
}

export const supabase = createClient(url ?? '', key ?? '', {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Refresh tokens only while the app is in the foreground (Supabase RN recommendation)
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

/** Turns Postgres/RPC errors into short, human messages */
export function friendlyError(e: unknown): string {
  const msg = (e as { message?: string })?.message ?? String(e);
  if (msg.includes('one_open_request_per_year'))
    return 'You already have an open request for this academic year.';
  if (msg.includes('Invalid login credentials')) return 'Wrong email or password.';
  if (msg.includes('apaar_id') && msg.includes('duplicate'))
    return 'This APAAR ID is already linked to another account.';
  return msg;
}
