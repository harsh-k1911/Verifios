import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { getPermState, lastPermError, openSystemSettings, requestPermission, type PermState } from '../lib/notifications';
import { getJSON, KEYS, setJSON } from '../lib/storage';
import { Button, Card, H2, Muted } from './ui';

/**
 * Asks for notification permission at a sensible moment (on the dashboard, with a reason),
 * not on app launch. Handles every outcome:
 *  - undetermined → explain + "Turn on"
 *  - denied (can ask again) → same card again later
 *  - blocked / revoked in Settings → explain + "Open Settings"
 *  - unavailable (module error, e.g. limited runtime) → explain, no crash
 *  - granted → nothing shown
 * Re-checks when the app returns to the foreground (user may have changed it in Settings).
 */
export function NotificationPrompt({ reason }: { reason: string }) {
  const [perm, setPerm] = useState<PermState | null>(null);
  const [dismissed, setDismissed] = useState(true);

  const check = useCallback(async () => {
    const [p, saved] = await Promise.all([
      getPermState(),
      getJSON<{ dismissedAt: string | null }>(KEYS.notifPrompt, { dismissedAt: null }),
    ]);
    setPerm(p);
    // "Not now" hides the card for 3 days
    const recent = saved.dismissedAt && Date.now() - new Date(saved.dismissedAt).getTime() < 3 * 864e5;
    setDismissed(!!recent);
  }, []);

  useFocusEffect(useCallback(() => { check(); }, [check]));
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => sub.remove();
  }, [check]);

  if (!perm || perm === 'granted' || dismissed) return null;

  if (perm === 'unavailable') {
    return (
      <Card style={{ marginTop: 12, borderColor: '#B54708' }}>
        <H2>Notifications unavailable</H2>
        <Muted>
          This version of the app can’t use notifications on this phone. Updates still appear live inside the app.
        </Muted>
        {lastPermError ? <Muted style={{ marginTop: 6, fontSize: 11 }}>Details: {lastPermError}</Muted> : null}
        <Button
          title="Hide"
          variant="outline"
          onPress={async () => {
            await setJSON(KEYS.notifPrompt, { dismissedAt: new Date().toISOString() });
            setDismissed(true);
          }}
        />
      </Card>
    );
  }

  const blocked = perm === 'blocked';
  return (
    <Card style={{ marginTop: 12, borderColor: '#175CD3' }}>
      <H2>{blocked ? 'Notifications are blocked' : 'Turn on notifications?'}</H2>
      <Muted>
        {blocked
          ? 'Veridex can’t alert you about replies or status changes. You can allow notifications in your phone’s Settings.'
          : reason}
      </Muted>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button
          title={blocked ? 'Open Settings' : 'Turn on'}
          onPress={async () => {
            if (blocked) openSystemSettings();
            else setPerm(await requestPermission());
          }}
          style={{ flex: 1 }}
        />
        <Button
          title="Not now"
          variant="outline"
          onPress={async () => {
            await setJSON(KEYS.notifPrompt, { dismissedAt: new Date().toISOString() });
            setDismissed(true);
          }}
          style={{ flex: 1 }}
        />
      </View>
    </Card>
  );
}
