import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useCallback, useState, type ComponentProps } from 'react';
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, Group, MenuRow } from '@/sales/components/ui';
import { colors, page, tabClearance } from '@/sales/constants/theme';
import { PORTAL_URL, request } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { SECTION_LABELS } from '@/lib/user';
import { useFetch, useReloadOnFocus } from '@/lib/use-fetch';

type Item = { icon: ComponentProps<typeof MenuRow>['icon']; label: string; badge?: number; onPress: () => void };

export default function MoreScreen() {
  const router = useRouter();
  const { user, logout, sections, section, switchSection } = useAuth();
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

  const work: Item[] = [
    { icon: 'cash-outline', label: 'COD Settlement Requests', onPress: () => router.push('/sales/requests') },
    {
      icon: 'chatbox-ellipses-outline',
      label: 'Pending remarks',
      onPress: () => router.navigate({ pathname: '/sales/support', params: { tab: 'remarks', filter: 'pending' } }),
    },
    { icon: 'notifications-outline', label: 'Notifications', badge: unread ?? 0, onPress: () => router.push('/sales/more/notifications') },
  ];
  const account: Item[] = [
    { icon: 'lock-closed-outline', label: 'Change Password', onPress: () => router.push('/sales/more/change-password') },
    { icon: 'globe-outline', label: 'Web Portal', onPress: () => Linking.openURL(PORTAL_URL) },
  ];

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.profile}>
        <Text numberOfLines={1} style={styles.name}>
          {user?.fullName}
        </Text>
        <Text numberOfLines={1} style={styles.muted}>
          Sales · {user?.email}
        </Text>
      </View>

      <Group>
        {work.map((item) => (
          <MenuRow badge={item.badge} icon={item.icon} key={item.label} label={item.label} onPress={item.onPress} />
        ))}
      </Group>
      {sections.length > 1 ? (
        <Group>
          {sections
            .filter((other) => other !== section)
            .map((other) => (
              <MenuRow icon="swap-horizontal-outline" key={other} label={`Switch to ${SECTION_LABELS[other]}`} onPress={() => switchSection(other)} />
            ))}
        </Group>
      ) : null}
      <Group>
        {account.map((item) => (
          <MenuRow icon={item.icon} key={item.label} label={item.label} onPress={item.onPress} />
        ))}
      </Group>

      <Button label="Log out" loading={loggingOut} onPress={handleLogout} variant="danger" />
      <Text style={styles.version}>Version {Constants.expoConfig?.version}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { ...page, gap: 16, padding: 16, paddingBottom: tabClearance },
  profile: { gap: 2, paddingHorizontal: 4 },
  name: { color: colors.text, fontSize: 18, fontWeight: '700' },
  muted: { color: colors.muted, fontSize: 14, fontWeight: '500' },
  version: { color: colors.muted, fontSize: 13, fontWeight: '500', textAlign: 'center' },
});
