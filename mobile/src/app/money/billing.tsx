import * as DocumentPicker from 'expo-document-picker';
import { Image } from 'expo-image';
import { useCallback, useState } from 'react';
import { Platform, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Field } from '@/components/form';
import { Button, Card, Chip, Loading, Message, NoAccess, Notice, Panel, Row, SectionTitle } from '@/components/ui';
import { colors, page, type Tone } from '@/constants/theme';
import { API_URL, authHeaders, request } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { billingNotice } from '@/lib/billing';
import { confirm } from '@/lib/confirm';
import { formatDate, formatMoney } from '@/lib/format';
import type { BillingStatus, PageMeta, VendorPayment } from '@/lib/types';
import { useFetch, useList } from '@/lib/use-fetch';

const STATUS: Record<VendorPayment['status'], { label: string; tone: Tone }> = {
  pending: { label: 'Awaiting verification', tone: 'warning' },
  verified: { label: 'Verified', tone: 'success' },
  rejected: { label: 'Rejected', tone: 'danger' },
};

const MAX_PROOF_BYTES = 5 * 1024 * 1024;

export default function BillingScreen() {
  const { can } = useAuth();
  const fetchStatus = useCallback(
    (signal: AbortSignal) => request<{ data: BillingStatus }>('/billing/status', { signal }).then((r) => r.data),
    [],
  );
  const statusQuery = useFetch(fetchStatus);

  const fetchPayments = useCallback(
    (page: number, signal: AbortSignal) =>
      request<{ data: VendorPayment[]; meta: PageMeta }>('/billing/payments', {
        params: { page, pageSize: 25 },
        signal,
      }),
    [],
  );
  const payments = useList<VendorPayment, { data: VendorPayment[]; meta: PageMeta }>(fetchPayments);

  const [amount, setAmount] = useState<string | null>(null);
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [proof, setProof] = useState<DocumentPicker.DocumentPickerAsset | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [sent, setSent] = useState(false);

  const refresh = () => {
    statusQuery.refresh();
    payments.refresh();
  };
  const reload = async () => {
    await Promise.all([statusQuery.reload(), payments.reload()]);
  };
  const refreshing = statusQuery.refreshing || payments.refreshing;

  if (!can('FINANCE_ACCESS')) return <NoAccess />;
  if (statusQuery.loading && !statusQuery.data) return <Loading />;
  if (!statusQuery.data) {
    return <Message title="Could not load billing" detail={statusQuery.error ?? undefined} onRetry={refresh} />;
  }

  const status = statusQuery.data;
  const notice = billingNotice(status);
  const owed = Math.max(0, -status.balance);
  // What the vendor most likely wants to pay: enough to lift a block, or all that's due.
  const suggested = status.state === 'ok' ? '' : (status.state === 'blocked' ? status.amountToClearBlock : owed).toFixed(2);
  const amountValue = amount ?? suggested;

  const pickProof = async () => {
    const result = await DocumentPicker.getDocumentAsync({
      type: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
      copyToCacheDirectory: true,
    });
    if (result.canceled) return;
    const file = result.assets[0];
    if (file.size && file.size > MAX_PROOF_BYTES) {
      setFormError('That file is over 5 MB. Choose a smaller one.');
      return;
    }
    setFormError('');
    setProof(file);
  };

  const submit = async () => {
    setFormError('');
    setSent(false);
    const parsed = Number(amountValue);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setFormError('Enter the amount you paid.');
      return;
    }
    if (!proof) {
      setFormError('Attach the payment screenshot.');
      return;
    }
    const yes = await confirm('Submit this payment?', `You paid ${formatMoney(parsed)}. Our team checks it before it is credited.`, 'Submit');
    if (!yes) return;

    const form = new FormData();
    form.append('amount', String(parsed));
    if (reference.trim()) form.append('reference', reference.trim());
    if (note.trim()) form.append('note', note.trim());
    if (Platform.OS === 'web' && proof.file) {
      form.append('proof', proof.file);
    } else {
      form.append('proof', { uri: proof.uri, name: proof.name, type: proof.mimeType ?? 'application/octet-stream' } as unknown as Blob);
    }

    setSubmitting(true);
    try {
      await request('/billing/payments', { method: 'POST', body: form });
      setAmount(null);
      setReference('');
      setNote('');
      setProof(null);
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
      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}

      <Panel title="Account balance">
        <Row label="COD collected" value={formatMoney(status.codCollected)} />
        <Row label="Delivery charges" value={`- ${formatMoney(status.deliveryCharges)}`} />
        <Row
          label="COD paid out to you"
          value={`${status.payouts >= 0 ? '-' : '+'} ${formatMoney(Math.abs(status.payouts))}`}
        />
        <Row label="Your payments" value={`+ ${formatMoney(status.paymentsReceived)}`} />
        <Row
          label={owed > 0 ? 'Due delivery charge' : 'Balance in your favour'}
          strong
          value={formatMoney(owed > 0 ? owed : status.balance)}
        />
        <Row label="Credit limit" value={formatMoney(status.creditLimit)} />
        {status.pendingPaymentAmount > 0 ? (
          <Row label="Submitted, not checked yet" value={formatMoney(status.pendingPaymentAmount)} />
        ) : null}
      </Panel>

      <Panel title="Pay delivery charges" style={styles.form}>
        {status.paymentQrPath ? (
          <Image
            accessibilityLabel="Scan to pay with Fonepay"
            contentFit="contain"
            source={{
              uri: `${API_URL}/billing/qr?v=${encodeURIComponent(status.paymentQrPath)}`,
              headers: authHeaders(),
            }}
            style={styles.qr}
          />
        ) : (
          <Text style={styles.muted}>No payment QR is set up yet. Contact Parcel Moover to arrange payment.</Text>
        )}
        {status.paymentNote ? <Text style={styles.muted}>{status.paymentNote}</Text> : null}

        <Field keyboardType="decimal-pad" label="Amount paid (Rs.)" onChangeText={setAmount} value={amountValue} />
        <Field label="Transaction reference" onChangeText={setReference} value={reference} />
        <Field label="Note (optional)" onChangeText={setNote} value={note} />
        <Button
          label={proof ? `Change screenshot: ${proof.name}` : 'Attach payment screenshot'}
          onPress={pickProof}
          variant="secondary"
        />

        {formError ? <Notice tone="danger">{formError}</Notice> : null}
        {sent ? <Notice tone="success">Payment submitted. It is credited once our team checks it.</Notice> : null}

        <Button label="I have paid" loading={submitting} onPress={submit} />
      </Panel>

      <SectionTitle>Payment history</SectionTitle>
      {payments.items.length === 0 ? <Text style={styles.muted}>No payments yet.</Text> : null}
      {payments.items.map((payment) => {
        const state = STATUS[payment.status];
        return (
          <Card key={payment.id} style={styles.payment}>
            <View style={styles.top}>
              <Text style={styles.amount}>{formatMoney(payment.amount)}</Text>
              <Chip label={state.label} tone={state.tone} />
            </View>
            <Row label="Date" value={formatDate(payment.createdAt)} />
            <Row label="Reference" value={payment.reference} />
            <Row label="Our reply" value={payment.reviewRemark} />
          </Card>
        );
      })}
      {payments.hasMore ? (
        <Button label="Load older payments" loading={payments.loadingMore} onPress={payments.loadMore} variant="secondary" />
      ) : null}
      {payments.error && payments.items.length > 0 ? (
        <Notice tone="danger">{`Could not load older payments: ${payments.error}`}</Notice>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { ...page, gap: 12, padding: 16 },
  form: { gap: 12, paddingVertical: 12 },
  qr: { alignSelf: 'center', height: 220, width: 220 },
  muted: { color: colors.muted, fontSize: 14, fontWeight: '500' },
  payment: { gap: 2 },
  top: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  amount: { color: colors.text, fontSize: 16, fontVariant: ['tabular-nums'], fontWeight: '700' },
});
