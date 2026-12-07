import * as DocumentPicker from 'expo-document-picker';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';

import { Field, SelectField } from '@/sales/components/form';
import { BottomBar, Button, Loading, Message, Notice } from '@/sales/components/ui';
import { colors, page, radius } from '@/sales/constants/theme';
import { request } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { confirm } from '@/lib/confirm';
import { formatDate, nepalDay } from '@/lib/format';
import { fetchLocations } from '@/sales/lib/orders';
import type { Location, RateType, VendorDetail } from '@/sales/lib/types';

// Same limits and rules as the dashboard's vendor form (client/src/pages/VendorFormPage.tsx).
const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
const MAX_UPLOAD_BYTES = 9 * 1024 * 1024;
const PHONE_RE = /^(?:\+?977)?9[78]\d{8}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NAME_RE = /^\p{L}[\p{L}\p{M}\s.'’-]*$/u;
const hasLetter = (v: string) => /\p{L}/u.test(v);
const isName = (v: string) => v.trim().length >= 2 && NAME_RE.test(v.trim());
const isDigits = (v: string, min: number, max: number) => new RegExp(`^\\d{${min},${max}}$`).test(v.trim());

const DOCUMENTS = [
  { key: 'citizenshipDoc', label: 'Citizenship (Front)', required: true },
  { key: 'citizenshipDocBack', label: 'Citizenship (Back)', required: true },
  { key: 'panVatDoc', label: 'PAN / VAT Document', required: false },
  { key: 'businessCertDoc', label: 'Business Certificate', required: false },
  { key: 'agreementDoc', label: 'Agreement', required: false },
] as const;
type DocKey = (typeof DOCUMENTS)[number]['key'];

const RATE_FIELDS = [
  'flatInsideValley',
  'flatOutsideValley',
  'flatOutsideRingRoad',
  'branchFlatInsideValley',
  'branchFlatOutsideValley',
  'zoneMajorCities',
  'zoneUrbanAreas',
  'zoneRemoteAreas',
  'zoneInsideValley',
  'branchZoneMajorCities',
  'branchZoneUrbanAreas',
  'branchZoneRemoteAreas',
  'branchZoneInsideValley',
  'returnInsideValleyPercent',
  'returnOutsideValleyPercent',
  'extraWeightPercent',
] as const;
type RateField = (typeof RATE_FIELDS)[number];

type Form = {
  onlineBusinessName: string;
  hub: string;
  pickupLandmark: string;
  businessContact: string;
  companyName: string;
  registeredAddress: string;
  panVatNo: string;
  ownerName: string;
  ownerEmail: string;
  ownerContact: string;
  joinedAt: string;
  password: string;
  confirmPassword: string;
  bankName: string;
  bankAccountNo: string;
  bankAccountHolder: string;
  rateType: RateType;
} & Record<RateField, string>;

const emptyForm: Form = {
  onlineBusinessName: '',
  hub: '',
  pickupLandmark: '',
  businessContact: '',
  companyName: '',
  registeredAddress: '',
  panVatNo: '',
  ownerName: '',
  ownerEmail: '',
  ownerContact: '',
  joinedAt: nepalDay(),
  password: '',
  confirmPassword: '',
  bankName: '',
  bankAccountNo: '',
  bankAccountHolder: '',
  rateType: 'flat',
  ...(Object.fromEntries(RATE_FIELDS.map((key) => [key, ''])) as Record<RateField, string>),
};

type Step = 'business' | 'owner' | 'documents' | 'bank' | 'rates';
const STEP_LABELS: Record<Step, string> = {
  business: 'Business',
  owner: 'Owner',
  documents: 'Documents',
  bank: 'Bank',
  rates: 'Rates',
};

type Bank = { id: string; name: string; isActive: boolean };
type Picked = DocumentPicker.DocumentPickerAsset;
type Errors = Partial<Record<string, string>>;

const str = (value: number | string | null | undefined) => (value === null || value === undefined ? '' : String(value));

export default function VendorFormScreen() {
  const { id: editId } = useLocalSearchParams<{ id?: string }>();
  const isEdit = Boolean(editId);
  const router = useRouter();
  const navigation = useNavigation();
  const { user } = useAuth();
  const scroll = useRef<ScrollViewInstance>(null);

  const steps: Step[] = isEdit ? ['business', 'owner', 'bank', 'rates'] : ['business', 'owner', 'documents', 'bank', 'rates'];
  const [stepIndex, setStepIndex] = useState(0);
  const step = steps[stepIndex];

  const [form, setForm] = useState<Form>(emptyForm);
  const [docs, setDocs] = useState<Partial<Record<DocKey, Picked>>>({});
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [locations, setLocations] = useState<Location[]>([]);
  const [banks, setBanks] = useState<Bank[]>([]);
  const [saved, setSaved] = useState<{ rateType: string; hub: string } | null>(null);

  useLayoutEffect(() => {
    navigation.setOptions({ title: isEdit ? 'Edit Vendor' : 'Add Vendor' });
  }, [navigation, isEdit]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [locs, bankList] = await Promise.all([
          fetchLocations(),
          request<{ data: Bank[] }>('/banks').then((r) => r.data).catch(() => []),
        ]);
        if (!active) return;
        setLocations(locs);
        setBanks(bankList);
        if (isEdit) {
          const d = await request<{ data: VendorDetail }>(`/auth/users/vendor/${editId}`).then((r) => r.data);
          if (!active) return;
          setSaved({ rateType: d.rateType ?? 'flat', hub: d.locationId ?? '' });
          setForm({
            ...emptyForm,
            onlineBusinessName: str(d.businessName),
            hub: str(d.locationId),
            pickupLandmark: str(d.pickupLandmark),
            businessContact: str(d.phone),
            companyName: str(d.billingBusinessName),
            registeredAddress: str(d.address),
            panVatNo: str(d.panVatNo),
            ownerName: str(d.clientName),
            ownerEmail: str(d.email),
            ownerContact: str(d.phone),
            joinedAt: str(d.joinedAt),
            bankName: str(d.bankName),
            bankAccountNo: str(d.bankAccountNo),
            bankAccountHolder: str(d.bankAccountHolder),
            rateType: d.rateType ?? 'flat',
            ...(Object.fromEntries(RATE_FIELDS.map((key) => [key, str(d[key])])) as Record<RateField, string>),
          });
        } else {
          // Start from the network's default rates; the rep can change them for this vendor.
          const defaults = await request<{ data: Partial<Record<RateField, number | null>> }>('/pricing/settings')
            .then((r) => r.data)
            .catch(() => null);
          if (!active || !defaults) return;
          setForm((prev) => ({
            ...prev,
            ...(Object.fromEntries(RATE_FIELDS.map((key) => [key, prev[key] || str(defaults[key])])) as Record<RateField, string>),
          }));
        }
      } catch (e) {
        if (active) setLoadError((e as Error).message);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [editId, isEdit]);

  const hubs = useMemo(() => locations.filter((location) => location.is_hub), [locations]);
  const hub = hubs.find((item) => item.id === form.hub) ?? null;
  // A vendor on a branch other than the central hub is priced inside/outside that branch, not the valley.
  const branchModel = Boolean(hub) && String(hub?.code ?? '').trim().toUpperCase() !== 'IMADOL';
  const branchName = (hub?.name ?? '').split(' - ')[0].replace(/\s*branch\s*$/i, '').trim() || 'the branch';
  const inside = branchModel ? `Inside ${branchName}` : 'Inside valley';
  const outside = branchModel ? `Outside ${branchName}` : 'Outside valley';

  const set = (key: keyof Form) => (value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const validate = (only?: Step): Errors => {
    const e: Errors = {};
    const check = (s: Step) => !only || only === s;
    if (check('business')) {
      if (!form.onlineBusinessName.trim()) e.onlineBusinessName = 'Business name is required';
      else if (!hasLetter(form.onlineBusinessName)) e.onlineBusinessName = 'Business name must contain letters';
      if (!form.hub) e.hub = 'Hub is required';
      if (!form.pickupLandmark.trim()) e.pickupLandmark = 'Location is required';
      if (!form.businessContact.trim()) e.businessContact = 'Contact number is required';
      else if (!PHONE_RE.test(form.businessContact.trim())) e.businessContact = 'Enter a valid Nepali mobile number (e.g. 98XXXXXXXX)';
      if (!form.registeredAddress.trim()) e.registeredAddress = 'Address is required';
      if (form.companyName.trim() && !hasLetter(form.companyName)) e.companyName = 'Company name must contain letters';
      if (form.panVatNo.trim() && !isDigits(form.panVatNo, 9, 9)) e.panVatNo = 'PAN/VAT must be 9 digits';
    }
    if (check('owner')) {
      if (!form.ownerName.trim()) e.ownerName = 'Owner name is required';
      else if (!isName(form.ownerName)) e.ownerName = "Enter a valid name (letters, spaces, . ' - only)";
      if (!form.ownerEmail.trim()) e.ownerEmail = 'Email is required';
      else if (!EMAIL_RE.test(form.ownerEmail.trim())) e.ownerEmail = 'Enter a valid email address';
      if (!form.ownerContact.trim()) e.ownerContact = 'Contact number is required';
      else if (!PHONE_RE.test(form.ownerContact.trim())) e.ownerContact = 'Enter a valid Nepali mobile number (e.g. 98XXXXXXXX)';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(form.joinedAt.trim())) e.joinedAt = 'Enter the date as YYYY-MM-DD';
      if (!isEdit) {
        if (!form.password.trim()) e.password = 'Password is required';
        else if (form.password.length < 8) e.password = 'Min. 8 characters';
        if (!form.confirmPassword.trim()) e.confirmPassword = 'Please confirm the password';
        else if (form.confirmPassword !== form.password) e.confirmPassword = 'Passwords do not match';
      }
    }
    if (check('documents') && !isEdit) {
      if (!docs.citizenshipDoc) e.citizenshipDoc = 'Citizenship front side is required';
      if (!docs.citizenshipDocBack) e.citizenshipDocBack = 'Citizenship back side is required';
      const total = Object.values(docs).reduce((sum, file) => sum + (file?.size ?? 0), 0);
      if (total > MAX_UPLOAD_BYTES) e.citizenshipDoc = 'Keep all documents under 9 MB combined.';
    }
    if (check('bank')) {
      if (!form.bankName.trim()) e.bankName = 'Bank name is required';
      if (!form.bankAccountNo.trim()) e.bankAccountNo = 'Account number is required';
      else if (!isDigits(form.bankAccountNo, 6, 20)) e.bankAccountNo = 'Account number must be 6–20 digits';
      if (!form.bankAccountHolder.trim()) e.bankAccountHolder = 'Account holder name is required';
      else if (!isName(form.bankAccountHolder)) e.bankAccountHolder = 'Enter a valid account holder name';
    }
    if (check('rates')) {
      const required: RateField[] = [
        ...(form.rateType === 'flat'
          ? (['flatInsideValley', 'flatOutsideValley', 'branchFlatInsideValley', 'branchFlatOutsideValley'] as const)
          : []),
        ...(form.rateType === 'zone'
          ? ([
              'zoneMajorCities',
              'zoneUrbanAreas',
              'zoneRemoteAreas',
              'zoneInsideValley',
              'branchZoneMajorCities',
              'branchZoneUrbanAreas',
              'branchZoneRemoteAreas',
              'branchZoneInsideValley',
            ] as const)
          : []),
        'returnInsideValleyPercent',
        'returnOutsideValleyPercent',
        'extraWeightPercent',
      ];
      for (const key of required) {
        const value = form[key].trim();
        if (value === '') e[key] = 'Required';
        else if (!(Number(value) >= 0)) e[key] = 'Must be a number, 0 or more';
      }
    }
    return Object.fromEntries(Object.entries(e).filter(([, v]) => v));
  };

  const goTo = (index: number) => {
    setStepIndex(index);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };

  const next = () => {
    const found = validate(step);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setFormError('Fix the highlighted fields to continue.');
      return;
    }
    setFormError('');
    if (stepIndex < steps.length - 1) goTo(stepIndex + 1);
    else submit();
  };

  const pickDocument = async (key: DocKey) => {
    const result = await DocumentPicker.getDocumentAsync({
      type: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
      copyToCacheDirectory: true,
    });
    if (result.canceled) return;
    const file = result.assets[0];
    if (file.size && file.size > MAX_DOCUMENT_BYTES) {
      setErrors((prev) => ({ ...prev, [key]: 'This file is over 5 MB. Choose a smaller one.' }));
      return;
    }
    setDocs((prev) => ({ ...prev, [key]: file }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const ratePayload = (): Record<string, string> => {
    const pick = (keys: RateField[]) => Object.fromEntries(keys.map((key) => [key, form[key].trim()]));
    return {
      rateType: form.rateType,
      ...(form.rateType === 'flat'
        ? pick(['flatInsideValley', 'flatOutsideValley', 'flatOutsideRingRoad', 'branchFlatInsideValley', 'branchFlatOutsideValley'])
        : {}),
      ...(form.rateType === 'zone'
        ? pick([
            'zoneMajorCities',
            'zoneUrbanAreas',
            'zoneRemoteAreas',
            'zoneInsideValley',
            'branchZoneMajorCities',
            'branchZoneUrbanAreas',
            'branchZoneRemoteAreas',
            'branchZoneInsideValley',
          ])
        : {}),
      extraWeightPercent: form.extraWeightPercent.trim(),
      returnInsideValleyPercent: form.returnInsideValleyPercent.trim(),
      returnOutsideValleyPercent: form.returnOutsideValleyPercent.trim(),
      branchReturnInsideValleyPercent: form.returnInsideValleyPercent.trim(),
      branchReturnOutsideValleyPercent: form.returnOutsideValleyPercent.trim(),
    };
  };

  const submit = async () => {
    const found = validate();
    setErrors(found);
    const firstBad = steps.findIndex((s) => Object.keys(validate(s)).length > 0);
    if (firstBad >= 0) {
      setFormError('Some fields need fixing before the vendor can be saved.');
      goTo(firstBad);
      return;
    }
    if (isEdit) {
      const yes = await confirm('Save changes?', 'Sales can edit a vendor only once. Later changes need an admin.', 'Save');
      if (!yes) return;
    }

    const fields: Record<string, string> = {
      type: 'vendor',
      fullName: form.ownerName.trim(),
      email: form.ownerEmail.trim(),
      phone: form.ownerContact.trim(),
      clientName: form.ownerName.trim(),
      businessName: form.onlineBusinessName.trim(),
      joinedAt: form.joinedAt.trim(),
      locationId: form.hub,
      address: form.registeredAddress.trim(),
      sales: user?.fullName ?? '',
      salesUserId: user?.id ?? '',
      pickupLandmark: form.pickupLandmark.trim(),
      billingBusinessName: form.companyName.trim(),
      panVatNo: form.panVatNo.trim(),
      bankName: form.bankName.trim(),
      bankAccountNo: form.bankAccountNo.trim(),
      bankAccountHolder: form.bankAccountHolder.trim(),
      ...ratePayload(),
    };

    setSubmitting(true);
    setFormError('');
    try {
      if (isEdit) {
        // A rate model or hub change must not carry a stale inside-valley override forward.
        const keepOverride = saved?.rateType === form.rateType && saved.hub === form.hub;
        await request(`/auth/users/vendor/${editId}`, {
          method: 'PATCH',
          body: { ...fields, ...(keepOverride ? {} : { insideValleyFlatRate: '' }) },
        });
        router.back();
        return;
      }
      const body = new FormData();
      fields.password = form.password;
      Object.entries(fields).forEach(([key, value]) => {
        if (value !== '') body.append(key, value);
      });
      for (const { key } of DOCUMENTS) {
        const file = docs[key];
        if (!file) continue;
        if (Platform.OS === 'web' && file.file) body.append(key, file.file);
        else body.append(key, { uri: file.uri, name: file.name, type: file.mimeType ?? 'application/octet-stream' } as unknown as Blob);
      }
      await request('/auth/users/register', { method: 'POST', body });
      router.replace('/sales/vendors');
    } catch (e) {
      setFormError((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <Loading />;
  if (loadError) return <Message title="Could not open the form" detail={loadError} />;

  const bankOptions = [
    ...(form.bankName && !banks.some((bank) => bank.name === form.bankName) ? [{ id: form.bankName, label: form.bankName }] : []),
    ...banks.filter((bank) => bank.isActive).map((bank) => ({ id: bank.name, label: bank.name })),
  ];
  const joinedBs = /^\d{4}-\d{2}-\d{2}$/.test(form.joinedAt.trim()) ? formatDate(form.joinedAt.trim()) : '';
  const rateOptions: { key: RateType; title: string; desc: string }[] = [
    { key: 'per_destination', title: 'Per-destination', desc: "Each destination's own configured rate." },
    { key: 'flat', title: 'Flat rate', desc: `One rate ${inside.toLowerCase()}, one ${outside.toLowerCase()}.` },
    ...(!branchModel || form.rateType === 'zone' ? [{ key: 'zone' as const, title: 'Zone-based', desc: 'Priced by zone.' }] : []),
  ];
  const num = (key: RateField, label: string, placeholder: string) => (
    <Field
      error={errors[key]}
      inputMode="decimal"
      key={key}
      label={label}
      onChangeText={set(key)}
      placeholder={placeholder}
      value={form[key]}
    />
  );

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.screen}>
      <View accessibilityRole="tablist" style={styles.steps}>
        {steps.map((s, index) => (
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: index === stepIndex }}
            key={s}
            onPress={() => (index < stepIndex ? goTo(index) : undefined)}
            style={styles.step}>
            <View style={[styles.stepBar, index <= stepIndex && styles.stepBarOn]} />
            <Text style={[styles.stepText, index === stepIndex ? styles.stepTextOn : index < stepIndex ? styles.stepTextDone : null]}>
              {STEP_LABELS[s]}
            </Text>
          </Pressable>
        ))}
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" ref={scroll}>
        {formError ? <Notice tone="danger">{formError}</Notice> : null}

        {step === 'business' ? (
          <>
            <Field
              error={errors.onlineBusinessName}
              label="Online Business Name"
              onChangeText={set('onlineBusinessName')}
              placeholder="e.g. Nepal Traders"
              value={form.onlineBusinessName}
            />
            <SelectField
              error={errors.hub}
              label="Hub"
              onChange={set('hub')}
              options={hubs.map((item) => ({ id: item.id, label: item.name }))}
              placeholder="Choose hub"
              searchPlaceholder="Search hubs"
              value={form.hub}
            />
            <Field
              error={errors.pickupLandmark}
              label="Location"
              onChangeText={set('pickupLandmark')}
              placeholder="Pickup location or landmark"
              value={form.pickupLandmark}
            />
            <Field
              error={errors.businessContact}
              inputMode="tel"
              label="Contact No."
              onChangeText={set('businessContact')}
              placeholder="e.g. 9800000000"
              value={form.businessContact}
            />
            <View style={styles.locked}>
              <Text style={styles.lockedLabel}>Sales</Text>
              <View style={styles.lockedValue}>
                <Text style={styles.lockedText}>{user?.fullName}</Text>
                <Text style={styles.muted}>You</Text>
              </View>
            </View>
            <Text style={styles.heading}>Billing Details</Text>
            <Field
              error={errors.companyName}
              label="Company Name"
              onChangeText={set('companyName')}
              placeholder="Registered / legal company name"
              value={form.companyName}
            />
            <Field
              error={errors.registeredAddress}
              label="Registered Address"
              onChangeText={set('registeredAddress')}
              placeholder="Official registered address"
              value={form.registeredAddress}
            />
            <Field
              error={errors.panVatNo}
              inputMode="numeric"
              label="PAN / VAT No."
              maxLength={9}
              onChangeText={set('panVatNo')}
              placeholder="9 digits"
              value={form.panVatNo}
            />
          </>
        ) : null}

        {step === 'owner' ? (
          <>
            <Field
              autoCapitalize="words"
              error={errors.ownerName}
              label="Name of Owner"
              onChangeText={set('ownerName')}
              placeholder="Full name as on ID"
              value={form.ownerName}
            />
            <Field
              autoCapitalize="none"
              error={errors.ownerEmail}
              inputMode="email"
              label="Email"
              onChangeText={set('ownerEmail')}
              placeholder="owner@gmail.com"
              value={form.ownerEmail}
            />
            <Field
              error={errors.ownerContact}
              inputMode="tel"
              label="Contact No."
              onChangeText={set('ownerContact')}
              placeholder="e.g. 9800000000"
              value={form.ownerContact}
            />
            <Field
              error={errors.joinedAt}
              hint={joinedBs ? `${joinedBs} BS` : undefined}
              inputMode="numeric"
              label="Joined Date (AD)"
              onChangeText={set('joinedAt')}
              placeholder="YYYY-MM-DD"
              value={form.joinedAt}
            />
            {!isEdit ? (
              <>
                <Text style={styles.heading}>Login Credentials</Text>
                <Field
                  autoCapitalize="none"
                  error={errors.password}
                  label="Password"
                  onChangeText={set('password')}
                  placeholder="Min. 8 characters"
                  secureTextEntry
                  value={form.password}
                />
                <Field
                  autoCapitalize="none"
                  error={errors.confirmPassword}
                  label="Confirm Password"
                  onChangeText={set('confirmPassword')}
                  placeholder="Re-enter password"
                  secureTextEntry
                  value={form.confirmPassword}
                />
              </>
            ) : null}
          </>
        ) : null}

        {step === 'documents' ? (
          <>
            <Text style={styles.muted}>Take a photo or pick a file for each. 5 MB each at most.</Text>
            <View style={styles.card}>
              {DOCUMENTS.map((doc, index) => {
                const file = docs[doc.key];
                return (
                  <View key={doc.key} style={[styles.docRow, index > 0 && styles.edge]}>
                    <View style={styles.flex}>
                      <Text style={styles.docName}>
                        {doc.label}
                        {doc.required ? <Text style={styles.required}> *</Text> : null}
                      </Text>
                      <Text numberOfLines={1} style={[styles.small, errors[doc.key] ? styles.errorText : null]}>
                        {errors[doc.key] ?? file?.name ?? 'Not added'}
                      </Text>
                    </View>
                    <Pressable
                      accessibilityLabel={`${file ? 'Change' : 'Add'} ${doc.label}`}
                      accessibilityRole="button"
                      onPress={() => pickDocument(doc.key)}
                      style={({ pressed }) => [styles.docButton, !file && styles.docButtonAdd, pressed && styles.pressed]}>
                      <Text style={[styles.docButtonText, !file && styles.docButtonTextAdd]}>{file ? 'Change' : 'Add file'}</Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </>
        ) : null}

        {step === 'bank' ? (
          <>
            <Text style={styles.muted}>Where COD payouts are transferred. The vendor can't be settled without it.</Text>
            <SelectField
              error={errors.bankName}
              label="Bank"
              onChange={set('bankName')}
              options={bankOptions}
              placeholder="Choose bank"
              searchPlaceholder="Search banks"
              value={form.bankName}
            />
            <Field
              error={errors.bankAccountNo}
              inputMode="numeric"
              label="Account No."
              onChangeText={set('bankAccountNo')}
              placeholder="Bank account number"
              value={form.bankAccountNo}
            />
            <Field
              autoCapitalize="words"
              error={errors.bankAccountHolder}
              label="Name of Account Holder"
              onChangeText={set('bankAccountHolder')}
              placeholder="Name as on bank account"
              value={form.bankAccountHolder}
            />
          </>
        ) : null}

        {step === 'rates' ? (
          <>
            <Text style={styles.muted}>Choose how this vendor is charged for deliveries.</Text>
            <View accessibilityRole="radiogroup" style={styles.card}>
              {rateOptions.map((option, index) => {
                const active = form.rateType === option.key;
                return (
                  <Pressable
                    accessibilityRole="radio"
                    accessibilityState={{ checked: active }}
                    key={option.key}
                    onPress={() => set('rateType')(option.key)}
                    style={[styles.rate, index > 0 && styles.edge, active && styles.rateOn]}>
                    <View style={[styles.radio, active && styles.radioOn]} />
                    <View style={styles.flex}>
                      <Text style={styles.rateTitle}>{option.title}</Text>
                      <Text style={styles.small}>{option.desc}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>

            {form.rateType === 'flat' ? (
              <>
                {num('flatInsideValley', `${inside} (Rs.)`, 'e.g. 120')}
                {num('flatOutsideValley', `${outside} (Rs.)`, 'e.g. 250')}
                {!branchModel ? num('flatOutsideRingRoad', 'Outside ring road (Rs.)', 'e.g. 170') : null}
                <Text style={styles.heading}>Branch delivery rate</Text>
                {num('branchFlatInsideValley', branchModel ? `${inside} (Rs.)` : 'Branch — inside valley (Rs.)', 'e.g. 100')}
                {num('branchFlatOutsideValley', branchModel ? `${outside} (Rs.)` : 'Branch — outside valley (Rs.)', 'e.g. 200')}
              </>
            ) : null}

            {form.rateType === 'zone' ? (
              <>
                {num('zoneMajorCities', 'Major cities (Rs.)', 'e.g. 300')}
                {num('zoneUrbanAreas', 'Urban areas (Rs.)', 'e.g. 350')}
                {num('zoneRemoteAreas', 'Remote areas (Rs.)', 'e.g. 500')}
                {num('zoneInsideValley', 'Inside valley (Rs.)', 'e.g. 200')}
                <Text style={styles.heading}>Branch delivery rate</Text>
                {num('branchZoneMajorCities', 'Branch — major cities (Rs.)', 'e.g. 280')}
                {num('branchZoneUrbanAreas', 'Branch — urban areas (Rs.)', 'e.g. 330')}
                {num('branchZoneRemoteAreas', 'Branch — remote areas (Rs.)', 'e.g. 480')}
                {num('branchZoneInsideValley', 'Branch — inside valley (Rs.)', 'e.g. 180')}
              </>
            ) : null}

            {num('extraWeightPercent', 'Extra weight surcharge (%)', 'e.g. 70')}
            <Text style={styles.heading}>Return rate</Text>
            {num('returnInsideValleyPercent', `Return — ${inside.toLowerCase()} (% of delivery)`, 'e.g. 50')}
            {num('returnOutsideValleyPercent', `Return — ${outside.toLowerCase()} (% of delivery)`, 'e.g. 50')}
          </>
        ) : null}
      </ScrollView>

      <BottomBar>
        <View style={styles.footer}>
          <View style={styles.back}>
            <Button
              disabled={submitting}
              label={stepIndex === 0 ? 'Cancel' : 'Back'}
              onPress={() => (stepIndex === 0 ? router.back() : goTo(stepIndex - 1))}
              variant="secondary"
            />
          </View>
          <View style={styles.forward}>
            <Button
              label={stepIndex < steps.length - 1 ? 'Next' : isEdit ? 'Save Changes' : 'Create Vendor'}
              loading={submitting}
              onPress={next}
            />
          </View>
        </View>
      </BottomBar>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  steps: { ...page, flexDirection: 'row', gap: 4, paddingBottom: 8, paddingHorizontal: 16, paddingTop: 10 },
  step: { alignItems: 'center', flex: 1, gap: 6, minHeight: 44 },
  stepBar: { backgroundColor: colors.elevated, borderRadius: 2, height: 4, width: '100%' },
  stepBarOn: { backgroundColor: colors.primary },
  stepText: { color: colors.muted, fontSize: 11, fontWeight: '600' },
  stepTextOn: { color: colors.primaryText },
  stepTextDone: { color: colors.text },
  content: { ...page, gap: 14, padding: 16, paddingBottom: 32 },
  heading: { color: colors.text, fontSize: 14, fontWeight: '700', paddingHorizontal: 4, paddingTop: 6 },
  muted: { color: colors.muted, fontSize: 13, fontWeight: '500', paddingHorizontal: 4 },
  small: { color: colors.muted, fontSize: 12, fontWeight: '500' },
  errorText: { color: '#991B1B' },
  required: { color: '#991B1B' },
  flex: { flex: 1, gap: 2, minWidth: 0 },
  locked: { gap: 6 },
  lockedLabel: { color: colors.text, fontSize: 14, fontWeight: '600' },
  lockedValue: {
    alignItems: 'center',
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderRadius: radius.small,
    borderWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 50,
    paddingHorizontal: 12,
  },
  lockedText: { color: colors.text, fontSize: 16, fontWeight: '500' },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.medium,
    borderWidth: 1,
    overflow: 'hidden',
  },
  edge: { borderTopColor: colors.border, borderTopWidth: 1 },
  docRow: { alignItems: 'center', flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  docName: { color: colors.text, fontSize: 14, fontWeight: '600' },
  docButton: {
    alignItems: 'center',
    borderColor: colors.border,
    borderRadius: radius.small,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 14,
  },
  docButtonAdd: { borderColor: colors.primary },
  docButtonText: { color: colors.text, fontSize: 14, fontWeight: '600' },
  docButtonTextAdd: { color: colors.primaryText },
  pressed: { opacity: 0.7 },
  rate: { alignItems: 'center', flexDirection: 'row', gap: 12, minHeight: 64, paddingHorizontal: 14, paddingVertical: 12 },
  rateOn: { backgroundColor: colors.primarySoft },
  rateTitle: { color: colors.text, fontSize: 15, fontWeight: '600' },
  radio: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 10, borderWidth: 2, height: 20, width: 20 },
  radioOn: { borderColor: colors.primary, borderWidth: 6 },
  footer: { flexDirection: 'row', gap: 8 },
  back: { flex: 1 },
  forward: { flex: 2 },
});
