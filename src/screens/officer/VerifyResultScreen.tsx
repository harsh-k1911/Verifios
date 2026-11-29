import type { StaticScreenProps } from '@react-navigation/native';
import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Button, C, Card, ErrorText, Loading, Muted, Row, Screen } from '../../components/ui';
import { friendlyError, supabase } from '../../lib/supabase';
import { fmtDate, type VerifyResult } from '../../lib/types';

type Props = StaticScreenProps<{ attestationId: string }>;

export default function VerifyResultScreen({ route }: Props) {
  const id = route.params.attestationId;
  const [res, setRes] = useState<VerifyResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const check = useCallback(async () => {
    const { data, error: e } = await supabase.rpc('verify_attestation', { p_attestation_id: id });
    setLoading(false);
    if (e) return setError(friendlyError(e));
    setError('');
    setRes(((data as VerifyResult[]) ?? [])[0] ?? null);
  }, [id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    check();
  }, [check]);

  // A network failure must never be shown as "NOT FOUND" — that would wrongly reject a valid certificate
  if (!loading && error) {
    return (
      <Screen>
        <View style={{ backgroundColor: C.warning, borderRadius: 16, padding: 24, alignItems: 'center', marginBottom: 16 }}>
          <Text style={{ color: '#fff', fontSize: 26, fontWeight: '900' }}>COULDN’T CHECK</Text>
          <Text style={{ color: '#fff', marginTop: 6, textAlign: 'center' }}>
            The certificate could not be checked right now. This is not a verification result.
          </Text>
        </View>
        <ErrorText>{error}</ErrorText>
        <Button
          title="Try again"
          onPress={() => {
            setLoading(true);
            setError('');
            check();
          }}
        />
      </Screen>
    );
  }

  if (loading) return <Loading />;

  const valid = res?.status === 'active';
  const color = !res ? C.danger : valid ? C.success : C.danger;
  const title = !res ? 'NOT FOUND' : valid ? 'VALID' : 'REVOKED';
  const sub = !res
    ? 'No Veridex certificate exists with this ID. Treat it as not verified.'
    : valid
      ? 'Enrollment verified by the institution and currently active.'
      : 'The institution has withdrawn this verification. Do not process on its basis.';

  return (
    <Screen>
      <View style={{ backgroundColor: color, borderRadius: 16, padding: 24, alignItems: 'center', marginBottom: 16 }}>
        <Text style={{ color: '#fff', fontSize: 34, fontWeight: '900', letterSpacing: 2 }}>{title}</Text>
        <Text style={{ color: '#fff', marginTop: 6, textAlign: 'center' }}>{sub}</Text>
      </View>
      <ErrorText>{error}</ErrorText>
      {res ? (
        <Card>
          <Row label="Student" value={res.student_name} />
          <Row label="Institution" value={res.institution_name} />
          <Row label="AISHE code" value={res.institution_aishe} />
          <Row label="Institution state" value={res.institution_state} />
          <Row label="Course" value={res.course} />
          <Row label="Academic year" value={res.academic_year} />
          <Row label="Year of study" value={String(res.year_of_study)} />
          <Row label="Attendance" value={`${res.attendance_pct}%`} />
          <Row label="Issued" value={fmtDate(res.issued_at)} />
          {!valid ? (
            <>
              <Row label="Revoked on" value={res.revoked_at ? fmtDate(res.revoked_at) : '—'} />
              <Row label="Reason" value={res.revoke_reason ?? '—'} />
            </>
          ) : null}
        </Card>
      ) : null}
      <Muted style={{ marginTop: 16, textAlign: 'center' }}>
        The institution verifies enrollment only. Scholarship eligibility is decided by the home-state authority.
      </Muted>
    </Screen>
  );
}
