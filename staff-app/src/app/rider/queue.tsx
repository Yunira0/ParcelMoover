import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { Box, Button, Choices, Header, Heading, ListRow, Loading, Message, Sheet, styles } from '@/rider/components/ui';
import { colors, page, radius } from '@/rider/constants/theme';
import { formatDate, formatDateTime, formatMoney, nepalDay } from '@/lib/format';
import { fetchParcels, fetchStatusCounts, LANES, pendingStatuses, type Lane, type QueueTab } from '@/rider/lib/parcels';
import type { Parcel } from '@/rider/lib/types';
import { useFetch, useReloadOnFocus } from '@/lib/use-fetch';

const RANGES = [
  { label: 'All dates', from: undefined, to: undefined },
  { label: 'Today', from: 0, to: 0 },
  { label: 'Yesterday', from: 1, to: 1 },
  { label: 'Last 7 days', from: 6, to: 0 },
  { label: 'Last 30 days', from: 29, to: 0 },
] as const;

const NEPAL_OFFSET_MS = (5 * 60 + 45) * 60 * 1000;
const nepalDayOf = (iso: string) => new Date(new Date(iso).getTime() + NEPAL_OFFSET_MS).toISOString().slice(0, 10);

const LANE_KEYS: Lane[] = ['delivery', 'pickup', 'return'];

export default function QueueScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ lane?: Lane; tab?: QueueTab }>();
  const [lane, setLane] = useState<Lane>(params.lane ?? 'delivery');
  const [tab, setTab] = useState<QueueTab>(params.tab ?? 'pending');
  const [range, setRange] = useState<(typeof RANGES)[number]['label']>('All dates');
  const [rangeDraft, setRangeDraft] = useState(range);
  const [filterOpen, setFilterOpen] = useState(false);

  // Home links here with a lane and tab; follow them when they change.
  useEffect(() => {
    if (params.lane) setLane(params.lane);
    if (params.tab) setTab(params.tab);
  }, [params.lane, params.tab]);

  const countsFetcher = useCallback(
    (signal: AbortSignal) =>
      fetchStatusCounts(
        Object.fromEntries(LANE_KEYS.flatMap((key) => [[`${key}Pending`, pendingStatuses(key)], [`${key}Done`, LANES[key].completed]])),
        signal,
      ),
    [],
  );
  const counts = useFetch(countsFetcher);

  const openParcel = (parcel: Parcel) => router.push({ pathname: '/rider/parcel/[trackingId]', params: { trackingId: parcel.trackingId } });
  const count = (key: string) => (counts.data ? counts.data[key] ?? 0 : '');

  return (
    <View style={styles.screen}>
      <Header title="Queue" />
      <View style={{ backgroundColor: colors.surface, paddingBottom: 12, paddingHorizontal: 12 }}>
        <View style={{ ...page, flexDirection: 'row', gap: 8 }}>
          {LANE_KEYS.map((key) => {
            const on = key === lane;
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                key={key}
                onPress={() => {
                  setLane(key);
                  setTab('pending');
                }}
                style={{
                  alignItems: 'center',
                  backgroundColor: on ? '#FFF4EE' : colors.surface,
                  borderColor: on ? colors.primary : colors.border,
                  borderRadius: radius.small,
                  borderWidth: 1,
                  flex: 1,
                  justifyContent: 'center',
                  minHeight: 44,
                }}>
                <Text style={{ color: on ? colors.primaryText : colors.muted, fontSize: 14, fontWeight: on ? '600' : '500' }}>
                  {LANES[key].label} {count(`${key}Pending`)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      <View style={{ backgroundColor: colors.surface, borderBottomColor: colors.border, borderBottomWidth: 1, borderTopColor: colors.border, borderTopWidth: 1 }}>
        <View style={{ ...page, flexDirection: 'row' }}>
          {(['pending', 'completed'] as const).map((key) => {
            const on = key === tab;
            return (
              <Pressable
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                key={key}
                onPress={() => setTab(key)}
                style={{ alignItems: 'center', borderBottomColor: on ? colors.primary : 'transparent', borderBottomWidth: 2, flex: 1, justifyContent: 'center', minHeight: 44 }}>
                <Text style={{ color: on ? colors.primaryText : colors.muted, fontSize: 14, fontWeight: on ? '600' : '500' }}>
                  {key === 'pending' ? 'Pending' : 'Completed'} {count(`${lane}${key === 'pending' ? 'Pending' : 'Done'}`)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {tab === 'pending' ? (
        <PendingList key={lane} lane={lane} onOpen={openParcel} onRefreshCounts={counts.reload} />
      ) : (
        <CompletedList
          key={`${lane}-${range}`}
          lane={lane}
          range={range}
          onFilter={() => {
            setRangeDraft(range);
            setFilterOpen(true);
          }}
          onOpen={openParcel}
        />
      )}

      <Sheet open={filterOpen} title="Show completed from" onClose={() => setFilterOpen(false)}>
        <Choices onChange={(value) => setRangeDraft(value as typeof range)} options={RANGES.map((r) => r.label)} value={rangeDraft} />
        <Button
          label="Show"
          onPress={() => {
            setRange(rangeDraft);
            setFilterOpen(false);
          }}
          variant="primary"
        />
      </Sheet>
    </View>
  );
}

function rowFor(lane: Lane, parcel: Parcel, onOpen: (p: Parcel) => void, index: number, when: 'time' | 'date' | 'failed') {
  const isPickup = lane === 'pickup';
  const name = isPickup ? parcel.vendorName || parcel.senderName : parcel.receiverName;
  const place = isPickup ? parcel.senderAddress || parcel.origin : parcel.receiverAddress || parcel.destination;
  const at = when === 'date' ? formatDate(parcel.lastUpdatedAt) : formatDateTime(parcel.lastUpdatedAt).split(' ')[1];
  const right = isPickup ? undefined : parcel.codAmount ? formatMoney(parcel.codAmount) : 'Prepaid';
  const status = parcel.status === 'partially_delivered' ? ' · Part delivered' : '';
  return (
    <ListRow
      danger={when === 'failed'}
      first={index === 0}
      key={parcel.id}
      lines={[when === 'failed' ? `${place} · failed at ${at}` : `${place} · ${at}${status}`]}
      onPress={() => onOpen(parcel)}
      right={right}
      title={name}
    />
  );
}

function PendingList({ lane, onOpen, onRefreshCounts }: { lane: Lane; onOpen: (p: Parcel) => void; onRefreshCounts: () => void }) {
  const fetcher = useCallback(
    (signal: AbortSignal) => Promise.all(LANES[lane].pending.map((section) => fetchParcels(section.statuses, { signal }))),
    [lane],
  );
  const { data, error, loading, refreshing, refresh, reload } = useFetch(fetcher);
  const reloadAll = useCallback(() => {
    reload();
    onRefreshCounts();
  }, [reload, onRefreshCounts]);
  useReloadOnFocus(reloadAll);

  if (loading && !data) return <Loading />;
  if (!data) return <Message text={error ?? 'Could not load the queue.'} onRetry={refresh} />;
  const sections = LANES[lane].pending.map((section, i) => ({ ...section, parcels: data[i].data }));
  const empty = sections.every((s) => s.parcels.length === 0);

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl onRefresh={refresh} refreshing={refreshing} tintColor={colors.primary} />}>
      {empty ? <Text style={[styles.muted, { padding: 12, textAlign: 'center' }]}>Nothing to do here. Pull down to refresh.</Text> : null}
      {sections
        .filter((s) => s.parcels.length > 0)
        .map((section) => (
          <View key={section.title} style={{ gap: 10 }}>
            <Heading count={section.parcels.length} tone={section.failed ? 'danger' : undefined}>
              {section.title}
            </Heading>
            <Box>{section.parcels.map((p, i) => rowFor(lane, p, onOpen, i, section.failed ? 'failed' : 'time'))}</Box>
          </View>
        ))}
    </ScrollView>
  );
}

function CompletedList({ lane, range, onFilter, onOpen }: { lane: Lane; range: string; onFilter: () => void; onOpen: (p: Parcel) => void }) {
  const [items, setItems] = useState<Parcel[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const busy = useRef(false);

  const r = RANGES.find((x) => x.label === range) ?? RANGES[0];
  const dates = r.from === undefined ? {} : { dateFrom: nepalDay(r.from), dateTo: nepalDay(r.to) };

  const load = async (next: string | null) => {
    if (busy.current) return;
    busy.current = true;
    if (next) setLoadingMore(true);
    try {
      const result = await fetchParcels(LANES[lane].completed, { cursor: next, ...dates });
      setItems((current) => (next ? [...current, ...result.data] : result.data));
      setCursor(result.meta?.hasNextPage ? result.meta.nextCursor ?? null : null);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      busy.current = false;
      setLoading(false);
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    load(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const today = nepalDay(0);
  const todays = items.filter((p) => nepalDayOf(p.lastUpdatedAt) === today);
  const older = items.filter((p) => nepalDayOf(p.lastUpdatedAt) !== today);

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      onScroll={({ nativeEvent: e }) => {
        if (cursor && e.layoutMeasurement.height + e.contentOffset.y > e.contentSize.height - 200) load(cursor);
      }}
      scrollEventThrottle={200}>
      <Box onPress={onFilter}>
        <View style={[styles.row, styles.first]}>
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: 8 }}>
            <Ionicons color={colors.muted} name="calendar-outline" size={18} />
            <Text style={styles.text}>{range}</Text>
          </View>
          <Text style={styles.muted}>Change</Text>
        </View>
      </Box>
      {loading ? <Loading /> : null}
      {!loading && error && items.length === 0 ? <Message text={error} onRetry={() => load(null)} /> : null}
      {!loading && !error && items.length === 0 ? (
        <Text style={[styles.muted, { padding: 12, textAlign: 'center' }]}>Nothing completed in this period.</Text>
      ) : null}
      {todays.length > 0 ? (
        <View style={{ gap: 10 }}>
          <Heading>Today</Heading>
          <Box>{todays.map((p, i) => rowFor(lane, p, onOpen, i, 'time'))}</Box>
        </View>
      ) : null}
      {older.length > 0 ? (
        <View style={{ gap: 10 }}>
          <Heading>Older</Heading>
          <Box>{older.map((p, i) => rowFor(lane, p, onOpen, i, 'date'))}</Box>
        </View>
      ) : null}
      {loadingMore ? <ActivityIndicator color={colors.primary} style={{ padding: 12 }} /> : null}
    </ScrollView>
  );
}
