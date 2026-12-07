import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';

import { GroupItem, Loading, Message, MoreLoader, Pills } from '@/sales/components/ui';
import { colors, page, radius, tabClearance, tones } from '@/sales/constants/theme';
import { request } from '@/lib/api';
import { formatCount, formatMoneyCompact } from '@/lib/format';
import type { PageMeta, SalesVendor } from '@/sales/lib/types';
import { useFetch, useList, useReloadOnFocus } from '@/lib/use-fetch';
import { lastOrderText } from '@/sales/lib/vendors';

type Filter = 'all' | 'active' | 'inactive';

const countFor = (status: string | undefined, signal: AbortSignal) =>
  request<{ meta: PageMeta }>('/auth/users/vendors', { params: { pageSize: 1, status }, signal }).then((r) => r.meta.total);

export default function VendorsScreen() {
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>('all');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput.trim()), 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchPage = useCallback(
    (pageNo: number, signal: AbortSignal) =>
      request<{ data: SalesVendor[]; meta: PageMeta }>('/auth/users/vendors', {
        signal,
        params: { page: pageNo, pageSize: 20, search, status: filter === 'all' ? undefined : filter },
      }),
    [filter, search],
  );
  const list = useList<SalesVendor>(fetchPage);
  useReloadOnFocus(list.reload);

  const countsFetcher = useCallback(
    async (signal: AbortSignal) => {
      const [all, active, inactive] = await Promise.all([
        countFor(undefined, signal),
        countFor('active', signal),
        countFor('inactive', signal),
      ]);
      return { all, active, inactive };
    },
    [],
  );
  const counts = useFetch(countsFetcher).data;
  const label = (name: string, key: Filter) => (counts ? `${name} ${counts[key]}` : name);

  return (
    <View style={styles.screen}>
      <View style={styles.toolbar}>
        <View style={styles.search}>
          <Ionicons color={colors.muted} name="search" size={18} />
          <TextInput
            accessibilityLabel="Search vendors"
            autoCapitalize="none"
            autoCorrect={false}
            onChangeText={setSearchInput}
            placeholder="Business, owner or phone"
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
        <Pills
          onChange={setFilter}
          options={[
            { key: 'all', label: label('All', 'all') },
            { key: 'active', label: label('Active', 'active') },
            { key: 'inactive', label: label('Inactive', 'inactive') },
          ]}
          value={filter}
        />
      </View>
      {list.loading ? (
        <Loading />
      ) : list.error && list.items.length === 0 ? (
        <Message title="Could not load vendors" detail={list.error} onRetry={list.refresh} />
      ) : (
        <FlatList
          contentContainerStyle={styles.list}
          data={list.items}
          keyExtractor={(item) => item.id}
          ListEmptyComponent={<Message title={search ? 'No vendors match' : 'No vendors yet'} />}
          ListFooterComponent={<MoreLoader active={list.loadingMore} />}
          onEndReached={list.loadMore}
          onEndReachedThreshold={0.4}
          refreshControl={<RefreshControl onRefresh={list.refresh} refreshing={list.refreshing} tintColor={colors.primary} />}
          renderItem={({ item, index }) => (
            <VendorRow
              first={index === 0}
              last={index === list.items.length - 1}
              onPress={() => router.push({ pathname: '/sales/vendors/[id]', params: { id: item.id } })}
              vendor={item}
            />
          )}
        />
      )}
    </View>
  );
}

function VendorRow({ vendor, first, last, onPress }: { vendor: SalesVendor; first: boolean; last: boolean; onPress: () => void }) {
  const inactive = vendor.status === 'inactive';
  const lastOrder = lastOrderText(vendor.lastOrderedDate);
  const lastColor = inactive
    ? tones.danger.text
    : (lastOrder.days ?? 0) >= 14
      ? tones.danger.text
      : (lastOrder.days ?? 0) >= 4
        ? tones.warning.text
        : colors.muted;

  return (
    <GroupItem first={first} last={last} onPress={onPress} style={styles.row}>
      <View style={styles.line}>
        <Text numberOfLines={1} style={styles.name}>
          {vendor.company || vendor.client}
        </Text>
        <Text style={styles.cod}>{formatMoneyCompact(vendor.codDue)}</Text>
      </View>
      <View style={styles.line}>
        <Text numberOfLines={1} style={styles.muted}>
          {vendor.client} · {formatCount(vendor.orders.total)} orders
        </Text>
        <Text style={[styles.last, { color: lastColor }]}>{inactive ? 'Inactive' : lastOrder.text}</Text>
      </View>
    </GroupItem>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  toolbar: { ...page, gap: 10, paddingBottom: 12, paddingHorizontal: 16, paddingTop: 12 },
  search: {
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
  searchInput: { color: colors.text, flex: 1, fontSize: 16, minHeight: 44, minWidth: 0 },
  list: { flexGrow: 1, paddingBottom: tabClearance, paddingHorizontal: 16 },
  row: { ...page },
  line: { alignItems: 'center', flexDirection: 'row', gap: 10, justifyContent: 'space-between' },
  name: { color: colors.text, flex: 1, fontSize: 15, fontWeight: '600' },
  cod: { color: colors.text, fontSize: 14, fontVariant: ['tabular-nums'], fontWeight: '700' },
  muted: { color: colors.muted, flex: 1, fontSize: 13, fontVariant: ['tabular-nums'], fontWeight: '500' },
  last: { fontSize: 12, fontWeight: '600' },
});
