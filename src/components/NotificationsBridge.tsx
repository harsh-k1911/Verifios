import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';
import { useAuth } from '../lib/auth';
import { ensureChannel, notify, openTarget, type NotifData } from '../lib/notifications';
import { supabase } from '../lib/supabase';
import { STATUS_LABEL, type RequestStatus } from '../lib/types';

/**
 * Invisible component mounted while signed in.
 * 1) Listens on one realtime channel for events relevant to this user (RLS limits rows
 *    to their own requests / their institution) and raises local notifications.
 * 2) Handles notification taps — including a cold start from a tapped notification —
 *    and opens the exact request or message thread.
 */
// Module-level (shared by every mounted copy, e.g. after a hot reload) so one event can never alert twice
const statusSeen = new Map<string, RequestStatus>(); // last known status per request
const alerted = new Set<string>(); // event keys we've already alerted for

export function NotificationsBridge() {
  const { session, profile } = useAuth();
  const me = session?.user.id;
  const role = profile?.role;

  // ---- Taps on notifications → navigate to the right screen with the right data
  useEffect(() => {
    try {
      const last = Notifications.getLastNotificationResponse();
      if (last) {
        openTarget(last.notification.request.content.data as Partial<NotifData>, role);
        Notifications.clearLastNotificationResponse();
      }
      const sub = Notifications.addNotificationResponseReceivedListener((r) => {
        openTarget(r.notification.request.content.data as Partial<NotifData>, role);
      });
      return () => sub.remove();
    } catch (e) {
      console.warn('Notification tap handling unavailable:', e); // never crash the app over this
    }
  }, [role]);

  // ---- Realtime events → local notifications
  useEffect(() => {
    if (!me || !role || (role !== 'student' && role !== 'ino')) return;
    ensureChannel();

    // Seed known statuses so the first UPDATE we hear about can be compared
    supabase
      .from('verification_requests')
      .select('id, status')
      .then(({ data }) => (data ?? []).forEach((r) => statusSeen.set(r.id, r.status as RequestStatus)));

    const once = (key: string, fn: () => void) => {
      if (alerted.has(key)) return;
      alerted.add(key);
      fn();
    };

    const channel = supabase
      .channel(`notify-${me}-${Date.now()}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'request_messages' }, (p) => {
        const m = p.new as { id: string; request_id: string; sender_id: string; body: string };
        if (__DEV__) console.log(`[notify] message INSERT on ${m.request_id.slice(0, 8)}`);
        if (m.sender_id === me) return; // my own message
        once(`msg:${m.id}`, () =>
          notify(
            role === 'ino' ? 'New message from student' : 'New message from your college',
            m.body.length > 120 ? m.body.slice(0, 117) + '…' : m.body,
            { requestId: m.request_id, target: 'chat' },
          ),
        );
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'verification_requests' }, (p) => {
        const r = p.new as { id: string; status: RequestStatus; student_id: string; course: string };
        statusSeen.set(r.id, r.status);
        if (role !== 'ino') return; // students created it themselves
        once(`new:${r.id}`, () =>
          notify('New verification request', `${r.course} — tap to review`, { requestId: r.id, target: 'request' }),
        );
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'verification_requests' }, (p) => {
        const r = p.new as { id: string; status: RequestStatus; remarks: string | null };
        const prev = statusSeen.get(r.id);
        statusSeen.set(r.id, r.status);
        if (__DEV__) console.log(`[notify] request UPDATE ${r.id.slice(0, 8)}: ${prev} → ${r.status}`);
        if (prev === r.status) return; // not a status change
        if (role === 'student') {
          const body =
            r.status === 'more_info_required' && r.remarks
              ? `More information needed: ${r.remarks}`
              : `Status is now ${STATUS_LABEL[r.status]}.`;
          once(`status:${r.id}:${r.status}`, () =>
            notify('Verification update', body, { requestId: r.id, target: 'request' }),
          );
        } else if (role === 'ino' && r.status === 'pending' && prev === 'more_info_required') {
          once(`resub:${r.id}:${Date.now()}`, () =>
            notify('Student resubmitted', 'A request you asked about is back for review.', { requestId: r.id, target: 'request' }),
          );
        }
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'attestations' }, (p) => {
        const a = p.new as { id: string; request_id: string; status: string; revoke_reason: string | null };
        if (role !== 'student' || a.status !== 'revoked') return;
        once(`revoked:${a.id}`, () =>
          notify('Certificate revoked', a.revoke_reason ?? 'Your institution revoked your verification.', {
            requestId: a.request_id,
            target: 'request',
          }),
        );
      })
      .subscribe((st, err) => {
        if (__DEV__) console.log(`[notify] channel ${st}${err ? ' ' + err.message : ''}`);
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [me, role]);

  return null;
}
