import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { Linking } from 'react-native';
import { supabase, SUPABASE_KEY, SUPABASE_URL } from './supabase';

export const DOC_TYPES = [
  { value: 'bonafide', label: 'Bonafide certificate' },
  { value: 'id_card', label: 'College ID card' },
  { value: 'fee_receipt', label: 'Fee receipt' },
  { value: 'other', label: 'Other' },
] as const;
export type DocType = (typeof DOC_TYPES)[number]['value'];

const MAX_BYTES = 5 * 1024 * 1024;

/**
 * POST a multipart form with XMLHttpRequest.
 *
 * Why not fetch: in Expo SDK 58 the global `fetch` is Expo's implementation, which can't
 * send React Native "local file" parts ({ uri, name, type }). React Native's XMLHttpRequest
 * streams those files natively from their URI, and it reports upload progress.
 */
function postMultipart(
  url: string,
  headers: Record<string, string>,
  form: FormData,
  onProgress?: (fraction: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    Object.entries(headers).forEach(([k, v]) => xhr.setRequestHeader(k, v));
    if (onProgress) {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && e.total > 0) onProgress(e.loaded / e.total);
      };
    }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      let msg = `Upload failed (HTTP ${xhr.status})`;
      try {
        const body = JSON.parse(xhr.responseText);
        msg = body?.message || body?.error || msg;
      } catch {
        // non-JSON error body — keep the HTTP status message
      }
      reject(new Error(msg));
    };
    xhr.onerror = () => reject(new Error('Network error — check your connection and try again.'));
    xhr.ontimeout = () => reject(new Error('Upload timed out — try again.'));
    xhr.timeout = 60_000;
    xhr.send(form);
  });
}

/**
 * A file chosen on this phone that has NOT been uploaded yet.
 * `uri` is a temporary local reference (cache/content URI) — it is only valid on this
 * device and may be cleaned up by the OS. It is never saved to the database. What we
 * persist after upload is the storage path (see `uploadLocalFile`).
 */
export interface LocalFile {
  uri: string;
  name: string;
  mimeType: string;
  size: number | null;
  kind: 'image' | 'pdf';
  source: 'camera' | 'gallery' | 'files';
}

export type PermissionOutcome = 'granted' | 'denied' | 'blocked';

/** Camera permission with all outcomes: granted / denied (can ask again) / blocked (Settings only) */
export async function ensureCameraPermission(): Promise<PermissionOutcome> {
  const current = await ImagePicker.getCameraPermissionsAsync();
  if (current.granted) return 'granted';
  if (!current.canAskAgain) return 'blocked';
  const asked = await ImagePicker.requestCameraPermissionsAsync();
  if (asked.granted) return 'granted';
  return asked.canAskAgain ? 'denied' : 'blocked';
}

function checkSize(size: number | null | undefined) {
  if (size && size > MAX_BYTES) throw new Error('File is larger than 5 MB. Choose a smaller file or take the photo again.');
}

export async function takePhoto(): Promise<LocalFile | null> {
  const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.6 });
  if (res.canceled) return null;
  const a = res.assets[0];
  checkSize(a.fileSize);
  return { uri: a.uri, name: a.fileName ?? `photo-${Date.now()}.jpg`, mimeType: a.mimeType ?? 'image/jpeg', size: a.fileSize ?? null, kind: 'image', source: 'camera' };
}

/** Android's photo picker / iOS PHPicker — no gallery permission needed */
export async function pickFromGallery(): Promise<LocalFile | null> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6 });
  if (res.canceled) return null;
  const a = res.assets[0];
  checkSize(a.fileSize);
  return { uri: a.uri, name: a.fileName ?? `image-${Date.now()}.jpg`, mimeType: a.mimeType ?? 'image/jpeg', size: a.fileSize ?? null, kind: 'image', source: 'gallery' };
}

export async function pickPdf(): Promise<LocalFile | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: ['application/pdf'], copyToCacheDirectory: true, multiple: false });
  if (res.canceled) return null;
  const a = res.assets[0];
  checkSize(a.size);
  return { uri: a.uri, name: a.name, mimeType: a.mimeType ?? 'application/pdf', size: a.size ?? null, kind: 'pdf', source: 'files' };
}

/** Upload a previewed local file to the private bucket under <requestId>/ and record it */
export async function uploadLocalFile(
  requestId: string,
  docType: DocType,
  file: LocalFile,
  onProgress?: (fraction: number) => void,
): Promise<void> {
  const { data: auth } = await supabase.auth.getSession();
  if (!auth.session) throw new Error('Your session expired. Log in again.');

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const path = `${requestId}/${Date.now()}-${safeName}`;

  const form = new FormData();
  form.append('cacheControl', '3600');
  // React Native FormData accepts { uri, name, type } and uploads the file natively
  form.append('file', { uri: file.uri, name: safeName, type: file.mimeType } as unknown as Blob);

  await postMultipart(
    `${SUPABASE_URL}/storage/v1/object/documents/${path}`,
    { Authorization: `Bearer ${auth.session.access_token}`, apikey: SUPABASE_KEY, 'x-upsert': 'false' },
    form,
    onProgress,
  );

  // Persisted reference = storage path (shareable via signed URL); the local uri is discarded
  const ins = await supabase.from('documents').insert({ request_id: requestId, doc_type: docType, storage_path: path });
  if (ins.error) throw ins.error;
}

export function formatBytes(n: number | null): string {
  if (!n) return 'size unknown';
  return n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
}

/** Opens a document via a short-lived signed URL (bucket itself is private) */
export async function openDocument(path: string) {
  const { data, error } = await supabase.storage.from('documents').createSignedUrl(path, 120);
  if (error) throw error;
  await Linking.openURL(data.signedUrl);
}

export function docLabel(t: string) {
  return DOC_TYPES.find((d) => d.value === t)?.label ?? t;
}
