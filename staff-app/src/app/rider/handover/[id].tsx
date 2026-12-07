import { useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';

import { Box, Chip, Header, Heading, ListRow, Loading, Message, Row, styles } from '@/rider/components/ui';
import { colors } from '@/rider/constants/theme';
import { request } from '@/lib/api';
import { SETTLEMENT_STATUS } from '@/rider/lib/money';
import { formatCount, formatDate, formatDateTime, formatMoney } from '@/lib/format';
import type { SettlementDetail } from '@/rider/lib/types';
import { useFetch } from '@/lib/use-fetch';

export default function HandoverScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const fetcher = useCallback(
    (signal: AbortSignal) => request<{ data: SettlementDetail }>(`/finance/settlements/${id}`, { signal }).then((r) => r.data),
    [id],
  );
  const { data, error, loading, refreshing, refresh } = useFetch(fetcher);
  const date = data ? formatDate(data.transferDate ?? data.createdAt) : '';

  return (
    <View style={styles.screen}>
      <Header back title={date ? `Handover, ${date}` : 'Handover'} />
      {loading && !data ? (
        <Loading />
      ) : !data ? (
        <Message text={error ?? 'Could not load this handover.'} onRetry={refresh} />
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl onRefresh={refresh} refreshing={refreshing} tintColor={colors.primary} />}>
          <Box>
            <View style={[styles.listRow, styles.first]}>
              <View style={styles.between}>
                <Text style={styles.muted}>{data.status === 'settled' ? 'Settled' : 'Waiting for the office'}</Text>
                <Chip {...(SETTLEMENT_STATUS[data.status] ?? SETTLEMENT_STATUS.pending)} />
              </View>
              <Text style={{ color: colors.text, fontSize: 28, fontVariant: ['tabular-nums'], fontWeight: '600' }}>{formatMoney(data.amount)}</Text>
              <Text style={styles.muted}>{formatCount(data.items.length)} orders</Text>
            </View>
            <Row label="Statement" value={data.statementId} />
          </Box>

          <Heading count={data.items.length}>Orders in this handover</Heading>
          <Box>
            {data.items.map((item, i) => (
              <ListRow
                first={i === 0}
                key={item.trackingId}
                lines={[item.receiverAddress || item.destination, [item.trackingId, formatDateTime(item.deliveredAt).split(' ')[1]].filter(Boolean).join(' · ')]}
                right={formatMoney(item.settledAmount)}
                title={item.receiverName}
              />
            ))}
          </Box>
        </ScrollView>
      )}
    </View>
  );
}
