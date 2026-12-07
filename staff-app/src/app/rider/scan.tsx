import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Linking, Platform, Text, View } from 'react-native';

import { Box, Button, Field, Header, HeaderIcon, Sheet, styles } from '@/rider/components/ui';

export default function ScanScreen() {
  const router = useRouter();
  // The camera only runs while this tab is on screen.
  const [focused, setFocused] = useState(false);
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));
  const [permission, requestPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState('');
  const [last, setLast] = useState<string | null>(null);
  // The camera reports the same label many times a second; open it once.
  const lastScan = useRef({ code: '', at: 0 });

  const open = (trackingId: string) => {
    const code = trackingId.trim().toUpperCase();
    if (!code) return;
    setLast(code);
    router.push({ pathname: '/rider/parcel/[trackingId]', params: { trackingId: code } });
  };

  const onScanned = ({ data }: { data: string }) => {
    const now = Date.now();
    if (data === lastScan.current.code && now - lastScan.current.at < 3000) return;
    lastScan.current = { code: data, at: now };
    if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    open(data);
  };

  return (
    <View style={styles.screen}>
      <Header title="Scan" right={<HeaderIcon icon={torch ? 'flash' : 'flash-outline'} label="Torch" onPress={() => setTorch((on) => !on)} />} />
      <View style={{ alignItems: 'center', backgroundColor: '#121212', height: 380, justifyContent: 'center' }}>
        {permission?.granted && focused ? (
          <CameraView
            barcodeScannerSettings={{ barcodeTypes: ['qr', 'code128', 'code39', 'ean13'] }}
            enableTorch={torch}
            facing="back"
            onBarcodeScanned={onScanned}
            style={{ height: '100%', width: '100%' }}
          />
        ) : (
          <View style={{ gap: 12, padding: 24, width: '100%' }}>
            <Text style={{ color: '#FFFFFF', fontSize: 14, textAlign: 'center' }}>Allow camera access to scan parcel labels.</Text>
            <Button
              label={permission?.canAskAgain === false ? 'Open settings' : 'Allow camera'}
              onPress={() => (permission?.canAskAgain === false ? Linking.openSettings() : requestPermission())}
            />
          </View>
        )}
      </View>
      <View style={styles.content}>
        <Text style={styles.muted}>Point the camera at the parcel label.</Text>
        {last ? (
          <Box onPress={() => open(last)} style={{ padding: 14 }}>
            <Text style={styles.muted}>Last scanned</Text>
            <Text style={styles.text}>{last}</Text>
          </Box>
        ) : null}
        <Button icon="keypad-outline" label="Type tracking ID" onPress={() => setTyping(true)} />
      </View>

      <Sheet open={typing} title="Type tracking ID" onClose={() => setTyping(false)}>
        <Field autoCapitalize="characters" autoCorrect={false} label="Tracking ID" onChangeText={setTyped} placeholder="PM-240801-3902" value={typed} />
        <Button
          label="Open parcel"
          onPress={() => {
            setTyping(false);
            open(typed);
            setTyped('');
          }}
          variant="primary"
        />
      </Sheet>
    </View>
  );
}
