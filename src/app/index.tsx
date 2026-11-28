import { Redirect } from 'expo-router';
import { Text, View } from 'react-native';
import { Button, C, Loading, Screen } from '../components/ui';
import { useAuth } from '../lib/auth';

/** Entry point: sends each user to the area for their role */
export default function Index() {
  const { session, profile, loading, signOut } = useAuth();

  if (loading) return <Loading />;
  if (!session) return <Redirect href="/login" />;
  if (!profile) return <Loading />;

  switch (profile.role) {
    case 'student':
      return <Redirect href="/student" />;
    case 'ino':
      return <Redirect href="/ino" />;
    case 'officer':
      return <Redirect href="/officer" />;
    default:
      return (
        <Screen>
          <View style={{ paddingTop: 80 }}>
            <Text style={{ fontSize: 18, color: C.text, marginBottom: 12 }}>
              Admin tools are managed from the database for this version.
            </Text>
            <Button title="Log out" variant="outline" onPress={signOut} />
          </View>
        </Screen>
      );
  }
}
