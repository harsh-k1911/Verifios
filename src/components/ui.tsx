import { useMemo, useState, type ReactNode } from 'react';
import {
  ActivityIndicator, FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput,
  View, type TextInputProps, type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { STATUS_LABEL, type RequestStatus } from '../lib/types';

export const C = {
  bg: '#F5F7FB',
  card: '#FFFFFF',
  primary: '#1D3B8B',
  primaryText: '#FFFFFF',
  text: '#0F172A',
  muted: '#64748B',
  border: '#E2E8F0',
  danger: '#B42318',
  success: '#067647',
  warning: '#B54708',
  info: '#175CD3',
};

export function Screen({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  return (
    <SafeAreaView style={s.screen} edges={['left', 'right']}>
      {scroll ? (
        <ScrollView contentContainerStyle={s.screenInner} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View style={[s.screenInner, { flex: 1 }]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function H1({ children }: { children: ReactNode }) {
  return <Text style={s.h1}>{children}</Text>;
}
export function H2({ children }: { children: ReactNode }) {
  return <Text style={s.h2}>{children}</Text>;
}
export function Muted({ children, style }: { children: ReactNode; style?: object }) {
  return <Text style={[s.muted, style]}>{children}</Text>;
}

export function Card({ children, style, onPress }: { children: ReactNode; style?: ViewStyle; onPress?: () => void }) {
  if (onPress)
    return (
      <Pressable onPress={onPress} style={({ pressed }) => [s.card, style, pressed && { opacity: 0.85 }]}>
        {children}
      </Pressable>
    );
  return <View style={[s.card, style]}>{children}</View>;
}

export function Button({
  title, onPress, variant = 'primary', loading, disabled, style,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'outline' | 'danger' | 'success';
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
}) {
  const bg = { primary: C.primary, outline: 'transparent', danger: C.danger, success: C.success }[variant];
  const fg = variant === 'outline' ? C.primary : C.primaryText;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        s.btn,
        { backgroundColor: bg, borderColor: variant === 'outline' ? C.primary : bg },
        (disabled || loading) && { opacity: 0.5 },
        pressed && { opacity: 0.8 },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : <Text style={[s.btnText, { color: fg }]}>{title}</Text>}
    </Pressable>
  );
}

/** Inline text link — a Pressable, so it behaves like a native touch target */
export function TextLink({ title, onPress, color = C.primary }: { title: string; onPress: () => void; color?: string }) {
  return (
    <Pressable onPress={onPress} hitSlop={8} style={({ pressed }) => [pressed && { opacity: 0.6 }]}>
      <Text style={{ color, fontWeight: '700' }}>{title}</Text>
    </Pressable>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput placeholderTextColor="#94A3B8" style={[s.input, props.multiline && { minHeight: 80, textAlignVertical: 'top' }]} {...props} />
    </View>
  );
}

export function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <View style={s.row}>
      <Text style={s.rowLabel}>{label}</Text>
      <Text style={s.rowValue}>{value}</Text>
    </View>
  );
}

const STATUS_COLOR: Record<string, string> = {
  pending: C.warning,
  under_review: C.info,
  verified: C.success,
  rejected: C.danger,
  more_info_required: C.warning,
  active: C.success,
  revoked: C.danger,
};

export function StatusBadge({ status }: { status: RequestStatus | 'active' | 'revoked' }) {
  const color = STATUS_COLOR[status] ?? C.muted;
  const label = status === 'active' ? 'Active' : status === 'revoked' ? 'Revoked' : STATUS_LABEL[status];
  return (
    <View style={[s.badge, { borderColor: color, backgroundColor: color + '14' }]}>
      <Text style={[s.badgeText, { color }]}>{label.toUpperCase()}</Text>
    </View>
  );
}

/** Shows whether the screen is receiving live pushes or falling back to polling */
export function LiveBadge({ status }: { status: 'connecting' | 'live' | 'polling' }) {
  const map = {
    connecting: { color: C.muted, label: 'Connecting…' },
    live: { color: C.success, label: 'Live' },
    polling: { color: C.warning, label: 'Offline from live updates · refreshing every 10s' },
  }[status];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: map.color }} />
      <Text style={{ fontSize: 12, color: map.color, fontWeight: '600' }}>{map.label}</Text>
    </View>
  );
}

export function Loading() {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40, backgroundColor: C.bg }}>
      <ActivityIndicator color={C.primary} size="large" />
    </View>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null;
  return <Text style={s.error}>{children}</Text>;
}

/** Searchable single-select (opens a modal list) */
export function Select<T>({
  label, placeholder, items, value, onChange, getKey, getLabel, getSub,
}: {
  label: string;
  placeholder: string;
  items: T[];
  value: T | null;
  onChange: (item: T) => void;
  getKey: (item: T) => string;
  getLabel: (item: T) => string;
  getSub?: (item: T) => string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return items;
    return items.filter((i) => (getLabel(i) + ' ' + (getSub?.(i) ?? '')).toLowerCase().includes(t));
  }, [q, items, getLabel, getSub]);

  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={s.label}>{label}</Text>
      <Pressable style={s.input} onPress={() => setOpen(true)}>
        <Text style={{ color: value ? C.text : '#94A3B8', fontSize: 15 }}>
          {value ? getLabel(value) : placeholder}
        </Text>
        {value && getSub ? <Text style={[s.muted, { marginTop: 2 }]}>{getSub(value)}</Text> : null}
      </Pressable>
      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
          <View style={{ padding: 16, flex: 1 }}>
            <H2>{label}</H2>
            <TextInput
              placeholder="Search…"
              placeholderTextColor="#94A3B8"
              value={q}
              onChangeText={setQ}
              style={[s.input, { marginVertical: 12 }]}
              autoFocus
            />
            <FlatList
              data={filtered}
              keyExtractor={getKey}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => (
                <Card
                  style={{ marginBottom: 8 }}
                  onPress={() => {
                    onChange(item);
                    setOpen(false);
                    setQ('');
                  }}
                >
                  <Text style={{ fontSize: 15, fontWeight: '600', color: C.text }}>{getLabel(item)}</Text>
                  {getSub ? <Muted>{getSub(item)}</Muted> : null}
                </Card>
              )}
              ListEmptyComponent={<Muted>No matches</Muted>}
            />
            <Button title="Close" variant="outline" onPress={() => setOpen(false)} />
          </View>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

export function Chips<T extends string>({
  options, value, onChange,
}: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            style={[s.chip, active && { backgroundColor: C.primary, borderColor: C.primary }]}
          >
            <Text style={{ color: active ? '#fff' : C.text, fontWeight: '600', fontSize: 13 }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  screenInner: { padding: 16, paddingBottom: 40 },
  h1: { fontSize: 24, fontWeight: '700', color: C.text, marginBottom: 4 },
  h2: { fontSize: 18, fontWeight: '700', color: C.text, marginBottom: 8 },
  muted: { fontSize: 13, color: C.muted },
  card: {
    backgroundColor: C.card, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: C.border,
  },
  btn: {
    height: 48, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5,
    paddingHorizontal: 16, marginTop: 8,
  },
  btnText: { fontSize: 15, fontWeight: '700' },
  label: { fontSize: 13, fontWeight: '600', color: C.text, marginBottom: 6 },
  input: {
    backgroundColor: '#fff', borderWidth: 1, borderColor: C.border, borderRadius: 10,
    paddingHorizontal: 12, paddingVertical: 12, fontSize: 15, color: C.text,
  },
  row: {
    flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.border, gap: 12,
  },
  rowLabel: { fontSize: 13, color: C.muted, flexShrink: 0 },
  rowValue: { fontSize: 14, color: C.text, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
  badge: { alignSelf: 'flex-start', borderWidth: 1, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { fontSize: 11, fontWeight: '700', letterSpacing: 0.4 },
  error: { color: C.danger, marginVertical: 8, fontSize: 14 },
  chip: {
    borderWidth: 1, borderColor: C.border, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 7,
    backgroundColor: '#fff',
  },
});
