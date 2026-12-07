import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SelectField } from '@/sales/components/form';
import { GroupItem, Loading, Message, StatusChip } from '@/sales/components/ui';
import { colors, page, radius, tabClearance } from '@/sales/constants/theme';
import { request } from '@/lib/api';
import { formatDate, formatMoney, nepalDay } from '@/lib/format';
import { ORDER_GROUPS, type OrderGroupKey } from '@/sales/lib/order-status';
import { destinationOptions, fetchLocations } from '@/sales/lib/orders';
import type { Location, Order, OrdersResponse, OrderType, VendorOption } from '@/sales/lib/types';
import { useReloadOnFocus } from '@/lib/use-fetch';
import { fetchVendorOptions } from '@/sales/lib/vendors';

const PAGE_SIZE = 20;

const DATE_RANGES = [
  { key: 'any', label: 'Any time' },
  { key: '0', label: 'Today' },
  { key: '6', label: 'Last 7 days' },
  { key: '29', label: 'Last 30 days' },
] as const;

const ORDER_TYPES = [
  { key: 'any', label: 'All types' },
  { key: 'delivery', label: 'Delivery' },
  { key: 'exchange', label: 'Exchange' },
  { key: 'return', label: 'Return' },
] as const;

type DateRange = (typeof DATE_RANGES)[number]['key'];
type TypeFilter = (typeof ORDER_TYPES)[number]['key'];

export default function OrdersScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ group?: OrderGroupKey; vendorId?: string }>();
  const group = params.group ?? 'all';
  const vendorId = params.vendorId ?? '';
  const [vendors, setVendors] = useState<VendorOption[]>([]);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [dateRange, setDateRange] = useState<DateRange>('any');
  const [orderType, setOrderType] = useState<TypeFilter>('any');
  const [destination, setDestination] = useState('');
  const [statusOpen, setStatusOpen] = useState(false);
  const [sheet, setSheet] = useState<'type' | 'date' | null>(null);
  const [locations, setLocations] = useState<Location[]>([]);

  const [orders, setOrders] = useState<Order[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const firstPage = useRef<AbortController | null>(null);
  const morePage = useRef<AbortController | null>(null);
  const loadingMoreRef = useRef(false);
  const cursorRef = useRef<string | null>(null);
  // Bumped whenever the list restarts, so a page that resolves after the user
  // changes a filter is dropped instead of appended to the new results.
  const generation = useRef(0);

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput.trim()), 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    fetchLocations().then(setLocations).catch(() => {});
    fetchVendorOptions().then(setVendors).catch(() => {});
  }, []);

  const fetchPage = useCallback(
    (nextCursor: string | null, signal?: AbortSignal) =>
      request<OrdersResponse>('/orders', {
        signal,
        params: {
          page: 1,
          pageSize: PAGE_SIZE,
          dir: 'next',
          cursor: nextCursor ?? undefined,
          search,
          vendorId: vendorId || undefined,
          status: ORDER_GROUPS.find((g) => g.key === group)?.statuses.join(','),
          orderType: orderType === 'any' ? undefined : (orderType as OrderType),
          destinationLocationId: destination || undefined,
          ...(dateRange === 'any' ? {} : { dateField: 'createdAt', dateFrom: nepalDay(Number(dateRange)), dateTo: nepalDay() }),
        },
      }),
    [group, search, orderType, destination, dateRange, vendorId],
  );

  const loadFirstPage = useCallback(async () => {
    generation.current += 1;
    morePage.current?.abort();
    morePage.current = null;
    loadingMoreRef.current = false;
    setLoadingMore(false);
    cursorRef.current = null;
    firstPage.current?.abort();
    const controller = new AbortController();
    firstPage.current = controller;
    try {
      const response = await fetchPage(null, controller.signal);
      if (controller.signal.aborted) return;
      const nextCursor = response.meta?.hasNextPage ? response.meta.nextCursor ?? null : null;
      setOrders(response.data);
      setTotal(response.meta?.total ?? null);
      cursorRef.current = nextCursor;
      setError(null);
    } catch (e) {
      if (!controller.signal.aborted) setError((e as Error).message);
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [fetchPage]);

  useEffect(() => {
    setLoading(true);
    loadFirstPage();
    return () => {
      firstPage.current?.abort();
      morePage.current?.abort();
    };
  }, [loadFirstPage]);

  useReloadOnFocus(loadFirstPage);

  const refresh = () => {
    setRefreshing(true);
    loadFirstPage();
  };

  const loadMore = async () => {
    const nextCursor = cursorRef.current;
    if (!nextCursor || loadingMoreRef.current || loading) return;
    const gen = generation.current;
    const controller = new AbortController();
    morePage.current = controller;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    try {
      const response = await fetchPage(nextCursor, controller.signal);
      if (controller.signal.aborted || gen !== generation.current) return;
      const following = response.meta?.hasNextPage ? response.meta.nextCursor ?? null : null;
      setOrders((current) => [...current, ...response.data]);
      cursorRef.current = following;
    } catch {
      // Leaves the cursor in place, so scrolling down again retries this page.
    } finally {
      if (morePage.current === controller) {
        morePage.current = null;
        loadingMoreRef.current = false;
        setLoadingMore(false);
      }
    }
  };

  const destinations = useMemo(() => destinationOptions(locations), [locations]);
  const current = ORDER_GROUPS.find((g) => g.key === group) ?? ORDER_GROUPS[0];
  const statusHighlighted = group !== 'all' || statusOpen;
  const typeLabel = ORDER_TYPES.find((t) => t.key === orderType)!.label;
  const dateLabel = DATE_RANGES.find((d) => d.key === dateRange)!.label;
  const countText =
    total === null ? null : `${group === 'all' ? '' : `${current.label} · `}${total} ${total === 1 ? 'order' : 'orders'}`;

  const toolbar = (
    <View style={styles.toolbar}>
      <View style={styles.field}>
        <Ionicons color={colors.muted} name="search" size={18} />
        <TextInput
          accessibilityLabel="Search orders"
          autoCapitalize="none"
          autoCorrect={false}
          onChangeText={setSearchInput}
          placeholder="Tracking ID, name or phone"
          placeholderTextColor={colors.muted}
          returnKeyType="search"
          style={styles.searchInput}
          value={searchInput}
        />
        {searchInput ? (
          <Pressable accessibilityLabel="Clear search" hitSlop={8} onPress={() => setSearchInput('')}>
            <Ionicons color={colors.muted} name="close-circle" size={18} />
          </Pressable>
        ) : null}
      </View>

      <Pressable
        accessibilityLabel={`Current status, ${current.label}`}
        accessibilityRole="button"
        accessibilityState={{ expanded: statusOpen }}
        onPress={() => setStatusOpen((open) => !open)}
        style={[styles.field, statusHighlighted && styles.fieldActive]}>
        <Text style={styles.statusLabel}>Current Status</Text>
        <Text style={styles.statusValue}>{current.label}</Text>
        <Ionicons color={colors.muted} name={statusOpen ? 'chevron-up' : 'chevron-down'} size={18} />
      </Pressable>

      {statusOpen ? (
        <View accessibilityRole="list" style={styles.dropdown}>
          {ORDER_GROUPS.map((item) => {
            const active = item.key === group;
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                key={item.key}
                onPress={() => {
                  router.setParams({ group: item.key });
                  setStatusOpen(false);
                }}
                style={({ pressed }) => [styles.option, (active || pressed) && styles.optionActive]}>
                <Text style={[styles.optionText, active && styles.optionTextActive]}>{item.label}</Text>
                {active ? <Ionicons color={colors.primaryText} name="checkmark" size={18} /> : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <SelectField
        label="Vendor"
        onChange={(id) => router.setParams({ vendorId: id === 'any' ? '' : id })}
        options={[{ id: 'any', label: 'All vendors' }, ...vendors.map((vendor) => ({ id: vendor.id, label: vendor.label, description: vendor.phone }))]}
        renderTrigger={(open, selected) => (
          <Pressable
            accessibilityLabel={`Vendor, ${vendorId && selected ? selected.label : 'All vendors'}`}
            accessibilityRole="button"
            onPress={open}
            style={[styles.field, Boolean(vendorId) && styles.fieldActive]}>
            <Text style={styles.statusLabel}>Vendor</Text>
            <Text numberOfLines={1} style={[styles.statusValue, styles.vendorValue]}>
              {vendorId && selected ? selected.label : 'All vendors'}
            </Text>
            <Ionicons color={colors.muted} name="chevron-down" size={18} />
          </Pressable>
        )}
        searchPlaceholder="Business or phone"
        value={vendorId}
      />

      <View style={styles.selects}>
        <FilterPill active={orderType !== 'any'} label={orderType === 'any' ? 'Order Type' : typeLabel} onPress={() => setSheet('type')} />
        <View style={styles.selectWrap}>
          <SelectField
            label="Hub"
            onChange={(id) => setDestination(id === 'any' ? '' : id)}
            options={[{ id: 'any', label: 'All hubs' }, ...destinations]}
            renderTrigger={(open, selected) => (
              <FilterPill active={Boolean(destination)} label={destination && selected ? selected.label : 'Hubs'} onPress={open} />
            )}
            searchPlaceholder="Branch or area"
            value={destination}
          />
        </View>
        <FilterPill active={dateRange !== 'any'} label={dateRange === 'any' ? 'Date' : dateLabel} onPress={() => setSheet('date')} />
      </View>
    </View>
  );

  return (
    <View style={styles.screen}>
      {toolbar}
      {loading ? (
        <Loading />
      ) : error && orders.length === 0 ? (
        <Message title="Could not load orders" detail={error} onRetry={refresh} />
      ) : (
        <FlatList
          contentContainerStyle={styles.list}
          data={orders}
          keyExtractor={(order) => order.id}
          ListEmptyComponent={<Message title="No orders found" />}
          ListFooterComponent={loadingMore ? <ActivityIndicator color={colors.primary} style={styles.more} /> : undefined}
          ListHeaderComponent={countText && orders.length > 0 ? <Text style={styles.count}>{countText}</Text> : undefined}
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          refreshControl={<RefreshControl onRefresh={refresh} refreshing={refreshing} tintColor={colors.primary} />}
          renderItem={({ item, index }) => (
            <OrderRow
              first={index === 0}
              last={index === orders.length - 1}
              onPress={() => router.push({ pathname: '/sales/orders/[trackingId]', params: { trackingId: item.trackingId } })}
              order={item}
            />
          )}
        />
      )}

      <OptionSheet
        onChange={setOrderType}
        onClose={() => setSheet(null)}
        options={ORDER_TYPES}
        title="Order Type"
        value={orderType}
        visible={sheet === 'type'}
      />
      <OptionSheet
        onChange={setDateRange}
        onClose={() => setSheet(null)}
        options={DATE_RANGES}
        title="Created"
        value={dateRange}
        visible={sheet === 'date'}
      />
    </View>
  );
}

function FilterPill({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.pill, active && styles.fieldActive, pressed && styles.pressed]}>
      <Text numberOfLines={1} style={[styles.pillText, active && styles.pillTextActive]}>
        {label}
      </Text>
      <Ionicons color={active ? colors.primaryText : colors.muted} name="chevron-down" size={14} />
    </Pressable>
  );
}

function OptionSheet<K extends string>({
  title,
  options,
  value,
  onChange,
  visible,
  onClose,
}: {
  title: string;
  options: readonly { key: K; label: string }[];
  value: K;
  onChange: (key: K) => void;
  visible: boolean;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal animationType="fade" onRequestClose={onClose} transparent visible={visible}>
      <Pressable accessibilityLabel="Close" onPress={onClose} style={styles.backdrop} />
      <View style={[styles.sheet, { paddingBottom: 16 + insets.bottom }]}>
        <Text style={styles.sheetTitle}>{title}</Text>
        {options.map((option) => {
          const active = option.key === value;
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              key={option.key}
              onPress={() => {
                onChange(option.key);
                onClose();
              }}
              style={({ pressed }) => [styles.option, (active || pressed) && styles.optionActive]}>
              <Text style={[styles.optionText, active && styles.optionTextActive]}>{option.label}</Text>
              {active ? <Ionicons color={colors.primaryText} name="checkmark" size={18} /> : null}
            </Pressable>
          );
        })}
      </View>
    </Modal>
  );
}

function OrderRow({ order, first, last, onPress }: { order: Order; first: boolean; last: boolean; onPress: () => void }) {
  return (
    <GroupItem first={first} last={last} onPress={onPress} style={styles.row}>
      <View style={styles.line}>
        <Text numberOfLines={1} style={styles.receiver}>
          {order.receiverName}
        </Text>
        <Text style={styles.cod}>{formatMoney(order.codAmount)}</Text>
      </View>
      <View style={styles.line}>
        <Text numberOfLines={1} style={styles.detail}>
          {[order.trackingId, order.destination].filter(Boolean).join(' · ')}
        </Text>
        <Text style={styles.date}>{formatDate(order.createdAtRaw || order.createdAt)}</Text>
      </View>
      <StatusChip status={order.status} />
    </GroupItem>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  toolbar: { ...page, gap: 8, paddingBottom: 12, paddingHorizontal: 16, paddingTop: 12 },
  field: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.small,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    minHeight: 46,
    paddingHorizontal: 12,
  },
  fieldActive: { backgroundColor: colors.primaryInvert, borderColor: colors.primary },
  searchInput: { color: colors.text, flex: 1, fontSize: 16, minHeight: 44, minWidth: 0 },
  statusLabel: { color: colors.muted, flex: 1, fontSize: 14, fontWeight: '500' },
  statusValue: { color: colors.text, fontSize: 14, fontWeight: '700' },
  vendorValue: { flexShrink: 1, maxWidth: '60%' },
  dropdown: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.medium,
    borderWidth: 1,
    padding: 4,
  },
  option: { alignItems: 'center', borderRadius: 10, flexDirection: 'row', gap: 10, minHeight: 44, paddingHorizontal: 12 },
  optionActive: { backgroundColor: colors.primaryInvert },
  optionText: { color: colors.text, flex: 1, fontSize: 14, fontWeight: '500' },
  optionTextActive: { fontWeight: '700' },
  selects: { flexDirection: 'row', gap: 6 },
  selectWrap: { flex: 1, minWidth: 0 },
  pill: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 999,
    borderWidth: 1,
    flex: 1,
    flexDirection: 'row',
    gap: 4,
    justifyContent: 'space-between',
    minHeight: 44,
    minWidth: 0,
    paddingLeft: 12,
    paddingRight: 10,
  },
  pillText: { color: colors.text, flexShrink: 1, fontSize: 13, fontWeight: '600' },
  pillTextActive: { color: colors.primaryText },
  pressed: { opacity: 0.7 },
  list: { flexGrow: 1, paddingBottom: tabClearance, paddingHorizontal: 16 },
  count: { ...page, color: colors.muted, fontSize: 13, fontWeight: '500', paddingBottom: 8, paddingHorizontal: 4 },
  more: { padding: 16 },
  row: { ...page },
  line: { alignItems: 'center', flexDirection: 'row', gap: 10, justifyContent: 'space-between' },
  receiver: { color: colors.text, flex: 1, fontSize: 15, fontWeight: '600' },
  cod: { color: colors.text, fontSize: 15, fontVariant: ['tabular-nums'], fontWeight: '700' },
  detail: { color: colors.muted, flex: 1, fontSize: 14, fontVariant: ['tabular-nums'], fontWeight: '500' },
  date: { color: colors.muted, fontSize: 12, fontWeight: '500' },
  backdrop: { backgroundColor: 'rgba(3, 7, 18, 0.4)', flex: 1 },
  sheet: {
    ...page,
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    gap: 2,
    padding: 16,
  },
  sheetTitle: { color: colors.text, fontSize: 18, fontWeight: '600', paddingBottom: 8, paddingHorizontal: 12 },
});
