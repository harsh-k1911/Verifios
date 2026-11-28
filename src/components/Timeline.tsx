import { Text, View } from 'react-native';
import { fmtDate, STATUS_LABEL, type RequestEvent } from '../lib/types';
import { C, Card, H2, Muted } from './ui';

const EVENT_LABEL: Record<string, string> = {
  created: 'Request submitted',
  status_changed: 'Status changed',
  attested: 'Enrollment verified — attestation issued',
  revoked: 'Attestation revoked',
  resubmitted: 'Student resubmitted',
};

export function Timeline({ events }: { events: RequestEvent[] }) {
  return (
    <Card style={{ marginTop: 12 }}>
      <H2>Timeline</H2>
      {events.length === 0 ? <Muted>No activity yet</Muted> : null}
      {events.map((e, i) => (
        <View key={e.id} style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ alignItems: 'center' }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: C.primary, marginTop: 5 }} />
            {i < events.length - 1 ? <View style={{ width: 2, flex: 1, backgroundColor: C.border }} /> : null}
          </View>
          <View style={{ flex: 1, paddingBottom: 14 }}>
            <Text style={{ fontWeight: '600', color: C.text }}>
              {EVENT_LABEL[e.event] ?? e.event}
              {e.event === 'status_changed' && e.to_status ? ` → ${STATUS_LABEL[e.to_status]}` : ''}
            </Text>
            {e.note ? <Text style={{ color: C.text, marginTop: 2 }}>{e.note}</Text> : null}
            <Muted>{fmtDate(e.created_at)}</Muted>
          </View>
        </View>
      ))}
    </Card>
  );
}
