import { useHeaderHeight } from '@react-navigation/elements';
import { useFocusEffect, type StaticScreenProps } from '@react-navigation/native';
import * as Crypto from 'expo-crypto';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, C, LiveBadge, Muted, StatusBadge } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { onReconnect } from '../../lib/network';
import { useLive } from '../../lib/realtime';
import { getJSON, KEYS, removeKey, setJSON } from '../../lib/storage';
import { friendlyError, supabase } from '../../lib/supabase';
import type { RequestStatus } from '../../lib/types';

type Props = StaticScreenProps<{ requestId: string }>;

/** Lifecycle of one message on this phone */
type SendState = 'sending' | 'sent' | 'failed';

interface ChatMessage {
  client_id: string; // stable key + idempotency key (re-used on retry)
  id?: string; // server id, once stored
  sender_id: string;
  body: string;
  created_at: string;
  state: SendState;
  error?: string;
}

interface ServerRow {
  id: string;
  client_id: string;
  sender_id: string;
  body: string;
  created_at: string;
}

const fromServer = (r: ServerRow): ChatMessage => ({ ...r, state: 'sent' });

/** Merge by client_id so a pushed/polled copy never duplicates a local one */
function mergeMessages(current: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  const map = new Map(current.map((m) => [m.client_id, m]));
  for (const m of incoming) map.set(m.client_id, { ...map.get(m.client_id), ...m });
  return [...map.values()].sort((a, b) => a.created_at.localeCompare(b.created_at));
}

const timeOf = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

export default function RequestChatScreen({ route }: Props) {
  const requestId = route.params.requestId;
  const { session, profile } = useAuth();
  const me = session!.user.id;
  const headerHeight = useHeaderHeight();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [text, setText] = useState('');
  const [header, setHeader] = useState<{ status: RequestStatus; title: string; otherName: string } | null>(null);

  // ---- Load the request summary (for the banner + the other party's label)
  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from('verification_requests')
        .select('status, institutions(name), profiles(full_name)')
        .eq('id', requestId)
        .single();
      if (!data) return;
      const d = data as unknown as {
        status: RequestStatus;
        institutions: { name: string } | null;
        profiles: { full_name: string } | null;
      };
      setHeader({
        status: d.status,
        title: d.institutions?.name ?? 'Verification request',
        otherName: profile?.role === 'ino' ? d.profiles?.full_name || 'Student' : 'College verifier',
      });
    })();
  }, [requestId, profile?.role]);

  // ---- PULL: fetch the full thread (initial load, polling fallback, foreground re-sync)
  const fetchMessages = useCallback(async () => {
    const { data, error } = await supabase
      .from('request_messages')
      .select('id, client_id, sender_id, body, created_at')
      .eq('request_id', requestId)
      .order('created_at', { ascending: true })
      .limit(300);
    setLoading(false);
    if (error) return setLoadError(friendlyError(error));
    setLoadError('');
    setMessages((cur) => mergeMessages(cur, (data as ServerRow[]).map(fromServer)));
  }, [requestId]);

  useFocusEffect(
    useCallback(() => {
      // Restore messages that never reached the server (saved on this phone) — shown as Failed
      getJSON<ChatMessage[]>(KEYS.outbox(requestId), []).then((saved) => {
        if (saved.length) setMessages((cur) => mergeMessages(cur, saved.map((m) => ({ ...m, state: 'failed' as const }))));
      });
      fetchMessages();
    }, [fetchMessages, requestId]),
  );

  // Persist the outbox (anything not yet Sent) so it survives an app restart
  useEffect(() => {
    const unsent = messages.filter((m) => m.state !== 'sent');
    if (unsent.length) setJSON(KEYS.outbox(requestId), unsent);
    else removeKey(KEYS.outbox(requestId));
  }, [messages, requestId]);

  // ---- PUSH: new messages arrive over the realtime socket
  const live = useLive(
    `chat-${requestId}`,
    [
      { table: 'request_messages', event: 'INSERT', filter: `request_id=eq.${requestId}` },
      { table: 'verification_requests', event: 'UPDATE', filter: `id=eq.${requestId}` },
    ],
    (payload) => {
      if (payload.table === 'request_messages' && payload.new) {
        setMessages((cur) => mergeMessages(cur, [fromServer(payload.new as unknown as ServerRow)]));
      } else if (payload.table === 'verification_requests' && payload.new) {
        const st = (payload.new as { status?: RequestStatus }).status;
        if (st) setHeader((h) => (h ? { ...h, status: st } : h));
      }
    },
    fetchMessages,
  );

  // ---- SEND with visible lifecycle: sending → sent | failed (tap to retry)
  const deliver = useCallback(
    async (msg: ChatMessage) => {
      setMessages((cur) => mergeMessages(cur, [{ ...msg, state: 'sending', error: undefined }]));
      const { data, error } = await supabase
        .from('request_messages')
        .insert({ request_id: requestId, client_id: msg.client_id, body: msg.body })
        .select('id, client_id, sender_id, body, created_at')
        .single();

      if (!error && data) {
        setMessages((cur) => mergeMessages(cur, [fromServer(data as ServerRow)]));
      } else if (error?.code === '23505') {
        // Unique (sender_id, client_id): the earlier attempt DID arrive — no duplicate created
        setMessages((cur) => mergeMessages(cur, [{ ...msg, state: 'sent' }]));
      } else {
        setMessages((cur) => mergeMessages(cur, [{ ...msg, state: 'failed', error: friendlyError(error) }]));
      }
    },
    [requestId],
  );

  // Failure handling: when the network comes back, retry every failed message automatically
  const latest = useRef(messages);
  useEffect(() => {
    latest.current = messages;
  });
  useEffect(
    () =>
      onReconnect(() => {
        latest.current.filter((m) => m.state === 'failed').forEach((m) => deliver(m));
      }),
    [deliver],
  );

  function onSend() {
    const body = text.trim();
    if (!body) return;
    setText('');
    deliver({
      client_id: Crypto.randomUUID(),
      sender_id: me,
      body,
      created_at: new Date().toISOString(),
      state: 'sending',
    });
  }

  const inverted = useMemo(() => [...messages].reverse(), [messages]); // newest at the bottom

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['bottom', 'left', 'right']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={headerHeight}
      >
        {/* Banner: what this thread is about + connection mode */}
        <View style={st.banner}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '700', color: C.text }} numberOfLines={1}>
              {header?.title ?? 'Loading…'}
            </Text>
            <LiveBadge status={live} />
          </View>
          {header ? <StatusBadge status={header.status} /> : null}
        </View>

        {loading ? (
          <View style={{ flex: 1, justifyContent: 'center' }}>
            <ActivityIndicator color={C.primary} size="large" />
          </View>
        ) : loadError ? (
          <View style={{ flex: 1, justifyContent: 'center', padding: 24 }}>
            <Text style={{ color: C.danger, marginBottom: 8 }}>{loadError}</Text>
            <Button title="Retry" variant="outline" onPress={fetchMessages} />
          </View>
        ) : (
          <FlatList
            data={inverted}
            inverted
            keyExtractor={(m) => m.client_id}
            contentContainerStyle={{ padding: 12 }}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              <View style={{ transform: [{ scaleY: -1 }], padding: 24 }}>
                <Muted style={{ textAlign: 'center' }}>
                  No messages yet. Use this thread for questions about this verification.
                </Muted>
              </View>
            }
            renderItem={({ item }) => {
              const mine = item.sender_id === me;
              return (
                <View style={[st.row, mine ? st.rowMine : st.rowTheirs]}>
                  {!mine ? <Text style={st.sender}>{header?.otherName ?? ''}</Text> : null}
                  <View style={[st.bubble, mine ? st.bubbleMine : st.bubbleTheirs, item.state === 'failed' && st.bubbleFailed]}>
                    <Text style={{ color: mine && item.state !== 'failed' ? '#fff' : C.text, fontSize: 15 }}>{item.body}</Text>
                  </View>
                  {mine ? (
                    item.state === 'failed' ? (
                      <Pressable onPress={() => deliver(item)} hitSlop={8}>
                        <Text style={[st.meta, { color: C.danger }]}>Failed · Tap to retry</Text>
                      </Pressable>
                    ) : (
                      <Text style={st.meta}>
                        {timeOf(item.created_at)} · {item.state === 'sending' ? 'Sending…' : 'Sent ✓'}
                      </Text>
                    )
                  ) : (
                    <Text style={st.meta}>{timeOf(item.created_at)}</Text>
                  )}
                </View>
              );
            }}
          />
        )}

        {/* Input bar — pinned to the bottom, lifted above the keyboard */}
        <View style={st.inputBar}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Write a message…"
            placeholderTextColor="#94A3B8"
            style={st.input}
            multiline
            maxLength={2000}
          />
          <Pressable
            onPress={onSend}
            disabled={!text.trim()}
            style={({ pressed }) => [st.sendBtn, (!text.trim() || pressed) && { opacity: 0.5 }]}
          >
            <Text style={{ color: '#fff', fontWeight: '700' }}>Send</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  banner: {
    flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12,
    backgroundColor: C.card, borderBottomWidth: 1, borderBottomColor: C.border,
  },
  row: { marginVertical: 4, maxWidth: '80%' },
  rowMine: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  rowTheirs: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  sender: { fontSize: 11, color: C.muted, marginBottom: 2, marginLeft: 4 },
  bubble: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16 },
  bubbleMine: { backgroundColor: C.primary, borderBottomRightRadius: 4 },
  bubbleTheirs: { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderBottomLeftRadius: 4 },
  bubbleFailed: { backgroundColor: '#FDECEA', borderWidth: 1, borderColor: C.danger },
  meta: { fontSize: 11, color: C.muted, marginTop: 2, marginHorizontal: 4 },
  inputBar: {
    flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 8,
    backgroundColor: C.card, borderTopWidth: 1, borderTopColor: C.border,
  },
  input: {
    flex: 1, maxHeight: 120, minHeight: 42, borderWidth: 1, borderColor: C.border, borderRadius: 20,
    paddingHorizontal: 14, paddingVertical: 10, fontSize: 15, color: C.text, backgroundColor: '#fff',
  },
  sendBtn: { backgroundColor: C.primary, borderRadius: 20, paddingHorizontal: 16, height: 42, justifyContent: 'center' },
});
