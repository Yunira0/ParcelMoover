import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { AuthProvider, useAuth } from '@/lib/auth';

// Fast Refresh can call this after the splash is already hidden, which rejects.
SplashScreen.preventAutoHideAsync().catch(() => {});

// One staff app: the signed-in account's role decides which section opens.
function Navigator() {
  const { user, ready, section } = useAuth();

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;
  const signedIn = Boolean(user) && !user?.mustChangePassword;

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#F3F4F6' } }}>
      <Stack.Screen name="index" />
      <Stack.Protected guard={signedIn && section === 'hub'}>
        <Stack.Screen name="hub" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && section === 'sales'}>
        <Stack.Screen name="sales" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && section === 'rider'}>
        <Stack.Screen name="rider" />
      </Stack.Protected>
      <Stack.Protected guard={Boolean(user?.mustChangePassword)}>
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
      <StatusBar style="dark" />
      <Navigator />
    </AuthProvider>
  );
}
