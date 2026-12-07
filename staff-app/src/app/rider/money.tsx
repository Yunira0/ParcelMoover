import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';

import { Box, Chip, Header, Heading, Loading, Message, styles } from '@/rider/components/ui';
import { colors } from '@/rider/constants/theme';
import { request } from '@/lib/api';
import { formatCount, formatDate, formatMoney } from '@/lib/format';
import { SETTLEMENT_STATUS } from '@/rider/lib/money';
import type { SettlementStatement } from '@/rider/lib/types';
import { useFetch, useReloadOnFocus } from '@/lib/use-fetch';

export default function MoneyScreen() {
  const router = useRouter();
  const fetcher = useCallback(async (signal: AbortSignal) => {
    const [cash, handovers] = await Promise.all([
      request<{ data: { items: unknown[]; totalCod: number } }>('/finance/unsettled-orders', { params: { type: 'rider' }, signal }).then((r) => r.data),
      request<{ data: SettlementStatement[] }>('/finance/settlements', { params: { payeeType: 'rider', page: 1, pageSize: 30 }, signal }).then((r) => r.data),
    ]);
    return { cash, handovers };
  }, []);
  const { data, error, loading, refreshing, refresh, reload } = useFetch(fetcher);
  useReloadOnFocus(reload);

  return (
    <View style={styles.screen}>
      <Header title="Money" />
      {loading && !data ? (
        <Loading />
      ) : !data ? (
        <Message text={error ?? 'Could not load your money.'} onRetry={refresh} />
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl onRefresh={refresh} refreshing={refreshing} tintColor={colors.primary} />}>
          <Box style={{ padding: 14 }}>
            <Text style={styles.muted}>Cash to hand over</Text>
            <Text style={{ color: colors.text, fontSize: 28, fontVariant: ['tabular-nums'], fontWeight: '600' }}>{formatMoney(data.cash.totalCod)}</Text>
            <Text style={styles.muted}>From {formatCount(data.cash.items.length)} parcels. Hand it to the office.</Text>
          </Box>

          <Heading>Past handovers</Heading>
          {data.handovers.length === 0 ? (
            <Text style={[styles.muted, { padding: 12, textAlign: 'center' }]}>No handovers yet.</Text>
          ) : (
            <Box>
              {data.handovers.map((h, i) => {
                const status = SETTLEMENT_STATUS[h.status] ?? SETTLEMENT_STATUS.pending;
                return (
                  <Box
                    key={h.id}
                    onPress={() => router.push({ pathname: '/rider/handover/[id]', params: { id: h.id } })}
                    style={[styles.listRow, i === 0 && styles.first, { borderWidth: 0, borderTopWidth: i === 0 ? 0 : 1, borderRadius: 0 }]}>
                    <View style={styles.between}>
                      <Text style={[styles.text, { fontSize: 16 }]}>{formatMoney(h.amount)}</Text>
                      <Chip label={status.label} tone={status.tone} />
                    </View>
                    <Text style={styles.muted}>
                      {[formatDate(h.transferDate), `${formatCount(h.orderCount)} orders`].filter(Boolean).join(' · ')}
                    </Text>
                  </Box>
                );
              })}
            </Box>
          )}
        </ScrollView>
      )}
    </View>
  );
}
