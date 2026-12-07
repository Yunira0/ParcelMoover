import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { Button, Field, Loading, Sheet, styles } from '@/hub/components/ui';
import { colors } from '@/hub/constants/theme';
import { fetchRiders } from '@/hub/lib/parcels';
import { useFetch } from '@/lib/use-fetch';

/** Assign Rider sheet: search, pick one active rider, confirm. */
export function RiderSheet({
  open,
  count,
  saving,
  onClose,
  onAssign,
}: {
  open: boolean;
  count: number;
  saving: boolean;
  onClose: () => void;
  onAssign: (riderId: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [riderId, setRiderId] = useState('');
  const fetcher = useCallback((signal: AbortSignal) => fetchRiders(search.trim(), signal), [search]);
  const { data: riders, loading, error } = useFetch(fetcher, { enabled: open });
  // Keep the title steady while the sheet slides away after the selection clears.
  const shown = useRef(count);
  if (open) shown.current = count;
  useEffect(() => {
    if (!open) setRiderId('');
  }, [open]);

  return (
    <Sheet open={open} title={`Assign Rider · ${shown.current === 1 ? '1 parcel' : `${shown.current} parcels`}`} onClose={onClose}>
      <Field autoCorrect={false} label="Select rider" onChangeText={setSearch} placeholder="Name or phone" value={search} />
      <View style={styles.box}>
        {loading && !riders ? (
          <View style={{ height: 120 }}>
            <Loading />
          </View>
        ) : error ? (
          <Text style={[styles.muted, { padding: 14 }]}>{error}</Text>
        ) : !riders?.length ? (
          <Text style={[styles.muted, { padding: 14 }]}>No active riders found.</Text>
        ) : (
          <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 280 }}>
            {riders.map((rider, index) => {
              const on = rider.id === riderId;
              return (
                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  key={rider.id}
                  onPress={() => setRiderId(rider.id)}
                  style={[styles.choice, index === 0 && styles.first, { minHeight: 56, gap: 10 }, on && { backgroundColor: colors.primarySoft }]}>
                  <View style={styles.flex}>
                    <Text style={styles.text}>{rider.name}</Text>
                    {rider.phone || rider.location ? <Text style={styles.muted}>{[rider.phone, rider.location].filter(Boolean).join(' · ')}</Text> : null}
                  </View>
                  <Ionicons color={on ? colors.primary : colors.muted} name={on ? 'radio-button-on' : 'radio-button-off'} size={22} />
                </Pressable>
              );
            })}
          </ScrollView>
        )}
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button label="Cancel" onPress={onClose} style={styles.flex} />
        <Button
          label="Assign"
          loading={saving}
          onPress={() => riderId && onAssign(riderId)}
          style={[styles.flex, !riderId && { opacity: 0.5 }]}
          variant="primary"
        />
      </View>
    </Sheet>
  );
}
