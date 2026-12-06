import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter, type Href } from 'expo-router';
import { useCallback, useState, type ComponentProps } from 'react';
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { LastPayment, Loading, Message, Notice } from '@/components/ui';
import { colors, page, radius, tabClearance, tones } from '@/constants/theme';
import { API_URL, authHeaders, request } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { billingNotice } from '@/lib/billing';
import { formatCount, formatMoney, formatMoneyCompact } from '@/lib/format';
import type { OrderGroupKey } from '@/lib/order-status';
import type { ActiveBanner, BillingStatus, DashboardSummary } from '@/lib/types';
import { useFetch, useReloadOnFocus } from '@/lib/use-fetch';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const optional = <T,>(call: Promise<{ data: T }>) => call.then((response) => response.data).catch(() => null);

// Tablets and wide windows get two columns.
const WIDE = 700;

export default function HomeScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const wide = width >= WIDE;
  const insets = useSafeAreaInsets();
  const { user, can, permissionsReady, permissionsError, reloadPermissions } = useAuth();
  const showDashboard = can('DASHBOARD_ACCESS');
  const showFinance = can('FINANCE_ACCESS');
  const showOrders = can('ORDER_ACCESS');
  const [closedBanner, setClosedBanner] = useState<string | null>(null);

  const fetcher = useCallback(
    async (signal: AbortSignal) => {
      const [summary, unread, billing, banners] = await Promise.all([
        showDashboard
          ? request<{ data: DashboardSummary }>('/orders/dashboard-summary', { params: { trendDays: 7 }, signal }).then((r) => r.data)
          : Promise.resolve(null),
        optional(request<{ data: { count: number } }>('/notifications/unread-count', { signal })),
        showFinance ? optional(request<{ data: BillingStatus }>('/billing/status', { signal })) : Promise.resolve(null),
        optional(request<{ data: { modal: ActiveBanner | null; permanent: ActiveBanner | null } }>('/banners/active', { signal })),
      ]);
      return { summary, unread: unread?.count ?? 0, billing, banners };
    },
    [showDashboard, showFinance],
  );
  const { data, error, loading, refreshing, refresh, reload } = useFetch(fetcher, { enabled: permissionsReady });
  useReloadOnFocus(reload);

  if (loading && !data) return <Loading />;
  if (!data) return <Message title="Could not load your dashboard" detail={error ?? undefined} onRetry={refresh} />;

  const openOrders = (group: OrderGroupKey) => {
    if (showOrders) router.navigate({ pathname: '/orders', params: { group } });
  };
  const notice = data.billing ? billingNotice(data.billing) : null;
  const banner = data.banners?.modal && data.banners.modal.id !== closedBanner ? data.banners.modal : data.banners?.permanent;
  const summary = data.summary;
  const money = (value: number) => (showFinance ? formatMoneyCompact(value) : undefined);

  const actions: { icon: ComponentProps<typeof Ionicons>['name']; label: string; href: Href; show: boolean }[] = [
    { icon: 'add', label: 'Create Order', href: '/orders/form', show: showOrders },
    { icon: 'ticket-outline', label: 'Raise Ticket', href: '/tickets/new', show: can('TICKETS_ACCESS') },
    { icon: 'cash-outline', label: 'Request COD', href: '/money/request-cod', show: showFinance },
  ];
  const shownActions = actions.filter((action) => action.show);

  return (
    <ScrollView
      contentContainerStyle={[styles.content, wide && styles.contentWide, { paddingTop: insets.top + 16 }]}
      refreshControl={<RefreshControl onRefresh={refresh} refreshing={refreshing} tintColor={colors.primary} />}>
      <View style={styles.topRow}>
        <View style={styles.flex}>
          <Text style={styles.hello}>Hello,</Text>
          <Text numberOfLines={1} style={styles.name}>
            {user?.fullName}
          </Text>
        </View>
        <Pressable
          accessibilityLabel={`Notifications, ${data.unread} unread`}
          accessibilityRole="button"
          onPress={() => router.push('/more/notifications')}
          style={styles.bell}>
          <Ionicons color={colors.text} name="notifications-outline" size={22} />
          {data.unread > 0 ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{data.unread > 99 ? '99+' : data.unread}</Text>
            </View>
          ) : null}
        </Pressable>
      </View>

      {permissionsError ? (
        <Notice onPress={reloadPermissions} tone="danger">
          {`Could not load your permissions: ${permissionsError} Tap to retry.`}
        </Notice>
      ) : null}

      {notice ? (
        <Notice onPress={() => router.push('/money/billing')} tone={notice.tone}>
          {notice.text}
        </Notice>
      ) : null}

      {banner ? (
        <View>
          <Pressable
            accessibilityRole={banner.linkUrl ? 'link' : undefined}
            disabled={!banner.linkUrl}
            onPress={() => banner.linkUrl && Linking.openURL(banner.linkUrl)}>
            <Image
              accessibilityLabel="Announcement banner"
              contentFit="cover"
              source={{
                uri: `${API_URL}/banners/${banner.id}/image?v=${encodeURIComponent(banner.imagePath)}`,
                headers: authHeaders(),
              }}
              style={styles.banner}
            />
          </Pressable>
          {banner === data.banners?.modal ? (
            <Pressable
              accessibilityLabel="Close banner"
              accessibilityRole="button"
              hitSlop={8}
              onPress={() => setClosedBanner(banner.id)}
              style={styles.bannerClose}>
              <Ionicons color="#fff" name="close" size={18} />
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <View style={[styles.columns, wide && styles.columnsWide]}>
        <View style={[styles.column, wide && styles.columnWide]}>
          {summary && showFinance ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/money/settlements')}
              style={({ pressed }) => [styles.card, styles.codCard, pressed && styles.pressed]}>
              <View style={styles.codHead}>
                <View style={styles.codLabelRow}>
                  <View style={styles.codTick}>
                    <Ionicons color={tones.success.text} name="checkmark" size={14} />
                  </View>
                  <Text style={styles.codLabel}>COD paid to you</Text>
                </View>
                <Text style={styles.link}>Settlements ›</Text>
              </View>
              <Text adjustsFontSizeToFit numberOfLines={1} style={styles.codValue}>
                {formatMoney(summary.codSettlement.settledCod)}
              </Text>
              {summary.codSettlement.lastSettledAt ? (
                <LastPayment amount={summary.codSettlement.lastAmount} at={summary.codSettlement.lastSettledAt} />
              ) : null}
            </Pressable>
          ) : null}

          {shownActions.length > 0 ? (
            <View style={styles.actions}>
              {shownActions.map((action) => (
                <Pressable
                  accessibilityRole="button"
                  key={action.label}
                  onPress={() => router.push(action.href)}
                  style={({ pressed }) => [styles.card, styles.action, pressed && styles.pressed]}>
                  <Ionicons color={colors.primaryText} name={action.icon} size={22} />
                  <Text style={styles.actionLabel}>{action.label}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>

        {summary ? (
          <View style={[styles.column, wide && styles.columnWide]}>
            <View style={styles.section}>
              <View style={styles.sectionHead}>
                <Text style={styles.sectionTitle}>Overview</Text>
                {showOrders ? (
                  <Pressable accessibilityRole="button" hitSlop={10} onPress={() => openOrders('all')}>
                    <Text style={styles.link}>Order List</Text>
                  </Pressable>
                ) : null}
              </View>
              <View style={styles.card}>
                <Pressable
                  accessibilityRole="button"
                  disabled={!showOrders}
                  onPress={() => openOrders('all')}
                  style={({ pressed }) => [styles.totalRow, pressed && styles.pressed]}>
                  <View>
                    <Text style={styles.cellLabel}>Total Orders</Text>
                    <Text style={styles.totalValue}>{formatCount(summary.overview.totalOrders)}</Text>
                  </View>
                  {showFinance ? <Text style={styles.totalAmount}>{formatMoneyCompact(summary.overview.totalOrderAmount)}</Text> : null}
                </Pressable>
                <View style={styles.cells}>
                  <Cell
                    amount={money(summary.overview.totalDeliveredAmount)}
                    color={tones.success.text}
                    disabled={!showOrders}
                    label="Delivered"
                    onPress={() => openOrders('delivered')}
                    value={summary.overview.totalDelivered}
                  />
                  <Cell
                    amount={money(summary.overview.totalReturnedToVendorAmount)}
                    color={tones.warning.text}
                    disabled={!showOrders}
                    label="RTV Delivered"
                    onPress={() => openOrders('returned')}
                    right
                    value={summary.overview.totalReturnedToVendor}
                  />
                  <Cell
                    amount={money(summary.overview.inDeliveryAmount)}
                    color={colors.primary}
                    disabled={!showOrders}
                    below
                    label="In Delivery"
                    onPress={() => openOrders('moving')}
                    value={summary.overview.inDelivery}
                  />
                  <Cell
                    amount={money(summary.overview.awaitingPickupAmount)}
                    color={tones.neutral.text}
                    disabled={!showOrders}
                    below
                    label="Pending Pickup"
                    onPress={() => openOrders('pickup')}
                    right
                    value={summary.overview.awaitingPickup}
                  />
                  <Cell
                    amount={money(summary.overview.pendingReturnsAmount)}
                    color={tones.danger.text}
                    disabled={!showOrders}
                    full
                    label="Return Process"
                    onPress={() => openOrders('returning')}
                    value={summary.overview.pendingReturns}
                  />
                </View>
              </View>
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>{"Today's Details"}</Text>
              <View style={[styles.card, styles.today]}>
                <TodayCell label="Orders" value={summary.today.totalOrders} />
                <TodayCell color={tones.success.text} divider label="Delivered" value={summary.today.delivered} />
                <TodayCell color={tones.warning.text} divider label="RTV" value={summary.today.returnedToVendor} />
                <TodayCell
                  color={tones.info.text}
                  divider
                  label="Comments"
                  onPress={
                    can('REMARKS_ACCESS')
                      ? () => router.navigate({ pathname: '/support', params: { tab: 'remarks', filter: 'unclosed' } })
                      : undefined
                  }
                  value={summary.today.remarks}
                />
              </View>
            </View>
          </View>
        ) : (
          <Message title="Your account does not include the dashboard." />
        )}
      </View>
    </ScrollView>
  );
}

function Cell({
  label,
  value,
  amount,
  color,
  onPress,
  disabled,
  right,
  below,
  full,
}: {
  label: string;
  value: number;
  amount?: string;
  color: string;
  onPress: () => void;
  disabled?: boolean;
  right?: boolean;
  below?: boolean;
  full?: boolean;
}) {
  return (
    <Pressable
      accessibilityLabel={`${label}: ${value}${amount ? `, ${amount}` : ''}`}
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.cell, right && styles.cellRight, below && styles.cellBelow, full && styles.cellFull, pressed && styles.pressed]}>
      <View style={styles.cellLabelRow}>
        <View style={[styles.dot, { backgroundColor: color }]} />
        <Text style={styles.cellLabel}>{label}</Text>
      </View>
      <Text style={styles.cellValue}>{formatCount(value)}</Text>
      {amount ? <Text style={styles.cellAmount}>{amount}</Text> : null}
    </Pressable>
  );
}

function TodayCell({
  label,
  value,
  color = colors.text,
  divider,
  onPress,
}: {
  label: string;
  value: number;
  color?: string;
  divider?: boolean;
  onPress?: () => void;
}) {
  return (
    <Pressable
      accessibilityLabel={`${label} today: ${value}`}
      accessibilityRole={onPress ? 'button' : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.todayCell, divider && styles.todayDivider, pressed && styles.pressed]}>
      <Text style={[styles.todayValue, { color }]}>{formatCount(value)}</Text>
      <Text style={styles.todayLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { ...page, gap: 16, padding: 16, paddingBottom: tabClearance },
  contentWide: { maxWidth: 1040 },
  flex: { flex: 1, minWidth: 0 },
  topRow: { alignItems: 'center', flexDirection: 'row', gap: 12 },
  hello: { color: colors.muted, fontSize: 13, fontWeight: '500' },
  name: { color: colors.text, fontSize: 22, fontWeight: '700', letterSpacing: -0.5 },
  bell: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 22,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  badge: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderColor: colors.background,
    borderRadius: 10,
    borderWidth: 2,
    height: 20,
    justifyContent: 'center',
    minWidth: 20,
    paddingHorizontal: 4,
    position: 'absolute',
    right: -4,
    top: -4,
  },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  banner: { aspectRatio: 3, borderRadius: radius.medium, width: '100%' },
  bannerClose: {
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 14,
    height: 28,
    justifyContent: 'center',
    position: 'absolute',
    right: 8,
    top: 8,
    width: 28,
  },
  columns: { gap: 16 },
  columnsWide: { alignItems: 'flex-start', flexDirection: 'row' },
  column: { gap: 16 },
  columnWide: { flex: 1, minWidth: 0 },
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.medium, borderWidth: 1 },
  pressed: { opacity: 0.7 },
  codCard: { gap: 6, padding: 18 },
  codHead: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  codLabelRow: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  codTick: {
    alignItems: 'center',
    backgroundColor: tones.success.background,
    borderRadius: 11,
    height: 22,
    justifyContent: 'center',
    width: 22,
  },
  codLabel: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  codValue: { color: colors.text, fontSize: 34, fontVariant: ['tabular-nums'], fontWeight: '700', letterSpacing: -1 },
  link: { color: colors.primaryText, fontSize: 13, fontWeight: '700' },
  actions: { flexDirection: 'row', gap: 8 },
  action: { alignItems: 'flex-start', flex: 1, gap: 12, minHeight: 88, padding: 14 },
  actionLabel: { color: colors.text, fontSize: 14, fontWeight: '600' },
  section: { gap: 8 },
  sectionHead: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4 },
  sectionTitle: { color: colors.muted, fontSize: 13, fontWeight: '600', paddingHorizontal: 4 },
  totalRow: {
    alignItems: 'flex-end',
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 16,
  },
  totalValue: { color: colors.text, fontSize: 30, fontVariant: ['tabular-nums'], fontWeight: '700', letterSpacing: -0.8 },
  totalAmount: { color: colors.primaryText, fontSize: 15, fontVariant: ['tabular-nums'], fontWeight: '700', paddingBottom: 5 },
  cells: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { gap: 2, paddingHorizontal: 16, paddingVertical: 14, width: '50%' },
  cellRight: { borderLeftColor: colors.border, borderLeftWidth: 1 },
  cellBelow: { borderTopColor: colors.border, borderTopWidth: 1 },
  cellFull: { borderTopColor: colors.border, borderTopWidth: 1, width: '100%' },
  cellLabelRow: { alignItems: 'center', flexDirection: 'row', gap: 7 },
  dot: { borderRadius: 4, height: 8, width: 8 },
  cellLabel: { color: colors.muted, fontSize: 13, fontWeight: '500' },
  cellValue: { color: colors.text, fontSize: 20, fontVariant: ['tabular-nums'], fontWeight: '700' },
  cellAmount: { color: colors.muted, fontSize: 12, fontVariant: ['tabular-nums'], fontWeight: '600' },
  today: { flexDirection: 'row' },
  todayCell: { alignItems: 'center', flex: 1, gap: 2, paddingVertical: 14 },
  todayDivider: { borderLeftColor: colors.border, borderLeftWidth: 1 },
  todayValue: { fontSize: 20, fontVariant: ['tabular-nums'], fontWeight: '700' },
  todayLabel: { color: colors.muted, fontSize: 12, fontWeight: '500' },
});
