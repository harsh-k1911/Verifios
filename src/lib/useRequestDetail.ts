import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useState } from 'react';
import { useLive } from './realtime';
import { supabase } from './supabase';
import type { Attestation, DocumentRow, RequestEvent, VerificationRequest } from './types';

/** Loads one request with its documents, attestation and audit trail (RLS decides visibility) */
export function useRequestDetail(id: string) {
  const [request, setRequest] = useState<VerificationRequest | null>(null);
  const [docs, setDocs] = useState<DocumentRow[]>([]);
  const [attestation, setAttestation] = useState<Attestation | null>(null);
  const [events, setEvents] = useState<RequestEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    setLoading(true);
    const [r, d, a, e] = await Promise.all([
      supabase
        .from('verification_requests')
        .select('*, institutions(name, aishe_code, state_code, city), schemes(name, authority_name), profiles(full_name, email, apaar_id)')
        .eq('id', id)
        .single(),
      supabase.from('documents').select('*').eq('request_id', id).order('uploaded_at'),
      supabase.from('attestations').select('*').eq('request_id', id).maybeSingle(),
      supabase.from('request_events').select('*').eq('request_id', id).order('id'),
    ]);
    setLoading(false);
    if (r.error) return setError(r.error.message);
    setError('');
    setRequest(r.data as VerificationRequest);
    setDocs((d.data as DocumentRow[]) ?? []);
    setAttestation((a.data as Attestation) ?? null);
    setEvents((e.data as RequestEvent[]) ?? []);
  }, [id]);

  useFocusEffect(useCallback(() => { reload(); }, [reload]));

  // Live: status change, new document, certificate issued/revoked → refresh this screen
  const live = useLive(
    `request-${id}`,
    [
      { table: 'verification_requests', event: 'UPDATE', filter: `id=eq.${id}` },
      { table: 'documents', event: 'INSERT', filter: `request_id=eq.${id}` },
      { table: 'attestations', event: '*', filter: `request_id=eq.${id}` },
    ],
    () => reload(),
    reload,
    15_000,
  );

  return { request, docs, attestation, events, loading, error, reload, live };
}
