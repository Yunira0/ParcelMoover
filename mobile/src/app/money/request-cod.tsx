import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Field } from '@/components/form';
import { Button, Card, Chip, Loading, Message, NoAccess, Notice, Panel, Row, SectionTitle } from '@/components/ui';
import { colors, page, type Tone } from '@/constants/theme';
import { request } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { SETTLEMENT_STATUS } from '@/lib/billing';
import { confirm } from '@/lib/confirm';
import { formatDate, formatMoney } from '@/lib/format';
import type { BankDetails, CodRequest, CodRequestStatus } from '@/lib/types';
import { useFetch } from '@/lib/use-fetch';

const STATUS: Record<CodRequestStatus, { label: string; tone: Tone }> = {
  open: { label: 'Open', tone: 'info' },
  in_progress: { label: 'In progress', tone: 'warning' },
  settled: { label: 'Settled', tone: 'success' },
  rejected: { label: 'Rejected', tone: 'danger' },
};

const isLive = (request: CodRequest) => request.status === 'open' || request.status === 'in_progress';

export default function RequestCodScreen() {
  const { can } = useAuth();
  const fetcher = useCallback(async (signal: AbortSignal) => {
    const [requests, bank] = await Promise.all([
      request<{ data: CodRequest[] }>('/cod-settlement-requests', { params: { pageSize: 50 }, signal }),
      request<{ data: BankDetails }>('/cod-settlement-requests/registered-bank', { signal }),
    ]);
    return { requests: requests.data, bank: bank.data };
  }, []);
  const { data, error, loading, refreshing, refresh, reload } = useFetch(fetcher);

  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [sent, setSent] = useState(false);

  if (!can('FINANCE_ACCESS')) return <NoAccess />;
  if (loading && !data) return <Loading />;
  if (!data) return <Message title="Could not load COD requests" detail={error ?? undefined} onRetry={refresh} />;

  const live = data.requests.find(isLive);
  const hasBank = Boolean(data.bank.bankName && data.bank.accountNumber && data.bank.accountName);

  const submit = async () => {
    const yes = await confirm(
      'Request COD payout?',
      `It will be paid to ${data.bank.bankName}, ${data.bank.accountNumber}.`,
      'Send request',
    );
    if (!yes) return;
    setSubmitting(true);
    setFormError('');
    try {
      await request('/cod-settlement-requests', {
        method: 'POST',
        body: { ...data.bank, ...(note.trim() ? { note: note.trim() } : {}) },
      });
      setNote('');
      setSent(true);
      await reload();
    } catch (e) {
      setFormError((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl onRefresh={refresh} refreshing={refreshing} tintColor={colors.primary} />}>
      {sent ? <Notice tone="success">Your request has been sent.</Notice> : null}
      {formError ? <Notice tone="danger">{formError}</Notice> : null}

      {live ? (
        <Notice tone="info">{`Request ${live.requestNo} is still being handled. You can send another once it closes.`}</Notice>
      ) : !hasBank ? (
        <Notice tone="warning">There are no bank details on your profile to pay into. Contact Parcel Moover to add them.</Notice>
      ) : (
        <Panel title="New request" style={styles.form}>
          <View>
            <Row label="Bank" value={data.bank.bankName} />
            <Row label="Account number" value={data.bank.accountNumber} />
            <Row label="Account name" value={data.bank.accountName} />
          </View>
          <Field label="Note (optional)" multiline onChangeText={setNote} value={note} />
          <Button label="Request COD" loading={submitting} onPress={submit} />
        </Panel>
      )}

      <SectionTitle>Your requests</SectionTitle>
      {data.requests.length === 0 ? <Text style={styles.muted}>No requests yet.</Text> : null}
      {data.requests.map((item) => {
        const status = STATUS[item.status];
        return (
          <Card key={item.id} style={styles.item}>
            <View style={styles.top}>
              <Text style={styles.id}>{item.requestNo}</Text>
              <Chip label={status.label} tone={status.tone} />
            </View>
            <Row label="Raised" value={formatDate(item.createdAt)} />
            {item.amountSnapshot !== null ? <Row label="Balance when asked" value={formatMoney(item.amountSnapshot)} /> : null}
            <Row label="Account" value={`${item.bankName}, ${item.accountNumber}`} />
            <Row label="Statement" value={item.settlementStatementId} />
            {item.settlementStatus ? <Row label="Payment" value={SETTLEMENT_STATUS[item.settlementStatus]?.label} /> : null}
            <Row label="Your note" value={item.note} />
            <Row label="Our reply" value={item.decisionNote} />
          </Card>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { ...page, gap: 12, padding: 16 },
  form: { gap: 12, paddingBottom: 12 },
  item: { gap: 2 },
  top: { alignItems: 'center', flexDirection: 'row', gap: 10, justifyContent: 'space-between', marginBottom: 4 },
  id: { color: colors.primaryText, flex: 1, fontSize: 14, fontWeight: '600' },
  muted: { color: colors.muted, fontSize: 14, fontWeight: '500' },
});
