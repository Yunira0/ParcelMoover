import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, LastPayment, MenuRow, Notice, Panel, Row } from '@/components/ui';
import { colors, page, radius, tabClearance } from '@/constants/theme';
import { request } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { billingNotice } from '@/lib/billing';
import { formatCount, formatMoney } from '@/lib/format';
import type { BillingStatus, DashboardSummary, PendingCodBill } from '@/lib/types';
import { useFetch, useReloadOnFocus } from '@/lib/use-fetch';

export default function MoneyScreen() {
  const router = useRouter();
  const { can } = useAuth();
  const showDashboard = can('DASHBOARD_ACCESS');
  const fetcher = useCallback(
    async (signal: AbortSignal) => {
      const [pending, billing, summary] = await Promise.all([
        request<{ data: PendingCodBill }>('/finance/pending-cod', { signal }),
        request<{ data: BillingStatus }>('/billing/status', { signal }),
        // Only for the last payment; staff without the dashboard just don't see that row.
        showDashboard
          ? request<{ data: DashboardSummary }>('/orders/dashboard-summary', { signal }).then((r) => r.data).catch(() => null)
          : Promise.resolve(null),
      ]);
      return { pending: pending.data, billing: billing.data, settlement: summary?.codSettlement ?? null };
    },
    [showDashboard],
  );
  const { data, error, refreshing, refresh, reload } = useFetch(fetcher);
  useReloadOnFocus(reload);

  const notice = data ? billingNotice(data.billing) : null;
  const owed = data ? Math.max(0, -data.billing.balance) : 0;

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl onRefresh={refresh} refreshing={refreshing} tintColor={colors.primary} />}>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {notice ? (
        <Notice onPress={() => router.push('/money/billing')} tone={notice.tone}>
          {notice.text}
        </Notice>
      ) : null}

      {data ? (
        <View style={styles.hero}>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/money/pending-cod')}
            style={({ pressed }) => [styles.heroTop, pressed && styles.pressed]}>
            <View style={styles.heroIcon}>
              <Ionicons color={colors.primaryText} name="time-outline" size={22} />
            </View>
            <View style={styles.flex}>
              <Text style={styles.heroLabel}>
                COD to receive · {formatCount(data.pending.items.length)} {data.pending.items.length === 1 ? 'order' : 'orders'}
              </Text>
              <Text adjustsFontSizeToFit numberOfLines={1} style={styles.heroValue}>
                {formatMoney(data.pending.totals.payableAmount)}
              </Text>
            </View>
            <Ionicons color={colors.muted} name="chevron-forward" size={18} />
          </Pressable>
          {data.settlement?.lastSettledAt ? (
            <LastPayment amount={data.settlement.lastAmount} at={data.settlement.lastSettledAt} />
          ) : null}
          <Button label="Request COD" onPress={() => router.push('/money/request-cod')} />
        </View>
      ) : null}

      {data &&
      ((data.pending.onStatements && data.pending.onStatements.outstanding !== 0) || owed > 0 || data.billing.balance > 0) ? (
        <Panel title="Balance">
          {data.pending.onStatements && data.pending.onStatements.outstanding !== 0 ? (
            <Row
              label={data.pending.onStatements.outstanding > 0 ? 'On statements, to be paid' : 'On statements, you owe'}
              value={formatMoney(Math.abs(data.pending.onStatements.outstanding))}
            />
          ) : null}
          <Row
            label={owed > 0 ? 'Delivery charges due' : 'Balance in your favour'}
            value={formatMoney(owed > 0 ? owed : data.billing.balance)}
          />
        </Panel>
      ) : null}

      <View style={styles.menu}>
        <MenuRow icon="receipt-outline" label="Pending COD" onPress={() => router.push('/money/pending-cod')} />
        <View style={styles.divider} />
        <MenuRow icon="cash-outline" label="Settlements" onPress={() => router.push('/money/settlements')} />
        <View style={styles.divider} />
        <MenuRow icon="list-outline" label="Order payments" onPress={() => router.push('/money/order-payments')} />
        <View style={styles.divider} />
        <MenuRow icon="wallet-outline" label="Billing & payments" onPress={() => router.push('/money/billing')} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { ...page, gap: 16, padding: 16, paddingBottom: tabClearance },
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.7 },
  hero: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.medium,
    borderWidth: 1,
    gap: 14,
    padding: 16,
  },
  heroTop: { alignItems: 'center', flexDirection: 'row', gap: 12 },
  heroIcon: {
    alignItems: 'center',
    backgroundColor: '#FDE3D7',
    borderRadius: 20,
    height: 40,
    justifyContent: 'center',
    width: 40,
  },
  heroLabel: { color: colors.muted, fontSize: 13, fontWeight: '500' },
  heroValue: { color: colors.text, fontSize: 26, fontVariant: ['tabular-nums'], fontWeight: '700', letterSpacing: -0.6 },
  menu: { borderColor: colors.border, borderRadius: radius.medium, borderWidth: 1, overflow: 'hidden' },
  divider: { backgroundColor: colors.border, height: 1 },
});
