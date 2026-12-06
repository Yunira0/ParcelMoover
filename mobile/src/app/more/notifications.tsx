import { useNavigation, useRouter, type Href } from 'expo-router';
import { useCallback, useLayoutEffect } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { Card, HeaderButton, Loading, Message, MoreLoader } from '@/components/ui';
import { colors, page } from '@/constants/theme';
import { request } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import type { AppNotification, PageMeta } from '@/lib/types';
import { useList } from '@/lib/use-fetch';

// Dashboard links that have a matching screen here. Anything else just marks as read.
function appRoute(link: string | null): Href | null {
  if (!link) return null;
  const path = link.split('?')[0];
  const order = /^\/orders\/track\/([^/]+)$/.exec(path);
  if (order) return { pathname: '/orders/[trackingId]', params: { trackingId: order[1] } };
  const ticket = /^\/tickets\/([^/]+)$/.exec(path);
  if (ticket) return { pathname: '/tickets/[id]', params: { id: ticket[1] } };
  const remark = /^\/remarks\/([^/]+)$/.exec(path);
  if (remark) return { pathname: '/remarks/[id]', params: { id: remark[1] } };
  const statement = /^\/finance\/settlements\/([^/]+)$/.exec(path);
  if (statement) return { pathname: '/money/settlement/[id]', params: { id: statement[1] } };
  if (path === '/finance/billing') return '/money/billing';
  if (path === '/vendor/cod-settlement-requests') return '/money/request-cod';
  return null;
}

export default function NotificationsScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const fetchPage = useCallback(
    (page: number, signal: AbortSignal) =>
      request<{ data: AppNotification[]; meta: PageMeta }>('/notifications', { params: { page, pageSize: 20 }, signal }),
    [],
  );
  const list = useList<AppNotification>(fetchPage);
  const { reload } = list;

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <HeaderButton
          icon="checkmark-done"
          label="Read all"
          onPress={() => {
            request('/notifications/read-all', { method: 'PATCH' }).then(reload).catch(() => {});
          }}
        />
      ),
    });
  }, [navigation, reload]);

  const open = (item: AppNotification) => {
    if (!item.readAt) request(`/notifications/${item.id}/read`, { method: 'PATCH' }).then(reload).catch(() => {});
    const route = appRoute(item.link);
    if (route) router.push(route);
  };

  if (list.loading) return <Loading />;
  if (list.error && list.items.length === 0) {
    return <Message title="Could not load notifications" detail={list.error} onRetry={list.refresh} />;
  }

  return (
    <FlatList
      contentContainerStyle={styles.list}
      data={list.items}
      keyExtractor={(item) => item.id}
      ListEmptyComponent={<Message title="No notifications" />}
      ListFooterComponent={<MoreLoader active={list.loadingMore} />}
      onEndReached={list.loadMore}
      onEndReachedThreshold={0.4}
      refreshControl={<RefreshControl onRefresh={list.refresh} refreshing={list.refreshing} tintColor={colors.primary} />}
      renderItem={({ item }) => (
        <Pressable accessibilityRole="button" onPress={() => open(item)}>
          <Card style={[styles.card, !item.readAt && styles.unread]}>
            <View style={styles.top}>
              {!item.readAt ? <View accessibilityLabel="Unread" style={styles.dot} /> : null}
              <Text style={styles.title}>{item.title}</Text>
            </View>
            {item.body ? <Text style={styles.body}>{item.body}</Text> : null}
            <Text style={styles.date}>{formatDateTime(item.createdAt)}</Text>
          </Card>
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  list: { ...page, flexGrow: 1, gap: 10, padding: 16 },
  card: { gap: 4 },
  unread: { borderColor: colors.primary },
  top: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  dot: { backgroundColor: colors.primary, borderRadius: 4, height: 8, width: 8 },
  title: { color: colors.text, flex: 1, fontSize: 15, fontWeight: '600' },
  body: { color: colors.text, fontSize: 14, fontWeight: '500' },
  date: { color: colors.muted, fontSize: 13, fontWeight: '500' },
});
