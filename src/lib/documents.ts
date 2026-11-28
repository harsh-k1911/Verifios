import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { Linking } from 'react-native';
import { supabase } from './supabase';

export const DOC_TYPES = [
  { value: 'bonafide', label: 'Bonafide certificate' },
  { value: 'id_card', label: 'College ID card' },
  { value: 'fee_receipt', label: 'Fee receipt' },
  { value: 'other', label: 'Other' },
] as const;
export type DocType = (typeof DOC_TYPES)[number]['value'];

const MAX_BYTES = 5 * 1024 * 1024;

/** Pick a PDF/image and upload it to the private bucket under <requestId>/ */
export async function pickAndUpload(requestId: string, docType: DocType): Promise<'canceled' | 'ok'> {
  const res = await DocumentPicker.getDocumentAsync({
    type: ['application/pdf', 'image/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (res.canceled) return 'canceled';

  const asset = res.assets[0];
  if (asset.size && asset.size > MAX_BYTES) throw new Error('File is larger than 5 MB.');

  const bytes = await new File(asset.uri).arrayBuffer();
  const safeName = asset.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const path = `${requestId}/${Date.now()}-${safeName}`;

  const up = await supabase.storage
    .from('documents')
    .upload(path, bytes, { contentType: asset.mimeType ?? 'application/octet-stream' });
  if (up.error) throw up.error;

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
