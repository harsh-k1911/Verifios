import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { docLabel, DOC_TYPES, openDocument, pickAndUpload, type DocType } from '../lib/documents';
import { friendlyError } from '../lib/supabase';
import { fmtDate, QR_PREFIX, type Attestation, type DocumentRow, type VerificationRequest } from '../lib/types';
import { Button, C, Card, Chips, H2, Muted, Row, StatusBadge, TextLink } from './ui';

export function RequestSummary({ r, showStudent }: { r: VerificationRequest; showStudent?: boolean }) {
  return (
    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
        <H2>Request</H2>
        <StatusBadge status={r.status} />
      </View>
      {showStudent ? <Row label="Student" value={r.profiles?.full_name || '—'} /> : null}
      {showStudent && r.profiles?.apaar_id ? <Row label="APAAR ID" value={r.profiles.apaar_id} /> : null}
      <Row label="Institution" value={r.institutions?.name} />
      <Row label="AISHE code" value={r.institutions?.aishe_code} />
      <Row label="Home state" value={r.home_state_code} />
      <Row label="Scheme" value={r.schemes?.name} />
      <Row label="Enrollment no." value={r.enrollment_no} />
      <Row label="Course" value={r.course} />
      <Row label="Academic year" value={r.academic_year} />
      <Row label="Submitted" value={fmtDate(r.created_at)} />
      {r.remarks ? (
        <View style={{ marginTop: 10, padding: 10, backgroundColor: '#FFF7ED', borderRadius: 8 }}>
          <Text style={{ fontWeight: '700', color: C.warning }}>Remark from institution</Text>
          <Text style={{ color: C.text, marginTop: 2 }}>{r.remarks}</Text>
        </View>
      ) : null}
    </Card>
  );
}

export function DocumentsCard({
  requestId, docs, canUpload, onChanged,
}: { requestId: string; docs: DocumentRow[]; canUpload: boolean; onChanged: () => void }) {
  const [type, setType] = useState<DocType>('bonafide');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);

  async function upload() {
    try {
      setBusy(true);
      setProgress(null);
      const r = await pickAndUpload(requestId, type, setProgress);
      if (r === 'ok') onChanged();
    } catch (e) {
      Alert.alert('Upload failed', friendlyError(e));
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  return (
    <Card style={{ marginTop: 12 }}>
      <H2>Documents</H2>
      {docs.length === 0 ? <Muted>No documents uploaded.</Muted> : null}
      {docs.map((d) => (
        <View key={d.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: C.border }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '600', color: C.text }}>{docLabel(d.doc_type)}</Text>
            <Muted>{fmtDate(d.uploaded_at)}</Muted>
          </View>
          <TextLink
            title="View"
            onPress={() => openDocument(d.storage_path).catch((e) => Alert.alert('Error', friendlyError(e)))}
          />
        </View>
      ))}
      {canUpload ? (
        <View style={{ marginTop: 12 }}>
          <Chips options={DOC_TYPES.map((d) => ({ value: d.value, label: d.label }))} value={type} onChange={setType} />
          <Button title="Upload PDF / image (max 5 MB)" variant="outline" onPress={upload} loading={busy} />
          {progress !== null ? <Muted style={{ marginTop: 6 }}>Uploading… {Math.round(progress * 100)}%</Muted> : null}
        </View>
      ) : null}
    </Card>
  );
}

export function AttestationCard({ a, showQr }: { a: Attestation; showQr?: boolean }) {
  return (
    <Card style={{ marginTop: 12, borderColor: a.status === 'active' ? C.success : C.danger }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
        <H2>Verification certificate</H2>
        <StatusBadge status={a.status} />
      </View>
      {showQr && a.status === 'active' ? (
        <View style={{ alignItems: 'center', paddingVertical: 16 }}>
          <QRCode value={QR_PREFIX + a.id} size={200} />
          <Muted style={{ marginTop: 10, textAlign: 'center' }}>
            Show this QR to your home-state scholarship officer. They can scan it to confirm your enrollment is verified and still valid.
          </Muted>
        </View>
      ) : null}
      <Row label="Certificate ID" value={a.id.slice(0, 8).toUpperCase()} />
      <Row label="Year of study" value={String(a.year_of_study)} />
      <Row label="Admission date" value={a.admission_date} />
      <Row label="Mode" value={a.study_mode} />
      <Row label="Fee charged" value={`₹${Number(a.fee_charged).toLocaleString('en-IN')}`} />
      <Row label="Attendance" value={`${a.attendance_pct}%`} />
      <Row label="Hosteller" value={a.is_hosteller ? 'Yes' : 'No'} />
      <Row label="Issued" value={fmtDate(a.issued_at)} />
      {a.status === 'revoked' ? (
        <>
          <Row label="Revoked" value={a.revoked_at ? fmtDate(a.revoked_at) : '—'} />
          <Row label="Reason" value={a.revoke_reason ?? '—'} />
        </>
      ) : null}
    </Card>
  );
}
