import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';

import { Field, FieldLabel } from '@/components/form';
import { BottomBar, Button, Card, NoAccess, Notice, Pills } from '@/components/ui';
import { colors, page } from '@/constants/theme';
import { request } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { PRIORITY_LABELS } from '@/lib/support';
import type { TicketPriority } from '@/lib/types';

// COD settlement and return requests can't be raised as tickets, same as the dashboard.
const CATEGORIES = [
  { key: 'pickup', label: 'Pickup' },
  { key: 'delivery', label: 'Delivery' },
  { key: 'loss_and_damage', label: 'Loss & Damage' },
  { key: 'general', label: 'General' },
] as const;

const PRIORITIES = (Object.keys(PRIORITY_LABELS) as TicketPriority[]).map((key) => ({ key, label: PRIORITY_LABELS[key] }));

const PICKUP_DAYS = [
  { key: 'today', label: 'Today' },
  { key: 'tomorrow', label: 'Tomorrow' },
] as const;

type PickupSlot = { id: string; label: string; cutoffMinutes: number };

const nepalMinutes = () => {
  const now = new Date(Date.now() + (5 * 60 + 45) * 60 * 1000);
  return now.getUTCHours() * 60 + now.getUTCMinutes();
};

export default function NewTicketScreen() {
  const router = useRouter();
  const { can } = useAuth();
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]['key']>('pickup');
  const [priority, setPriority] = useState<TicketPriority>('medium');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [orderIds, setOrderIds] = useState('');
  const [parcels, setParcels] = useState('');
  const [slots, setSlots] = useState<PickupSlot[]>([]);
  const [slotId, setSlotId] = useState('');
  const [day, setDay] = useState<'today' | 'tomorrow'>('today');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    request<{ data: PickupSlot[] }>('/pickup-time-slots')
      .then((response) => setSlots(response.data))
      .catch(() => {});
  }, []);

  // Today's slots close at their cutoff; once all have, only tomorrow is left.
  const now = nepalMinutes();
  const todayOpen = slots.some((slot) => now < slot.cutoffMinutes);
  const pickupDay = day === 'today' && slots.length > 0 && !todayOpen ? 'tomorrow' : day;
  const availableSlots = pickupDay === 'today' ? slots.filter((slot) => now < slot.cutoffMinutes) : slots;

  const buildPayload = () => {
    if (!description.trim()) return { error: 'Please fill in all fields.' };

    if (category === 'general') {
      if (!subject.trim()) return { error: 'Please fill in all fields.' };
      return { payload: { category, priority, subject: subject.trim(), description: description.trim() } };
    }

    if (category === 'pickup') {
      const slot = availableSlots.find((item) => item.id === slotId);
      if (!(Number(parcels) > 0) || !slot) return { error: 'Please fill in all fields.' };
      const dayLabel = pickupDay === 'tomorrow' ? 'Tomorrow' : 'Today';
      return {
        payload: {
          category,
          subject: 'Pickup request',
          description: `No. of parcels: ${parcels.trim()}\nPickup date: ${dayLabel}\nPickup time: ${slot.label}\n\n${description.trim()}`,
        },
      };
    }

    const ids = orderIds.split(/[\s,]+/).filter(Boolean);
    if (ids.length === 0) return { error: 'Add at least one order ID.' };
    const label = category === 'delivery' ? 'Delivery issue' : 'Loss & damage';
    return {
      payload: {
        category,
        priority,
        subject: `${label} — ${ids.length} order${ids.length === 1 ? '' : 's'}`,
        description: `Order IDs: ${ids.join(', ')}\n\n${description.trim()}`,
      },
    };
  };

  const submit = async () => {
    setError('');
    const result = buildPayload();
    if (!result.payload) {
      setError(result.error ?? '');
      return;
    }
    setSubmitting(true);
    try {
      await request('/tickets', { method: 'POST', body: result.payload });
      router.back();
    } catch (e) {
      setError((e as Error).message);
      setSubmitting(false);
    }
  };

  if (!can('TICKETS_ACCESS')) return <NoAccess />;

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90} style={styles.flex}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.group}>
          <FieldLabel>Category</FieldLabel>
          <Pills onChange={setCategory} options={CATEGORIES} value={category} />
        </View>

        {category !== 'pickup' ? (
          <>
            <View style={styles.group}>
              <FieldLabel>Priority</FieldLabel>
              <Pills onChange={setPriority} options={PRIORITIES} value={priority} />
            </View>
          </>
        ) : null}

        {category === 'general' ? <Field label="Subject" onChangeText={setSubject} value={subject} /> : null}

        {category === 'pickup' ? (
          <Card style={styles.card}>
            <Field keyboardType="number-pad" label="Number of parcels" onChangeText={setParcels} value={parcels} />
            <View style={styles.group}>
              <FieldLabel>Pickup day</FieldLabel>
              <Pills
                onChange={(key) => {
                  setDay(key);
                  setSlotId('');
                }}
                options={slots.length > 0 && !todayOpen ? PICKUP_DAYS.slice(1) : PICKUP_DAYS}
                value={pickupDay}
              />
            </View>
            <View style={styles.group}>
              <FieldLabel>Pickup time</FieldLabel>
              <Pills
                onChange={setSlotId}
                options={availableSlots.map((slot) => ({ key: slot.id, label: slot.label }))}
                value={slotId}
              />
            </View>
          </Card>
        ) : null}

        {category === 'delivery' || category === 'loss_and_damage' ? (
          <Field
            autoCapitalize="characters"
            autoCorrect={false}
            hint="Separate with commas or spaces"
            label="Order IDs"
            multiline
            onChangeText={setOrderIds}
            value={orderIds}
          />
        ) : null}

        <Field label="Details" multiline onChangeText={setDescription} value={description} />

        {error ? <Notice tone="danger">{error}</Notice> : null}
      </ScrollView>
      <BottomBar>
        <Button label="Create ticket" loading={submitting} onPress={submit} />
      </BottomBar>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { backgroundColor: colors.background, flex: 1 },
  content: { ...page, gap: 14, padding: 16 },
  group: { gap: 6 },
  card: { gap: 14 },
});
