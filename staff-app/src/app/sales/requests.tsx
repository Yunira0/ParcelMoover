import { useCallback, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { mono } from '@/lib/format';

import { SelectField } from '@/sales/components/form';
import { GroupItem, Loading, Message, MoreLoader } from '@/sales/components/ui';
import { colors, page, tones } from '@/sales/constants/theme';
import { request } from '@/lib/api';
import { formatDate, formatMoney } from '@/lib/format';
import type { CodRequest, CodRequestStatus, PageMeta } from '@/sales/lib/types';
import { useList, useReloadOnFocus } from '@/lib/use-fetch';

const STATUSES: { id: 'all' | CodRequestStatus; label: string }[] = [
  { id: 'all', label: 'All statuses' },
  { id: 'open', label: 'Open' },
  { id: 'in_progress', label: 'In Progress' },
  { id: 'settled', label: 'Settled' },
  { id: 'rejected', label: 'Rejected' },
];

const STATUS_COLOR: Record<CodRequestStatus, string> = {
  open: tones.warning.text,
  in_progress: tones.info.text,
  settled: tones.success.text,
  rejected: tones.danger.text,
};

// Read-only: finance settles these, sales follows them for their vendors.
export default function CodRequestsScreen() {
  const [status, setStatus] = useState<'all' | CodRequestStatus>('all');

  const fetchPage = useCallback(
    (page: number, signal: AbortSignal) =>
      request<{ data: CodRequest[]; meta: PageMeta }>('/cod-settlement-requests', {
        signal,
        params: { status: status === 'all' ? undefined : status, page, pageSize: 20 },
      }),
    [status],
  );
  const list = useList<CodRequest>(fetchPage);
  useReloadOnFocus(list.reload);

  const total = list.total ?? list.items.length;

  return (
    <View style={styles.screen}>
      <View style={styles.toolbar}>
        <SelectField
          label="Status"
          onChange={(id) => setStatus(id as 'all' | CodRequestStatus)}
          options={STATUSES}
          searchPlaceholder="Status"
          value={status}
        />
      </View>
      {list.loading ? (
        <Loading />
      ) : list.error && list.items.length === 0 ? (
        <Message title="Could not load requests" detail={list.error} onRetry={list.refresh} />
      ) : (
        <FlatList
          contentContainerStyle={styles.list}
          data={list.items}
          keyExtractor={(item) => item.id}
          ListEmptyComponent={<Message title="No requests" />}
          ListFooterComponent={
            <>
              <MoreLoader active={list.loadingMore} />
              {list.items.length > 0 ? <Text style={styles.note}>Finance settles these. Sales can only follow them.</Text> : null}
            </>
          }
          ListHeaderComponent={
            list.items.length > 0 ? (
              <View style={styles.head}>
                <Text style={styles.muted}>{total === 1 ? '1 request' : `${total} requests`}</Text>
                <Text style={styles.muted}>Balance when asked</Text>
              </View>
            ) : undefined
          }
          onEndReached={list.loadMore}
          onEndReachedThreshold={0.4}
          refreshControl={<RefreshControl onRefresh={list.refresh} refreshing={list.refreshing} tintColor={colors.primary} />}
          renderItem={({ item, index }) => (
            <GroupItem first={index === 0} last={index === list.items.length - 1} style={styles.row}>
              <View style={styles.line}>
                <Text numberOfLines={1} style={styles.vendor}>
                  {item.vendorName || 'Vendor'}
                </Text>
                <Text style={styles.amount}>{item.amountSnapshot === null ? '–' : formatMoney(item.amountSnapshot)}</Text>
              </View>
              <View style={styles.line}>
                <Text style={styles.mono}>{item.requestNo}</Text>
                <Text style={styles.small}>{formatDate(item.createdAt)}</Text>
              </View>
              <Text numberOfLines={1} style={styles.muted}>
                {[item.bankName, item.accountNumber, item.accountName].filter(Boolean).join(' · ')}
              </Text>
              <View style={styles.line}>
                <Text style={[styles.status, { color: STATUS_COLOR[item.status] }]}>
                  {STATUSES.find((option) => option.id === item.status)?.label ?? item.status}
                </Text>
                <Text numberOfLines={2} style={[styles.small, styles.outcome]}>
                  {item.status === 'settled' ? item.settlementStatementId ?? '' : item.status === 'rejected' ? item.decisionNote : ''}
                </Text>
              </View>
            </GroupItem>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  toolbar: { ...page, paddingHorizontal: 16, paddingTop: 12 },
  list: { flexGrow: 1, padding: 16 },
  head: { ...page, flexDirection: 'row', justifyContent: 'space-between', paddingBottom: 8, paddingHorizontal: 4 },
  row: { ...page, gap: 5 },
  line: { alignItems: 'center', flexDirection: 'row', gap: 10, justifyContent: 'space-between' },
  vendor: { color: colors.text, flex: 1, fontSize: 15, fontWeight: '600' },
  amount: { color: colors.text, fontSize: 15, fontVariant: ['tabular-nums'], fontWeight: '700' },
  mono: { color: colors.text, fontFamily: mono, fontSize: 13 },
  muted: { color: colors.muted, fontSize: 13, fontWeight: '500' },
  small: { color: colors.muted, fontSize: 12, fontWeight: '500' },
  status: { fontSize: 13, fontWeight: '600' },
  outcome: { flexShrink: 1, textAlign: 'right' },
  note: { ...page, color: colors.muted, fontSize: 12, fontWeight: '500', paddingHorizontal: 4, paddingTop: 12 },
});
