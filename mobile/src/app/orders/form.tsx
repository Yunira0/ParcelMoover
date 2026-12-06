import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Field, FieldLabel, SearchField, SelectField } from '@/components/form';
import { BottomBar, Button, Loading, Message, NoAccess, Notice, Panel, Pills, Row } from '@/components/ui';
import { colors, page } from '@/constants/theme';
import { ApiError, request } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatMoney } from '@/lib/format';
import { destinationOptions, fetchLocations, newIdempotencyKey, voucherBenefit, voucherDiscount } from '@/lib/orders';
import type {
  Location,
  MyVoucher,
  OrderDetail,
  OrderType,
  SenderProfile,
  ServiceType,
  VendorQuote,
  VoucherLookup,
} from '@/lib/types';

const SERVICE_TYPES = [
  { key: 'home_delivery', label: 'Home Delivery' },
  { key: 'branch_delivery', label: 'Branch Delivery' },
] as const;

const ORDER_TYPES = [
  { key: 'delivery', label: 'Delivery' },
  { key: 'exchange', label: 'Exchange' },
  { key: 'return', label: 'Return' },
] as const;

const INSTRUCTIONS = ['Cannot open the parcel', 'Can open the parcel', 'Call before delivery', 'Handle with care'];
const EXCLUSIVE_INSTRUCTIONS = ['Cannot open the parcel', 'Can open the parcel'];
const TEXT_LIMIT = 100;

// Blank means 0; anything else must read as a number, so "1,500" can't quietly become 0.
const parseAmount = (text: string) => (text.trim() === '' ? 0 : Number(text.trim()));
const isAmount = (value: number) => Number.isFinite(value) && value >= 0;

const splitInstruction =(text: string) => text.split(',').map((part) => part.trim()).filter(Boolean);
const hasInstruction = (text: string, value: string) =>
  splitInstruction(text).some((part) => part.toLowerCase() === value.toLowerCase());
const toggleInstruction = (text: string, value: string) => {
  const parts = splitInstruction(text);
  if (hasInstruction(text, value)) return parts.filter((part) => part.toLowerCase() !== value.toLowerCase()).join(', ');
  const conflicts = EXCLUSIVE_INSTRUCTIONS.includes(value)
    ? EXCLUSIVE_INSTRUCTIONS.filter((other) => other !== value).map((other) => other.toLowerCase())
    : [];
  return [...parts.filter((part) => !conflicts.includes(part.toLowerCase())), value].join(', ');
};

const emptyForm = {
  serviceType: 'home_delivery' as ServiceType,
  orderType: 'delivery' as OrderType,
  destinationLocationId: '',
  customerName: '',
  contactNumber: '',
  alternateNumber: '',
  address: '',
  weightKg: '2',
  codAmount: '',
  itemValue: '0',
  packageType: '',
  deliveryInstruction: 'Cannot open the parcel',
  remarks: '',
  voucherCode: '',
};

type FormState = typeof emptyForm;
type FormErrors = Partial<Record<keyof FormState, string>>;

// Maps the server's validation paths back onto this form's fields.
const SERVER_FIELDS: Record<string, keyof FormState> = {
  destinationLocationId: 'destinationLocationId',
  serviceType: 'serviceType',
  orderType: 'orderType',
  'receiver.name': 'customerName',
  'receiver.phone': 'contactNumber',
  'receiver.alternatePhone': 'alternateNumber',
  'receiver.address': 'address',
  'receiver.locationId': 'destinationLocationId',
  weightKg: 'weightKg',
  codAmount: 'codAmount',
  itemValue: 'itemValue',
  packageType: 'packageType',
  deliveryInstruction: 'deliveryInstruction',
  remarks: 'remarks',
  voucherCode: 'voucherCode',
};

export default function OrderFormScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const params = useLocalSearchParams<{ mode?: 'edit' | 'copy'; trackingId?: string }>();
  const isEdit = params.mode === 'edit';
  const canOrder = useAuth().can('ORDER_ACCESS');

  const [form, setForm] = useState<FormState>(emptyForm);
  const [editing, setEditing] = useState<OrderDetail | null>(null);
  const [sender, setSender] = useState<SenderProfile | null>(null);
  const [locations, setLocations] = useState<Location[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadToken, setReloadToken] = useState(0);

  const [errors, setErrors] = useState<FormErrors>({});
  const [generalError, setGeneralError] = useState('');
  const [duplicateWarning, setDuplicateWarning] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [quote, setQuote] = useState<VendorQuote | null>(null);
  const [quoteError, setQuoteError] = useState('');
  const [vouchers, setVouchers] = useState<MyVoucher[]>([]);
  const [claimId, setClaimId] = useState('');
  const [voucherOpen, setVoucherOpen] = useState(false);
  const [lookup, setLookup] = useState<VoucherLookup | null>(null);
  const [lookupError, setLookupError] = useState('');

  // Survives a dropped connection, so tapping again can't create a second order.
  const idempotencyKey = useRef<string | null>(null);

  useEffect(() => {
    navigation.setOptions({ title: isEdit ? 'Edit Order' : 'Create Order' });
  }, [navigation, isEdit]);

  useEffect(() => {
    if (!canOrder) return;
    let active = true;
    (async () => {
      try {
        const [profile, allLocations, source] = await Promise.all([
          request<{ data: SenderProfile }>('/orders/sender-profile'),
          fetchLocations(),
          params.trackingId
            ? request<{ data: OrderDetail }>(`/orders/track/${encodeURIComponent(params.trackingId)}`)
            : Promise.resolve(null),
        ]);
        if (!active) return;
        setSender(profile.data);
        setLocations(allLocations);
        if (source) {
          const order = source.data;
          if (isEdit) setEditing(order);
          setForm((current) => ({
            ...current,
            serviceType: order.serviceType,
            orderType: order.orderType,
            destinationLocationId: order.destinationLocationId ?? '',
            customerName: order.receiverName,
            contactNumber: order.receiverPhone,
            alternateNumber: order.receiverAlternatePhone ?? '',
            address: order.receiverAddress ?? '',
            weightKg: order.weightKg !== undefined ? String(order.weightKg) : '',
            codAmount: String(order.codAmount ?? ''),
            itemValue: String(order.itemValue ?? 0),
            packageType: order.packageType ?? '',
            deliveryInstruction: order.deliveryInstruction ?? '',
          }));
        }
        setLoadError(null);
      } catch (e) {
        if (active) setLoadError((e as Error).message);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [params.trackingId, isEdit, reloadToken, canOrder]);

  const weight = Number(form.weightKg) || 0;
  const codAmount = parseAmount(form.codAmount);
  const itemValue = parseAmount(form.itemValue);
  const canUseVoucher = canOrder && !isEdit && form.orderType === 'delivery';

  useEffect(() => {
    if (!form.destinationLocationId || !weight) {
      setQuote(null);
      setQuoteError('');
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const response = await request<{ data: VendorQuote }>('/pricing/quote', {
          params: {
            destinationLocationId: form.destinationLocationId,
            weightKg: weight,
            serviceType: form.serviceType,
            isReturn: form.orderType === 'return' ? 'true' : undefined,
          },
        });
        if (active) {
          setQuote(response.data);
          setQuoteError('');
        }
      } catch (e) {
        if (active) {
          setQuote(null);
          setQuoteError((e as ApiError).status === 404 ? (e as Error).message : 'Could not work out the delivery charge.');
        }
      }
    }, 400);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [form.destinationLocationId, weight, form.serviceType, form.orderType]);

  useEffect(() => {
    if (!canUseVoucher) {
      setVouchers([]);
      return;
    }
    let active = true;
    request<{ data: MyVoucher[] }>('/vouchers/mine')
      .then((response) => active && setVouchers(response.data))
      .catch(() => active && setVouchers([]));
    return () => {
      active = false;
    };
  }, [canUseVoucher]);

  const usableVouchers = vouchers.filter((voucher) => voucher.usable);
  const typedCode = form.voucherCode.trim().toUpperCase();
  const typedClaim = typedCode ? vouchers.find((voucher) => voucher.voucher.code === typedCode) ?? null : null;

  useEffect(() => {
    setLookup(null);
    setLookupError('');
    if (!canUseVoucher || !typedCode || typedClaim) return;
    let active = true;
    const timer = setTimeout(() => {
      request<{ data: VoucherLookup }>('/vouchers/lookup', { params: { code: typedCode } })
        .then((response) => active && setLookup(response.data))
        .catch((e: Error) => active && setLookupError(e.message));
    }, 350);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [typedCode, typedClaim, canUseVoucher]);

  // A typed code wins over a picked voucher, the same as on the dashboard.
  const picked = typedCode ? typedClaim ?? lookup : usableVouchers.find((voucher) => voucher.claimId === claimId) ?? null;
  const fee = quote?.totalPayable ?? 0;
  const belowMinimum = Boolean(picked?.usable && quote && fee < picked.voucher.minimumCharge);
  const discount = picked?.usable && quote && !belowMinimum ? voucherDiscount(picked.voucher, fee) : 0;

  const destinations = useMemo(() => destinationOptions(locations), [locations]);
  const originName = locations.find((location) => location.id === sender?.locationId)?.name;

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      if (!(key in current)) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
    setGeneralError('');
    // A changed order gets re-checked for duplicates, under a fresh key.
    setDuplicateWarning('');
    idempotencyKey.current = null;
  };

  // A different voucher is a different order too, so it gets the same reset.
  const pickVoucher = (id: string) => {
    setClaimId(id === 'none' ? '' : id);
    setGeneralError('');
    setDuplicateWarning('');
    idempotencyKey.current = null;
  };

  const validate = () => {
    const next: FormErrors = {};
    if (!isEdit && !form.destinationLocationId) next.destinationLocationId = 'Select a destination.';
    if (!form.customerName.trim()) next.customerName = 'Enter the customer name.';
    else if (!/[a-zA-Z]/.test(form.customerName)) next.customerName = 'Customer name must contain letters.';
    if (!form.contactNumber.trim()) next.contactNumber = 'Enter the contact number.';
    if (!form.address.trim()) next.address = 'Enter the delivery address.';
    if (!weight) next.weightKg = 'Enter the weight.';
    if (!isAmount(codAmount)) next.codAmount = 'Enter the COD as a number, like 1500.';
    if (!isAmount(itemValue)) next.itemValue = 'Enter the item value as a number, like 1500.';
    if (form.packageType.trim().length > TEXT_LIMIT) next.packageType = `Keep this to ${TEXT_LIMIT} characters.`;
    if (form.deliveryInstruction.trim().length > TEXT_LIMIT) next.deliveryInstruction = `Keep this to ${TEXT_LIMIT} characters.`;
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const showServerError = (e: unknown) => {
    const error = e as ApiError;
    if (error.errors?.length) {
      const mapped: FormErrors = {};
      const other: string[] = [];
      for (const item of error.errors) {
        const key = SERVER_FIELDS[item.field];
        if (key) mapped[key] = item.message;
        else other.push(item.message);
      }
      setErrors(mapped);
      setGeneralError(other[0] ?? 'Check the highlighted fields.');
    } else {
      setGeneralError(error.message);
    }
  };

  const submit = async () => {
    setGeneralError('');
    if (!sender) return;
    if (!validate()) {
      setGeneralError('Check the highlighted fields.');
      return;
    }
    if (!isEdit && !quote) {
      setGeneralError(quoteError || 'Delivery charge is still loading. Try again in a moment.');
      return;
    }

    const shared = {
      receiver: {
        name: form.customerName.trim(),
        phone: form.contactNumber.trim(),
        alternatePhone: form.alternateNumber.trim() || undefined,
        address: form.address.trim(),
        locationId: form.destinationLocationId || undefined,
      },
      destinationLocationId: form.destinationLocationId || undefined,
      orderType: form.orderType,
      serviceType: form.serviceType,
      weightKg: weight,
      codAmount,
      itemValue,
      packageType: form.packageType.trim() || undefined,
      deliveryInstruction: form.deliveryInstruction.trim() || undefined,
    };

    idempotencyKey.current ??= newIdempotencyKey();
    setSubmitting(true);
    try {
      if (isEdit && editing) {
        await request(`/orders/${editing.id}`, {
          method: 'PATCH',
          headers: { 'Idempotency-Key': idempotencyKey.current },
          body: { ...shared, originLocationId: editing.originLocationId || undefined },
        });
        router.back();
        return;
      }
      const response = await request<{ data: { trackingId: string } }>('/orders', {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey.current },
        body: {
          ...shared,
          sender: { name: sender.name, phone: sender.phone, address: sender.address },
          originLocationId: sender.locationId ?? undefined,
          pieces: 1,
          remarks: form.remarks.trim() || undefined,
          pickupAddress: sender.address || undefined,
          ...(canUseVoucher ? (typedCode ? { voucherCode: typedCode } : claimId ? { voucherClaimId: claimId } : {}) : {}),
          ...(duplicateWarning ? { confirmDuplicate: true } : {}),
        },
      });
      router.replace({ pathname: '/orders/[trackingId]', params: { trackingId: response.data.trackingId } });
    } catch (e) {
      const error = e as ApiError;
      // No status means no answer: the same key stays, so a retry can't double up.
      if (error.status) idempotencyKey.current = null;
      if (error.code === 'DUPLICATE_ORDER' && !duplicateWarning) {
        setDuplicateWarning(error.message);
      } else {
        showServerError(e);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (!canOrder) return <NoAccess />;
  if (loading) return <Loading />;
  if (loadError) {
    return (
      <Message
        title="Could not load this form"
        detail={loadError}
        onRetry={() => {
          setLoading(true);
          setReloadToken((token) => token + 1);
        }}
      />
    );
  }

  const instructionOptions = INSTRUCTIONS.map((text) => ({ key: text, label: text }));

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Panel title="Route Details" style={styles.route}>
          <Row label="From" value={editing?.origin ?? originName} />
          <SearchField
            error={errors.destinationLocationId}
            label="Destination"
            onChange={(id) => setField('destinationLocationId', id)}
            options={destinations}
            placeholder="Type a branch or area"
            value={form.destinationLocationId}
          />
        </Panel>

        <Panel title="Customer Details" style={styles.section}>
          <Field
            autoCapitalize="words"
            error={errors.customerName}
            label="Customer Name"
            onChangeText={(value) => setField('customerName', value)}
            value={form.customerName}
          />
          <Field
            error={errors.contactNumber}
            keyboardType="phone-pad"
            label="Contact Number"
            onChangeText={(value) => setField('contactNumber', value)}
            value={form.contactNumber}
          />
          <Field
            error={errors.alternateNumber}
            keyboardType="phone-pad"
            label="Alternate Number (optional)"
            onChangeText={(value) => setField('alternateNumber', value)}
            value={form.alternateNumber}
          />
          <Field
            error={errors.address}
            label="Address"
            multiline
            onChangeText={(value) => setField('address', value)}
            value={form.address}
          />
        </Panel>

        <Panel title="Package Details" style={styles.section}>
          <View style={styles.group}>
            <FieldLabel>Service Type</FieldLabel>
            <Pills onChange={(key) => setField('serviceType', key)} options={SERVICE_TYPES} value={form.serviceType} />
          </View>
          <View style={styles.group}>
            <FieldLabel>Order type</FieldLabel>
            <Pills onChange={(key) => setField('orderType', key)} options={ORDER_TYPES} value={form.orderType} />
          </View>
          <View style={styles.twoColumns}>
            <View style={styles.flex}>
              <Field
                error={errors.codAmount}
                keyboardType="decimal-pad"
                label="COD Amount"
                onChangeText={(value) => setField('codAmount', value)}
                value={form.codAmount}
              />
            </View>
            <View style={styles.flex}>
              <Field
                error={errors.weightKg}
                keyboardType="decimal-pad"
                label="Weight (kg)"
                onChangeText={(value) => setField('weightKg', value)}
                value={form.weightKg}
              />
            </View>
          </View>
          <Field
            error={errors.itemValue}
            keyboardType="decimal-pad"
            label="Item Value (optional)"
            onChangeText={(value) => setField('itemValue', value)}
            value={form.itemValue}
          />
          <Field
            error={errors.packageType}
            label="Package Description (optional)"
            maxLength={TEXT_LIMIT}
            onChangeText={(value) => setField('packageType', value)}
            value={form.packageType}
          />
          <FieldLabel>Delivery Instruction (optional)</FieldLabel>
          <View style={styles.instructions}>
            {instructionOptions.map((option) => {
              const on = hasInstruction(form.deliveryInstruction, option.key);
              return (
                <Pills
                  key={option.key}
                  onChange={() => setField('deliveryInstruction', toggleInstruction(form.deliveryInstruction, option.key))}
                  options={[option]}
                  value={on ? option.key : ''}
                />
              );
            })}
          </View>
          <Field
            error={errors.deliveryInstruction}
            hint={`${form.deliveryInstruction.length}/${TEXT_LIMIT}`}
            label="Instruction"
            maxLength={TEXT_LIMIT}
            onChangeText={(value) => setField('deliveryInstruction', value)}
            value={form.deliveryInstruction}
          />
          {!isEdit ? (
            <Field
              error={errors.remarks}
              label="Remarks (optional)"
              multiline
              onChangeText={(value) => setField('remarks', value)}
              value={form.remarks}
            />
          ) : null}
        </Panel>

        <Panel title="Order Summary">
          {quoteError ? <Text style={styles.quoteError}>{quoteError}</Text> : null}
          {quote ? (
            <>
              <Row label="Base Charge" value={formatMoney(quote.baseCharge)} />
              <Row label="Weight Surcharge" value={formatMoney(quote.weightSurcharge)} />
              {discount > 0 ? <Row label="Voucher" value={`- ${formatMoney(discount)}`} /> : null}
            </>
          ) : null}
          {!quote && !quoteError && !form.destinationLocationId ? (
            <Text style={styles.quoteError}>Choose a destination to see the charge.</Text>
          ) : null}
          {canUseVoucher && (voucherOpen || claimId || form.voucherCode) ? (
            <View style={styles.voucher}>
              {usableVouchers.length > 0 ? (
                <SelectField
                  label="My vouchers"
                  onChange={pickVoucher}
                  options={[
                    { id: 'none', label: 'No voucher' },
                    ...usableVouchers.map((voucher) => ({
                      id: voucher.claimId,
                      label: `${voucher.voucher.code}: ${voucherBenefit(voucher.voucher)}`,
                      description: voucher.voucher.title,
                    })),
                  ]}
                  placeholder="No voucher"
                  value={claimId}
                />
              ) : null}
              <Field
                autoCapitalize="characters"
                autoCorrect={false}
                error={errors.voucherCode || lookupError || (picked && !picked.usable ? picked.unusableReason ?? 'This voucher cannot be used.' : undefined)}
                label="Voucher code"
                onChangeText={(value) => setField('voucherCode', value)}
                value={form.voucherCode}
              />
              {belowMinimum && picked ? (
                <Notice tone="warning">{`This voucher needs a delivery charge of at least ${formatMoney(picked.voucher.minimumCharge)}.`}</Notice>
              ) : null}
            </View>
          ) : null}
          {canUseVoucher ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                if (voucherOpen || claimId || form.voucherCode) {
                  pickVoucher('none');
                  setField('voucherCode', '');
                  setVoucherOpen(false);
                } else {
                  setVoucherOpen(true);
                }
              }}
              style={styles.voucherToggle}>
              <Text style={styles.voucherToggleText}>{voucherOpen || claimId || form.voucherCode ? 'Remove voucher' : '+ Add voucher'}</Text>
            </Pressable>
          ) : null}
        </Panel>

        {duplicateWarning ? <Notice tone="warning">{duplicateWarning}</Notice> : null}
        {generalError ? <Notice tone="danger">{generalError}</Notice> : null}
      </ScrollView>
      <BottomBar>
        <View style={styles.final}>
          <Text style={styles.finalLabel}>Final charge</Text>
          <Text style={styles.finalValue}>{quote ? formatMoney(Math.max(0, fee - discount)) : '–'}</Text>
        </View>
        <Button
          label={isEdit ? 'Save changes' : duplicateWarning ? 'Create anyway' : 'Create Order'}
          loading={submitting}
          onPress={submit}
        />
      </BottomBar>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { backgroundColor: colors.background, flex: 1 },
  content: { ...page, gap: 16, padding: 16, paddingBottom: 24 },
  section: { gap: 14, paddingVertical: 14 },
  // No top padding, so the From row's line tucks under the card edge like other first rows.
  route: { gap: 14, paddingBottom: 14 },
  group: { gap: 6 },
  twoColumns: { flexDirection: 'row', gap: 12 },
  instructions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quoteError: { color: colors.muted, fontSize: 14, fontWeight: '500', paddingVertical: 13 },
  voucher: { borderTopColor: colors.border, borderTopWidth: 1, gap: 12, paddingVertical: 14 },
  voucherToggle: { borderTopColor: colors.border, borderTopWidth: 1, justifyContent: 'center', minHeight: 48 },
  voucherToggleText: { color: colors.primaryText, fontSize: 14, fontWeight: '700' },
  final: { alignItems: 'baseline', flexDirection: 'row', justifyContent: 'space-between' },
  finalLabel: { color: colors.muted, fontSize: 14, fontWeight: '500' },
  finalValue: { color: colors.text, fontSize: 20, fontVariant: ['tabular-nums'], fontWeight: '700' },
});
