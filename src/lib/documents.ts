import * as DocumentPicker from 'expo-document-picker';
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
 * Pick a PDF/image and upload it to the private bucket under <requestId>/.
 * The picked file is only a temporary local reference (cache/content URI); what we persist
 * is the storage path, saved in the `documents` table after the upload succeeds.
 */
export async function pickAndUpload(
  requestId: string,
  docType: DocType,
  onProgress?: (fraction: number) => void,
): Promise<'canceled' | 'ok'> {
  const res = await DocumentPicker.getDocumentAsync({
    type: ['application/pdf', 'image/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (res.canceled) return 'canceled';

  const asset = res.assets[0];
  if (asset.size && asset.size > MAX_BYTES) throw new Error('File is larger than 5 MB.');

  const { data: auth } = await supabase.auth.getSession();
  if (!auth.session) throw new Error('Your session expired. Log in again.');

  const safeName = asset.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const path = `${requestId}/${Date.now()}-${safeName}`;

  const form = new FormData();
  form.append('cacheControl', '3600');
  // React Native FormData accepts { uri, name, type } and uploads the file natively
  form.append('file', { uri: asset.uri, name: safeName, type: asset.mimeType ?? 'application/octet-stream' } as unknown as Blob);

  await postMultipart(
    `${SUPABASE_URL}/storage/v1/object/documents/${path}`,
    { Authorization: `Bearer ${auth.session.access_token}`, apikey: SUPABASE_KEY, 'x-upsert': 'false' },
    form,
    onProgress,
  );

  const ins = await supabase.from('documents').insert({ request_id: requestId, doc_type: docType, storage_path: path });
  if (ins.error) throw ins.error;
  return 'ok';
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
