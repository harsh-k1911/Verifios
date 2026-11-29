import { StackActions, useNavigation } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { Button, C, Card, ErrorText, Field, Loading, Muted, Row, Screen, Select, TextLink } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { getJSON, KEYS, removeKey, setJSON } from '../../lib/storage';
import { friendlyError, supabase } from '../../lib/supabase';
import { currentAcademicYear, type Institution, type Scheme, type State } from '../../lib/types';

/** Shape saved to AsyncStorage (JSON) — ids only, objects are re-resolved from fresh data */
interface Draft {
  homeStateCode: string | null;
  schemeId: string | null;
  institutionId: string | null;
  enrollment: string;
  course: string;
  year: string;
  savedAt: string;
}

export default function NewRequestScreen() {
  const navigation = useNavigation();
  const { session } = useAuth();
  const [states, setStates] = useState<State[]>([]);
  const [schemes, setSchemes] = useState<Scheme[]>([]);
  const [institutions, setInstitutions] = useState<Institution[]>([]);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [restoredAt, setRestoredAt] = useState<string | null>(null);

  const [homeState, setHomeState] = useState<State | null>(null);
  const [scheme, setScheme] = useState<Scheme | null>(null);
  const [institution, setInstitution] = useState<Institution | null>(null);
  const [enrollment, setEnrollment] = useState('');
  const [course, setCourse] = useState('');
  const [year, setYear] = useState(currentAcademicYear());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const draftKey = KEYS.requestDraft(session!.user.id);

  // Load reference data (with error + retry), then restore any saved draft
  const load = useCallback(async () => {
    const [st, sc, ins] = await Promise.all([
      supabase.from('states').select('*').order('name'),
      supabase.from('schemes').select('*').order('name'),
      supabase.from('institutions').select('*').order('name'),
    ]);
    const err = st.error || sc.error || ins.error;
    if (err) {
      setLoadError(friendlyError(err));
      return;
    }
    const S = (st.data as State[]) ?? [];
    const SC = (sc.data as Scheme[]) ?? [];
    const I = (ins.data as Institution[]) ?? [];
    setStates(S);
    setSchemes(SC);
    setInstitutions(I);

    const d = await getJSON<Draft | null>(draftKey, null);
    if (__DEV__) console.log('[draft] restore', d ? 'found' : 'none');
    if (d) {
      setHomeState(S.find((x) => x.code === d.homeStateCode) ?? null);
      setScheme(SC.find((x) => x.id === d.schemeId) ?? null);
      setInstitution(I.find((x) => x.id === d.institutionId) ?? null);
      setEnrollment(d.enrollment);
      setCourse(d.course);
      setYear(d.year || currentAcademicYear());
      setRestoredAt(d.savedAt);
    }
    setReady(true);
  }, [draftKey]);

  useEffect(() => {
    // one-time fetch on mount; state is only set after the network calls resolve
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  // ---- Draft: saved on EVERY field change (explicit, no effect timers) ----
  type Fields = {
    homeState: State | null;
    scheme: Scheme | null;
    institution: Institution | null;
    enrollment: string;
    course: string;
    year: string;
  };
  const fields: Fields = { homeState, scheme, institution, enrollment, course, year };

  function saveDraft(next: Fields) {
    const empty = !next.homeState && !next.scheme && !next.institution && !next.enrollment && !next.course;
    if (empty) {
      removeKey(draftKey);
      return;
    }
    const draft: Draft = {
      homeStateCode: next.homeState?.code ?? null,
      schemeId: next.scheme?.id ?? null,
      institutionId: next.institution?.id ?? null,
      enrollment: next.enrollment,
      course: next.course,
      year: next.year,
      savedAt: new Date().toISOString(),
    };
    setJSON(draftKey, draft); // JSON.stringify happens inside setJSON
    if (__DEV__) console.log('[draft] saved', JSON.stringify({ ...draft, savedAt: undefined }));
  }

  /** Update one or more fields and persist the draft in the same step */
  function update(patch: Partial<Fields>) {
    const next = { ...fields, ...patch };
    if ('homeState' in patch) setHomeState(next.homeState);
    if ('scheme' in patch) setScheme(next.scheme);
    if ('institution' in patch) setInstitution(next.institution);
    if ('enrollment' in patch) setEnrollment(next.enrollment);
    if ('course' in patch) setCourse(next.course);
    if ('year' in patch) setYear(next.year);
    saveDraft(next);
  }

  function retryLoad() {
    setLoadError('');
    setReady(false);
    load();
  }

  function clearDraft() {
    setHomeState(null);
    setScheme(null);
    setInstitution(null);
    setEnrollment('');
    setCourse('');
    setYear(currentAcademicYear());
    setRestoredAt(null);
    removeKey(draftKey);
  }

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
    await removeKey(draftKey); // submitted → the draft is no longer needed
    // replace: Back from the new request goes to the list, not the empty form
    navigation.dispatch(StackActions.replace('StudentRequest', { requestId: data.id }));
  }

  if (loadError) {
    return (
      <Screen>
        <ErrorText>Couldn’t load the form: {loadError}</ErrorText>
        <Button title="Retry" onPress={retryLoad} />
      </Screen>
    );
  }
  if (!ready) return <Loading />;

  return (
    <Screen>
      {restoredAt ? (
        <Card style={{ marginBottom: 14, borderColor: C.info }}>
          <Muted>Draft restored from {new Date(restoredAt).toLocaleString('en-IN')} — saved on this phone.</Muted>
          <View style={{ marginTop: 6, alignSelf: 'flex-start' }}>
            <TextLink title="Clear draft" onPress={clearDraft} color={C.danger} />
          </View>
        </Card>
      ) : (
        <Muted style={{ marginBottom: 14 }}>Your answers are saved as a draft on this phone while you type.</Muted>
      )}
      <Select
        label="Home state (where your scholarship is from)"
        placeholder="Select state"
        items={states}
        value={homeState}
        onChange={(v) => update({ homeState: v, scheme: null })}
        getKey={(x) => x.code}
        getLabel={(x) => x.name}
      />
      <Select
        label="Scholarship scheme"
        placeholder={homeState ? 'Select scheme' : 'Select home state first'}
        items={stateSchemes}
        value={scheme}
        onChange={(v) => update({ scheme: v })}
        getKey={(x) => x.id}
        getLabel={(x) => x.name}
        getSub={(x) => x.authority_name}
      />
      <Select
        label="Your current institution"
        placeholder="Search by name, city or AISHE code"
        items={institutions}
        value={institution}
        onChange={(v) => update({ institution: v })}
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
      <Field label="Enrollment / roll number" value={enrollment} onChangeText={(v) => update({ enrollment: v })} autoCapitalize="characters" />
      <Field label="Course" value={course} onChangeText={(v) => update({ course: v })} placeholder="e.g. B.Tech Computer Science" />
      <Field label="Academic year" value={year} onChangeText={(v) => update({ year: v })} placeholder="2026-27" />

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
