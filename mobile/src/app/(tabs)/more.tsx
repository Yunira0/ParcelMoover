import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useCallback, useState, type ComponentProps } from 'react';
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Avatar, Button, Card, Group, MenuRow } from '@/components/ui';
import { colors, page, tabClearance } from '@/constants/theme';
import { PORTAL_URL, request } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useFetch, useReloadOnFocus } from '@/lib/use-fetch';

type Item = { icon: ComponentProps<typeof MenuRow>['icon']; label: string; badge?: number; onPress: () => void };

export default function MoreScreen() {
  const router = useRouter();
  const { user, isOwner, can, logout } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);
  const unreadFetcher = useCallback(
    (signal: AbortSignal) =>
      request<{ data: { count: number } }>('/notifications/unread-count', { signal }).then((r) => r.data.count),
    [],
  );
  const { data: unread, reload } = useFetch(unreadFetcher);
  useReloadOnFocus(reload);

  const handleLogout = async () => {
    setLoggingOut(true);
    await logout();
  };

  const items: Item[] = [
    { icon: 'notifications-outline', label: 'Notifications', badge: unread ?? 0, onPress: () => router.push('/more/notifications') },
    ...(can('TICKETS_ACCESS') || can('REMARKS_ACCESS')
      ? [{ icon: 'chatbubbles-outline', label: 'Support', onPress: () => router.push('/support') } as Item]
      : []),
    { icon: 'megaphone-outline', label: 'Announcements', onPress: () => router.push('/more/announcements') },
    ...(can('ORDER_ACCESS')
      ? [{ icon: 'pricetag-outline', label: 'Vouchers', onPress: () => router.push('/more/vouchers') } as Item]
      : []),
    ...(can('DELIVERY_CHARGES_ACCESS')
      ? [{ icon: 'car-outline', label: 'Delivery Charges', onPress: () => router.push('/more/delivery-charges') } as Item]
      : []),
    ...(isOwner ? [{ icon: 'people-outline', label: 'User Management', onPress: () => router.push('/more/staff') } as Item] : []),
    { icon: 'lock-closed-outline', label: 'Change Password', onPress: () => router.push('/more/change-password') },
    { icon: 'globe-outline', label: 'Web Portal', onPress: () => Linking.openURL(PORTAL_URL) },
  ];

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Card style={styles.profile}>
        <Avatar name={user?.fullName ?? ''} size={48} />
        <View style={styles.flex}>
          <Text numberOfLines={1} style={styles.name}>
            {user?.fullName}
          </Text>
          <Text style={styles.muted}>{isOwner ? 'Owner' : 'Staff'}</Text>
          <Text numberOfLines={1} style={styles.muted}>
            {user?.email}
          </Text>
        </View>
      </Card>

      <Group>
        {items.map((item) => (
          <MenuRow badge={item.badge} icon={item.icon} key={item.label} label={item.label} onPress={item.onPress} />
        ))}
      </Group>

      <Button label="Log out" loading={loggingOut} onPress={handleLogout} variant="danger" />
      <Text style={styles.version}>Version {Constants.expoConfig?.version}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { ...page, gap: 16, padding: 16, paddingBottom: tabClearance },
  profile: { alignItems: 'center', flexDirection: 'row', gap: 12 },
  flex: { flex: 1, minWidth: 0 },
  name: { color: colors.text, fontSize: 16, fontWeight: '700' },
  muted: { color: colors.muted, fontSize: 14, fontWeight: '500' },
  version: { color: colors.muted, fontSize: 13, fontWeight: '500', textAlign: 'center' },
});
