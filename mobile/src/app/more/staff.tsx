import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Switch, Text, View } from 'react-native';

import { Avatar, BottomBar, Button, GroupItem, Loading, Message, NoAccess, Notice } from '@/components/ui';
import { colors, page, tones } from '@/constants/theme';
import { request } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { confirm } from '@/lib/confirm';
import type { Staff, StaffPermission } from '@/lib/types';
import { useFetch, useReloadOnFocus } from '@/lib/use-fetch';

const PERMISSION_TAGS: Record<StaffPermission, string> = {
  DASHBOARD_ACCESS: 'Dashboard',
  ORDER_ACCESS: 'Orders',
  FINANCE_ACCESS: 'Finance',
  USER_ACCESS: 'Users',
  TICKETS_ACCESS: 'Tickets',
  REMARKS_ACCESS: 'Remarks',
  DELIVERY_CHARGES_ACCESS: 'Delivery Charges',
};

export default function StaffScreen() {
  const router = useRouter();
  const { isOwner } = useAuth();
  const fetcher = useCallback(
    (signal: AbortSignal) => request<{ data: Staff[] }>('/staff', { signal }).then((r) => r.data),
    [],
  );
  const { data, error, loading, refreshing, refresh, reload, setData } = useFetch(fetcher);
  useReloadOnFocus(reload);
  const [actionError, setActionError] = useState('');

  if (!isOwner) return <NoAccess />;
  if (loading && !data) return <Loading />;
  if (!data) return <Message title="Could not load staff" detail={error ?? undefined} onRetry={refresh} />;

  const toggle = async (member: Staff) => {
    if (member.enabled) {
      const yes = await confirm('Turn off this account?', `${member.name} will not be able to log in.`, 'Turn off');
      if (!yes) return;
    }
    const enabled = !member.enabled;
    setActionError('');
    // Flip the switch immediately instead of letting it snap back while the
    // request is in flight; reload() confirms it, and a failure rolls it back.
    setData((current) => current?.map((row) => (row.id === member.id ? { ...row, enabled } : row)) ?? current);
    try {
      await request(`/staff/${member.id}/status`, { method: 'PATCH', body: { enabled } });
      await reload();
    } catch (e) {
      setData((current) => current?.map((row) => (row.id === member.id ? { ...row, enabled: member.enabled } : row)) ?? current);
      setActionError((e as Error).message);
    }
  };

  return (
    <View style={styles.screen}>
      <FlatList
        contentContainerStyle={styles.list}
        data={data}
        keyExtractor={(item) => item.id}
        ListEmptyComponent={<Message title="No staff yet" />}
        ListHeaderComponent={actionError ? <Notice tone="danger">{actionError}</Notice> : undefined}
        ListHeaderComponentStyle={styles.header}
        refreshControl={<RefreshControl onRefresh={refresh} refreshing={refreshing} tintColor={colors.primary} />}
        renderItem={({ item, index }) => (
          <GroupItem first={index === 0} last={index === data.length - 1} style={styles.row}>
            <Avatar muted={!item.enabled} name={item.name} />
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/more/staff-form', params: { id: item.id } })}
              style={styles.info}>
              <Text style={[styles.name, !item.enabled && styles.nameOff]}>{item.name}</Text>
              <Text numberOfLines={1} style={styles.muted}>
                {item.enabled ? item.email : 'Inactive'}
              </Text>
              {item.enabled && item.permissions.length > 0 ? (
                <View style={styles.tags}>
                  {item.permissions.map((permission) => (
                    <Text key={permission} style={styles.tag}>
                      {PERMISSION_TAGS[permission] ?? permission}
                    </Text>
                  ))}
                </View>
              ) : null}
            </Pressable>
            <Switch
              accessibilityLabel={`${item.name} account ${item.enabled ? 'on' : 'off'}`}
              onValueChange={() => toggle(item)}
              trackColor={{ true: colors.primary }}
              value={item.enabled}
            />
          </GroupItem>
        )}
      />
      <BottomBar>
        <Button label="Add staff" onPress={() => router.push('/more/staff-form')} />
      </BottomBar>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  list: { ...page, flexGrow: 1, padding: 16 },
  header: { paddingBottom: 12 },
  row: { alignItems: 'center', flexDirection: 'row', gap: 12 },
  info: { flex: 1, gap: 2, minWidth: 0 },
  name: { color: colors.text, fontSize: 15, fontWeight: '600' },
  nameOff: { color: colors.muted },
  muted: { color: colors.muted, fontSize: 14, fontWeight: '500' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 4 },
  tag: {
    backgroundColor: tones.neutral.background,
    borderRadius: 999,
    color: tones.neutral.text,
    fontSize: 12,
    fontWeight: '600',
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
});
