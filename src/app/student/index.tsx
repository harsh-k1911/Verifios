import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, RefreshControl, Text, View } from 'react-native';
import { Button, C, Card, ErrorText, H1, Muted, StatusBadge } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { supabase } from '../../lib/supabase';
import { fmtDate, type VerificationRequest } from '../../lib/types';

export default function StudentHome() {
  const { profile } = useAuth();
  const [items, setItems] = useState<VerificationRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error: e } = await supabase
      .from('verification_requests')
      .select('*, institutions(name, aishe_code, state_code, city), schemes(name, authority_name)')
      .order('created_at', { ascending: false });
    setLoading(false);
    if (e) return setError(e.message);
    setError('');
    setItems((data as VerificationRequest[]) ?? []);
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const counts = {
    open: items.filter((i) => ['pending', 'under_review', 'more_info_required'].includes(i.status)).length,
    verified: items.filter((i) => i.status === 'verified').length,
  };

  return (
    <>
      <Stack.Screen options={{ title: 'My Verifications' }} />
      <FlatList
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        data={items}
        keyExtractor={(i) => i.id}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
        ListHeaderComponent={
          <View style={{ marginBottom: 12 }}>
            <H1>Hi, {profile?.full_name?.split(' ')[0] || 'Student'}</H1>
            <Muted>Get your current college to verify your enrollment for your home-state scholarship.</Muted>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <Card style={{ flex: 1 }}>
                <Text style={{ fontSize: 22, fontWeight: '800', color: C.warning }}>{counts.open}</Text>
                <Muted>Open</Muted>
              </Card>
              <Card style={{ flex: 1 }}>
                <Text style={{ fontSize: 22, fontWeight: '800', color: C.success }}>{counts.verified}</Text>
                <Muted>Verified</Muted>
              </Card>
            </View>
            <Button title="+ New verification request" onPress={() => router.push('/student/new-request')} style={{ marginTop: 14 }} />
            <ErrorText>{error}</ErrorText>
          </View>
        }
        ListEmptyComponent={loading ? undefined : <Muted>No requests yet.</Muted>}
        renderItem={({ item }) => (
          <Card style={{ marginBottom: 10 }} onPress={() => router.push(`/student/request/${item.id}`)}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
              <Text style={{ fontSize: 15, fontWeight: '700', color: C.text, flex: 1 }}>
                {item.institutions?.name}
              </Text>
              <StatusBadge status={item.status} />
            </View>
            <Muted style={{ marginTop: 4 }}>{item.schemes?.name}</Muted>
            <Muted>{item.course} · {item.academic_year} · Submitted {fmtDate(item.created_at)}</Muted>
          </Card>
        )}
      />
    </>
  );
}
