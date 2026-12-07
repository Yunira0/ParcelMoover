import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { mono } from '@/lib/format';

import { Field, Header, Loading, Message, Pill, styles } from '@/hub/components/ui';
import { fetchParcels, STATUS_LABELS, STATUS_TONES } from '@/hub/lib/parcels';
import { useFetch } from '@/lib/use-fetch';

export default function OrdersScreen() {
  const router = useRouter();
  const [text, setText] = useState('');
  const [search, setSearch] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 350);
    return () => clearTimeout(timer);
  }, [text]);

  const fetcher = useCallback((signal: AbortSignal) => fetchParcels({ search: search || undefined }, signal), [search]);
  const { data, error, loading, reload } = useFetch(fetcher);
  const items = data?.data ?? [];

  return (
    <View style={styles.screen}>
      <Header title="Orders" />
      <View style={{ ...styles.content, paddingBottom: 0 }}>
        <Field autoCapitalize="characters" autoCorrect={false} label="Search" onChangeText={setText} placeholder="Tracking ID or phone" returnKeyType="search" value={text} />
      </View>
      {loading && !data ? (
        <Loading />
      ) : error && !data ? (
        <Message onRetry={reload} text={error} />
      ) : (
        <FlatList
          contentContainerStyle={[styles.content, { gap: 0 }]}
          data={items}
          keyExtractor={(p) => p.id}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<Message text={search ? 'No orders match.' : 'No orders.'} />}
          renderItem={({ item, index }) => (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/hub/parcel/[trackingId]', params: { trackingId: item.trackingId } })}
              style={({ pressed }) => [
                styles.listRow,
                styles.box,
                { borderRadius: 0, borderTopWidth: index === 0 ? 1 : 0, gap: 4 },
                index === 0 && { borderTopLeftRadius: 4, borderTopRightRadius: 4 },
                index === items.length - 1 && { borderBottomLeftRadius: 4, borderBottomRightRadius: 4 },
                pressed && styles.pressed,
              ]}>
              {/* The tracking ID gets its own line so long IDs never wrap mid-ID on small phones. */}
              <Text style={[styles.text, { fontFamily: mono, fontWeight: '600' }]}>{item.trackingId}</Text>
              <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
                <Text numberOfLines={1} style={[styles.muted, styles.flex]}>
                  {[item.receiverName, item.destination].filter(Boolean).join(' · ')}
                </Text>
                <Pill label={STATUS_LABELS[item.status] ?? item.status} tone={STATUS_TONES[item.status]} />
              </View>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}
