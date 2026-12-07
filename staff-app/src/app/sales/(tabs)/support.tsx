import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';

import { GroupItem, Loading, Message, MoreLoader, Pills, Segmented, StatusText } from '@/sales/components/ui';
import { colors, page, radius, tabClearance } from '@/sales/constants/theme';
import { request } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { CATEGORY_LABELS, SUPPORT_STATUS } from '@/sales/lib/support';
import type { PageMeta, Remark, SupportStatus, Ticket } from '@/sales/lib/types';
import { useFetch, useList, useReloadOnFocus } from '@/lib/use-fetch';

// The same filters as the dashboard's Tickets and Remarks pages for sales.
const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'pending', label: 'Pending' },
  { key: 'closed', label: 'Closed' },
] as const;

type Tab = 'tickets' | 'remarks';

export default function SupportScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: Tab; filter?: string }>();
  const tab: Tab = params.tab === 'remarks' ? 'remarks' : 'tickets';
  const filter = FILTERS.some((item) => item.key === params.filter) ? params.filter! : 'all';

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput.trim()), 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const countsFetcher = useCallback(
    async (signal: AbortSignal) => {
      const path = tab === 'tickets' ? '/tickets' : '/remarks';
      const count = (status?: string) =>
        request<{ meta: PageMeta }>(path, { signal, params: { status, pageSize: 1 } })
          .then((r) => r.meta.total)
          .catch(() => null);
      const [all, pending, closed] = await Promise.all([count(), count('pending'), count('closed')]);
      return { all, pending, closed } as Record<string, number | null>;
    },
    [tab],
  );
  const counts = useFetch(countsFetcher).data;
  const filters = FILTERS.map((item) => ({
    key: item.key,
    label: counts?.[item.key] != null ? `${item.label} ${counts[item.key]}` : item.label,
  }));

  return (
    <View style={styles.screen}>
      <View style={styles.toolbar}>
        <Segmented
          onChange={(key) => router.setParams({ tab: key, filter: 'all' })}
          options={[
            { key: 'tickets', label: 'Tickets' },
            { key: 'remarks', label: 'Remarks' },
          ]}
          value={tab}
        />
        <TextInput
          accessibilityLabel="Search"
          autoCapitalize="none"
          autoCorrect={false}
          onChangeText={setSearchInput}
          placeholder={tab === 'tickets' ? 'Search tickets' : 'Tracking ID or name'}
          placeholderTextColor={colors.muted}
          style={styles.search}
          value={searchInput}
        />
        <Pills
          onChange={(key) => router.setParams({ filter: key })}
          options={filters}
          value={filter}
        />
      </View>
      {tab === 'tickets' ? <Tickets filter={filter} search={search} /> : <Remarks filter={filter} search={search} />}
    </View>
  );
}

function Tickets({ filter, search }: { filter: string; search: string }) {
  const router = useRouter();
  const fetchPage = useCallback(
    (page: number, signal: AbortSignal) =>
      request<{ data: Ticket[]; meta: PageMeta }>('/tickets', {
        signal,
        params: { status: filter === 'all' ? undefined : filter, search, page, pageSize: 20 },
      }),
    [filter, search],
  );
  const list = useList<Ticket>(fetchPage);
  useReloadOnFocus(list.reload);

  return (
    <>
      {list.loading ? (
        <Loading />
      ) : list.error && list.items.length === 0 ? (
        <Message title="Could not load tickets" detail={list.error} onRetry={list.refresh} />
      ) : (
        <FlatList
          contentContainerStyle={styles.list}
          data={list.items}
          keyExtractor={(item) => item.id}
          ListEmptyComponent={<Message title="No tickets" />}
          ListFooterComponent={<MoreLoader active={list.loadingMore} />}
          onEndReached={list.loadMore}
          onEndReachedThreshold={0.4}
          refreshControl={<RefreshControl onRefresh={list.refresh} refreshing={list.refreshing} tintColor={colors.primary} />}
          renderItem={({ item, index }) => (
            <GroupItem
              first={index === 0}
              last={index === list.items.length - 1}
              onPress={() => router.push({ pathname: '/sales/tickets/[id]', params: { id: item.id } })}
              style={styles.row}>
              <View style={styles.line}>
                <Text numberOfLines={1} style={styles.title}>
                  {item.subject}
                </Text>
                <StatusChip status={item.status} />
              </View>
              <View style={styles.line}>
                <Text numberOfLines={1} style={styles.muted}>
                  {item.ticketId} · {CATEGORY_LABELS[item.category] ?? item.category}
                </Text>
                <Text numberOfLines={1} style={styles.date}>{formatDate(item.createdAt)}</Text>
              </View>
            </GroupItem>
          )}
        />
      )}
    </>
  );
}

function Remarks({ filter, search }: { filter: string; search: string }) {
  const router = useRouter();
  const fetchPage = useCallback(
    (page: number, signal: AbortSignal) =>
      request<{ data: Remark[]; meta: PageMeta }>('/remarks', {
        signal,
        params: {
          status: filter === 'all' ? undefined : filter,
          search,
          page,
          pageSize: 20,
        },
      }),
    [filter, search],
  );
  const list = useList<Remark>(fetchPage);
  useReloadOnFocus(list.reload);

  if (list.loading) return <Loading />;
  if (list.error && list.items.length === 0) {
    return <Message title="Could not load remarks" detail={list.error} onRetry={list.refresh} />;
  }

  return (
    <FlatList
      contentContainerStyle={styles.list}
      data={list.items}
      keyExtractor={(item) => item.id}
      ListEmptyComponent={<Message title="No remarks" />}
      ListFooterComponent={<MoreLoader active={list.loadingMore} />}
      onEndReached={list.loadMore}
      onEndReachedThreshold={0.4}
      refreshControl={<RefreshControl onRefresh={list.refresh} refreshing={list.refreshing} tintColor={colors.primary} />}
      renderItem={({ item, index }) => (
        <GroupItem
          first={index === 0}
          last={index === list.items.length - 1}
          onPress={() => router.push({ pathname: '/sales/remarks/[id]', params: { id: item.id } })}
          style={styles.row}>
          <View style={styles.line}>
            <Text numberOfLines={1} style={styles.title}>
              {item.customerName || item.trackingId}
            </Text>
            <StatusChip status={item.status} />
          </View>
          <View style={styles.line}>
            <Text numberOfLines={1} style={styles.muted}>
              {item.trackingId}
            </Text>
            <Text numberOfLines={1} style={styles.date}>{formatDate(item.lastRemarkAt || item.createdAt)}</Text>
          </View>
          <Text numberOfLines={2} style={styles.muted}>
            {[item.lastRemarkBy, item.lastRemark || item.subject].filter(Boolean).join(': ')}
          </Text>
        </GroupItem>
      )}
    />
  );
}

function StatusChip({ status }: { status: SupportStatus }) {
  const state = SUPPORT_STATUS[status] ?? SUPPORT_STATUS.open;
  return <StatusText label={state.label} tone={state.tone} />;
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  toolbar: { ...page, gap: 10, paddingHorizontal: 16, paddingTop: 12 },
  search: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.small,
    borderWidth: 1,
    color: colors.text,
    fontSize: 16,
    minHeight: 46,
    paddingHorizontal: 12,
  },
  list: { ...page, flexGrow: 1, padding: 16, paddingBottom: tabClearance },
  row: { ...page },
  line: { alignItems: 'center', flexDirection: 'row', gap: 10, justifyContent: 'space-between' },
  title: { color: colors.text, flex: 1, fontSize: 15, fontWeight: '600' },
  muted: { color: colors.muted, flexShrink: 1, fontSize: 14, fontWeight: '500' },
  date: { color: colors.muted, flexShrink: 0, fontSize: 12, fontWeight: '500' },
});
