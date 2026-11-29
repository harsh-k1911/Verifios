import { useNavigation, type StaticScreenProps } from '@react-navigation/native';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { AttestationCard, DocumentsCard, RequestSummary } from '../../components/RequestParts';
import { Timeline } from '../../components/Timeline';
import { Button, Card, Chips, ErrorText, Field, H2, LiveBadge, Loading, Muted, Screen } from '../../components/ui';
import { friendlyError, supabase } from '../../lib/supabase';
import { useRequestDetail } from '../../lib/useRequestDetail';

type Panel = 'none' | 'verify' | 'more_info' | 'reject' | 'revoke';

type Props = StaticScreenProps<{ requestId: string }>;

export default function InoRequestScreen({ route }: Props) {
  const id = route.params.requestId;
  const navigation = useNavigation();
  const { request, docs, attestation, events, loading, error, reload, live } = useRequestDetail(id);
  const [panel, setPanel] = useState<Panel>('none');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');

  // verification form
  const [yearOfStudy, setYearOfStudy] = useState('1');
  const [admission, setAdmission] = useState('');
  const [mode, setMode] = useState<'regular' | 'distance'>('regular');
  const [fee, setFee] = useState('');
  const [attendance, setAttendance] = useState('');
  const [hosteller, setHosteller] = useState<'yes' | 'no'>('no');
  const [note, setNote] = useState('');

  if (loading && !request) return <Loading />;
  if (!request)
    return (
      <Screen>
        <ErrorText>{error ? `Couldn’t load this request: ${error}` : 'Request not found.'}</ErrorText>
        <Button title="Retry" variant="outline" onPress={reload} />
      </Screen>
    );

  const open = ['pending', 'under_review'].includes(request.status);

  async function run(fn: () => PromiseLike<{ error: unknown }>, successMsg: string) {
    setFormError('');
    setBusy(true);
    const { error: e } = await fn();
    setBusy(false);
    if (e) {
      const msg = friendlyError(e);
      if (msg.startsWith('DUPLICATE')) Alert.alert('Duplicate detected', msg.replace('DUPLICATE: ', ''));
      else setFormError(msg);
      return;
    }
    setPanel('none');
    setNote('');
    Alert.alert('Done', successMsg);
    reload();
  }

  function submitVerify() {
    const y = parseInt(yearOfStudy, 10);
    const f = parseFloat(fee);
    const a = parseFloat(attendance);
    if (!(y >= 1 && y <= 6)) return setFormError('Year of study must be 1–6.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(admission)) return setFormError('Admission date format: YYYY-MM-DD');
    if (!(f >= 0)) return setFormError('Enter the fee charged.');
    if (!(a >= 0 && a <= 100)) return setFormError('Attendance must be 0–100.');
    run(
      () => supabase.rpc('ino_issue_attestation', {
        p_request_id: id,
        p_year_of_study: y,
        p_admission_date: admission,
        p_study_mode: mode,
        p_fee_charged: f,
        p_attendance_pct: a,
        p_is_hosteller: hosteller === 'yes',
        p_note: note.trim() || null,
      }),
      'Enrollment verified. The student now has a QR certificate.',
    );
  }

  return (
    <Screen>
      <LiveBadge status={live} />
      <View style={{ height: 8 }} />
      <RequestSummary r={request} showStudent />
      <Button
        title="💬  Message student"
        variant="outline"
        onPress={() => navigation.navigate('RequestChat', { requestId: id })}
        style={{ marginTop: 12 }}
      />
      <DocumentsCard requestId={id} docs={docs} canUpload={false} onChanged={reload} />
      {attestation ? <AttestationCard a={attestation} /> : null}

      {/* ---------- Actions ---------- */}
      {request.status === 'pending' ? (
        <Button
          title="Start review"
          variant="outline"
          loading={busy}
          onPress={() => run(() => supabase.rpc('ino_set_status', { p_request_id: id, p_status: 'under_review', p_note: null }), 'Marked as under review.')}
          style={{ marginTop: 12 }}
        />
      ) : null}

      {open && panel === 'none' ? (
        <View style={{ marginTop: 4 }}>
          <Button title="Verify enrollment" variant="success" onPress={() => setPanel('verify')} />
          <Button title="Request more information" variant="outline" onPress={() => setPanel('more_info')} />
          <Button title="Reject" variant="danger" onPress={() => setPanel('reject')} />
        </View>
      ) : null}

      {attestation?.status === 'active' && panel === 'none' ? (
        <Button title="Revoke certificate" variant="danger" onPress={() => setPanel('revoke')} style={{ marginTop: 12 }} />
      ) : null}

      {panel === 'verify' ? (
        <Card style={{ marginTop: 12 }}>
          <H2>Verify enrollment</H2>
          <Muted style={{ marginBottom: 12 }}>Confirm these details from your institution’s records.</Muted>
          <Field label="Year of study (1–6)" value={yearOfStudy} onChangeText={setYearOfStudy} keyboardType="number-pad" maxLength={1} />
          <Field label="Admission date (YYYY-MM-DD)" value={admission} onChangeText={setAdmission} placeholder="2026-08-01" />
          <Muted>Mode of study</Muted>
          <Chips options={[{ value: 'regular', label: 'Regular' }, { value: 'distance', label: 'Distance' }]} value={mode} onChange={setMode} />
          <Field label="Annual fee charged (₹)" value={fee} onChangeText={setFee} keyboardType="decimal-pad" />
          <Field label="Attendance %" value={attendance} onChangeText={setAttendance} keyboardType="decimal-pad" />
          <Muted>Hosteller?</Muted>
          <Chips options={[{ value: 'no', label: 'Day scholar' }, { value: 'yes', label: 'Hosteller' }]} value={hosteller} onChange={setHosteller} />
          <Field label="Remark (optional)" value={note} onChangeText={setNote} multiline />
          <ErrorText>{formError}</ErrorText>
          <Button title="Confirm & issue certificate" variant="success" onPress={submitVerify} loading={busy} />
          <Button title="Cancel" variant="outline" onPress={() => { setPanel('none'); setFormError(''); }} />
        </Card>
      ) : null}

      {panel === 'more_info' || panel === 'reject' || panel === 'revoke' ? (
        <Card style={{ marginTop: 12 }}>
          <H2>{panel === 'more_info' ? 'Request more information' : panel === 'reject' ? 'Reject request' : 'Revoke certificate'}</H2>
          <Field
            label={panel === 'revoke' ? 'Reason (e.g. student withdrew admission)' : 'Remark for the student (required)'}
            value={note}
            onChangeText={setNote}
            multiline
          />
          <ErrorText>{formError}</ErrorText>
          <Button
            title="Confirm"
            variant={panel === 'more_info' ? 'primary' : 'danger'}
            loading={busy}
            onPress={() => {
              if (!note.trim()) return setFormError('This field is required.');
              if (panel === 'revoke')
                run(() => supabase.rpc('ino_revoke_attestation', { p_attestation_id: attestation!.id, p_reason: note.trim() }), 'Certificate revoked. Scans will now show REVOKED.');
              else
                run(
                  () => supabase.rpc('ino_set_status', {
                    p_request_id: id,
                    p_status: panel === 'reject' ? 'rejected' : 'more_info_required',
                    p_note: note.trim(),
                  }),
                  panel === 'reject' ? 'Request rejected.' : 'Student has been asked for more information.',
                );
            }}
          />
          <Button title="Cancel" variant="outline" onPress={() => { setPanel('none'); setFormError(''); }} />
        </Card>
      ) : null}

      <Timeline events={events} />
    </Screen>
  );
}
