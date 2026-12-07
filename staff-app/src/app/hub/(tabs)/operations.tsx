import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { mono } from '@/lib/format';

import { RiderSheet } from '@/hub/components/RiderSheet';
import { Button, Checkbox, Header, Loading, Message, styles, Tabs } from '@/hub/components/ui';
import { colors, tones } from '@/hub/constants/theme';
import { LANES, type LaneKey } from '@/hub/lib/lanes';
import { changeStatus, fetchParcels, fetchStatusCounts, needsRider, STATUS_LABELS } from '@/hub/lib/parcels';
import type { Parcel } from '@/hub/lib/types';
import { useFetch } from '@/lib/use-fetch';

export default function OperationsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ lane?: LaneKey }>();
  const [laneKey, setLaneKey] = useState<LaneKey>(params.lane ?? 'pickup');
  useEffect(() => {
    if (params.lane) setLaneKey(params.lane);
  }, [params.lane]);
  const lane = LANES.find((l) => l.key === laneKey) ?? LANES[0];

  const [items, setItems] = useState<Parcel[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ text: string; ok: boolean } | null>(null);

  const countsFetcher = useCallback(
    (signal: AbortSignal) => fetchStatusCounts(Object.fromEntries(LANES.map((l) => [l.key, l.statuses])), signal),
    [],
  );
  const counts = useFetch(countsFetcher);

  const load = useCallback(async () => {
    setError('');
    try {
      const page = await fetchParcels({ status: lane.statuses });
      setItems(page.data);
      setCursor(page.meta?.hasNextPage ? page.meta.nextCursor ?? null : null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [lane.statuses]);

  useEffect(() => {
    setLoading(true);
    setSelected([]);
    setNotice(null);
    load();
  }, [load]);

  const loadMore = async () => {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await fetchParcels({ status: lane.statuses, cursor });
      setItems((current) => [...current, ...page.data.filter((p) => !current.some((c) => c.id === p.id))]);
      setCursor(page.meta?.hasNextPage ? page.meta.nextCursor ?? null : null);
    } catch {
      // Scrolling to the end again retries.
    } finally {
      setLoadingMore(false);
    }
  };

  const toggle = (id: string) => {
    setNotice(null);
    setSelected((current) => (current.includes(id) ? current.filter((x) => x !== id) : [...current, id]));
  };
  const allOn = items.length > 0 && items.every((p) => selected.includes(p.id));

  const apply = async (riderId?: string) => {
    if (needsRider(lane.to) && !riderId) return setPicking(true);
    setSaving(true);
    try {
      await changeStatus(selected, lane.to, { riderId });
      const n = selected.length;
      setNotice({ text: `${n === 1 ? '1 parcel' : `${n} parcels`} moved to ${STATUS_LABELS[lane.to]}`, ok: true });
      setItems((current) => current.filter((p) => !selected.includes(p.id)));
      setSelected([]);
      setPicking(false);
      counts.reload();
    } catch (e) {
      setPicking(false);
      setNotice({ text: (e as Error).message, ok: false });
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.screen}>
      <Header back title="Operations" />
      <View style={{ ...styles.content, paddingBottom: 0 }}>
        <Tabs
          onChange={setLaneKey}
          tabs={LANES.map((l) => ({ key: l.key, label: l.label, count: counts.data?.[l.key] ?? null }))}
          value={laneKey}
        />
        {items.length ? (
          <Pressable accessibilityRole="button" hitSlop={6} onPress={() => setSelected(allOn ? [] : items.map((p) => p.id))} style={{ alignSelf: 'flex-start', paddingVertical: 4 }}>
            <Text style={{ color: colors.primaryText, fontSize: 14, fontWeight: '700' }}>{allOn ? 'Clear' : 'Select all'}</Text>
          </Pressable>
        ) : null}
      </View>

      {loading ? (
        <Loading />
      ) : error ? (
        <Message onRetry={load} text={error} />
      ) : (
        <FlatList
          contentContainerStyle={[styles.content, { gap: 0 }]}
          data={items}
          keyExtractor={(p) => p.id}
          ListEmptyComponent={<Message text={`Nothing in ${lane.label}.`} />}
          ListFooterComponent={loadingMore ? <ActivityIndicator color={colors.primary} style={{ margin: 12 }} /> : undefined}
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          refreshControl={<RefreshControl onRefresh={() => { setRefreshing(true); load(); counts.reload(); }} refreshing={refreshing} />}
          renderItem={({ item, index }) => {
            const on = selected.includes(item.id);
            return (
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                onLongPress={() => router.push({ pathname: '/hub/parcel/[trackingId]', params: { trackingId: item.trackingId } })}
                onPress={() => toggle(item.id)}
                style={[
                  styles.listRow,
                  { alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.border, borderLeftWidth: 1, borderRightWidth: 1, flexDirection: 'row', gap: 12 },
                  index === 0 && { borderTopLeftRadius: 4, borderTopRightRadius: 4, borderTopWidth: 1 },
                  index === items.length - 1 && { borderBottomLeftRadius: 4, borderBottomRightRadius: 4, borderBottomWidth: 1 },
                ]}>
                <Checkbox on={on} />
                <View style={styles.flex}>
                  <Text style={[styles.text, { fontFamily: mono, fontWeight: '600' }]}>{item.trackingId}</Text>
                  <Text numberOfLines={1} style={styles.muted}>
                    {[item.receiverName, item.destination].filter(Boolean).join(' · ')}
                  </Text>
                </View>
              </Pressable>
            );
          }}
        />
      )}

      <View style={{ backgroundColor: colors.surface, borderTopColor: colors.border, borderTopWidth: 1, paddingBottom: 12, paddingHorizontal: 16, paddingTop: 12 }}>
        <View style={{ ...styles.between, alignItems: 'center', alignSelf: 'center', maxWidth: 720, width: '100%' }}>
          <Text numberOfLines={2} style={[styles.text, styles.flex, { fontWeight: '700' }, notice && { color: notice.ok ? tones.success.text : tones.danger.text }]}>
            {notice ? notice.text : `${selected.length} selected`}
          </Text>
          <Button label={lane.action} loading={saving && !picking} onPress={() => selected.length && apply()} style={!selected.length && { opacity: 0.5 }} variant="primary" />
        </View>
      </View>

      <RiderSheet count={selected.length} onAssign={(riderId) => apply(riderId)} onClose={() => setPicking(false)} open={picking} saving={saving} />
    </View>
  );
}
