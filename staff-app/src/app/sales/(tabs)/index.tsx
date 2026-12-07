import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import NepaliDate from 'nepali-date-converter';
import { useCallback } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { mono } from '@/lib/format';

import { Loading, Message } from '@/sales/components/ui';
import { colors, page, radius, tabClearance, tones } from '@/sales/constants/theme';
import { request } from '@/lib/api';
import { formatCount, formatMoneyCompact } from '@/lib/format';
import type { OrderGroupKey } from '@/sales/lib/order-status';
import type { CodRequest, DashboardSummary, PageMeta, SalesVendor, Ticket } from '@/sales/lib/types';
import { useFetch, useReloadOnFocus } from '@/lib/use-fetch';
import { daysSince, lastOrderText } from '@/sales/lib/vendors';

const BS_MONTHS = ['Baisakh', 'Jestha', 'Asar', 'Shrawan', 'Bhadra', 'Asoj', 'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// A vendor this many days without an order shows up under Follow up.
const QUIET_DAYS = 4;

const optional = <T,>(call: Promise<T>) => call.catch(() => null);

function todayText() {
  const nepal = new Date(Date.now() + (5 * 60 + 45) * 60_000);
  try {
    const bs = new NepaliDate(new Date(nepal.getUTCFullYear(), nepal.getUTCMonth(), nepal.getUTCDate())).getBS();
    return `${WEEKDAYS[nepal.getUTCDay()]}, ${BS_MONTHS[bs.month]} ${bs.date}`;
  } catch {
    return WEEKDAYS[nepal.getUTCDay()];
  }
}

export default function DashboardScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // Small phones keep the title on one line by showing only the + icon.
  const narrow = useWindowDimensions().width < 360;

  const fetcher = useCallback(async (signal: AbortSignal) => {
    const [summary, top, vendors, urgent, requests, unread] = await Promise.all([
      request<{ data: DashboardSummary }>('/orders/dashboard-summary', { params: { trendDays: 7 }, signal }).then((r) => r.data),
      optional(request<{ data: SalesVendor[] }>('/auth/users/vendors/top', { signal }).then((r) => r.data)),
      optional(request<{ data: SalesVendor[]; meta: PageMeta }>('/auth/users/vendors', { params: { pageSize: 100, status: 'active' }, signal })),
      optional(request<{ data: Ticket[] }>('/tickets', { params: { status: 'open', priority: 'urgent', pageSize: 3 }, signal }).then((r) => r.data)),
      optional(request<{ data: CodRequest[]; meta: PageMeta }>('/cod-settlement-requests', { params: { status: 'open', pageSize: 20 }, signal })),
      optional(request<{ data: { count: number } }>('/notifications/unread-count', { signal }).then((r) => r.data.count)),
    ]);
    return { summary, top: top ?? [], vendors, urgent: urgent ?? [], requests, unread: unread ?? 0 };
  }, []);
  const { data, error, loading, refreshing, refresh, reload } = useFetch(fetcher);
  useReloadOnFocus(reload);

  if (loading && !data) return <Loading />;
  if (!data) return <Message title="Could not load your dashboard" detail={error ?? undefined} onRetry={refresh} />;

  const { overview, today } = data.summary;
  const openOrders = (group: OrderGroupKey) => router.navigate({ pathname: '/sales/orders', params: { group } });

  const stages: { label: string; count: number; amount: number; group: OrderGroupKey; color: string }[] = [
    { label: 'Pickup', count: overview.pendingPickups, amount: overview.pendingPickupsAmount, group: 'pickup', color: colors.primary },
    { label: 'Transit', count: overview.inTransit, amount: overview.inTransitAmount, group: 'moving', color: colors.primary },
    { label: 'Delivery', count: overview.pendingDeliveries, amount: overview.pendingDeliveriesAmount, group: 'moving', color: colors.primary },
    { label: 'Return Process', count: overview.pendingReturns, amount: overview.pendingReturnsAmount, group: 'returning', color: tones.danger.text },
  ];
  const onTheWay = stages.reduce((sum, stage) => sum + (stage.count || 0), 0);
  const codToCollect = stages.slice(0, 3).reduce((sum, stage) => sum + (stage.amount || 0), 0);
  const most = Math.max(1, ...stages.map((stage) => stage.count || 0));
  const deliveredRate = overview.totalOrders > 0 ? (overview.totalDelivered / overview.totalOrders) * 100 : null;

  const quiet = (data.vendors?.data ?? [])
    .filter((vendor) => (daysSince(vendor.lastOrderedDate) ?? 0) >= QUIET_DAYS && vendor.orders.total > 0)
    .sort((a, b) => (daysSince(b.lastOrderedDate) ?? 0) - (daysSince(a.lastOrderedDate) ?? 0))
    .slice(0, 3);
  const openRequests = data.requests?.data ?? [];
  const requestTotal = openRequests.reduce((sum, item) => sum + (item.amountSnapshot ?? 0), 0);
  const requestCount = data.requests?.meta.total ?? openRequests.length;
  const followUps = quiet.length + data.urgent.length + (requestCount > 0 ? 1 : 0);

  return (
    <ScrollView
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 16 }]}
      refreshControl={<RefreshControl onRefresh={refresh} refreshing={refreshing} tintColor={colors.primary} />}>
      <View style={styles.header}>
        <View style={styles.flex}>
          <Text numberOfLines={1} style={styles.muted}>{todayText()}</Text>
          <Text numberOfLines={1} style={styles.title}>Dashboard</Text>
        </View>
        <Pressable
          accessibilityLabel={`Notifications, ${data.unread} unread`}
          accessibilityRole="button"
          hitSlop={6}
          onPress={() => router.push('/sales/more/notifications')}
          style={styles.bell}>
          <Ionicons color={colors.text} name="notifications-outline" size={22} />
          {data.unread > 0 ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{data.unread > 99 ? '99+' : data.unread}</Text>
            </View>
          ) : null}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add vendor"
          onPress={() => router.push('/sales/vendors/new')}
          style={({ pressed }) => [styles.addVendor, narrow && styles.addVendorIcon, pressed && styles.pressed]}>
          <Ionicons color="#FFFFFF" name="add" size={narrow ? 22 : 18} />
          {narrow ? null : <Text style={styles.addVendorText}>Add vendor</Text>}
        </Pressable>
      </View>

      <View style={styles.parcels}>
        <View style={styles.parcelsTop}>
          <View>
            <Text style={styles.parcelsLabel}>Parcels on the way</Text>
            <Text style={styles.parcelsCount}>{formatCount(onTheWay)}</Text>
          </View>
          <View style={styles.parcelsCod}>
            <Text style={styles.parcelsSmall}>COD to collect</Text>
            <Text style={styles.parcelsAmount}>{formatMoneyCompact(codToCollect)}</Text>
          </View>
        </View>
        <View style={styles.stages}>
          {stages.map((stage, index) => (
            <Pressable
              accessibilityRole="button"
              key={stage.label}
              onPress={() => openOrders(stage.group)}
              style={({ pressed }) => [styles.stage, index > 0 && styles.stageEdge, pressed && styles.stagePressed]}>
              <View style={styles.line}>
                <Text style={styles.stageLabel}>
                  {stage.label} <Text style={styles.stageCount}>{formatCount(stage.count || 0)}</Text>
                </Text>
                <Text style={styles.stageAmount}>{formatMoneyCompact(stage.amount || 0)}</Text>
              </View>
              <View style={styles.track}>
                <View
                  style={[
                    styles.fill,
                    { backgroundColor: stage.color, width: `${Math.max(4, Math.round(((stage.count || 0) / most) * 100))}%` },
                  ]}
                />
              </View>
            </Pressable>
          ))}
        </View>
        <Pressable accessibilityRole="button" onPress={() => openOrders('delivered')} style={styles.deliveredRow}>
          <Text style={styles.parcelsSmall}>Delivered all time</Text>
          <Text style={styles.deliveredValue}>
            {formatCount(overview.totalDelivered)}
            {deliveredRate !== null ? <Text style={styles.parcelsSmall}>{`  ·  ${deliveredRate.toFixed(1)}%`}</Text> : null}
          </Text>
        </Pressable>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Today</Text>
        <View style={styles.today}>
          <TodayCell label="New orders" onPress={() => openOrders('all')} value={today.totalOrders} />
          <TodayCell edge label="Delivered" onPress={() => openOrders('delivered')} value={today.delivered} />
          <TodayCell edge label="RTV" onPress={() => openOrders('returned')} value={today.returnedToVendor} />
          <TodayCell
            edge
            label="Remarks"
            onPress={() => router.navigate({ pathname: '/sales/support', params: { tab: 'remarks', filter: 'all' } })}
            value={today.remarks}
          />
        </View>
      </View>

      {followUps > 0 ? (
        <View style={styles.section}>
          <View style={styles.line}>
            <Text style={styles.sectionTitle}>Follow up</Text>
            <Text style={styles.muted}>{followUps}</Text>
          </View>
          <View style={styles.card}>
            {quiet.map((vendor, index) => {
              const last = lastOrderText(vendor.lastOrderedDate);
              return (
                <LedgerRow
                  edge={index > 0}
                  key={vendor.id}
                  onPress={() => router.push({ pathname: '/sales/vendors/[id]', params: { id: vendor.id } })}
                  status={last.text}
                  statusColor={(last.days ?? 0) >= 14 ? tones.danger.text : tones.warning.text}
                  sub={[vendor.client, vendor.phone].filter(Boolean).join(' · ')}
                  title={vendor.company || vendor.client}
                />
              );
            })}
            {data.urgent.map((ticket, index) => (
              <LedgerRow
                edge={quiet.length + index > 0}
                key={ticket.id}
                onPress={() => router.push({ pathname: '/sales/tickets/[id]', params: { id: ticket.id } })}
                status="Urgent ticket"
                statusColor={tones.danger.text}
                sub={ticket.ticketId}
                subMono
                title={ticket.subject}
              />
            ))}
            {requestCount > 0 ? (
              <LedgerRow
                amount={formatMoneyCompact(requestTotal)}
                edge={quiet.length + data.urgent.length > 0}
                onPress={() => router.push('/sales/requests')}
                sub={[...new Set(openRequests.map((item) => item.vendorName).filter(Boolean))].slice(0, 3).join(', ')}
                title={`${requestCount} COD ${requestCount === 1 ? 'request' : 'requests'} waiting`}
              />
            ) : null}
          </View>
        </View>
      ) : null}

      {data.top.length > 0 ? (
        <View style={styles.section}>
          <View style={styles.line}>
            <Text style={styles.sectionTitle}>Top vendors</Text>
            <Pressable accessibilityRole="link" hitSlop={10} onPress={() => router.navigate('/sales/vendors')}>
              <Text style={styles.link}>{data.vendors?.meta.total ? `All ${data.vendors.meta.total}` : 'All'}</Text>
            </Pressable>
          </View>
          <View style={styles.card}>
            {data.top.slice(0, 5).map((vendor, index) => (
              <Pressable
                accessibilityRole="button"
                key={vendor.id}
                onPress={() => router.push({ pathname: '/sales/vendors/[id]', params: { id: vendor.id } })}
                style={({ pressed }) => [styles.topRow, index > 0 && styles.rowEdge, pressed && styles.rowPressed]}>
                <Text style={styles.rank}>{index + 1}</Text>
                <View style={styles.flex}>
                  <Text numberOfLines={1} style={styles.rowTitle}>
                    {vendor.company || vendor.client}
                  </Text>
                  <Text style={styles.muted}>
                    {formatCount(vendor.orders.total)} orders
                    {vendor.orders.total > 0
                      ? ` · ${Math.round((vendor.orders.delivered / vendor.orders.total) * 100)}% delivered`
                      : ''}
                  </Text>
                </View>
                <View style={styles.right}>
                  <Text style={styles.amount}>{formatMoneyCompact(vendor.codDue)}</Text>
                  <Text style={styles.small}>COD due</Text>
                </View>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
    </ScrollView>
  );
}

function TodayCell({ label, value, edge, onPress }: { label: string; value: number; edge?: boolean; onPress: () => void }) {
  const narrow = useWindowDimensions().width < 360;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.cell, narrow && styles.cellNarrow, edge && styles.cellEdge, pressed && styles.rowPressed]}>
      <Text style={styles.cellValue}>{formatCount(value || 0)}</Text>
      <Text adjustsFontSizeToFit minimumFontScale={0.8} numberOfLines={2} style={[styles.small, narrow && styles.smallNarrow]}>
        {label}
      </Text>
    </Pressable>
  );
}

function LedgerRow({
  title,
  sub,
  subMono,
  status,
  statusColor,
  amount,
  edge,
  onPress,
}: {
  title: string;
  sub?: string;
  subMono?: boolean;
  status?: string;
  statusColor?: string;
  amount?: string;
  edge: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.ledger, edge && styles.rowEdge, pressed && styles.rowPressed]}>
      <View style={styles.line}>
        <Text numberOfLines={1} style={[styles.rowTitle, styles.flex]}>
          {title}
        </Text>
        {status ? <Text style={[styles.status, { color: statusColor }]}>{status}</Text> : null}
        {amount ? <Text style={styles.amount}>{amount}</Text> : null}
      </View>
      {sub ? (
        <Text numberOfLines={1} style={[styles.muted, subMono && styles.mono]}>
          {sub}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { ...page, gap: 20, paddingBottom: tabClearance, paddingHorizontal: 16 },
  flex: { flex: 1, minWidth: 0 },
  header: { alignItems: 'flex-end', flexDirection: 'row', gap: 8 },
  title: { color: colors.text, fontSize: 28, fontWeight: '700', letterSpacing: -0.4 },
  muted: { color: colors.muted, fontSize: 13, fontWeight: '500' },
  small: { color: colors.muted, fontSize: 12, fontWeight: '500' },
  mono: { fontFamily: mono },
  bell: { alignItems: 'center', height: 44, justifyContent: 'center', width: 44 },
  badge: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: 9,
    height: 18,
    justifyContent: 'center',
    minWidth: 18,
    paddingHorizontal: 5,
    position: 'absolute',
    right: 4,
    top: 4,
  },
  badgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  addVendor: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: 999,
    flexDirection: 'row',
    gap: 4,
    minHeight: 44,
    paddingHorizontal: 14,
  },
  addVendorIcon: { justifyContent: 'center', paddingHorizontal: 0, width: 44 },
  addVendorText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  pressed: { opacity: 0.75 },
  parcels: { backgroundColor: colors.primaryInvert, borderRadius: radius.medium, padding: 6 },
  parcelsTop: {
    alignItems: 'flex-end',
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'space-between',
    paddingBottom: 14,
    paddingHorizontal: 12,
    paddingTop: 12,
  },
  parcelsLabel: { color: colors.primaryText, fontSize: 13, fontWeight: '600' },
  parcelsCount: { color: colors.text, fontSize: 34, fontVariant: ['tabular-nums'], fontWeight: '700', lineHeight: 40 },
  parcelsCod: { alignItems: 'flex-end', paddingBottom: 4 },
  parcelsSmall: { color: colors.primaryText, fontSize: 12, fontWeight: '500' },
  parcelsAmount: { color: colors.text, fontSize: 16, fontVariant: ['tabular-nums'], fontWeight: '700' },
  stages: { backgroundColor: colors.surface, borderRadius: radius.small, overflow: 'hidden' },
  stage: { gap: 7, paddingHorizontal: 14, paddingVertical: 12 },
  stageEdge: { borderTopColor: colors.elevated, borderTopWidth: 1 },
  stagePressed: { backgroundColor: colors.background },
  stageLabel: { color: colors.text, fontSize: 14, fontWeight: '600' },
  stageCount: { fontVariant: ['tabular-nums'], fontWeight: '700' },
  stageAmount: { color: colors.muted, fontSize: 13, fontVariant: ['tabular-nums'], fontWeight: '500' },
  track: { backgroundColor: colors.background, borderRadius: 3, height: 6 },
  fill: { borderRadius: 3, height: 6 },
  deliveredRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 44,
    paddingHorizontal: 12,
    paddingTop: 4,
  },
  deliveredValue: { color: colors.text, fontSize: 15, fontVariant: ['tabular-nums'], fontWeight: '700' },
  section: { gap: 8 },
  sectionTitle: { color: colors.text, fontSize: 15, fontWeight: '700', paddingHorizontal: 4 },
  link: { color: colors.primaryText, fontSize: 13, fontWeight: '600', paddingHorizontal: 4 },
  line: { alignItems: 'center', flexDirection: 'row', gap: 10, justifyContent: 'space-between' },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.medium,
    borderWidth: 1,
    overflow: 'hidden',
  },
  today: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.medium,
    borderWidth: 1,
    flexDirection: 'row',
    overflow: 'hidden',
  },
  cell: { flex: 1, gap: 2, minWidth: 0, paddingHorizontal: 10, paddingVertical: 12 },
  cellNarrow: { paddingHorizontal: 8 },
  smallNarrow: { fontSize: 11 },
  cellEdge: { borderLeftColor: colors.border, borderLeftWidth: 1 },
  cellValue: { color: colors.text, fontSize: 19, fontVariant: ['tabular-nums'], fontWeight: '700' },
  ledger: { gap: 4, paddingHorizontal: 16, paddingVertical: 13 },
  rowEdge: { borderTopColor: colors.border, borderTopWidth: 1 },
  rowPressed: { backgroundColor: colors.background },
  rowTitle: { color: colors.text, fontSize: 15, fontWeight: '600' },
  status: { fontSize: 13, fontWeight: '600' },
  amount: { color: colors.text, fontSize: 14, fontVariant: ['tabular-nums'], fontWeight: '700' },
  topRow: { alignItems: 'center', flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingVertical: 13 },
  rank: { color: colors.muted, fontSize: 13, fontVariant: ['tabular-nums'], fontWeight: '600', width: 14 },
  right: { alignItems: 'flex-end' },
});
