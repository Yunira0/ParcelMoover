import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { colors } from '@/constants/theme';
import { AuthProvider, useAuth } from '@/lib/auth';

// Fast Refresh can call this after the splash is already hidden, which rejects.
SplashScreen.preventAutoHideAsync().catch(() => {});

const SCREENS: { name: string; title: string }[] = [
  { name: 'orders/[trackingId]', title: 'Order details' },
  { name: 'orders/form', title: 'Create Order' },
  { name: 'support', title: 'Support' },
  { name: 'money/settlements', title: 'Settlements' },
  { name: 'money/settlement/[id]', title: 'Statement' },
  { name: 'money/request-cod', title: 'Request COD' },
  { name: 'money/order-payments', title: 'Order payments' },
  { name: 'money/pending-cod', title: 'Pending COD' },
  { name: 'money/billing', title: 'Billing & payments' },
  { name: 'tickets/new', title: 'Raise Ticket' },
  { name: 'tickets/[id]', title: 'Ticket' },
  { name: 'remarks/[id]', title: 'Remark' },
  { name: 'more/notifications', title: 'Notifications' },
  { name: 'more/announcements', title: 'Announcements' },
  { name: 'more/vouchers', title: 'Vouchers' },
  { name: 'more/delivery-charges', title: 'Delivery Charges' },
  { name: 'more/staff', title: 'User Management' },
  { name: 'more/staff-form', title: 'Staff member' },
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
