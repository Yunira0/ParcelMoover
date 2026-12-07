import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { mono } from '@/lib/format';

import { StatusChange } from '@/hub/components/StatusChange';
import { Box, Checkbox, Header, HeaderIcon, Message, Pill, styles } from '@/hub/components/ui';
import { colors, tones } from '@/hub/constants/theme';
import { STATUS_LABELS, STATUS_TONES } from '@/hub/lib/parcels';
import { useScan } from '@/hub/lib/scan';
import type { Parcel, ParcelStatus } from '@/hub/lib/types';

export default function ScannedScreen() {
  const router = useRouter();
  const scan = useScan();
  const [selected, setSelected] = useState<string[]>([]);
  const [done, setDone] = useState('');

  const groups = new Map<ParcelStatus, Parcel[]>();
  for (const parcel of scan.parcels) groups.set(parcel.status, [...(groups.get(parcel.status) ?? []), parcel]);

  const chosen = scan.parcels.filter((p) => selected.includes(p.id));
  // Only parcels in the same status can move together.
  const from = chosen[0]?.status;

  const toggle = (parcel: Parcel) => {
    setDone('');
    setSelected((current) => {
      if (current.includes(parcel.id)) return current.filter((id) => id !== parcel.id);
      const keep = current.filter((id) => scan.parcels.find((p) => p.id === id)?.status === parcel.status);
      return [...keep, parcel.id];
    });
  };

  const selectGroup = (items: Parcel[]) => {
    setDone('');
    const all = items.every((p) => selected.includes(p.id));
    setSelected(all ? [] : items.map((p) => p.id));
  };

  return (
    <View style={styles.screen}>
      <Header back right={<HeaderIcon icon="scan-outline" label="Scan more" onPress={() => router.back()} />} title={`Scanned · ${scan.parcels.length}`} />
      {!scan.parcels.length ? (
        <Message text={done || 'Nothing scanned.'} />
      ) : (
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {done ? <Text style={[styles.text, { color: tones.success.text }]}>{done}</Text> : null}
          {[...groups].map(([status, items]) => {
            const all = items.every((p) => selected.includes(p.id));
            return (
              <View key={status} style={{ gap: 8 }}>
                <View style={[styles.between, { alignItems: 'center', marginTop: 6 }]}>
                  <Pill label={`${STATUS_LABELS[status]} · ${items.length}`} tone={STATUS_TONES[status]} />
                  <Pressable accessibilityRole="button" hitSlop={6} onPress={() => selectGroup(items)}>
                    <Text style={{ color: colors.primaryText, fontSize: 14, fontWeight: '700' }}>{all ? 'Clear' : 'Select all'}</Text>
                  </Pressable>
                </View>
                <Box>
                  {items.map((parcel, index) => {
                    const on = selected.includes(parcel.id);
                    return (
                      <Pressable
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: on }}
                        key={parcel.id}
                        onPress={() => toggle(parcel)}
                        style={[styles.listRow, index === 0 && styles.first, { alignItems: 'center', flexDirection: 'row', gap: 12 }]}>
                        <Checkbox on={on} />
                        <View style={styles.flex}>
                          <Text style={[styles.text, { fontFamily: mono, fontWeight: '600' }]}>{parcel.trackingId}</Text>
                          <Text numberOfLines={1} style={styles.muted}>
                            {[parcel.receiverName, parcel.destination].filter(Boolean).join(' · ')}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </Box>
              </View>
            );
          })}

          {from ? (
            <StatusChange
              from={from}
              heading={`Next status · ${chosen.length} ${chosen.length === 1 ? 'parcel' : 'parcels'}`}
              ids={chosen.map((p) => p.id)}
              onDone={(to) => {
                const n = chosen.length;
                scan.remove(chosen.map((p) => p.id));
                setSelected([]);
                setDone(`${n === 1 ? '1 parcel' : `${n} parcels`} moved to ${STATUS_LABELS[to]}`);
              }}
            />
          ) : (
            <Text style={styles.muted}>Select parcels to change their status.</Text>
          )}
        </ScrollView>
      )}
    </View>
  );
}
