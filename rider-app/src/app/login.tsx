import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Field, styles } from '@/components/ui';
import { colors, tones } from '@/constants/theme';
import { useAuth } from '@/lib/auth';

export default function LoginScreen() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!email.trim() || !password) return setError('Enter your email and password.');
    setError('');
    setSaving(true);
    try {
      await login(email.trim(), password);
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: colors.surface }]}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <ScrollView contentContainerStyle={{ alignSelf: 'center', flexGrow: 1, gap: 16, justifyContent: 'center', maxWidth: 440, padding: 24, width: '100%' }} keyboardShouldPersistTaps="handled">
          <View style={{ marginBottom: 12 }}>
            <Text style={{ color: colors.primaryText, fontSize: 24, fontWeight: '700' }}>Parcel Moover</Text>
            <Text style={{ color: colors.text, fontSize: 18, fontWeight: '600', marginTop: 4 }}>Rider log in</Text>
          </View>
          {error ? (
            <Text accessibilityLiveRegion="polite" style={{ backgroundColor: tones.danger.background, borderRadius: 4, color: tones.danger.text, padding: 12 }}>
              {error}
            </Text>
          ) : null}
          <Field autoCapitalize="none" autoComplete="email" autoCorrect={false} keyboardType="email-address" label="Email" onChangeText={setEmail} value={email} />
          <View style={styles.field}>
            <Text style={styles.text}>Password</Text>
            <View style={{ justifyContent: 'center' }}>
              <TextInput
                accessibilityLabel="Password"
                autoCapitalize="none"
                autoComplete="password"
                onChangeText={setPassword}
                onSubmitEditing={submit}
                returnKeyType="go"
                secureTextEntry={!show}
                style={[styles.input, { paddingRight: 48 }]}
                value={password}
              />
              <Pressable accessibilityLabel={show ? 'Hide password' : 'Show password'} hitSlop={8} onPress={() => setShow((s) => !s)} style={{ position: 'absolute', right: 12 }}>
                <Ionicons color={colors.muted} name={show ? 'eye-off-outline' : 'eye-outline'} size={20} />
              </Pressable>
            </View>
          </View>
          <Button label="Log in" loading={saving} onPress={submit} variant="primary" />
          <Text style={[styles.muted, { textAlign: 'center' }]}>Forgot your password? Call the office.</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
