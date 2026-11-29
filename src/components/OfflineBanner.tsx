import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useOnline } from '../lib/network';
import { C } from './ui';

/** Floating banner shown app-wide while the phone has no internet */
export function OfflineBanner() {
  const online = useOnline();
  const insets = useSafeAreaInsets();
  if (online) return null;
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute', left: 12, right: 12, bottom: insets.bottom + 64,
        backgroundColor: C.text, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 14,
      }}
    >
      <Text style={{ color: '#fff', fontWeight: '700' }}>You’re offline</Text>
      <Text style={{ color: '#CBD5E1', fontSize: 12 }}>
        Showing the last loaded data. Failed messages will retry automatically when you reconnect.
      </Text>
    </View>
  );
}
