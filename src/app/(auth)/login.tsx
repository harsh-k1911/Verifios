import { Link } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Button, C, ErrorText, Field, Muted, Screen } from '../../components/ui';
import { friendlyError, supabase } from '../../lib/supabase';

export default function Login() {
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
    // on success the (auth) layout redirects automatically
  }

  return (
    <Screen>
      <View style={{ paddingTop: 72, marginBottom: 32 }}>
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
        <Muted>
          New student?{' '}
          <Link href="/register" style={{ color: C.primary, fontWeight: '700' }}>
            Create an account
          </Link>
        </Muted>
        <Muted style={{ marginTop: 16, textAlign: 'center' }}>
          Institution officers and scholarship officers use accounts authorised by the Veridex administrator.
        </Muted>
      </View>
    </Screen>
  );
}
