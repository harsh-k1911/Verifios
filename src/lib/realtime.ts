import type { RealtimeChannel, RealtimePostgresChangesPayload } from '@supabase/supabase-js';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { onReconnect } from './network';
import { supabase } from './supabase';

/*
 * PULL vs PUSH — how Veridex keeps screens up to date
 * ---------------------------------------------------
 * PUSH (primary): Supabase Realtime keeps a WebSocket open and the database pushes
 *   row changes (new message, status changed, certificate revoked) the moment they
 *   happen. Row Level Security still applies, so each user only receives rows they
 *   are allowed to see.
 * PULL (fallback): sockets drop (bad network, app in background, server restart).
 *   While the channel is not connected we poll every `pollMs`, and we always re-fetch
 *   when the app returns to the foreground or the network reconnects — so the screen
 *   can never stay stale.
 */

export type LiveStatus = 'connecting' | 'live' | 'polling';

export interface LiveSub {
  table: string;
  event?: '*' | 'INSERT' | 'UPDATE' | 'DELETE';
  filter?: string; // e.g. `request_id=eq.<uuid>`
}

/**
 * Subscribes to table changes and calls `onChange(payload)` for each one.
 * Falls back to calling `onPoll()` on an interval while the socket isn't connected,
 * and on every return to the foreground.
 */
export function useLive(
  channelKey: string,
  subs: LiveSub[],
  onChange: (payload: RealtimePostgresChangesPayload<Record<string, unknown>>) => void,
  onPoll: () => void,
  pollMs = 10_000,
): LiveStatus {
  const [status, setStatus] = useState<LiveStatus>('connecting');
  const changeRef = useRef(onChange);
  const pollRef = useRef(onPoll);
  // keep the latest callbacks without re-subscribing the socket on every render
  useEffect(() => {
    changeRef.current = onChange;
    pollRef.current = onPoll;
  });
  const subsKey = JSON.stringify(subs);

  // PUSH: realtime channel
  useEffect(() => {
    let channel: RealtimeChannel = supabase.channel(`${channelKey}-${Date.now()}`);
    for (const s of JSON.parse(subsKey) as LiveSub[]) {
      channel = channel.on(
        'postgres_changes' as never,
        { event: s.event ?? '*', schema: 'public', table: s.table, ...(s.filter ? { filter: s.filter } : {}) },
        (payload: RealtimePostgresChangesPayload<Record<string, unknown>>) => changeRef.current(payload),
      );
    }
    channel.subscribe((st) => {
      if (st === 'SUBSCRIBED') {
        setStatus('live');
        pollRef.current(); // catch anything that happened while we were connecting
      } else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' || st === 'CLOSED') {
        setStatus('polling');
      }
    });
    return () => {
      supabase.removeChannel(channel);
    };
  }, [channelKey, subsKey]);

  // PULL: poll only while not live
  useEffect(() => {
    if (status === 'live') return;
    const t = setInterval(() => pollRef.current(), pollMs);
    return () => clearInterval(t);
  }, [status, pollMs]);

  // PULL: re-sync whenever the app comes back to the foreground or the network comes back
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') pollRef.current();
    });
    const off = onReconnect(() => pollRef.current());
    return () => {
      sub.remove();
      off();
    };
  }, []);

  return status;
}
