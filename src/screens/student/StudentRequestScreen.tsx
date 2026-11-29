import { useNavigation, type StaticScreenProps } from '@react-navigation/native';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { AttestationCard, DocumentsCard, RequestSummary } from '../../components/RequestParts';
import { Timeline } from '../../components/Timeline';
import { Button, Card, ErrorText, Field, H2, LiveBadge, Loading, Screen } from '../../components/ui';
import { friendlyError, supabase } from '../../lib/supabase';
import { useRequestDetail } from '../../lib/useRequestDetail';

type Props = StaticScreenProps<{ requestId: string }>;

export default function StudentRequestScreen({ route }: Props) {
  const id = route.params.requestId;
  const navigation = useNavigation();
  const { request, docs, attestation, events, loading, error, reload, live } = useRequestDetail(id);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  if (loading && !request) return <Loading />;
  if (!request)
    return (
      <Screen>
        <ErrorText>{error ? `Couldn’t load this request: ${error}` : 'Request not found.'}</ErrorText>
        <Button title="Retry" variant="outline" onPress={reload} />
      </Screen>
    );

  const canUpload = ['pending', 'under_review', 'more_info_required'].includes(request.status);

  async function resubmit() {
    if (!note.trim()) return Alert.alert('Add a note', 'Tell the institution what you changed or uploaded.');
    setBusy(true);
    const { error: e } = await supabase.rpc('student_resubmit', { p_request_id: id, p_note: note.trim() });
    setBusy(false);
    if (e) return Alert.alert('Error', friendlyError(e));
    setNote('');
    reload();
  }

  return (
    <Screen>
      <LiveBadge status={live} />
      <View style={{ height: 8 }} />
      <RequestSummary r={request} />
      <Button
        title="💬  Message your college verifier"
        variant="outline"
        onPress={() => navigation.navigate('RequestChat', { requestId: id })}
        style={{ marginTop: 12 }}
      />
      {attestation ? <AttestationCard a={attestation} showQr /> : null}
      <DocumentsCard requestId={id} docs={docs} canUpload={canUpload} onChanged={reload} />

      {request.status === 'more_info_required' ? (
        <Card style={{ marginTop: 12 }}>
          <H2>Respond to institution</H2>
          <Field label="What did you update?" value={note} onChangeText={setNote} multiline />
          <Button title="Resubmit for verification" onPress={resubmit} loading={busy} />
        </Card>
      ) : null}

      <Timeline events={events} />
    </Screen>
  );
}
