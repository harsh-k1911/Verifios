import { useNavigation } from '@react-navigation/native';
import { useState } from 'react';
import { Image, Text, View } from 'react-native';
import { Button, C, ErrorText, Field, Muted, Screen, TextLink } from '../../components/ui';
import { friendlyError, supabase } from '../../lib/supabase';

export default function LoginScreen() {
  const navigation = useNavigation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function onLogin() {
    setError('');
    if (!email.trim() || !password) return setError('Enter email and password.');
    setBusy(true);
    const { error: e } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (e) setError(friendlyError(e));
    // on success the navigator switches to the user's role screens automatically
  }

  return (
    <Screen>
      <View style={{ paddingTop: 64, marginBottom: 32 }}>
        <Image
          source={require('../../../assets/logo.png')}
          style={{ width: 72, height: 72, marginBottom: 16 }}
          accessibilityLabel="Veridex logo"
        />
        <Text style={{ fontSize: 34, fontWeight: '800', color: C.primary }}>Veridex</Text>
        <Text style={{ fontSize: 15, color: C.muted, marginTop: 4 }}>
          Inter-State Scholarship Verification
        </Text>
      </View>

      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none"
        keyboardType="email-address" placeholder="you@example.com" />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry placeholder="••••••••" />
      <ErrorText>{error}</ErrorText>
      <Button title="Log in" onPress={onLogin} loading={busy} />

      <View style={{ marginTop: 24, alignItems: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Muted>New student?</Muted>
          <TextLink title="Create an account" onPress={() => navigation.navigate('Register')} />
        </View>
        <Muted style={{ marginTop: 16, textAlign: 'center' }}>
          Institution officers and scholarship officers use accounts authorised by the Veridex administrator.
        </Muted>
      </View>
    </Screen>
  );
}
