import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  Avatar,
  Bubble,
  Button,
  Loading,
  Message,
  MessageInput,
  NoAccess,
  Notice,
  Panel,
  Row,
  StatusChip,
  useDetailHeader,
} from '@/components/ui';
import { colors, page } from '@/constants/theme';
import { request } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { confirm } from '@/lib/confirm';
import { formatDateTime, formatMoney } from '@/lib/format';
import { STATUS_LABELS } from '@/lib/order-status';
import { addOrderRemark, cancelOrder, CANCELLABLE_STATUSES, EDITABLE_STATUSES } from '@/lib/orders';
import type { OrderDetail } from '@/lib/types';
import { useFetch, useReloadOnFocus } from '@/lib/use-fetch';

const SERVICE_LABELS = { home_delivery: 'Home Delivery', branch_delivery: 'Branch Delivery' };
const TYPE_LABELS = { delivery: 'Delivery', exchange: 'Exchange', return: 'Return' };

const newestFirst = (a: { createdAt: string }, b: { createdAt: string }) =>
  new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();

export default function OrderDetailScreen() {
  const router = useRouter();
  const { trackingId } = useLocalSearchParams<{ trackingId: string }>();
  const { can, user } = useAuth();
  const canOrder = can('ORDER_ACCESS');
  const fetcher = useCallback(
    (signal: AbortSignal) =>
      request<{ data: OrderDetail }>(`/orders/track/${encodeURIComponent(trackingId)}`, { signal }).then(
        (response) => response.data,
      ),
    [trackingId],
  );
  const { data: order, error, loading, refreshing, refresh, reload } = useFetch(fetcher, { enabled: canOrder });
  useReloadOnFocus(useCallback(() => {
    if (canOrder) reload();
  }, [canOrder, reload]));

  const [comment, setComment] = useState('');
  const [posting, setPosting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [actionError, setActionError] = useState('');

  useDetailHeader(
    order?.trackingId,
    order ? `Created ${formatDateTime(order.createdAtRaw || order.createdAt)}` : undefined,
    order ? <StatusChip status={order.status} /> : null,
  );

  if (!canOrder) return <NoAccess />;
  if (loading && !order) return <Loading />;
  if (!order) return <Message title="Could not load this order" detail={error ?? undefined} onRetry={refresh} />;

  const history = [...order.statusHistory].sort(newestFirst);
  const canEdit = EDITABLE_STATUSES.includes(order.status);
  const canCancel = CANCELLABLE_STATUSES.includes(order.status);

  const openForm = (mode: 'edit' | 'copy') =>
    router.push({ pathname: '/orders/form', params: { mode, trackingId: order.trackingId } });

  const handleCancel = async () => {
    const yes = await confirm('Cancel this order?', `${order.trackingId} will be cancelled. This cannot be undone here.`, 'Cancel order');
    if (!yes) return;
    setCancelling(true);
    setActionError('');
    try {
      await cancelOrder(order.id);
      await reload();
    } catch (e) {
      setActionError((e as Error).message);
    } finally {
      setCancelling(false);
    }
  };

  const postComment = async () => {
    const text = comment.trim();
    if (!text) return;
    setPosting(true);
    setActionError('');
    try {
      await addOrderRemark(order.id, text);
      setComment('');
      await reload();
    } catch (e) {
      setActionError((e as Error).message);
    } finally {
      setPosting(false);
    }
  };

  const priceLog = order.priceLog ?? [];
  const redirectLog = order.redirectLog ?? [];

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl onRefresh={refresh} refreshing={refreshing} tintColor={colors.primary} />}>
      {actionError ? <Notice tone="danger">{actionError}</Notice> : null}

      <View style={styles.actions}>
        {canEdit ? (
          <View style={styles.action}>
            <Button label="Edit" onPress={() => openForm('edit')} variant="secondary" />
          </View>
        ) : null}
        <View style={styles.action}>
          <Button label="Duplicate order" onPress={() => openForm('copy')} variant="secondary" />
        </View>
      </View>

      {order.riderName ? (
        <Panel title="Rider">
          <View style={styles.who}>
            <Avatar name={order.riderName} />
            <Text style={styles.whoName}>{order.riderName}</Text>
          </View>
        </Panel>
      ) : null}

      <Panel title="Receiver Details">
        <View style={styles.who}>
          <View style={styles.flex}>
            <Text style={styles.whoName}>{order.receiverName}</Text>
            <Text style={styles.muted}>
              {[order.receiverPhone, order.receiverAlternatePhone].filter(Boolean).join(' · ')}
            </Text>
          </View>
          {order.receiverPhone ? <CallButton name={order.receiverName} phone={order.receiverPhone} /> : null}
        </View>
        <Row label="Address" value={order.receiverAddress} />
        <Row label="Destination" value={order.destination} />
      </Panel>

      <Panel title="Order information">
        <Row label="COD amount" value={formatMoney(order.codAmount)} strong />
        {order.collectedAmount ? <Row label="Collected" value={formatMoney(order.collectedAmount)} /> : null}
        <Row label="Delivery Charges" value={formatMoney(order.deliveryCharge)} />
        {order.itemValue ? <Row label="Item value" value={formatMoney(order.itemValue)} /> : null}
        <Row label="Service" value={`${SERVICE_LABELS[order.serviceType]} · ${TYPE_LABELS[order.orderType]}`} />
        <Row label="Weight · Pieces" value={`${order.weightKg ? `${order.weightKg} kg` : '–'} · ${order.pieces}`} />
        <Row label="From" value={order.origin} />
        <Row label="Inside" value={order.packageType} />
        <Row label="Delivery attempts" value={order.attemptCount || null} />
        <Row label="Note" value={order.deliveryInstruction} />
      </Panel>

      <Panel title="Status Timeline" style={styles.history}>
        {history.length === 0 ? <Text style={styles.empty}>No updates yet.</Text> : null}
        {history.map((entry, index) => (
          <View key={entry.id} style={styles.event}>
            <View style={styles.rail}>
              <View style={[styles.dot, index === 0 && styles.dotCurrent]} />
              {index < history.length - 1 ? <View style={styles.line} /> : null}
            </View>
            <View style={styles.eventBody}>
              <Text style={styles.eventTitle}>{STATUS_LABELS[entry.newStatus] ?? entry.newStatus}</Text>
              <Text style={styles.muted}>
                {[entry.riderName, formatDateTime(entry.createdAt)].filter(Boolean).join(' · ')}
              </Text>
              {entry.remarks ? <Text style={styles.eventNote}>{entry.remarks}</Text> : null}
            </View>
          </View>
        ))}
      </Panel>

      <Panel title="Remarks" style={styles.remarks}>
        {order.remarks.map((remark) => {
          const mine = remark.addedBy === user?.fullName;
          return (
            <Bubble key={remark.id} meta={`${mine ? 'You' : remark.addedBy} · ${formatDateTime(remark.createdAt)}`} mine={mine}>
              {remark.remark}
            </Bubble>
          );
        })}
        <MessageInput onChangeText={setComment} onSend={postComment} placeholder="Write a remark" sending={posting} value={comment} />
      </Panel>

      <Panel title="Price Log">
        {priceLog.length === 0 ? <Text style={styles.empty}>No price changes</Text> : null}
        {priceLog.map((log) => (
          <View key={log.id} style={styles.log}>
            <View style={styles.logLine}>
              <Text style={styles.eventTitle}>{log.field === 'cod' ? 'COD amount' : 'Delivery charge'}</Text>
              <Text style={styles.money}>
                {formatMoney(log.oldValue)} → {formatMoney(log.newValue)}
              </Text>
            </View>
            <Text style={styles.muted}>
              {log.changedBy} · {formatDateTime(log.createdAt)}
            </Text>
          </View>
        ))}
      </Panel>

      <Panel title="Redirect / Forward Log">
        {redirectLog.length === 0 ? <Text style={styles.empty}>No redirects or forwards</Text> : null}
        {redirectLog.map((log) => (
          <View key={log.id} style={styles.log}>
            <View style={styles.logLine}>
              <Text style={styles.eventTitle}>
                {log.kind === 'forward' ? 'Forwarded' : 'Redirected'}: {log.fromBranch ?? '–'} → {log.toBranch}
              </Text>
              {log.redirectCharge ? <Text style={styles.money}>+ {formatMoney(log.redirectCharge)}</Text> : null}
            </View>
            <Text style={styles.muted}>
              {log.redirectedBy} · {formatDateTime(log.createdAt)}
            </Text>
          </View>
        ))}
      </Panel>

      {canCancel ? <Button label="Cancel order" loading={cancelling} onPress={handleCancel} variant="danger" /> : null}
    </ScrollView>
  );
}

function CallButton({ name, phone }: { name: string; phone: string }) {
  return (
    <Pressable
      accessibilityLabel={`Call ${name}`}
      accessibilityRole="link"
      onPress={() => Linking.openURL(`tel:${phone}`)}
      style={({ pressed }) => [styles.call, pressed && styles.pressed]}>
      <Ionicons color={colors.primaryText} name="call-outline" size={19} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { ...page, gap: 16, padding: 16 },
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.6 },
  muted: { color: colors.muted, fontSize: 14, fontWeight: '500' },
  empty: { color: colors.muted, fontSize: 14, fontWeight: '500', paddingVertical: 14, textAlign: 'center' },
  actions: { flexDirection: 'row', gap: 8 },
  action: { flex: 1 },
  who: { alignItems: 'center', flexDirection: 'row', gap: 12, paddingVertical: 14 },
  whoName: { color: colors.text, fontSize: 15, fontWeight: '600' },
  call: {
    alignItems: 'center',
    borderColor: colors.border,
    borderRadius: 22,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  event: { flexDirection: 'row', gap: 12 },
  rail: { alignItems: 'center', width: 12 },
  dot: { backgroundColor: colors.border, borderRadius: 6, height: 12, marginTop: 4, width: 12 },
  dotCurrent: { backgroundColor: colors.primary },
  line: { backgroundColor: colors.border, flex: 1, marginTop: 2, width: 2 },
  eventBody: { flex: 1, gap: 2, paddingBottom: 16 },
  eventTitle: { color: colors.text, flexShrink: 1, fontSize: 14, fontWeight: '600' },
  eventNote: { color: colors.text, fontSize: 14, fontWeight: '500' },
  history: { paddingTop: 14 },
  remarks: { gap: 10, paddingVertical: 14 },
  log: { borderTopColor: colors.border, borderTopWidth: 1, gap: 2, paddingVertical: 13 },
  logLine: { flexDirection: 'row', gap: 10, justifyContent: 'space-between' },
  money: { color: colors.text, fontSize: 14, fontVariant: ['tabular-nums'], fontWeight: '600' },
});
