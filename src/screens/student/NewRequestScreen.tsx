import { StackActions, useNavigation } from '@react-navigation/native';
import { useEffect, useMemo, useState } from 'react';
import { Button, Card, ErrorText, Field, Loading, Muted, Row, Screen, Select } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { friendlyError, supabase } from '../../lib/supabase';
import { currentAcademicYear, type Institution, type Scheme, type State } from '../../lib/types';

export default function NewRequestScreen() {
  const navigation = useNavigation();
  const { session } = useAuth();
  const [states, setStates] = useState<State[]>([]);
  const [schemes, setSchemes] = useState<Scheme[]>([]);
  const [institutions, setInstitutions] = useState<Institution[]>([]);
  const [ready, setReady] = useState(false);

  const [homeState, setHomeState] = useState<State | null>(null);
  const [scheme, setScheme] = useState<Scheme | null>(null);
  const [institution, setInstitution] = useState<Institution | null>(null);
  const [enrollment, setEnrollment] = useState('');
  const [course, setCourse] = useState('');
  const [year, setYear] = useState(currentAcademicYear());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      const [st, sc, ins] = await Promise.all([
        supabase.from('states').select('*').order('name'),
        supabase.from('schemes').select('*').order('name'),
        supabase.from('institutions').select('*').order('name'),
      ]);
      setStates((st.data as State[]) ?? []);
      setSchemes((sc.data as Scheme[]) ?? []);
      setInstitutions((ins.data as Institution[]) ?? []);
      setReady(true);
    })();
  }, []);

  const stateName = useMemo(() => Object.fromEntries(states.map((x) => [x.code, x.name])), [states]);
  const stateSchemes = schemes.filter((x) => x.home_state_code === homeState?.code);
  const isInterState = !!(homeState && institution && institution.state_code !== homeState.code);

  async function submit() {
    setError('');
    if (!homeState || !scheme || !institution) return setError('Select home state, scheme and institution.');
    if (!enrollment.trim() || !course.trim()) return setError('Enter enrollment number and course.');
    if (!/^\d{4}-\d{2}$/.test(year.trim())) return setError('Academic year format: 2026-27');

    setBusy(true);
    const { data, error: e } = await supabase
      .from('verification_requests')
      .insert({
        student_id: session!.user.id,
        institution_id: institution.id,
        scheme_id: scheme.id,
        home_state_code: homeState.code,
        enrollment_no: enrollment.trim(),
        course: course.trim(),
        academic_year: year.trim(),
      })
      .select('id')
      .single();
    setBusy(false);
    if (e) return setError(friendlyError(e));
    // replace: Back from the new request goes to the list, not the empty form
    navigation.dispatch(StackActions.replace('StudentRequest', { requestId: data.id }));
  }

  if (!ready) return <Loading />;

  return (
    <Screen>
      <Select
        label="Home state (where your scholarship is from)"
        placeholder="Select state"
        items={states}
        value={homeState}
        onChange={(v) => { setHomeState(v); setScheme(null); }}
        getKey={(x) => x.code}
        getLabel={(x) => x.name}
      />
      <Select
        label="Scholarship scheme"
        placeholder={homeState ? 'Select scheme' : 'Select home state first'}
        items={stateSchemes}
        value={scheme}
        onChange={setScheme}
        getKey={(x) => x.id}
        getLabel={(x) => x.name}
        getSub={(x) => x.authority_name}
      />
      <Select
        label="Your current institution"
        placeholder="Search by name, city or AISHE code"
        items={institutions}
        value={institution}
        onChange={setInstitution}
        getKey={(x) => x.id}
        getLabel={(x) => x.name}
        getSub={(x) => `${x.city}, ${stateName[x.state_code] ?? x.state_code} · AISHE ${x.aishe_code}`}
      />
      {isInterState ? (
        <Card style={{ marginBottom: 14, borderColor: '#175CD3' }}>
          <Muted>
            Inter-state case: {institution!.name} ({stateName[institution!.state_code]}) will verify you for a{' '}
            {homeState!.name} scheme.
          </Muted>
        </Card>
      ) : null}
      <Field label="Enrollment / roll number" value={enrollment} onChangeText={setEnrollment} autoCapitalize="characters" />
      <Field label="Course" value={course} onChangeText={setCourse} placeholder="e.g. B.Tech Computer Science" />
      <Field label="Academic year" value={year} onChangeText={setYear} placeholder="2026-27" />

      {scheme ? (
        <Card style={{ marginBottom: 8 }}>
          <Row label="Authority" value={scheme.authority_name} />
          <Row label="Scheme" value={scheme.name} />
        </Card>
      ) : null}

      <ErrorText>{error}</ErrorText>
      <Button title="Submit request" onPress={submit} loading={busy} />
      <Muted style={{ marginTop: 10 }}>You can upload documents on the next screen.</Muted>
    </Screen>
  );
}
