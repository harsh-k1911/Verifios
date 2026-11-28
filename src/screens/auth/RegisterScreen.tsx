import { useNavigation } from '@react-navigation/native';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Button, C, ErrorText, Field, Muted, Screen, TextLink } from '../../components/ui';
import { friendlyError, supabase } from '../../lib/supabase';

export default function RegisterScreen() {
  const navigation = useNavigation();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [apaar, setApaar] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  async function onRegister() {
    setError('');
    setInfo('');
    if (name.trim().length < 2) return setError('Enter your full name.');
    if (!email.includes('@')) return setError('Enter a valid email.');
    if (password.length < 6) return setError('Password must be at least 6 characters.');
    if (apaar && !/^\d{12}$/.test(apaar.trim())) return setError('APAAR ID must be 12 digits (or leave it empty).');

    setBusy(true);
    const { data, error: e } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { full_name: name.trim() } },
    });
    if (e) {
      setBusy(false);
      return setError(friendlyError(e));
    }
    if (data.session && apaar.trim()) {
      const { error: e2 } = await supabase
        .from('profiles')
        .update({ apaar_id: apaar.trim() })
        .eq('id', data.session.user.id);
      if (e2) setError(friendlyError(e2));
    }
    setBusy(false);
    if (!data.session) setInfo('Account created. Check your email to confirm, then log in.');
  }

  return (
    <Screen>
      <View style={{ paddingTop: 48, marginBottom: 24 }}>
        <Text style={{ fontSize: 26, fontWeight: '800', color: C.text }}>Student registration</Text>
        <Muted>Every new account is a student account.</Muted>
      </View>

      <Field label="Full name" value={name} onChangeText={setName} placeholder="As on your ID card" />
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry />
      <Field label="APAAR ID (optional, 12 digits)" value={apaar} onChangeText={setApaar} keyboardType="number-pad" maxLength={12} />
      <ErrorText>{error}</ErrorText>
      {info ? <Text style={{ color: C.success, marginVertical: 8 }}>{info}</Text> : null}
      <Button title="Create account" onPress={onRegister} loading={busy} />

      <View style={{ marginTop: 24, alignItems: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Muted>Already registered?</Muted>
          <TextLink title="Log in" onPress={() => navigation.goBack()} />
        </View>
      </View>
    </Screen>
  );
}
