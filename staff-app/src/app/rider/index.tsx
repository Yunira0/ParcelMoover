import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { RefreshControl, ScrollView, Text, useWindowDimensions, View } from 'react-native';

import { Box, Header, Heading, Loading, Message, Row, styles } from '@/rider/components/ui';
import { colors } from '@/rider/constants/theme';
import { request } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatCount, formatDate, formatMoney } from '@/lib/format';
import { fetchStatusCounts } from '@/rider/lib/parcels';
import type { DashboardSummary } from '@/rider/lib/types';
import { useFetch, useReloadOnFocus } from '@/lib/use-fetch';

export default function HomeScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const fetcher = useCallback(async (signal: AbortSignal) => {
    const [summary, counts] = await Promise.all([
      request<{ data: DashboardSummary }>('/orders/dashboard-summary', { signal }).then((r) => r.data),
      // Failed counts aren't in the dashboard summary yet.
      fetchStatusCounts({ failedDelivery: ['failed_delivery'], failedPickup: ['failed_pickup'] }, signal).catch(() => null),
    ]);
    return { summary, counts };
  }, []);
  const { data, error, loading, refreshing, refresh, reload } = useFetch(fetcher);
  useReloadOnFocus(reload);

  const openQueue = (lane: string, tab: string) => router.push({ pathname: '/rider/queue', params: { lane, tab } });

  return (
    <View style={styles.screen}>
      <Header
        title={user?.fullName ?? 'Rider'}
        subtitle={[user?.locationName, formatDate(new Date().toISOString())].filter(Boolean).join(' · ')}
      />
      {loading && !data ? (
        <Loading />
      ) : !data ? (
        <Message text={error ?? 'Could not load your numbers.'} onRetry={refresh} />
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl onRefresh={refresh} refreshing={refreshing} tintColor={colors.primary} />}>
          <Box onPress={() => router.push('/rider/money')} style={{ padding: 14 }}>
            <Text style={styles.muted}>Cash to hand over</Text>
            <Text style={{ color: colors.text, fontSize: 28, fontVariant: ['tabular-nums'], fontWeight: '600' }}>
              {formatMoney(data.summary.codSettlement.pendingCod)}
            </Text>
            <Text style={styles.muted}>From {formatCount(data.summary.codSettlement.pendingCodCount)} parcels</Text>
          </Box>

          <View style={{ columnGap: 10, flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 }}>
            <Stat title="Delivered" onPress={() => openQueue('delivery', 'completed')}>
              <Row first label="Today" value={formatCount(data.summary.today.delivered)} />
              <Row label="Total" value={formatCount(data.summary.overview.totalDelivered)} />
            </Stat>
            <Stat title="Picked up" onPress={() => openQueue('pickup', 'completed')}>
              <Row first label="To do" value={formatCount(data.summary.overview.pendingPickups)} />
              <Row label="Total" value={formatCount(data.summary.overview.totalPickedUp)} />
            </Stat>
            <Stat title="Returns" onPress={() => openQueue('return', 'completed')}>
              <Row first label="Today" value={formatCount(data.summary.today.returns)} />
              <Row label="Total" value={formatCount(data.summary.overview.totalReturns)} />
            </Stat>
            <Stat danger title="Failed" onPress={() => openQueue('delivery', 'pending')}>
              <Row first label="Delivery" value={data.counts ? formatCount(data.counts.failedDelivery ?? 0) : '–'} />
              <Row label="Pickup" value={data.counts ? formatCount(data.counts.failedPickup ?? 0) : '–'} />
            </Stat>
          </View>

          <Box onPress={() => openQueue('delivery', 'pending')}>
            <Row
              first
              label="Still to do"
              value={`${formatCount(data.summary.overview.pendingDeliveries)} deliveries · ${formatCount(data.summary.overview.pendingPickups)} pickups`}
            />
          </Box>
        </ScrollView>
      )}
    </View>
  );
}

function Stat({ title, danger, onPress, children }: { title: string; danger?: boolean; onPress: () => void; children: React.ReactNode }) {
  // Two per row on phones, all four in one row on tablets.
  const wide = useWindowDimensions().width >= 700;
  return (
    <View style={{ flexBasis: wide ? '22%' : '45%', flexGrow: 1, gap: 10 }}>
      <Heading tone={danger ? 'danger' : undefined}>{title}</Heading>
      <Box onPress={onPress}>{children}</Box>
    </View>
  );
}
