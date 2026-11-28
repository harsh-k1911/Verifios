import Constants from 'expo-constants';
import { Text, View } from 'react-native';
import { Button, C, Card, H2, Muted, Row, Screen } from '../../components/ui';
import { useAuth } from '../../lib/auth';

const ROLE_LABEL = {
  student: 'Student',
  ino: 'Institute Nodal Officer',
  officer: 'Scholarship Officer',
  admin: 'Administrator',
} as const;

export default function ProfileScreen() {
  const { profile, session, institutionName, signOut } = useAuth();
  if (!profile) return null;

  return (
    <Screen>
      <View style={{ alignItems: 'center', marginVertical: 16 }}>
        <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#fff', fontSize: 28, fontWeight: '800' }}>
            {(profile.full_name || profile.email || '?').charAt(0).toUpperCase()}
          </Text>
        </View>
        <Text style={{ fontSize: 20, fontWeight: '700', color: C.text, marginTop: 10 }}>{profile.full_name || '—'}</Text>
        <Muted>{ROLE_LABEL[profile.role]}</Muted>
      </View>

      <Card>
        <H2>Account</H2>
        <Row label="Email" value={profile.email ?? session?.user.email ?? '—'} />
        <Row label="Role" value={ROLE_LABEL[profile.role]} />
        {profile.role === 'ino' ? <Row label="Institution" value={institutionName ?? 'Not assigned'} /> : null}
        {profile.role === 'student' ? <Row label="APAAR ID" value={profile.apaar_id ?? 'Not added'} /> : null}
      </Card>

      <Button title="Log out" variant="danger" onPress={signOut} style={{ marginTop: 16 }} />
      <Muted style={{ textAlign: 'center', marginTop: 16 }}>Veridex v{Constants.expoConfig?.version ?? '1.0.0'}</Muted>
    </Screen>
  );
}
