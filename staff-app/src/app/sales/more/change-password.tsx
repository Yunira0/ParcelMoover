import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { Field } from '@/sales/components/form';
import { Button, Notice } from '@/sales/components/ui';
import { page } from '@/sales/constants/theme';
import { useAuth } from '@/lib/auth';

const MIN_PASSWORD = 8;

export default function ChangePasswordScreen() {
  const { changePassword } = useAuth();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setDone(false);
    if (!current || !next) return setError('Please fill in all fields.');
    if (next.length < MIN_PASSWORD) return setError(`New password must be at least ${MIN_PASSWORD} characters.`);
    if (next !== again) return setError('Passwords do not match.');
    setError('');
    setSaving(true);
    try {
      await changePassword(current, next);
      setCurrent('');
      setNext('');
      setAgain('');
      setDone(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Field autoCapitalize="none" label="Current password" onChangeText={setCurrent} secureTextEntry value={current} />
      <Field autoCapitalize="none" label="New password" onChangeText={setNext} secureTextEntry value={next} />
      <Field autoCapitalize="none" label="Confirm new password" onChangeText={setAgain} secureTextEntry value={again} />
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {done ? <Notice tone="success">Password changed.</Notice> : null}
      <Button label="Change password" loading={saving} onPress={submit} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { ...page, gap: 12, padding: 16 },
});
