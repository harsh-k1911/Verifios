import { useState } from 'react';
import { Alert, Image, Linking, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import {
  docLabel, DOC_TYPES, ensureCameraPermission, formatBytes, openDocument, pickFromGallery, pickPdf, takePhoto,
  uploadLocalFile, type DocType, type LocalFile,
} from '../lib/documents';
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
  const [pending, setPending] = useState<LocalFile | null>(null); // picked, previewed, NOT uploaded
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState('');

  async function choose(source: 'camera' | 'gallery' | 'files') {
    try {
      if (source === 'camera') {
        const perm = await ensureCameraPermission();
        if (perm === 'denied') {
          return Alert.alert('Camera access needed', 'Veridex needs the camera to photograph your document. You can also choose a photo or PDF instead.');
        }
        if (perm === 'blocked') {
          return Alert.alert(
            'Camera is blocked',
            'Camera access was turned off for Veridex. Allow it in Settings, or choose a photo or PDF instead.',
            [{ text: 'Cancel', style: 'cancel' }, { text: 'Open Settings', onPress: () => Linking.openSettings() }],
          );
        }
      }
      const file = source === 'camera' ? await takePhoto() : source === 'gallery' ? await pickFromGallery() : await pickPdf();
      if (file) {
        setUploadError('');
        setPending(file); // → preview step, nothing is uploaded yet
      }
    } catch (e) {
      Alert.alert('Could not open', friendlyError(e));
    }
  }

  async function confirmUpload() {
    if (!pending) return;
    setBusy(true);
    setUploadError('');
    setProgress(0);
    try {
      await uploadLocalFile(requestId, type, pending, setProgress);
      setPending(null);
      onChanged();
    } catch (e) {
      if (__DEV__) console.warn('[upload] failed', pending.source, pending.mimeType, pending.uri, friendlyError(e));
      setUploadError(friendlyError(e)); // keep the preview so the user can retry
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
            <Muted>Uploaded · stored securely · {fmtDate(d.uploaded_at)}</Muted>
          </View>
          <TextLink
            title="View"
            onPress={() => openDocument(d.storage_path).catch((e) => Alert.alert('Error', friendlyError(e)))}
          />
        </View>
      ))}

      {canUpload && !pending ? (
        <View style={{ marginTop: 12 }}>
          <Muted style={{ marginBottom: 6 }}>Document type</Muted>
          <Chips options={DOC_TYPES.map((d) => ({ value: d.value, label: d.label }))} value={type} onChange={setType} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button title="Camera" variant="outline" onPress={() => choose('camera')} style={{ flex: 1 }} />
            <Button title="Gallery" variant="outline" onPress={() => choose('gallery')} style={{ flex: 1 }} />
            <Button title="PDF" variant="outline" onPress={() => choose('files')} style={{ flex: 1 }} />
          </View>
          <Muted style={{ marginTop: 6 }}>Max 5 MB. You’ll see a preview before anything is uploaded.</Muted>
        </View>
      ) : null}

      {/* ---------- Preview step: local file, not uploaded yet ---------- */}
      {pending ? (
        <View style={{ marginTop: 12, padding: 12, borderRadius: 10, borderWidth: 1, borderColor: C.warning, backgroundColor: '#FFFAF0' }}>
          <Text style={{ fontWeight: '700', color: C.warning, marginBottom: 8 }}>PREVIEW · on your phone, not uploaded yet</Text>
          {pending.kind === 'image' ? (
            <Image source={{ uri: pending.uri }} style={{ width: '100%', height: 220, borderRadius: 8, backgroundColor: '#eee' }} resizeMode="contain" />
          ) : (
            <View style={{ height: 90, borderRadius: 8, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 28, fontWeight: '800', color: C.danger }}>PDF</Text>
            </View>
          )}
          <Text style={{ marginTop: 8, fontWeight: '600', color: C.text }} numberOfLines={1}>{pending.name}</Text>
          <Muted>{docLabel(type)} · {formatBytes(pending.size)} · from {pending.source}</Muted>
          {progress !== null ? <Muted style={{ marginTop: 6 }}>Uploading… {Math.round(progress * 100)}%</Muted> : null}
          {uploadError ? <Text style={{ color: C.danger, marginTop: 6 }}>Upload failed: {uploadError}</Text> : null}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button title={uploadError ? 'Retry upload' : 'Upload'} onPress={confirmUpload} loading={busy} style={{ flex: 1 }} />
            <Button title="Discard" variant="outline" onPress={() => { setPending(null); setUploadError(''); }} disabled={busy} style={{ flex: 1 }} />
          </View>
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
