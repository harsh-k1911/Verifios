import { useFocusEffect, useNavigation, useScrollToTop } from '@react-navigation/native';
import { useCallback, useRef, useState } from 'react';
import { FlatList, RefreshControl, Text, View } from 'react-native';
import { NotificationPrompt } from '../../components/NotificationPrompt';
import { Button, C, Card, ErrorText, H1, LiveBadge, Muted, StatusBadge } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { useLive } from '../../lib/realtime';
import { supabase } from '../../lib/supabase';
import { fmtDate, type VerificationRequest } from '../../lib/types';

export default function StudentHomeScreen() {
  const navigation = useNavigation();
  const listRef = useRef<FlatList<VerificationRequest>>(null);
  useScrollToTop(listRef); // tapping the active tab scrolls the list back to the top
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
  // Live: any change to a request this user can see (RLS-filtered) refreshes the list
  const live = useLive('student-list', [{ table: 'verification_requests', event: '*' }], () => load(), load, 15_000);

  const counts = {
    open: items.filter((i) => ['pending', 'under_review', 'more_info_required'].includes(i.status)).length,
    verified: items.filter((i) => i.status === 'verified').length,
  };

  return (
    <>
      <FlatList
        ref={listRef}
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        data={items}
        keyExtractor={(i) => i.id}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
        ListHeaderComponent={
          <View style={{ marginBottom: 12 }}>
            <H1>Hi, {profile?.full_name?.split(' ')[0] || 'Student'}</H1>
            <Muted>Get your current college to verify your enrollment for your home-state scholarship.</Muted>
            <View style={{ marginTop: 8 }}><LiveBadge status={live} /></View>
            <NotificationPrompt reason="Get an alert when your college replies, asks for more information, or verifies your enrollment." />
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
            <Button title="+ New verification request" onPress={() => navigation.navigate('NewRequest')} style={{ marginTop: 14 }} />
            {error ? (
              <View>
                <ErrorText>Couldn’t load requests: {error}</ErrorText>
                <Button title="Retry" variant="outline" onPress={load} />
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={loading ? undefined : <Muted>No requests yet.</Muted>}
        renderItem={({ item }) => (
          <Card style={{ marginBottom: 10 }} onPress={() => navigation.navigate('StudentRequest', { requestId: item.id })}>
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
