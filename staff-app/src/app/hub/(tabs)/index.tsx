import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { Box, Header, HeaderIcon, Heading, Loading, Message, styles } from '@/hub/components/ui';
import { colors, tones } from '@/hub/constants/theme';
import { useAuth } from '@/lib/auth';
import { formatCount } from '@/lib/format';
import { fetchStatusCounts, fetchSummary } from '@/hub/lib/parcels';
import { useFetch, useReloadOnFocus } from '@/lib/use-fetch';
import { LANES, type LaneKey } from '@/hub/lib/lanes';

export default function DashboardScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const fetcher = useCallback(async (signal: AbortSignal) => {
    const [summary, counts] = await Promise.all([
      fetchSummary(signal),
      fetchStatusCounts(Object.fromEntries(LANES.map((lane) => [lane.key, lane.statuses])), signal),
    ]);
    return { summary, counts };
  }, []);
  const { data, error, loading, refreshing, refresh, reload } = useFetch(fetcher);
  useReloadOnFocus(reload);

  const openLane = (lane: LaneKey) => router.push({ pathname: '/hub/operations', params: { lane } });

  return (
    <View style={styles.screen}>
      <Header
        title={user?.locationName ?? 'Dashboard'}
        right={<HeaderIcon icon="person-circle-outline" label="Profile" onPress={() => router.push('/hub/profile')} />}
      />
      {loading && !data ? (
        <Loading />
      ) : error && !data ? (
        <Message onRetry={reload} text={error} />
      ) : data ? (
        <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl onRefresh={refresh} refreshing={refreshing} />}>
          <Heading>{"Today's activity"}</Heading>
          <Box style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {[
              ['New orders', data.summary.today.totalOrders],
              ['Delivered', data.summary.today.delivered],
              ['Returned', data.summary.today.returnedToVendor],
              ['In transit', data.summary.today.inTransit],
            ].map(([label, value], index) => (
              <View
                key={label}
                style={{
                  borderColor: colors.border,
                  borderLeftWidth: index % 2 ? 1 : 0,
                  borderTopWidth: index > 1 ? 1 : 0,
                  padding: 14,
                  width: '50%',
                }}>
                <Text style={styles.muted}>{label}</Text>
                <Text style={{ color: colors.text, fontSize: 22, fontVariant: ['tabular-nums'], fontWeight: '700' }}>{formatCount(Number(value ?? 0))}</Text>
              </View>
            ))}
          </Box>

          <Heading>Needs attention</Heading>
          <Box>
            <LinkRow danger first label="Pickup SLA breached" onPress={() => openLane('pickup')} value={data.summary.sla.overduePickup} />
            <LinkRow danger label="Delivery SLA breached" onPress={() => openLane('dispatch')} value={data.summary.sla.overdueDelivery} />
          </Box>

          <Heading>Operations</Heading>
          <Box>
            {LANES.map((lane, index) => (
              <LinkRow first={index === 0} key={lane.key} label={lane.label} onPress={() => openLane(lane.key)} value={data.counts[lane.key] ?? 0} />
            ))}
          </Box>
        </ScrollView>
      ) : null}
    </View>
  );
}

function LinkRow({ label, value, danger, first, onPress }: { label: string; value: number; danger?: boolean; first?: boolean; onPress: () => void }) {
  const red = danger && value > 0;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.row, first && styles.first, { minHeight: 50 }, pressed && styles.pressed]}>
      <View style={{ alignItems: 'center', flex: 1, flexDirection: 'row', gap: 8 }}>
        {red ? <View style={{ backgroundColor: tones.danger.text, borderRadius: 4, height: 8, width: 8 }} /> : null}
        <Text style={styles.text}>{label}</Text>
      </View>
      <Text style={[styles.rowValue, red && { color: tones.danger.text }]}>{formatCount(value)}</Text>
      <Ionicons color={colors.muted} name="chevron-forward" size={18} />
    </Pressable>
  );
}
