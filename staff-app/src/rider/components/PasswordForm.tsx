import { useState } from 'react';
import { Text, View } from 'react-native';

import { Button, Field, styles } from '@/rider/components/ui';
import { tones } from '@/rider/constants/theme';
import { useAuth } from '@/lib/auth';

const MIN_PASSWORD = 8;

export function PasswordForm({ onDone }: { onDone?: () => void }) {
  const { changePassword } = useAuth();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!current || !next) return setError('Fill in every field.');
    if (next.length < MIN_PASSWORD) return setError(`Use at least ${MIN_PASSWORD} characters.`);
    if (next !== again) return setError("The new passwords don't match.");
    if (next === current) return setError('Pick a password you haven\'t used here.');
    setError('');
    setSaving(true);
    try {
      await changePassword(current, next);
      onDone?.();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={{ gap: 12 }}>
      <Field autoCapitalize="none" label="Current password" onChangeText={setCurrent} secureTextEntry value={current} />
      <Field autoCapitalize="none" label="New password" onChangeText={setNext} secureTextEntry value={next} />
      <Field autoCapitalize="none" label="New password again" onChangeText={setAgain} secureTextEntry value={again} />
      {error ? <Text style={[styles.text, { color: tones.danger.text }]}>{error}</Text> : null}
      <Button label="Change password" loading={saving} onPress={submit} variant="primary" />
    </View>
  );
}
