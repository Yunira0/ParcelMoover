import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, type ReactNode } from 'react';
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Loading, Message, useDetailHeader } from '@/sales/components/ui';
import { colors, page, radius, tones } from '@/sales/constants/theme';
import { request } from '@/lib/api';
import { formatCount, formatDate, formatMoneyCompact } from '@/lib/format';
import { ORDER_GROUPS, type OrderGroupKey } from '@/sales/lib/order-status';
import { fetchLocations } from '@/sales/lib/orders';
import type { SalesVendor, VendorDetail } from '@/sales/lib/types';
import { useFetch, useReloadOnFocus } from '@/lib/use-fetch';
import { lastOrderText } from '@/sales/lib/vendors';

const STAGES: { key: OrderGroupKey; label: string; color: string }[] = [
  { key: 'pickup', label: 'Pending Pickup', color: colors.text },
  { key: 'moving', label: 'In Delivery', color: colors.primaryText },
  { key: 'delivered', label: 'Delivered', color: tones.success.text },
  { key: 'returning', label: 'Return Process', color: tones.danger.text },
  { key: 'returned', label: 'RTV Delivered', color: tones.warning.text },
  { key: 'issues', label: 'Issues', color: tones.danger.text },
];

const rs = (value: number | null | undefined) => (value === null || value === undefined ? null : formatMoneyCompact(value));

export default function VendorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();

  const fetcher = useCallback(
    async (signal: AbortSignal) => {
      const vendor = await request<{ data: VendorDetail }>(`/auth/users/vendor/${id}`, { signal }).then((r) => r.data);
      const groups = Object.fromEntries(
        ORDER_GROUPS.map((group) => [group.key, group.statuses as readonly string[]]).filter(([, s]) => s.length > 0),
      );
      const [counts, row, locations] = await Promise.all([
        request<{ data: Record<string, number> }>('/orders/status-counts', {
          params: { groups: JSON.stringify(groups), vendorId: id },
          signal,
        })
          .then((r) => r.data)
          .catch(() => null),
        // The profile has no order totals; the list row for this vendor does.
        request<{ data: SalesVendor[] }>('/auth/users/vendors', { params: { search: vendor.phone, pageSize: 10 }, signal })
          .then((r) => r.data.find((item) => item.id === id) ?? null)
          .catch(() => null),
        fetchLocations().catch(() => []),
      ]);
      const hub = locations.find((location) => location.id === vendor.locationId)?.name ?? null;
      return { vendor, counts, row, hub };
    },
    [id],
  );
  const { data, error, loading, refreshing, refresh, reload } = useFetch(fetcher);
  useReloadOnFocus(reload);

  const vendor = data?.vendor;
  useDetailHeader(vendor ? vendor.businessName || vendor.clientName : undefined, vendor?.clientName);

  if (loading && !data) return <Loading />;
  if (!data || !vendor) return <Message title="Could not load this vendor" detail={error ?? undefined} onRetry={refresh} />;

  const { row, counts } = data;
  const total = row?.orders.total ?? null;
  const deliveredRate = row && row.orders.total > 0 ? `${Math.round((row.orders.delivered / row.orders.total) * 100)}%` : '–';
  const lastOrder = row ? lastOrderText(row.lastOrderedDate) : null;
  const firstName = vendor.clientName.split(/\s+/)[0] || 'vendor';

  const details: [string, string | null][] = [
    ['Owner', vendor.clientName],
    ['Phone', vendor.phone],
    ['Email', vendor.email],
    ['Hub', data.hub],
    ['Location', vendor.pickupLandmark],
    ['Registered address', vendor.address],
    ['Company', vendor.billingBusinessName],
    ['PAN / VAT No.', vendor.panVatNo],
    ['Bank', [vendor.bankName, vendor.bankAccountNo].filter(Boolean).join(' · ') || null],
    ['Account holder', vendor.bankAccountHolder],
    ['Joined', formatDate(vendor.joinedAt) || null],
    ['Last order', lastOrder?.text ?? null],
  ];

  const rates: [string, string | null][] =
    vendor.rateType === 'flat'
      ? [
          ['Rate type', 'Flat rate'],
          ['Inside valley', rs(vendor.flatInsideValley)],
          ['Outside valley', rs(vendor.flatOutsideValley)],
          ['Outside ring road', rs(vendor.flatOutsideRingRoad)],
        ]
      : vendor.rateType === 'zone'
        ? [
            ['Rate type', 'Zone-based'],
            ['Major cities', rs(vendor.zoneMajorCities)],
            ['Urban areas', rs(vendor.zoneUrbanAreas)],
            ['Remote areas', rs(vendor.zoneRemoteAreas)],
            ['Inside valley', rs(vendor.zoneInsideValley)],
          ]
        : [['Rate type', 'Per-destination']];
  if (vendor.extraWeightPercent !== null) rates.push(['Extra weight', `+${vendor.extraWeightPercent}%`]);

  const openOrders = (group: OrderGroupKey) => router.navigate({ pathname: '/sales/orders', params: { group, vendorId: vendor.id } });

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl onRefresh={refresh} refreshing={refreshing} tintColor={colors.primary} />}>
      <View style={styles.figures}>
        <Figure label="Orders" value={total === null ? '–' : formatCount(total)} />
        <Figure edge label="Delivered" value={deliveredRate} />
        <Figure accent edge label="COD due" value={row ? formatMoneyCompact(row.codDue) : '–'} />
      </View>

      <View style={styles.actions}>
        <ActionButton label={`Call ${firstName}`} onPress={() => Linking.openURL(`tel:${vendor.phone}`)} />
        <ActionButton label="Their orders" onPress={() => openOrders('all')} />
      </View>

      {counts ? (
        <Section title="Where their parcels are">
          {STAGES.map((stage, index) => (
            <Pressable
              accessibilityRole="button"
              key={stage.key}
              onPress={() => openOrders(stage.key)}
              style={({ pressed }) => [styles.kv, index > 0 && styles.edge, pressed && styles.pressed]}>
              <Text style={styles.key}>{stage.label}</Text>
              <Text style={[styles.num, { color: (counts[stage.key] ?? 0) > 0 ? stage.color : colors.muted }]}>
                {formatCount(counts[stage.key] ?? 0)}
              </Text>
            </Pressable>
          ))}
        </Section>
      ) : null}

      <Section title="Details">
        {details
          .filter(([, value]) => value)
          .map(([key, value], index) => (
            <View key={key} style={[styles.kv, index > 0 && styles.edge]}>
              <Text style={styles.key}>{key}</Text>
              <Text selectable style={styles.value}>
                {value}
              </Text>
            </View>
          ))}
      </Section>

      <Section title="Delivery rates">
        {rates
          .filter(([, value]) => value)
          .map(([key, value], index) => (
            <View key={key} style={[styles.kv, index > 0 && styles.edge]}>
              <Text style={styles.key}>{key}</Text>
              <Text style={styles.num}>{value}</Text>
            </View>
          ))}
      </Section>

      {vendor.salesEditUsed ? (
        <Text style={styles.note}>You have already edited this vendor once. Ask an admin for further changes.</Text>
      ) : (
        <View style={styles.editWrap}>
          <ActionButton label="Edit details" onPress={() => router.push({ pathname: '/sales/vendors/new', params: { id: vendor.id } })} />
          <Text style={styles.note}>Sales can edit a vendor once. After that, ask an admin.</Text>
        </View>
      )}
    </ScrollView>
  );
}

function Figure({ label, value, edge, accent }: { label: string; value: string; edge?: boolean; accent?: boolean }) {
  return (
    <View style={[styles.figure, edge && styles.figureEdge]}>
      <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.figureValue, accent && styles.accent]}>
        {value}
      </Text>
      <Text style={styles.small}>{label}</Text>
    </View>
  );
}

function ActionButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
      <Text numberOfLines={1} style={styles.actionText}>
        {label}
      </Text>
    </Pressable>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.card}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { ...page, gap: 16, padding: 16, paddingBottom: 32 },
  figures: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.medium,
    borderWidth: 1,
    flexDirection: 'row',
  },
  figure: { flex: 1, gap: 2, minWidth: 0, padding: 14 },
  figureEdge: { borderLeftColor: colors.border, borderLeftWidth: 1 },
  figureValue: { color: colors.text, fontSize: 19, fontVariant: ['tabular-nums'], fontWeight: '700' },
  accent: { color: colors.primaryText },
  small: { color: colors.muted, fontSize: 12, fontWeight: '500' },
  actions: { flexDirection: 'row', gap: 8 },
  action: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.small,
    borderWidth: 1,
    flex: 1,
    justifyContent: 'center',
    minHeight: 46,
    paddingHorizontal: 12,
  },
  actionText: { color: colors.text, fontSize: 14, fontWeight: '600' },
  pressed: { backgroundColor: colors.background },
  section: { gap: 8 },
  sectionTitle: { color: colors.text, fontSize: 15, fontWeight: '700', paddingHorizontal: 4 },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.medium,
    borderWidth: 1,
    overflow: 'hidden',
  },
  kv: { alignItems: 'center', flexDirection: 'row', gap: 16, justifyContent: 'space-between', minHeight: 46, paddingHorizontal: 16, paddingVertical: 11 },
  edge: { borderTopColor: colors.border, borderTopWidth: 1 },
  key: { color: colors.muted, fontSize: 14, fontWeight: '500' },
  value: { color: colors.text, flexShrink: 1, fontSize: 14, fontWeight: '500', textAlign: 'right' },
  num: { color: colors.text, fontSize: 14, fontVariant: ['tabular-nums'], fontWeight: '700' },
  editWrap: { gap: 6 },
  note: { color: colors.muted, fontSize: 12, fontWeight: '500', textAlign: 'center' },
});
