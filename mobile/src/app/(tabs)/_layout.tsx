import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HeaderButton } from '@/components/ui';
import { colors } from '@/constants/theme';
import { useAuth } from '@/lib/auth';

const icon = (name: ComponentProps<typeof Ionicons>['name']) =>
  function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Ionicons color={color as string} name={name} size={size} />;
  };

// The raised + in the middle of the bar. It opens the order form rather than a tab.
function CreateButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable accessibilityLabel="Create Order" accessibilityRole="button" onPress={onPress} style={styles.createSlot}>
      {({ pressed }) => (
        <>
          <View style={[styles.createCircle, pressed && styles.createPressed]}>
            <Ionicons color="#FFFFFF" name="add" size={30} />
          </View>
          <Text style={styles.createLabel}>Create</Text>
        </>
      )}
    </Pressable>
  );
}

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { can } = useAuth();
  const openForm = () => router.push('/orders/form');

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTitleStyle: { color: colors.text, fontWeight: '600' },
        headerShadowVisible: false,
        tabBarActiveTintColor: colors.primaryText,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontSize: 12, fontWeight: '500' },
        // Tablets would put labels beside icons, which the raised + can't match.
        tabBarLabelPosition: 'below-icon',
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          height: 64 + insets.bottom,
          overflow: 'visible',
          paddingBottom: 2 + insets.bottom,
          paddingTop: 2,
        },
      }}>
      {/* The greeting is Home's header, so no title bar above it. */}
      <Tabs.Screen name="index" options={{ title: 'Home', headerShown: false, tabBarIcon: icon('home-outline') }} />
      <Tabs.Screen
        name="orders"
        options={{
          title: 'Order List',
          tabBarLabel: 'Orders',
          tabBarIcon: icon('cube-outline'),
          href: can('ORDER_ACCESS') ? undefined : null,
          headerRight: () => <HeaderButton icon="add" label="Create Order" onPress={openForm} primary />,
        }}
      />
      <Tabs.Screen
        name="create"
        listeners={{
          tabPress: (event) => {
            event.preventDefault();
            openForm();
          },
        }}
        options={{
          title: 'Create',
          href: can('ORDER_ACCESS') ? undefined : null,
          tabBarButton: () => <CreateButton onPress={openForm} />,
        }}
      />
      <Tabs.Screen
        name="money"
        options={{ title: 'Finance', tabBarIcon: icon('wallet-outline'), href: can('FINANCE_ACCESS') ? undefined : null }}
      />
      <Tabs.Screen name="more" options={{ title: 'More', tabBarIcon: icon('menu-outline') }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  createSlot: { alignItems: 'center', flex: 1, justifyContent: 'flex-end', paddingBottom: 10 },
  // Hangs above the bar; the white ring makes it look cut into the bar's top edge.
  createCircle: {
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
  createPressed: { transform: [{ scale: 0.94 }] },
  createLabel: { color: colors.primaryText, fontSize: 12, fontWeight: '600', marginTop: 2 },
});
