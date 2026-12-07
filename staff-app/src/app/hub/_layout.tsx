import { Stack } from 'expo-router';

import { colors } from '@/hub/constants/theme';
import { ScanProvider } from '@/hub/lib/scan';

export default function HubLayout() {
  return (
    <ScanProvider>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="scan" options={{ animation: 'fade', contentStyle: { backgroundColor: '#000000' } }} />
        <Stack.Screen name="scanned" />
      </Stack>
    </ScanProvider>
  );
}
