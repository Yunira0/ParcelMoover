import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { BottomBar, Bubble, Chip, Loading, Message, MessageInput, Notice, Panel, Row, useDetailHeader } from '@/sales/components/ui';
import { colors, page } from '@/sales/constants/theme';
import { request } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';
import { CATEGORY_LABELS, PRIORITY_LABELS, SUPPORT_STATUS } from '@/sales/lib/support';
import type { TicketDetail } from '@/sales/lib/types';
import { useFetch } from '@/lib/use-fetch';

export default function TicketScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const fetcher = useCallback(
    (signal: AbortSignal) => request<{ data: TicketDetail }>(`/tickets/${id}`, { signal }).then((r) => r.data),
    [id],
  );
  const { data: ticket, error, loading, refreshing, refresh, reload } = useFetch(fetcher);
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);
  const [replyError, setReplyError] = useState('');

  useEffect(() => {
    request(`/notifications/by-tracking/${id}/read`, { method: 'PATCH' }).catch(() => {});
  }, [id]);

  const status = ticket ? (SUPPORT_STATUS[ticket.status] ?? SUPPORT_STATUS.open) : null;
  useDetailHeader(ticket?.subject, ticket?.ticketId, status ? <Chip label={status.label} tone={status.tone} /> : null);

  if (loading && !ticket) return <Loading />;
  if (!ticket) return <Message title="Could not load this ticket" detail={error ?? undefined} onRetry={refresh} />;

  const send = async () => {
    const text = reply.trim();
    if (!text) return;
    setSending(true);
    setReplyError('');
    try {
      await request(`/tickets/${id}/reply`, { method: 'POST', body: { message: text } });
      setReply('');
      await reload();
    } catch (e) {
      setReplyError((e as Error).message);
    } finally {
      setSending(false);
    }
  };

  // The thread only names its author, so a message is "mine" when that name is the signed-in user's.
  const mine = (author: string) => author === user?.fullName;

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90} style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl onRefresh={refresh} refreshing={refreshing} tintColor={colors.primary} />}>
        <Panel>
          <Row label="Category" value={CATEGORY_LABELS[ticket.category] ?? ticket.category} />
          <Row label="Priority" value={PRIORITY_LABELS[ticket.priority]} />
          <Row label="Order" value={ticket.trackingId} />
          <Row label="Created" value={formatDateTime(ticket.createdAt)} />
        </Panel>

        <View style={styles.thread}>
          {ticket.description ? (
            <Bubble meta={`You · ${formatDateTime(ticket.createdAt)}`} mine>
              {ticket.description}
            </Bubble>
          ) : null}
          {ticket.thread.map((entry) => (
            <Bubble
              key={entry.id}
              meta={`${mine(entry.author) ? 'You' : entry.author} · ${formatDateTime(entry.createdAt)}`}
              mine={mine(entry.author)}>
              {entry.message}
            </Bubble>
          ))}
        </View>
      </ScrollView>

      <BottomBar>
        {replyError ? <Notice tone="danger">{replyError}</Notice> : null}
        <MessageInput onChangeText={setReply} onSend={send} placeholder="Reply" sending={sending} value={reply} />
      </BottomBar>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  content: { ...page, gap: 12, padding: 16 },
  thread: { gap: 8 },
});
