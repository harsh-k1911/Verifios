import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import { useEffect, useState } from 'react';

const isOnline = (s: NetInfoState) => s.isConnected === true && s.isInternetReachable !== false;

/** true/false once known; starts optimistic so we don't flash an offline banner on launch */
export function useOnline(): boolean {
  const [online, setOnline] = useState(true);
  useEffect(() => NetInfo.addEventListener((s) => setOnline(isOnline(s))), []);
  return online;
}

/** Calls `cb` every time the device goes from offline back to online. Returns an unsubscribe. */
export function onReconnect(cb: () => void): () => void {
  let wasOnline = true;
  return NetInfo.addEventListener((s) => {
    const now = isOnline(s);
    if (now && !wasOnline) cb();
    wasOnline = now;
  });
}
