import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, View } from 'react-native';
import { Button, C, Card, ErrorText, Field, H1, H2, Muted, Screen } from '../../components/ui';
import { parseQr } from '../../lib/types';

export default function ScanScreen() {
  const navigation = useNavigation();
  const [permission, requestPermission, getPermission] = useCameraPermissions();
  const [scanning, setScanning] = useState(false);
  const [manual, setManual] = useState('');
  const [error, setError] = useState('');
  const locked = useRef(false);

  // stop the camera whenever we leave this screen
  useFocusEffect(useCallback(() => () => { setScanning(false); }, []));

  // Permission may be revoked in Settings while the app is in the background → re-check on return
  useEffect(() => {
    const sub = AppState.addEventListener('change', async (st) => {
      if (st !== 'active') return;
      const p = await getPermission();
      if (!p.granted) setScanning(false);
    });
    return () => sub.remove();
  }, [getPermission]);

  const blocked = !!permission && !permission.granted && !permission.canAskAgain;

  function go(raw: string) {
    const id = parseQr(raw);
    if (!id) return setError('This is not a Veridex certificate QR.');
    setError('');
    setScanning(false);
    navigation.navigate('VerifyResult', { attestationId: id });
  }

  function onScan(r: BarcodeScanningResult) {
    if (locked.current) return;
    locked.current = true;
    go(r.data);
    setTimeout(() => { locked.current = false; }, 1500);
  }

  return (
    <Screen>
      <H1>Verify a certificate</H1>
      <Muted style={{ marginBottom: 16 }}>
        Scan the QR on a student’s Veridex certificate to check that their out-of-state institution has verified their enrollment, and that it hasn’t been revoked.
      </Muted>

      {scanning && permission?.granted ? (
        <View style={{ height: 320, borderRadius: 14, overflow: 'hidden', marginBottom: 12, borderWidth: 2, borderColor: C.primary }}>
          <CameraView style={{ flex: 1 }} barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={onScan} />
        </View>
      ) : null}

      {blocked ? (
        <Card style={{ borderColor: C.danger, marginBottom: 8 }}>
          <H2>Camera is blocked</H2>
          <Muted>Camera access was turned off for Veridex. Allow it in Settings to scan, or enter the certificate ID below.</Muted>
          <Button title="Open Settings" onPress={() => Linking.openSettings()} />
        </Card>
      ) : null}

      {!scanning ? (
        <Button
          title="Scan QR code"
          disabled={blocked}
          onPress={async () => {
            if (!permission?.granted) {
              const p = await requestPermission();
              if (!p.granted) {
                return setError(
                  p.canAskAgain
                    ? 'Camera permission is needed to scan. Tap Scan again to allow it, or enter the ID below.'
                    : 'Camera is blocked for Veridex — use Open Settings above, or enter the ID below.',
                );
              }
            }
            setError('');
            setScanning(true);
          }}
        />
      ) : (
        <Button title="Stop scanning" variant="outline" onPress={() => setScanning(false)} />
      )}

      <Card style={{ marginTop: 20 }}>
        <Field label="Or enter certificate ID" value={manual} onChangeText={setManual} autoCapitalize="none" placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" />
        <Button title="Check" variant="outline" onPress={() => go(manual)} />
      </Card>
      <ErrorText>{error}</ErrorText>
    </Screen>
  );
}
