import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Card, Chip, GroupItem, Loading, Message, NoAccess, Panel, Row, useDetailHeader } from '@/components/ui';
import { colors, page, tones } from '@/constants/theme';
import { request } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { SETTLEMENT_STATUS } from '@/lib/billing';
import { formatDate, formatMoney } from '@/lib/format';
import type { SettlementDetail } from '@/lib/types';
import { useFetch } from '@/lib/use-fetch';

export default function SettlementDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { can } = useAuth();
  // Finance-only staff see the orders but can't open them.
  const canOrder = can('ORDER_ACCESS');
  const fetcher = useCallback(
    (signal: AbortSignal) => request<{ data: SettlementDetail }>(`/finance/settlements/${id}`, { signal }).then((r) => r.data),
    [id],
  );
  const { data, error, loading, refreshing, refresh } = useFetch(fetcher);
  const headerStatus = data ? (SETTLEMENT_STATUS[data.status] ?? SETTLEMENT_STATUS.pending) : null;
  useDetailHeader(
    data ? formatDate(data.transferDate || data.createdAt) : undefined,
    data ? (data.invoiceNo ? `Invoice no. ${data.invoiceNo}` : data.statementId) : undefined,
    headerStatus ? <Chip dot label={headerStatus.label} tone={headerStatus.tone} /> : null,
  );

  if (!can('FINANCE_ACCESS')) return <NoAccess />;
  if (loading && !data) return <Loading />;
  if (!data) return <Message title="Could not load this statement" detail={error ?? undefined} onRetry={refresh} />;

  const paid = data.paidAmount > 0;
  const collected = data.items.reduce((sum, item) => sum + item.collectedAmount, 0);
  const charges = data.items.reduce((sum, item) => sum + item.deliveryCharge, 0);

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl onRefresh={refresh} refreshing={refreshing} tintColor={colors.primary} />}>
      <Card style={styles.hero}>
        <Text style={styles.muted}>{paid ? 'Paid to you' : 'To be paid to you'}</Text>
        <Text style={[styles.heroValue, paid && styles.heroPaid]}>{formatMoney(paid ? data.paidAmount : data.payableAmount)}</Text>
        {data.transferDate ? <Text style={styles.muted}>Transfer date {formatDate(data.transferDate)}</Text> : null}
        <Text selectable style={styles.muted}>
          {data.statementId}
        </Text>
      </Card>

      <Panel>
        <Row label="COD collected" value={formatMoney(collected)} />
        <Row label="Delivery charge" value={`- ${formatMoney(charges)}`} />
        <Row label="Statement total" value={formatMoney(data.amount)} strong />
        {data.vendorCreditApplied ? <Row label="Prepaid charges returned" value={formatMoney(data.vendorCreditApplied)} /> : null}
        {data.payableAmount !== data.amount ? <Row label="Payable" value={formatMoney(data.payableAmount)} strong /> : null}
        {data.payments.map((payment, index) => (
          <Row key={`${payment.method}-${index}`} label={`Paid by ${payment.method}`} value={formatMoney(payment.amount)} />
        ))}
        <Row label="Remaining" value={formatMoney(data.remainingAmount)} />
        <Row label="Note" value={data.remark} />
      </Panel>

      {data.bankName || data.bankAccountNo ? (
        <Panel>
          <Row label="Bank" value={data.bankName} />
          <Row label="Account name" value={data.bankAccountHolder} />
          <Row label="Account number" value={data.bankAccountNo} />
        </Panel>
      ) : null}

      {data.items.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.label}>
            {data.items.length} {data.items.length === 1 ? 'order' : 'orders'}
          </Text>
          <View>
            {data.items.map((item, index) => (
              <GroupItem
                first={index === 0}
                key={item.codCollectionId}
                last={index === data.items.length - 1}
                onPress={
                  canOrder
                    ? () => router.push({ pathname: '/orders/[trackingId]', params: { trackingId: item.trackingId } })
                    : undefined
                }
                style={styles.row}>
                <View style={styles.line}>
                  <Text numberOfLines={1} style={styles.name}>
                    {item.receiverName}
                  </Text>
                  <Text style={styles.money}>{formatMoney(item.settledAmount)}</Text>
                </View>
                <Text numberOfLines={1} style={styles.muted}>
                  {[item.destination, item.trackingId].filter(Boolean).join(' · ')}
                </Text>
              </GroupItem>
            ))}
          </View>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { ...page, gap: 16, padding: 16 },
  hero: { gap: 4 },
  heroValue: { color: colors.text, fontSize: 30, fontVariant: ['tabular-nums'], fontWeight: '700', letterSpacing: -0.6 },
  heroPaid: { color: tones.success.text },
  muted: { color: colors.muted, fontSize: 14, fontWeight: '500' },
  section: { gap: 8 },
  label: { color: colors.muted, fontSize: 13, fontWeight: '600', paddingHorizontal: 4 },
  row: { gap: 2, paddingVertical: 12 },
  line: { flexDirection: 'row', gap: 10, justifyContent: 'space-between' },
  name: { color: colors.text, flex: 1, fontSize: 15, fontWeight: '600' },
  money: { color: colors.text, fontSize: 15, fontVariant: ['tabular-nums'], fontWeight: '700' },
});
