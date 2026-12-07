import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router/js-tabs';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View, type ColorValue, type PressableProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '@/rider/constants/theme';

const icon = (name: ComponentProps<typeof Ionicons>['name']) =>
  function TabIcon({ color }: { color: ColorValue }) {
    return <Ionicons color={color as string} name={name} size={22} />;
  };

// Detail screens live inside the tabs (with no button in the bar) so the bar stays on every screen.
// Not `href: null`: expo-router 58 marks those tabs hidden and redirects away from them, so they'd never open.
const HIDDEN = ['parcel/[trackingId]', 'handover/[id]', 'change-password'];
const noButton = { tabBarButton: () => null, tabBarItemStyle: { display: 'none' } } as const;

// Scan is the rider's main action, so it gets the raised button in the middle of the bar.
function ScanButton({ onPress }: { onPress?: PressableProps['onPress'] }) {
  return (
    <Pressable accessibilityLabel="Scan" accessibilityRole="button" onPress={onPress} style={styles.scanSlot}>
      {({ pressed }) => (
        <>
          <View style={[styles.scanCircle, pressed && styles.scanPressed]}>
            <Ionicons color="#FFFFFF" name="scan-outline" size={28} />
          </View>
          <Text style={styles.scanLabel}>Scan</Text>
        </>
      )}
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
        // Tablets would put labels beside icons, which the raised button can't match.
        tabBarLabelPosition: 'below-icon',
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          height: 60 + insets.bottom,
          overflow: 'visible',
          paddingBottom: 4 + insets.bottom,
          paddingTop: 4,
        },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: icon('home-outline') }} />
      <Tabs.Screen name="queue" options={{ title: 'Queue', tabBarIcon: icon('list-outline') }} />
      <Tabs.Screen
        name="scan"
        options={{ title: 'Scan', tabBarButton: ({ onPress }) => <ScanButton onPress={onPress} /> }}
      />
      <Tabs.Screen name="money" options={{ title: 'Money', tabBarIcon: icon('wallet-outline') }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: icon('person-outline') }} />
      {HIDDEN.map((name) => (
        <Tabs.Screen key={name} name={name} options={noButton} />
      ))}
    </Tabs>
  );
}

const styles = StyleSheet.create({
  scanSlot: { alignItems: 'center', flex: 1, justifyContent: 'flex-end', paddingBottom: 2 },
  // Hangs above the bar; the white ring makes it look cut into the bar's top edge.
  scanCircle: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderColor: colors.surface,
    borderRadius: 36,
    borderWidth: 5,
    boxShadow: '0 6px 14px rgba(242, 101, 34, 0.35)',
    height: 72,
    justifyContent: 'center',
    width: 72,
  },
  scanPressed: { transform: [{ scale: 0.94 }] },
  scanLabel: { color: colors.primaryText, fontSize: 12, fontWeight: '600', marginTop: 2 },
});
