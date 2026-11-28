import { Redirect, Stack } from 'expo-router';
import { Pressable, Text } from 'react-native';
import { useAuth } from '../lib/auth';
import type { Role } from '../lib/types';
import { C, Loading } from './ui';

/** Stack navigator that only renders for the given role; everyone else is bounced to "/" */
export function RoleStack({ role }: { role: Role }) {
  const { session, profile, loading, signOut } = useAuth();
  if (loading) return <Loading />;
  if (!session) return <Redirect href="/login" />;
  if (!profile) return <Loading />;
  if (profile.role !== role) return <Redirect href="/" />;

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: C.card },
        headerTintColor: C.primary,
        headerTitleStyle: { fontWeight: '700', color: C.text },
        contentStyle: { backgroundColor: C.bg },
        headerRight: () => (
          <Pressable onPress={signOut} hitSlop={10}>
            <Text style={{ color: C.danger, fontWeight: '600' }}>Log out</Text>
          </Pressable>
        ),
      }}
    />
  );
}
