import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Field, FieldLabel } from '@/components/form';
import { Button, Loading, NoAccess, Notice } from '@/components/ui';
import { colors, page, radius } from '@/constants/theme';
import { request } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { Staff, StaffPermission } from '@/lib/types';

// Tickets and Remarks are separate permissions on the server but one choice here:
// ticking the row grants both, unticking removes both.
const PERMISSIONS: { label: string; values: StaffPermission[] }[] = [
  { label: 'Dashboard', values: ['DASHBOARD_ACCESS'] },
  { label: 'Orders', values: ['ORDER_ACCESS'] },
  { label: 'Finance', values: ['FINANCE_ACCESS'] },
  { label: 'User management', values: ['USER_ACCESS'] },
  { label: 'Tickets & Remarks', values: ['TICKETS_ACCESS', 'REMARKS_ACCESS'] },
  { label: 'Delivery charges', values: ['DELIVERY_CHARGES_ACCESS'] },
];

const MIN_PASSWORD = 8;

export default function StaffFormScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { isOwner } = useAuth();
  const isEdit = Boolean(id);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [permissions, setPermissions] = useState<StaffPermission[]>(['DASHBOARD_ACCESS']);
  const [enabled, setEnabled] = useState(true);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(isEdit);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    navigation.setOptions({ title: isEdit ? 'Edit staff' : 'Add staff' });
  }, [navigation, isEdit]);

  // The server has no single-staff GET, so the record comes from the list.
  useEffect(() => {
    if (!id) return;
    request<{ data: Staff[] }>('/staff')
      .then((response) => {
        const member = response.data.find((item) => item.id === id);
        if (!member) throw new Error('Staff member not found.');
        setName(member.name);
        setEmail(member.email);
        setPhone(member.phone ?? '');
        setPermissions(member.permissions);
        setEnabled(member.enabled);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [id]);

  const toggle = (values: StaffPermission[]) =>
    setPermissions((current) =>
      values.every((value) => current.includes(value))
        ? current.filter((item) => !values.includes(item))
        : [...current.filter((item) => !values.includes(item)), ...values],
    );
  const granted = PERMISSIONS.filter((group) => group.values.some((value) => permissions.includes(value))).length;

  const validate = () => {
    if (!name.trim() || !email.trim() || !phone.trim()) return 'Name, email and phone are required.';
    if (permissions.length === 0) return 'Select at least one permission.';
    if (!isEdit || password) {
      if (password.length < MIN_PASSWORD) return `Password must be at least ${MIN_PASSWORD} characters.`;
      if (password !== confirmPassword) return 'Passwords do not match.';
    }
    return null;
  };

  const submit = async () => {
    const problem = validate();
    setError(problem ?? '');
    if (problem) return;
    setSubmitting(true);
    try {
      await request(isEdit ? `/staff/${id}` : '/staff', {
        method: isEdit ? 'PATCH' : 'POST',
        body: {
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          permissions,
          enabled,
          // Sent as typed: the length check ran on this exact value, and spaces can be part of a password.
          password: password || undefined,
        },
      });
      router.back();
    } catch (e) {
      setError((e as Error).message);
      setSubmitting(false);
    }
  };

  if (!isOwner) return <NoAccess />;
  if (loading) return <Loading />;

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90} style={styles.flex}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Field autoCapitalize="words" label="Full name" onChangeText={setName} value={name} />
        <Field autoCapitalize="none" autoCorrect={false} keyboardType="email-address" label="Email" onChangeText={setEmail} value={email} />
        <Field keyboardType="phone-pad" label="Phone" onChangeText={setPhone} value={phone} />

        <View style={styles.accessHead}>
          <FieldLabel>What they can see</FieldLabel>
          <Text style={styles.count}>
            {granted} of {PERMISSIONS.length}
          </Text>
        </View>
        <View style={styles.checks}>
          {PERMISSIONS.map((group, index) => {
            const count = group.values.filter((value) => permissions.includes(value)).length;
            // Staff set up on the web may have only one of a combined pair.
            const state = count === group.values.length ? true : count > 0 ? 'mixed' : false;
            return (
              <Pressable
                accessibilityLabel={group.label}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: state }}
                key={group.label}
                onPress={() => toggle(group.values)}
                style={({ pressed }) => [styles.check, index > 0 && styles.checkDivider, pressed && styles.pressed]}>
                <Text style={styles.checkLabel}>{group.label}</Text>
                <View style={[styles.box, state !== false && styles.boxOn]}>
                  {state !== false ? <Ionicons color="#fff" name={state === 'mixed' ? 'remove' : 'checkmark'} size={16} /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>

        <Field
          autoCapitalize="none"
          label={isEdit ? 'New password (optional)' : 'Password'}
          onChangeText={setPassword}
          secureTextEntry
          value={password}
        />
        <Field autoCapitalize="none" label="Confirm password" onChangeText={setConfirmPassword} secureTextEntry value={confirmPassword} />

        {error ? <Notice tone="danger">{error}</Notice> : null}
        <Button label={isEdit ? 'Save changes' : 'Add staff'} loading={submitting} onPress={submit} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { ...page, gap: 12, padding: 16 },
  accessHead: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  count: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  checks: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.medium,
    borderWidth: 1,
    overflow: 'hidden',
  },
  check: { alignItems: 'center', flexDirection: 'row', gap: 12, minHeight: 52, paddingHorizontal: 16 },
  checkDivider: { borderTopColor: colors.border, borderTopWidth: 1 },
  pressed: { backgroundColor: colors.primarySoft },
  checkLabel: { color: colors.text, flex: 1, fontSize: 15, fontWeight: '500' },
  box: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 6,
    borderWidth: 1.5,
    height: 22,
    justifyContent: 'center',
    width: 22,
  },
  boxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
});
