import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';
import { Button, C, Card, ErrorText, Field, H1, Muted, Screen } from '../../components/ui';
import { parseQr } from '../../lib/types';

export default function ScanScreen() {
  const navigation = useNavigation();
  const [permission, requestPermission] = useCameraPermissions();
  const [scanning, setScanning] = useState(false);
  const [manual, setManual] = useState('');
  const [error, setError] = useState('');
  const locked = useRef(false);

  // stop the camera whenever we leave this screen
  useFocusEffect(useCallback(() => () => { setScanning(false); }, []));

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

      {!scanning ? (
        <Button
          title="Scan QR code"
          onPress={async () => {
            if (!permission?.granted) {
              const p = await requestPermission();
              if (!p.granted) return setError('Camera permission is needed to scan.');
            }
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
