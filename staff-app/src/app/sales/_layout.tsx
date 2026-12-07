import { Stack } from 'expo-router';

import { colors } from '@/sales/constants/theme';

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

export default function SalesLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.primaryText,
        headerTitleStyle: { color: colors.text, fontWeight: '600' },
        contentStyle: { backgroundColor: colors.background },
      }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      {SCREENS.map((screen) => (
        <Stack.Screen key={screen.name} name={screen.name} options={{ title: screen.title }} />
      ))}
    </Stack>
  );
}
