import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text } from 'react-native';

import { Field } from '@/sales/components/form';
import { Button, Card, Chip, Loading, Message, Notice, Row } from '@/sales/components/ui';
import { colors, page } from '@/sales/constants/theme';
import { request } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { addOrderRemark } from '@/sales/lib/orders';
import { SUPPORT_STATUS } from '@/sales/lib/support';
import type { RemarkDetail, SupportStatus } from '@/sales/lib/types';
import { useFetch } from '@/lib/use-fetch';

const setRemarkStatus = (id: string, status: SupportStatus) =>
  request(`/remarks/${id}/status`, { method: 'PATCH', body: { status } });

export default function RemarkScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const fetcher = useCallback(
    (signal: AbortSignal) => request<{ data: RemarkDetail }>(`/remarks/${id}`, { signal }).then((r) => r.data),
    [id],
  );
  const { data: remark, error, loading, refreshing, refresh, reload } = useFetch(fetcher);
  // Opening an unopened remark acknowledges it, the same as on the dashboard.
  // Kept out of the fetcher so a refresh never performs a write, and the chip
  // only flips once the server has actually accepted the change.
  const [acknowledged, setAcknowledged] = useState(false);
  useEffect(() => {
    if (!remark || remark.status !== 'pending' || acknowledged) return;
    let cancelled = false;
    setRemarkStatus(id, 'open')
      .then(() => {
        if (!cancelled) setAcknowledged(true);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [acknowledged, id, remark]);
  const [reply, setReply] = useState('');
  const [working, setWorking] = useState(false);
  const [actionError, setActionError] = useState('');

  if (loading && !remark) return <Loading />;
  if (!remark) return <Message title="Could not load this remark" detail={error ?? undefined} onRetry={refresh} />;

  const status = SUPPORT_STATUS[acknowledged && remark.status === 'pending' ? 'open' : remark.status] ?? SUPPORT_STATUS.open;

  const run = async (action: () => Promise<unknown>) => {
    setWorking(true);
    setActionError('');
    try {
      await action();
      await reload();
    } catch (e) {
      setActionError((e as Error).message);
    } finally {
      setWorking(false);
    }
  };

  const send = () =>
    run(async () => {
      // Attaches to this thread's root, and replying resolves the remark.
      await addOrderRemark(remark.parcelId, reply.trim(), remark.id);
      await setRemarkStatus(remark.id, 'closed');
      setReply('');
    });

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl onRefresh={refresh} refreshing={refreshing} tintColor={colors.primary} />}>
      <Card style={styles.summary}>
        <Text
          accessibilityRole="link"
          onPress={() => router.push({ pathname: '/sales/orders/[trackingId]', params: { trackingId: remark.trackingId } })}
          style={styles.tracking}>
          {remark.trackingId}
        </Text>
        <Chip label={status.label} tone={status.tone} />
        <Row label="Customer" value={remark.receiverName} />
        <Row label="Phone" value={remark.receiverPhone} />
      </Card>

      {remark.thread.map((entry) => (
        <Card key={entry.id} style={styles.entry}>
          {entry.parentSnippet ? (
            <Text numberOfLines={2} style={styles.muted}>
              Replying to {entry.parentAuthor}: {entry.parentSnippet}
            </Text>
          ) : null}
          <Text style={styles.message}>{entry.remark}</Text>
          <Text style={styles.muted}>
            {entry.addedBy}, {formatDateTime(entry.createdAt)}
          </Text>
        </Card>
      ))}

      {actionError ? <Notice tone="danger">{actionError}</Notice> : null}
      <Field label="Reply" multiline onChangeText={setReply} value={reply} />
      <Button disabled={!reply.trim()} label="Send and close" loading={working} onPress={send} />
      {remark.status === 'closed' ? (
        <Button disabled={working} label="Reopen" onPress={() => run(() => setRemarkStatus(remark.id, 'open'))} variant="secondary" />
      ) : (
        <Button disabled={working} label="Mark as Done" onPress={() => run(() => setRemarkStatus(remark.id, 'closed'))} variant="secondary" />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { ...page, gap: 12, padding: 16 },
  summary: { gap: 6 },
  tracking: { color: colors.primaryText, fontSize: 16, fontWeight: '700' },
  entry: { gap: 6 },
  message: { color: colors.text, fontSize: 14, fontWeight: '500', lineHeight: 21 },
  muted: { color: colors.muted, fontSize: 13, fontWeight: '500' },
});
