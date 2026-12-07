import * as Haptics from 'expo-haptics';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Linking, Platform, RefreshControl, ScrollView, Text, View } from 'react-native';

import { Box, Button, Chip, Choices, Field, Header, Loading, Message, Row, Sheet, styles } from '@/rider/components/ui';
import { colors, tones, type Tone } from '@/rider/constants/theme';
import { useAuth } from '@/lib/auth';
import { formatMoney } from '@/lib/format';
import {
  FAILED_DELIVERY_REASONS,
  FAILED_PICKUP_REASONS,
  fetchParcel,
  logCall,
  newIdempotencyKey,
  STATUS_LABELS,
  updateStatus,
} from '@/rider/lib/parcels';
import type { ParcelStatus } from '@/rider/lib/types';
import { useFetch } from '@/lib/use-fetch';

const STATUS_TONE: Partial<Record<ParcelStatus, Tone>> = {
  sent_for_delivery: 'info',
  rider_assigned: 'info',
  delivered: 'success',
  picked_up: 'success',
  returned_to_vendor: 'success',
  partially_delivered: 'warning',
  failed_delivery: 'danger',
  failed_pickup: 'danger',
};

const DONE_MESSAGE: Partial<Record<ParcelStatus, string>> = {
  picked_up: 'Marked picked up',
  delivered: 'Marked delivered',
  partially_delivered: 'Marked part delivered',
  failed_delivery: 'Marked failed delivery',
  failed_pickup: 'Marked failed pickup',
  sent_for_delivery: 'Delivery started',
  rider_assigned: 'Pickup started',
  pickup_ordered: 'Sent back to the office',
};

type SheetName = 'failed' | 'part' | 'exchange' | null;

export default function ParcelScreen() {
  const { trackingId } = useLocalSearchParams<{ trackingId: string }>();
  const { user } = useAuth();
  const fetcher = useCallback((signal: AbortSignal) => fetchParcel(trackingId, signal), [trackingId]);
  const { data: parcel, error, loading, refreshing, refresh, reload } = useFetch(fetcher);

  const [sheet, setSheet] = useState<SheetName>(null);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [collected, setCollected] = useState('');
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState('');
  const [done, setDone] = useState('');
  // One key per attempted status, so a retry after a dropped connection can't apply twice.
  const keys = useRef<Partial<Record<ParcelStatus, string>>>({});

  if (loading && !parcel) return <Screen><Loading /></Screen>;
  if (!parcel) return <Screen><Message text={error ?? 'Could not load this parcel.'} onRetry={refresh} /></Screen>;

  const isPickup = ['rider_assigned', 'failed_pickup', 'picked_up'].includes(parcel.status);
  const failedReasons = isPickup ? FAILED_PICKUP_REASONS : FAILED_DELIVERY_REASONS;

  const openSheet = (name: SheetName) => {
    setReason(name === 'failed' ? failedReasons[0] : '');
    setNote('');
    setCollected('');
    setActionError('');
    setSheet(name);
  };

  const apply = async (status: ParcelStatus, extra: Parameters<typeof updateStatus>[3] = {}) => {
    setSaving(true);
    setActionError('');
    keys.current[status] ??= newIdempotencyKey();
    try {
      await updateStatus(parcel, status, keys.current[status]!, extra);
      delete keys.current[status];
      if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setSheet(null);
      setDone(DONE_MESSAGE[status] ?? 'Saved');
      await reload();
    } catch (e) {
      setActionError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const saveFailed = () => {
    const remarks = reason === 'Other' ? note.trim() : [reason, note.trim()].filter(Boolean).join('. ');
    if (!remarks) return setActionError('Write what happened.');
    apply(isPickup ? 'failed_pickup' : 'failed_delivery', { remarks });
  };

  const savePart = () => {
    const amount = Number(collected.replace(/,/g, ''));
    if (!collected.trim() || !Number.isFinite(amount) || amount < 0) return setActionError('Enter the amount you collected.');
    if (!note.trim()) return setActionError('Write what was returned.');
    apply('partially_delivered', { codCollected: amount, remarks: note.trim() });
  };

  const deliver = () => (parcel.orderType === 'exchange' ? openSheet('exchange') : apply('delivered'));

  const call = () => {
    if (user) logCall(parcel, user.fullName);
    Linking.openURL(`tel:${isPickup ? parcel.senderPhone : parcel.receiverPhone}`);
  };
  const map = () => {
    const place = isPickup ? parcel.senderAddress || parcel.origin : parcel.receiverAddress || parcel.destination;
    Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`);
  };

  const tone = STATUS_TONE[parcel.status] ?? 'neutral';

  return (
    <Screen
      title={parcel.trackingId}
      right={<Chip label={STATUS_LABELS[parcel.status] ?? parcel.status} tone={tone} />}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl onRefresh={refresh} refreshing={refreshing} tintColor={colors.primary} />}>
        {done ? <Notice tone="success" text={done} /> : null}
        {actionError && !sheet ? <Notice tone="danger" text={actionError} /> : null}

        <Box>
          <View style={[styles.listRow, styles.first]}>
            <Text style={[styles.text, { fontSize: 16, fontWeight: '600' }]}>{isPickup ? parcel.vendorName || parcel.senderName : parcel.receiverName}</Text>
            <Text style={styles.muted}>{isPickup ? parcel.senderAddress || parcel.origin : parcel.receiverAddress || parcel.destination}</Text>
          </View>
          {!isPickup ? <Row label="Collect" strong value={parcel.codAmount ? formatMoney(parcel.codAmount) : 'Prepaid'} /> : null}
          {!isPickup ? <Row label="From" value={parcel.vendorName || parcel.senderName} /> : null}
          <Row label="Note" value={parcel.deliveryInstruction} />
          {parcel.orderType === 'exchange' ? <Row label="Type" value="Exchange" /> : null}
        </Box>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button icon="call-outline" label="Call" onPress={call} style={styles.flex} />
          <Button icon="location-outline" label="Map" onPress={map} style={styles.flex} />
        </View>

        {parcel.status === 'sent_for_delivery' ? (
          <>
            <Button icon="checkmark" label="Delivered" loading={saving && !sheet} onPress={deliver} variant="primary" />
            <Button icon="cube-outline" label="Part delivered" onPress={() => openSheet('part')} />
            <Button icon="close-circle-outline" label="Failed delivery" onPress={() => openSheet('failed')} style={{ marginTop: 20 }} variant="danger" />
          </>
        ) : null}
        {parcel.status === 'rider_assigned' ? (
          <>
            <Button icon="checkmark" label="Picked up" loading={saving} onPress={() => apply('picked_up')} variant="primary" />
            <Button icon="close-circle-outline" label="Failed pickup" onPress={() => openSheet('failed')} style={{ marginTop: 20 }} variant="danger" />
          </>
        ) : null}
        {parcel.status === 'failed_delivery' || parcel.status === 'ready_to_deliver' ? (
          <Button label="Start delivery" loading={saving} onPress={() => apply('sent_for_delivery')} variant="primary" />
        ) : null}
        {parcel.status === 'failed_pickup' ? (
          <>
            <Button label="Start pickup again" loading={saving} onPress={() => apply('rider_assigned')} variant="primary" />
            <Button label="Return to office" onPress={() => apply('pickup_ordered')} />
          </>
        ) : null}
      </ScrollView>

      <Sheet open={sheet === 'failed'} title={isPickup ? "Why couldn't you pick up?" : "Why couldn't you deliver?"} onClose={() => setSheet(null)}>
        <Choices onChange={setReason} options={failedReasons} value={reason} />
        <Field label={reason === 'Other' ? 'What happened?' : 'Note (optional)'} onChangeText={setNote} value={note} />
        <SheetActions error={actionError} onCancel={() => setSheet(null)} onSave={saveFailed} saving={saving} />
      </Sheet>

      <Sheet open={sheet === 'part'} title="Part delivered" onClose={() => setSheet(null)}>
        <Field keyboardType="decimal-pad" label="Amount collected (Rs)" onChangeText={setCollected} value={collected} />
        <Field label="What was returned?" onChangeText={setNote} value={note} />
        <SheetActions error={actionError} onCancel={() => setSheet(null)} onSave={savePart} saving={saving} />
      </Sheet>

      <Sheet open={sheet === 'exchange'} title="Exchange parcel" onClose={() => setSheet(null)}>
        <Text style={styles.text}>Did you get the exchange parcel from the customer? You take it back to the vendor.</Text>
        <SheetActions
          error={actionError}
          onCancel={() => setSheet(null)}
          onSave={() => apply('delivered', { exchangeReturnReceived: true })}
          saveLabel="Yes, I have it"
          saving={saving}
        />
      </Sheet>
    </Screen>
  );
}

function Screen({ title = 'Parcel', right, children }: { title?: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <View style={styles.screen}>
      <Header back right={right} title={title} />
      {children}
    </View>
  );
}

function Notice({ tone, text }: { tone: Tone; text: string }) {
  return (
    <View accessibilityLiveRegion="polite" style={{ backgroundColor: tones[tone].background, borderRadius: 4, padding: 12 }}>
      <Text style={{ color: tones[tone].text, fontSize: 14, fontWeight: '500' }}>{text}</Text>
    </View>
  );
}

function SheetActions({ onCancel, onSave, saving, error, saveLabel = 'Save' }: { onCancel: () => void; onSave: () => void; saving: boolean; error: string; saveLabel?: string }) {
  return (
    <>
      {error ? <Text style={{ color: tones.danger.text, fontSize: 13 }}>{error}</Text> : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button label="Cancel" onPress={onCancel} style={styles.flex} />
        <Button label={saveLabel} loading={saving} onPress={onSave} style={styles.flex} variant="primary" />
      </View>
    </>
  );
}
