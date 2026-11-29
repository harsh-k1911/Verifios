import { DefaultTheme } from '@react-navigation/native';
import * as Linking from 'expo-linking';
import { StatusBar } from 'expo-status-bar';
import { Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NotificationsBridge } from './components/NotificationsBridge';
import { OfflineBanner } from './components/OfflineBanner';
import { Button, C, Loading } from './components/ui';
import { AuthProvider, useAuth } from './lib/auth';
import { navigationRef } from './navigation/navigationRef';
import { Navigation } from './navigation/RootNavigator';

const theme = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, primary: C.primary, background: C.bg, card: C.card, text: C.text, border: C.border },
};

// veridex://student/request/<id> and the Expo Go equivalent open the right screen
const linking = { prefixes: [Linking.createURL('/'), 'veridex://'] };

function Root() {
  const { session, profile, loading, profileError, refreshProfile, signOut } = useAuth();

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

  // 3) Signed in, profile still on its way
  if (session && !profile) return <Loading />;

  // 4) Navigator picks the screen group from login state + role
  return (
    <View style={{ flex: 1 }}>
      <Navigation ref={navigationRef} theme={theme} linking={linking} />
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
