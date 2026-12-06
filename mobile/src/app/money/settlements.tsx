import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { Card, Chip, Loading, Message, MoreLoader, NoAccess, Pills } from '@/components/ui';
import { colors, page } from '@/constants/theme';
import { request } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { SETTLEMENT_STATUS } from '@/lib/billing';
import { formatDate, formatMoney, nepalDay } from '@/lib/format';
import type { PageMeta, SettlementListItem } from '@/lib/types';
import { useList } from '@/lib/use-fetch';

const RANGES = [
  { key: 'any', label: 'Any time' },
  { key: '29', label: 'Last 30 days' },
  { key: '89', label: 'Last 90 days' },
] as const;

export default function SettlementsScreen() {
  const router = useRouter();
  const { can } = useAuth();
  const [range, setRange] = useState<(typeof RANGES)[number]['key']>('any');

  const fetchPage = useCallback(
    (page: number, signal: AbortSignal) =>
      request<{ data: SettlementListItem[]; meta: PageMeta }>('/finance/settlements', {
        signal,
        params: {
          payeeType: 'vendor',
          page,
          pageSize: 20,
          ...(range === 'any' ? {} : { fromDate: nepalDay(Number(range)), toDate: nepalDay() }),
        },
      }),
    [range],
  );
  const list = useList<SettlementListItem>(fetchPage);

  if (!can('FINANCE_ACCESS')) return <NoAccess />;

  return (
    <View style={styles.screen}>
      <View style={styles.filters}>
        <Pills onChange={setRange} options={RANGES} value={range} />
      </View>
      {list.loading ? (
        <Loading />
      ) : list.error && list.items.length === 0 ? (
        <Message title="Could not load settlements" detail={list.error} onRetry={list.refresh} />
      ) : (
        <FlatList
          contentContainerStyle={styles.list}
          data={list.items}
          keyExtractor={(item) => item.id}
          ListEmptyComponent={<Message title="No settlements yet" />}
          ListFooterComponent={<MoreLoader active={list.loadingMore} />}
          onEndReached={list.loadMore}
          onEndReachedThreshold={0.4}
          refreshControl={<RefreshControl onRefresh={list.refresh} refreshing={list.refreshing} tintColor={colors.primary} />}
          renderItem={({ item }) => {
            const status = SETTLEMENT_STATUS[item.status] ?? SETTLEMENT_STATUS.pending;
            return (
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push({ pathname: '/money/settlement/[id]', params: { id: item.id } })}>
                <Card style={styles.card}>
                  <View style={styles.top}>
                    <Text style={styles.id}>{item.statementId}</Text>
                    <Chip label={status.label} tone={status.tone} />
                  </View>
                  <Text style={styles.amount}>{formatMoney(item.amount)}</Text>
                  {item.status === 'partially_paid' ? <Text style={styles.muted}>Paid {formatMoney(item.paidAmount)}</Text> : null}
                  <Text style={styles.muted}>
                    {item.orderCount} {item.orderCount === 1 ? 'order' : 'orders'} · {formatDate(item.settledDate ?? item.createdAt)}
                  </Text>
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
  top: { alignItems: 'center', flexDirection: 'row', gap: 10, justifyContent: 'space-between' },
  id: { color: colors.primaryText, flex: 1, fontSize: 14, fontWeight: '600' },
  amount: { color: colors.text, fontSize: 18, fontVariant: ['tabular-nums'], fontWeight: '700' },
  muted: { color: colors.muted, fontSize: 14, fontWeight: '500' },
});
