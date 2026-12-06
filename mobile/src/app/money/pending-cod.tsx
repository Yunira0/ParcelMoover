import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { BottomBar, Button, GroupItem, Loading, Message, NoAccess, Notice, Panel, Row } from '@/components/ui';
import { colors, page } from '@/constants/theme';
import { request } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatCount, formatMoney } from '@/lib/format';
import type { PendingCodBill } from '@/lib/types';
import { useFetch } from '@/lib/use-fetch';

export default function PendingCodScreen() {
  const router = useRouter();
  const { can } = useAuth();
  const fetcher = useCallback(
    (signal: AbortSignal) => request<{ data: PendingCodBill }>('/finance/pending-cod', { signal }).then((r) => r.data),
    [],
  );
  const { data, error, loading, refreshing, refresh } = useFetch(fetcher);

  if (!can('FINANCE_ACCESS')) return <NoAccess />;
  if (loading && !data) return <Loading />;
  if (!data) return <Message title="Could not load pending COD" detail={error ?? undefined} onRetry={refresh} />;

  const statements = data.onStatements;
  const count = data.items.length;

  return (
    <View style={styles.screen}>
      <FlatList
        contentContainerStyle={styles.list}
        data={data.items}
        keyExtractor={(item) => item.trackingId}
        ListEmptyComponent={<Text style={styles.empty}>No orders are waiting.</Text>}
        ListHeaderComponent={
          <View style={styles.header}>
            <Panel>
              <Row label="Total COD" value={formatMoney(data.totals.totalCod)} />
              <Row label="Delivery charges" value={`- ${formatMoney(data.totals.deliveryCharges)}`} />
              <View style={styles.total}>
                <Text style={styles.totalLabel}>Receivable Amount</Text>
                <Text style={styles.totalValue}>{formatMoney(data.totals.payableAmount)}</Text>
              </View>
            </Panel>
            {statements && statements.count > 0 && statements.outstanding !== 0 ? (
              <Notice onPress={() => router.push('/money/settlements')} tone="info">
                {statements.outstanding > 0
                  ? `Also ${formatMoney(statements.outstanding)} on ${statements.count} ${statements.count === 1 ? 'statement' : 'statements'} waiting to be paid to you.`
                  : `You owe ${formatMoney(-statements.outstanding)} on ${statements.count} open ${statements.count === 1 ? 'statement' : 'statements'}.`}
              </Notice>
            ) : null}
            {count > 0 ? (
              <Text style={styles.label}>
                {formatCount(count)} delivered {count === 1 ? 'order' : 'orders'}
              </Text>
            ) : null}
          </View>
        }
        refreshControl={<RefreshControl onRefresh={refresh} refreshing={refreshing} tintColor={colors.primary} />}
        renderItem={({ item, index }) => (
          <GroupItem
            first={index === 0}
            last={index === count - 1}
            onPress={() => router.push({ pathname: '/orders/[trackingId]', params: { trackingId: item.trackingId } })}
            style={styles.row}>
            <View style={styles.line}>
              <Text numberOfLines={1} style={styles.name}>
                {item.receiverName}
              </Text>
              <Text style={styles.money}>{formatMoney(item.codAmount)}</Text>
            </View>
            <View style={styles.line}>
              <Text numberOfLines={1} style={styles.muted}>
                {item.trackingId}
              </Text>
              <Text style={styles.muted}>Charge {formatMoney(item.deliveryCharge)}</Text>
            </View>
          </GroupItem>
        )}
      />
      <BottomBar>
        <Button label="Request COD" onPress={() => router.push('/money/request-cod')} />
        <Text style={styles.hint}>You can have one request open at a time.</Text>
      </BottomBar>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  list: { ...page, flexGrow: 1, padding: 16 },
  header: { gap: 16, paddingBottom: 8 },
  total: { borderTopColor: colors.border, borderTopWidth: 1, flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 13 },
  totalLabel: { color: colors.text, fontSize: 14, fontWeight: '700' },
  totalValue: { color: colors.primaryText, fontSize: 18, fontVariant: ['tabular-nums'], fontWeight: '700' },
  label: { color: colors.muted, fontSize: 13, fontWeight: '600', paddingHorizontal: 4 },
  row: { gap: 3, paddingVertical: 13 },
  line: { flexDirection: 'row', gap: 10, justifyContent: 'space-between' },
  name: { color: colors.text, flex: 1, fontSize: 15, fontWeight: '600' },
  money: { color: colors.text, fontSize: 15, fontVariant: ['tabular-nums'], fontWeight: '700' },
  muted: { color: colors.muted, flexShrink: 1, fontSize: 14, fontWeight: '500' },
  empty: { color: colors.muted, fontSize: 14, fontWeight: '500', paddingVertical: 24, textAlign: 'center' },
  hint: { color: colors.muted, fontSize: 13, fontWeight: '500', textAlign: 'center' },
});
