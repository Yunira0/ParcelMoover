import { useCallback, useMemo, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';

import { Card, Loading, Message, NoAccess, Panel, Row } from '@/components/ui';
import { colors, page, radius } from '@/constants/theme';
import { request } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatMoney } from '@/lib/format';
import type { VendorRates } from '@/lib/types';
import { useFetch } from '@/lib/use-fetch';

const RATE_TYPES = { flat: 'Flat rate', zone: 'Zone rate', per_destination: 'Per-destination rate' };
const FLAT_BANDS = [
  { key: 'insideValley', label: 'Inside valley' },
  { key: 'outsideRingRoad', label: 'Outside ring road' },
  { key: 'outsideValley', label: 'Outside valley' },
] as const;

const rate = (value: number | null) => (value === null ? 'Not set' : formatMoney(value));

export default function DeliveryChargesScreen() {
  const { can } = useAuth();
  const fetcher = useCallback(
    (signal: AbortSignal) => request<{ data: VendorRates }>('/delivery-rates/my-rates', { signal }).then((r) => r.data),
    [],
  );
  const { data, error, loading, refreshing, refresh } = useFetch(fetcher);
  const [search, setSearch] = useState('');

  const rates = useMemo(() => {
    const q = search.trim().toLowerCase();
    const all = data?.rates ?? [];
    if (!q) return all;
    return all.filter(
      (item) =>
        item.destinationName.toLowerCase().includes(q) ||
        item.coveredAreas.some((area) => area.toLowerCase().includes(q)),
    );
  }, [data, search]);

  if (!can('DELIVERY_CHARGES_ACCESS')) return <NoAccess />;
  if (loading && !data) return <Loading />;
  if (!data) return <Message title="Could not load delivery charges" detail={error ?? undefined} onRetry={refresh} />;

  return (
    <FlatList
      contentContainerStyle={styles.list}
      data={rates}
      keyboardShouldPersistTaps="handled"
      keyExtractor={(item) => item.destinationId}
      ListEmptyComponent={<Text style={styles.muted}>No destinations found.</Text>}
      ListHeaderComponent={
        <View style={styles.header}>
          <Panel title={RATE_TYPES[data.rateType]}>
            <Row label="Free weight" value={`${data.freeWeightKg} kg`} />
            <Row label="Extra weight" value={`${data.extraWeightPercent}%`} />
          </Panel>
          {data.flatRates ? (
            <Panel title="Rates">
              {FLAT_BANDS.map((band) => (
                <View key={band.key}>
                  <Text style={styles.band}>{band.label}</Text>
                  <Row label="Home" value={rate(data.flatRates![band.key].homeRate)} />
                  <Row label="Branch" value={rate(data.flatRates![band.key].branchRate)} />
                </View>
              ))}
            </Panel>
          ) : null}
          <TextInput
            accessibilityLabel="Search destinations"
            onChangeText={setSearch}
            placeholder="Search branch or area"
            placeholderTextColor={colors.muted}
            style={styles.search}
            value={search}
          />
        </View>
      }
      refreshControl={<RefreshControl onRefresh={refresh} refreshing={refreshing} tintColor={colors.primary} />}
      renderItem={({ item }) => (
        <Card style={styles.card}>
          <Text style={styles.name}>{item.destinationName}</Text>
          {item.coveredAreas.length > 0 ? (
            <Text numberOfLines={2} style={styles.muted}>
              {item.coveredAreas.join(', ')}
            </Text>
          ) : null}
          <Row label="Home" value={rate(item.homeRate)} />
          <Row label="Branch" value={rate(item.branchRate)} />
          {item.note ? <Text style={styles.muted}>{item.note}</Text> : null}
        </Card>
      )}
    />
  );
}

const styles = StyleSheet.create({
  list: { ...page, flexGrow: 1, gap: 10, padding: 16 },
  header: { gap: 10 },
  band: { color: colors.text, fontSize: 14, fontWeight: '600', marginTop: 6 },
  search: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.small,
    borderWidth: 1,
    color: colors.text,
    fontSize: 16,
    minHeight: 44,
    paddingHorizontal: 12,
  },
  card: { gap: 2 },
  name: { color: colors.text, fontSize: 15, fontWeight: '600' },
  muted: { color: colors.muted, fontSize: 14, fontWeight: '500' },
});
