import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { colors } from '@/constants/theme';
import { AuthProvider, useAuth } from '@/lib/auth';

// Fast Refresh can call this after the splash is already hidden, which rejects.
SplashScreen.preventAutoHideAsync().catch(() => {});

const SCREENS: { name: string; title: string }[] = [
  { name: 'vendors/[id]', title: 'Vendor' },
  { name: 'vendors/new', title: 'Add Vendor' },
  { name: 'orders/[trackingId]', title: 'Order details' },
  { name: 'orders/form', title: 'Create Order' },
  { name: 'requests', title: 'COD Settlement Requests' },
  { name: 'tickets/[id]', title: 'Ticket' },
  { name: 'remarks/[id]', title: 'Remark' },
  { name: 'more/notifications', title: 'Notifications' },
  { name: 'more/change-password', title: 'Change Password' },
];

function Navigator() {
  const { user, ready } = useAuth();

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.primaryText,
        headerTitleStyle: { color: colors.text, fontWeight: '600' },
        contentStyle: { backgroundColor: colors.background },
      }}>
      <Stack.Protected guard={Boolean(user)}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        {SCREENS.map((screen) => (
          <Stack.Screen key={screen.name} name={screen.name} options={{ title: screen.title }} />
        ))}
      </Stack.Protected>
      <Stack.Protected guard={!user}>
        <Stack.Screen name="login" options={{ headerShown: false }} />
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
