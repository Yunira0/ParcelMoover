import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { colors } from '@/constants/theme';
import { AuthProvider, useAuth } from '@/lib/auth';
import { ScanProvider } from '@/lib/scan';

SplashScreen.preventAutoHideAsync().catch(() => {});

function Navigator() {
  const { user, ready } = useAuth();

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;
  const mustChange = Boolean(user?.mustChangePassword);

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Protected guard={Boolean(user) && !mustChange}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="scan" options={{ animation: 'fade', contentStyle: { backgroundColor: '#000000' } }} />
        <Stack.Screen name="scanned" />
      </Stack.Protected>
      <Stack.Protected guard={mustChange}>
        <Stack.Screen name="set-password" />
      </Stack.Protected>
      <Stack.Protected guard={!user}>
        <Stack.Screen name="login" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <ScanProvider>
        <StatusBar style="dark" />
        <Navigator />
      </ScanProvider>
    </AuthProvider>
  );
}
