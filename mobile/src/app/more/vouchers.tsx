import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Field } from '@/components/form';
import { Button, Card, Chip, Loading, Message, NoAccess, Notice, SectionTitle } from '@/components/ui';
import { colors, page } from '@/constants/theme';
import { request } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatDate, formatMoney } from '@/lib/format';
import { voucherBenefit } from '@/lib/orders';
import type { AvailableVoucher, MyVoucher, VoucherOffer } from '@/lib/types';
import { useFetch } from '@/lib/use-fetch';

export default function VouchersScreen() {
  const { can } = useAuth();
  const fetcher = useCallback(async (signal: AbortSignal) => {
    const [available, mine] = await Promise.all([
      request<{ data: AvailableVoucher[] }>('/vouchers', { params: { page: 1 }, signal }),
      request<{ data: MyVoucher[] }>('/vouchers/mine', { signal }),
    ]);
    return { available: available.data, mine: mine.data };
  }, []);
  const { data, error, loading, refreshing, refresh, reload } = useFetch(fetcher);
  const [code, setCode] = useState('');
  const [working, setWorking] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);

  if (!can('ORDER_ACCESS')) return <NoAccess />;
  if (loading && !data) return <Loading />;
  if (!data) return <Message title="Could not load vouchers" detail={error ?? undefined} onRetry={refresh} />;

  const claim = async (body: { code?: string; voucherId?: string }, key: string) => {
    setWorking(key);
    setMessage(null);
    try {
      await request('/vouchers/claim', { method: 'POST', body });
      setCode('');
      setMessage({ tone: 'success', text: 'Voucher added.' });
      await reload();
    } catch (e) {
      setMessage({ tone: 'danger', text: (e as Error).message });
    } finally {
      setWorking(null);
    }
  };

  const claimable = data.available.filter((voucher) => !voucher.myClaim);

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl onRefresh={refresh} refreshing={refreshing} tintColor={colors.primary} />}>
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}

      <Card style={styles.form}>
        <Field
          autoCapitalize="characters"
          autoCorrect={false}
          label="Have a code?"
          onChangeText={setCode}
          value={code}
        />
        <Button
          disabled={!code.trim()}
          label="Add voucher"
          loading={working === 'code'}
          onPress={() => claim({ code: code.trim() }, 'code')}
          variant="secondary"
        />
      </Card>

      <SectionTitle>My vouchers</SectionTitle>
      {data.mine.length === 0 ? <Text style={styles.muted}>No vouchers yet.</Text> : null}
      {data.mine.map((item) => (
        <VoucherCard key={item.claimId} voucher={item.voucher}>
          <Chip label={item.usable ? 'Ready to use' : item.unusableReason ?? item.state} tone={item.usable ? 'success' : 'neutral'} />
        </VoucherCard>
      ))}

      <SectionTitle>Available</SectionTitle>
      {claimable.length === 0 ? <Text style={styles.muted}>No offers right now.</Text> : null}
      {claimable.map((voucher) => (
        <VoucherCard key={voucher.id} voucher={voucher}>
          <Button
            label="Claim"
            loading={working === voucher.id}
            onPress={() => claim({ voucherId: voucher.id }, voucher.id)}
            variant="secondary"
          />
        </VoucherCard>
      ))}
    </ScrollView>
  );
}

function VoucherCard({ voucher, children }: { voucher: VoucherOffer; children: React.ReactNode }) {
  return (
    <Card style={styles.card}>
      <Text style={styles.benefit}>{voucherBenefit(voucher)}</Text>
      <Text style={styles.title}>{voucher.title}</Text>
      {voucher.description ? <Text style={styles.muted}>{voucher.description}</Text> : null}
      <Text style={styles.muted}>
        {voucher.code}
        {voucher.minimumCharge > 0 ? ` · Min. charge ${formatMoney(voucher.minimumCharge)}` : ''}
        {` · Ends ${formatDate(voucher.expiresAt)}`}
      </Text>
      <View style={styles.action}>{children}</View>
    </Card>
  );
}

const styles = StyleSheet.create({
  content: { ...page, gap: 12, padding: 16 },
  form: { gap: 10 },
  card: { gap: 4 },
  benefit: { color: colors.primaryText, fontSize: 17, fontWeight: '700' },
  title: { color: colors.text, fontSize: 15, fontWeight: '600' },
  muted: { color: colors.muted, fontSize: 14, fontWeight: '500' },
  action: { marginTop: 8 },
});
