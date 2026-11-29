import { useFocusEffect, useNavigation, useScrollToTop } from '@react-navigation/native';
import { useCallback, useRef, useState } from 'react';
import { FlatList, RefreshControl, Text, View } from 'react-native';
import { NotificationPrompt } from '../../components/NotificationPrompt';
import { Button, C, Card, Chips, ErrorText, H1, LiveBadge, Muted, StatusBadge } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { useLive } from '../../lib/realtime';
import { supabase } from '../../lib/supabase';
import { fmtDate, type RequestStatus, type VerificationRequest } from '../../lib/types';

type Filter = 'open' | 'verified' | 'rejected' | 'all';
const FILTER_STATUSES: Record<Filter, RequestStatus[] | null> = {
  open: ['pending', 'under_review', 'more_info_required'],
  verified: ['verified'],
  rejected: ['rejected'],
  all: null,
};

export default function InboxScreen() {
  const navigation = useNavigation();
  const listRef = useRef<FlatList<VerificationRequest>>(null);
  useScrollToTop(listRef); // tapping the active tab scrolls the list back to the top
  const { institutionName } = useAuth();
  const [filter, setFilter] = useState<Filter>('open');
  const [items, setItems] = useState<VerificationRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    let q = supabase
      .from('verification_requests')
      .select('*, institutions(name, aishe_code, state_code, city), schemes(name, authority_name), profiles(full_name, email, apaar_id)')
      .order('created_at', { ascending: true });
    const st = FILTER_STATUSES[filter];
    if (st) q = q.in('status', st);
    const { data, error: e } = await q;
    setLoading(false);
    if (e) return setError(e.message);
    setError('');
    setItems((data as VerificationRequest[]) ?? []);
  }, [filter]);

  useFocusEffect(useCallback(() => { load(); }, [load]));
  // Live: any change to a request this user can see (RLS-filtered) refreshes the list
  const live = useLive('ino-inbox', [{ table: 'verification_requests', event: '*' }], () => load(), load, 15_000);

  return (
    <>
      <FlatList
        ref={listRef}
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        data={items}
        keyExtractor={(i) => i.id}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
        ListHeaderComponent={
          <View style={{ marginBottom: 8 }}>
            <H1>{institutionName ?? 'Your institution'}</H1>
            <Muted>Institute Nodal Officer</Muted>
            <View style={{ marginTop: 6, marginBottom: 12 }}><LiveBadge status={live} /></View>
            <View style={{ marginBottom: 12 }}>
              <NotificationPrompt reason="Get an alert when a student submits a request, resubmits, or sends you a message." />
            </View>
            <Chips
              options={[
                { value: 'open', label: 'Open' },
                { value: 'verified', label: 'Verified' },
                { value: 'rejected', label: 'Rejected' },
                { value: 'all', label: 'All' },
              ]}
              value={filter}
              onChange={setFilter}
            />
            {error ? (
              <View>
                <ErrorText>Couldn’t load requests: {error}</ErrorText>
                <Button title="Retry" variant="outline" onPress={load} />
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={loading ? undefined : <Muted>Nothing here.</Muted>}
        renderItem={({ item }) => {
          const interState = item.institutions && item.home_state_code !== item.institutions.state_code;
          return (
            <Card style={{ marginBottom: 10 }} onPress={() => navigation.navigate('InoRequest', { requestId: item.id })}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                <Text style={{ fontSize: 15, fontWeight: '700', color: C.text, flex: 1 }}>
                  {item.profiles?.full_name || 'Student'}
                </Text>
                <StatusBadge status={item.status} />
              </View>
              <Muted style={{ marginTop: 4 }}>{item.enrollment_no} · {item.course} · {item.academic_year}</Muted>
              <Muted>
                Home state: {item.home_state_code}
                {interState ? '  ·  INTER-STATE' : ''}  ·  {fmtDate(item.created_at)}
              </Muted>
            </Card>
          );
        }}
      />
    </>
  );
}
