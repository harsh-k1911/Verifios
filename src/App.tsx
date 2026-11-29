import { DefaultTheme, type NavigationState } from '@react-navigation/native';
import * as Linking from 'expo-linking';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NotificationsBridge } from './components/NotificationsBridge';
import { OfflineBanner } from './components/OfflineBanner';
import { Button, C, Loading } from './components/ui';
import { AuthProvider, useAuth } from './lib/auth';
import { getJSON, KEYS, setJSON } from './lib/storage';
import type { Role } from './lib/types';
import { navigationRef } from './navigation/navigationRef';
import { Navigation } from './navigation/RootNavigator';

const theme = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, primary: C.primary, background: C.bg, card: C.card, text: C.text, border: C.border },
};

// veridex://student/request/<id> and the Expo Go equivalent open the right screen
const linking = { prefixes: [Linking.createURL('/'), 'veridex://'] };

/** What we save so the app reopens on the same screen (JSON in AsyncStorage) */
interface SavedNav {
  role: Role;
  state: NavigationState;
}

/**
 * Restores the last screen for this user after the app was minimised and killed by the OS,
 * or closed and reopened. Saved per user and role, so another account never inherits it.
 */
function useNavPersistence(userId: string | undefined, role: Role | undefined) {
  const [restored, setRestored] = useState<{ key: string; state: NavigationState | undefined } | null>(null);
  const key = userId && role ? KEYS.navState(userId) : null;

  useEffect(() => {
    if (!key || !role) return;
    getJSON<SavedNav | null>(key, null).then((saved) =>
      setRestored({ key, state: saved && saved.role === role ? saved.state : undefined }),
    );
  }, [key, role]);

  const ready = !key || restored?.key === key;
  const initialState = key && restored?.key === key ? restored.state : undefined;
  const save = (state: NavigationState | undefined) => {
    if (key && role && state) setJSON<SavedNav>(key, { role, state });
  };
  return { ready, initialState, save };
}

function Root() {
  const { session, profile, loading, profileError, refreshProfile, signOut } = useAuth();
  const nav = useNavPersistence(session?.user.id, profile?.role);

  // 1) Checking the stored login on app start
  if (loading) return <Loading />;

  // 2) Signed in, but the profile couldn't be loaded → show why, never spin forever
  if (session && profileError) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: C.bg }}>
        <Text style={{ fontSize: 20, fontWeight: '700', color: C.text, marginBottom: 8 }}>
          Couldn’t load your account
        </Text>
        <Text style={{ color: C.muted, marginBottom: 16 }}>{profileError}</Text>
        <Button title="Retry" onPress={refreshProfile} />
        <Button title="Log out" variant="outline" onPress={signOut} />
      </View>
    );
  }

  // 3) Signed in, profile (or the saved screen) still on its way
  if (session && (!profile || !nav.ready)) return <Loading />;

  // 4) Navigator picks the screen group from login state + role
  return (
    <View style={{ flex: 1 }}>
      <Navigation
        key={session?.user.id ?? 'signed-out'}
        ref={navigationRef}
        theme={theme}
        linking={linking}
        initialState={session ? nav.initialState : undefined}
        onStateChange={(st) => session && nav.save(st)}
      />
      {session ? <NotificationsBridge /> : null}
      <OfflineBanner />
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="dark" />
        <Root />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
