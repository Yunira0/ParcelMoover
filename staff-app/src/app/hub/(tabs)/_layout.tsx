import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import type { ComponentProps } from 'react';
import { Pressable, Text, View, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '@/hub/constants/theme';

const icon = (name: ComponentProps<typeof Ionicons>['name']) =>
  function TabIcon({ color }: { color: ColorValue }) {
    return <Ionicons color={color as string} name={name} size={22} />;
  };

// Detail screens live inside the tabs (with no button in the bar) so the bar stays on every screen.
// Not `href: null`: expo-router 58 marks those tabs hidden and redirects away from them, so they'd never open.
const HIDDEN = ['operations', 'parcel/[trackingId]', 'profile'];
const noButton = { tabBarButton: () => null, tabBarItemStyle: { display: 'none' } } as const;

/** The centre Scan button opens the full-screen scanner instead of a tab. */
function ScanButton() {
  const router = useRouter();
  return (
    <Pressable accessibilityLabel="Scan parcels" accessibilityRole="button" onPress={() => router.push('/hub/scan')} style={{ alignItems: 'center', flex: 1, gap: 2 }}>
      <View style={{ alignItems: 'center', backgroundColor: colors.primary, borderColor: colors.surface, borderRadius: 28, borderWidth: 4, height: 56, justifyContent: 'center', marginTop: -25, width: 56 }}>
        <Ionicons color="#FFFFFF" name="scan-outline" size={24} />
      </View>
      <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>Scan</Text>
    </Pressable>
  );
}

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      backBehavior="history"
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primaryText,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontSize: 12, fontWeight: '500' },
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          height: 60 + insets.bottom,
          paddingBottom: 4 + insets.bottom,
          paddingTop: 4,
        },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Dashboard', tabBarIcon: icon('home-outline') }} />
      <Tabs.Screen name="scan-button" options={{ title: 'Scan', tabBarButton: () => <ScanButton /> }} />
      <Tabs.Screen name="orders" options={{ title: 'Orders', tabBarIcon: icon('search-outline') }} />
      {HIDDEN.map((name) => (
        <Tabs.Screen key={name} name={name} options={noButton} />
      ))}
    </Tabs>
  );
}
