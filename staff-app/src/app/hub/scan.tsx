import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Linking, Platform, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Field, Sheet } from '@/hub/components/ui';
import { colors, tones } from '@/hub/constants/theme';
import { fetchParcel, nextStatuses, STATUS_LABELS } from '@/hub/lib/parcels';
import { useScan } from '@/hub/lib/scan';

const buzz = (type: Haptics.NotificationFeedbackType) => {
  if (Platform.OS !== 'web') Haptics.notificationAsync(type).catch(() => {});
};

export default function ScanScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const scan = useScan();
  // The camera only runs while this screen is on top.
  const [focused, setFocused] = useState(false);
  const [typing, setTyping] = useState(false);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => {
      setFocused(false);
      setTyping(false);
    };
  }, []));
  const [permission, requestPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [typed, setTyped] = useState('');
  const [typedError, setTypedError] = useState('');
  // The camera reports the same label many times a second.
  const lastScan = useRef({ code: '', at: 0 });
  const busy = useRef(new Set<string>());

  /** Adds the parcel to the list; returns an error to show, or '' when added. */
  const add = async (raw: string) => {
    const code = raw.trim().toUpperCase();
    if (!code || busy.current.has(code)) return '';
    if (scan.parcels.some((p) => p.trackingId === code)) {
      buzz(Haptics.NotificationFeedbackType.Warning);
      return 'Already scanned.';
    }
    busy.current.add(code);
    try {
      const parcel = await fetchParcel(code);
      if (!nextStatuses(parcel.status).length) {
        buzz(Haptics.NotificationFeedbackType.Warning);
        return `${STATUS_LABELS[parcel.status]}: change it on the web.`;
      }
      scan.add(parcel);
      buzz(Haptics.NotificationFeedbackType.Success);
      return '';
    } catch (e) {
      buzz(Haptics.NotificationFeedbackType.Error);
      return (e as Error).message;
    } finally {
      busy.current.delete(code);
    }
  };

  const onScanned = ({ data }: { data: string }) => {
    const now = Date.now();
    if (data === lastScan.current.code && now - lastScan.current.at < 3000) return;
    lastScan.current = { code: data, at: now };
    add(data);
  };

  const submitTyped = async () => {
    const error = await add(typed);
    if (error) return setTypedError(error);
    setTyped('');
    setTypedError('');
    setTyping(false);
  };

  const count = scan.parcels.length;

  return (
    <View style={{ backgroundColor: '#000000', flex: 1 }}>
      {permission?.granted && focused ? (
        <CameraView
          barcodeScannerSettings={{ barcodeTypes: ['qr', 'code128', 'code39', 'ean13'] }}
          enableTorch={torch}
          facing="back"
          onBarcodeScanned={onScanned}
          style={{ bottom: 0, left: 0, position: 'absolute', right: 0, top: 0 }}
        />
      ) : permission && !permission.granted ? (
        <View style={{ flex: 1, gap: 12, justifyContent: 'center', padding: 24 }}>
          <Text style={{ color: '#FFFFFF', fontSize: 14, textAlign: 'center' }}>Allow camera access to scan parcel labels.</Text>
          <Button
            label={permission.canAskAgain === false ? 'Open settings' : 'Allow camera'}
            onPress={() => (permission.canAskAgain === false ? Linking.openSettings() : requestPermission())}
          />
        </View>
      ) : null}

      <View pointerEvents="box-none" style={{ bottom: 0, justifyContent: 'space-between', left: 0, paddingBottom: insets.bottom + 20, paddingTop: insets.top + 8, position: 'absolute', right: 0, top: 0 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 12 }}>
          <RoundIcon icon="close" label="Close" onPress={() => router.back()} />
          <RoundIcon icon={torch ? 'flash' : 'flash-outline'} label="Torch" onPress={() => setTorch((on) => !on)} />
        </View>

        {permission?.granted ? <Viewfinder /> : null}

        <View style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 16 }}>
          <Pressable
            accessibilityRole="button"
            onPress={() => setTyping(true)}
            style={({ pressed }) => [pill, { backgroundColor: 'rgba(255,255,255,0.16)' }, pressed && { opacity: 0.7 }]}>
            <Ionicons color="#FFFFFF" name="keypad-outline" size={18} />
            <Text style={pillText}>Enter ID</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={!count}
            onPress={() => router.push('/hub/scanned')}
            style={({ pressed }) => [pill, { backgroundColor: colors.primary, flex: 1, opacity: count ? 1 : 0.5 }, pressed && { opacity: 0.8 }]}>
            <Text style={pillText}>{count} scanned</Text>
            <Ionicons color="#FFFFFF" name="chevron-forward" size={18} />
          </Pressable>
        </View>
      </View>

      <Sheet open={typing} title="Enter tracking ID" onClose={() => setTyping(false)}>
        <Field
          autoCapitalize="characters"
          autoCorrect={false}
          autoFocus
          label="Tracking ID"
          onChangeText={(value) => { setTyped(value); setTypedError(''); }}
          onSubmitEditing={submitTyped}
          returnKeyType="done"
          value={typed}
        />
        {typedError ? <Text style={{ color: tones.danger.text }}>{typedError}</Text> : null}
        <Button label="Add" onPress={submitTyped} variant="primary" />
      </Sheet>
    </View>
  );
}

const pill = { alignItems: 'center', borderRadius: 999, flexDirection: 'row', gap: 8, height: 52, justifyContent: 'center', paddingHorizontal: 20 } as const;
const pillText = { color: '#FFFFFF', fontSize: 16, fontWeight: '600' } as const;

function RoundIcon({ icon, label, onPress }: { icon: 'close' | 'flash' | 'flash-outline'; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [{ alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 22, height: 44, justifyContent: 'center', width: 44 }, pressed && { opacity: 0.7 }]}>
      <Ionicons color="#FFFFFF" name={icon} size={22} />
    </Pressable>
  );
}

/** White corner marks around the scan area. */
function Viewfinder() {
  const size = 240;
  const arm = 28;
  const corner = { borderColor: '#FFFFFF', height: arm, position: 'absolute', width: arm } as const;
  return (
    <View pointerEvents="none" style={{ alignSelf: 'center', height: size * 0.75, width: size }}>
      <View style={[corner, { borderLeftWidth: 3, borderTopLeftRadius: 8, borderTopWidth: 3, left: 0, top: 0 }]} />
      <View style={[corner, { borderRightWidth: 3, borderTopRightRadius: 8, borderTopWidth: 3, right: 0, top: 0 }]} />
      <View style={[corner, { borderBottomLeftRadius: 8, borderBottomWidth: 3, borderLeftWidth: 3, bottom: 0, left: 0 }]} />
      <View style={[corner, { borderBottomRightRadius: 8, borderBottomWidth: 3, borderRightWidth: 3, bottom: 0, right: 0 }]} />
    </View>
  );
}
