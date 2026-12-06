import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { Card, Chip, Loading, Message, MoreLoader, NoAccess, Pills } from '@/components/ui';
import { colors, page } from '@/constants/theme';
import { request } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatDate, formatMoney } from '@/lib/format';
import type { OrderCodItem, PageMeta } from '@/lib/types';
import { useList } from '@/lib/use-fetch';

type Tab = 'all' | 'settled' | 'not_settled';
type Response = { data: OrderCodItem[]; settledCount: number; notSettledCount: number; meta: PageMeta };

export default function OrderPaymentsScreen() {
  const router = useRouter();
  const { can } = useAuth();
  const [tab, setTab] = useState<Tab>('all');

  const fetchPage = useCallback(
    (page: number, signal: AbortSignal) =>
      request<Response>('/finance/order-cod', {
        signal,
        params: { status: tab === 'all' ? undefined : tab, page, pageSize: 20 },
      }),
    [tab],
  );
  const list = useList<OrderCodItem, Response>(fetchPage);

  if (!can('FINANCE_ACCESS')) return <NoAccess />;

  const options = [
    { key: 'all', label: 'All' },
    { key: 'settled', label: `Settled${list.first ? ` (${list.first.settledCount})` : ''}` },
    { key: 'not_settled', label: `Not settled${list.first ? ` (${list.first.notSettledCount})` : ''}` },
  ] as const;

  return (
    <View style={styles.screen}>
      <View style={styles.filters}>
        <Pills onChange={setTab} options={options} value={tab} />
      </View>
      {list.loading ? (
        <Loading />
      ) : list.error && list.items.length === 0 ? (
        <Message title="Could not load order payments" detail={list.error} onRetry={list.refresh} />
      ) : (
        <FlatList
          contentContainerStyle={styles.list}
          data={list.items}
          keyExtractor={(item) => item.id}
          ListEmptyComponent={<Message title="No order payments" />}
          ListFooterComponent={<MoreLoader active={list.loadingMore} />}
          onEndReached={list.loadMore}
          onEndReachedThreshold={0.4}
          refreshControl={<RefreshControl onRefresh={list.refresh} refreshing={list.refreshing} tintColor={colors.primary} />}
          renderItem={({ item }) => {
            const partly = item.status === 'not_settled' && item.statement?.status === 'partially_paid';
            return (
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push({ pathname: '/orders/[trackingId]', params: { trackingId: item.trackingId } })}>
                <Card style={styles.card}>
                  <View style={styles.top}>
                    <Text numberOfLines={1} style={styles.name}>
                      {item.receiverName}
                    </Text>
                    <Chip
                      label={item.status === 'settled' ? 'Settled' : partly ? 'Partially paid' : 'Not settled'}
                      tone={item.status === 'settled' ? 'success' : partly ? 'info' : 'warning'}
                    />
                  </View>
                  <Text style={styles.tracking}>{item.trackingId}</Text>
                  <View style={styles.bottom}>
                    <Text style={styles.muted}>{formatDate(item.deliveredAt ?? item.createdAt)}</Text>
                    <Text style={styles.amount}>{formatMoney(item.netPayable)}</Text>
                  </View>
                  {item.statement ? <Text style={styles.muted}>{item.statement.statementId}</Text> : null}
                </Card>
              </Pressable>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  filters: { ...page, paddingHorizontal: 16, paddingTop: 12 },
  list: { ...page, flexGrow: 1, gap: 10, padding: 16 },
  card: { gap: 4 },
  top: { alignItems: 'flex-start', flexDirection: 'row', gap: 10, justifyContent: 'space-between' },
  name: { color: colors.text, flex: 1, fontSize: 15, fontWeight: '600' },
  tracking: { color: colors.primaryText, fontSize: 14, fontWeight: '600' },
  bottom: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  amount: { color: colors.text, fontSize: 14, fontVariant: ['tabular-nums'], fontWeight: '700' },
  muted: { color: colors.muted, fontSize: 14, fontWeight: '500' },
});
