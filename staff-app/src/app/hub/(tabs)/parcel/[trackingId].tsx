import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { StatusChange } from '@/hub/components/StatusChange';
import { Box, Header, Heading, Loading, Message, Pill, styles } from '@/hub/components/ui';
import { colors, tones } from '@/hub/constants/theme';
import { fetchParcel, STATUS_LABELS, STATUS_TONES } from '@/hub/lib/parcels';
import type { ParcelStatus } from '@/hub/lib/types';
import { useFetch } from '@/lib/use-fetch';

export default function ParcelScreen() {
  const { trackingId } = useLocalSearchParams<{ trackingId: string }>();
  const fetcher = useCallback((signal: AbortSignal) => fetchParcel(trackingId, signal), [trackingId]);
  const { data: parcel, error, loading, refreshing, refresh, reload } = useFetch(fetcher);
  const [changed, setChanged] = useState<ParcelStatus | null>(null);

  return (
    <View style={styles.screen}>
      <Header back subtitle={parcel?.orderNumber ? `Order #${parcel.orderNumber}` : undefined} title={trackingId} />
      {loading && !parcel ? (
        <Loading />
      ) : error && !parcel ? (
        <Message onRetry={reload} text={error} />
      ) : parcel ? (
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl onRefresh={refresh} refreshing={refreshing} />}>
          <Pill label={STATUS_LABELS[parcel.status] ?? parcel.status} tone={STATUS_TONES[parcel.status]} />

          <Heading>Receiver</Heading>
          <Contact address={parcel.receiverAddress ?? parcel.destination} name={parcel.receiverName} phone={parcel.receiverPhone} />

          <Heading>Vendor</Heading>
          <Contact address={parcel.senderAddress ?? parcel.origin} name={parcel.vendorName ?? parcel.senderName} phone={parcel.senderPhone} />

          {changed ? (
            <Text style={[styles.text, { color: tones.success.text }]}>Status changed to {STATUS_LABELS[changed]}</Text>
          ) : null}

          <StatusChange
            from={parcel.status}
            heading="Next status"
            ids={[parcel.id]}
            key={parcel.status}
            onDone={(to) => {
              setChanged(to);
              reload();
            }}
          />
        </ScrollView>
      ) : null}
    </View>
  );
}

function Contact({ name, phone, address }: { name: string; phone?: string; address?: string }) {
  return (
    <Box style={{ alignItems: 'center', flexDirection: 'row', gap: 12, padding: 14 }}>
      <View style={[styles.flex, { gap: 2 }]}>
        <Text style={styles.text}>{name}</Text>
        {phone ? <Text style={[styles.text, { fontVariant: ['tabular-nums'] }]}>{phone}</Text> : null}
        {address ? <Text numberOfLines={2} style={styles.muted}>{address}</Text> : null}
      </View>
      {phone ? (
        <Pressable
          accessibilityLabel={`Call ${name}`}
          accessibilityRole="button"
          onPress={() => Linking.openURL(`tel:${phone}`)}
          style={({ pressed }) => [{ alignItems: 'center', borderColor: colors.border, borderRadius: 22, borderWidth: 1, height: 44, justifyContent: 'center', width: 44 }, pressed && styles.pressed]}>
          <Ionicons color={colors.primaryText} name="call-outline" size={20} />
        </Pressable>
      ) : null}
    </Box>
  );
}
