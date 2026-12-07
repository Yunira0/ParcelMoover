import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/sales/components/ui';
import { colors, page, radius, tones } from '@/sales/constants/theme';
import { useAuth } from '@/lib/auth';

// Speed lines behind the logo, echoing the ones on the bike.
const STREAKS = [
  { top: 0.19, left: -20, width: 150 },
  { top: 0.26, left: -20, width: 90 },
  { top: 0.8, right: -20, width: 120 },
  { top: 0.87, right: -20, width: 70 },
];

export default function LoginScreen() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showForgot, setShowForgot] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [bikeX] = useState(() => new Animated.Value(0));

  // A small lean back, then the bike rides off the right edge of the screen.
  const rideOff = async () => {
    if (await AccessibilityInfo.isReduceMotionEnabled().catch(() => false)) return;
    await new Promise<void>((resolve) => {
      // Animations pause while the app is in the background; login shouldn't wait on one.
      setTimeout(resolve, 900);
      Animated.sequence([
        Animated.timing(bikeX, { toValue: -14, duration: 160, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(bikeX, { toValue: width, duration: 520, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
      ]).start(() => resolve());
    });
  };

  const submit = async () => {
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await login(email.trim(), password, rideOff);
    } catch (e) {
      // The bike may already have ridden off; bring it back for the next try.
      bikeX.setValue(0);
      setError((e as Error).message);
      setSubmitting(false);
    }
  };

  const heroHeight = 300 + insets.top;

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.screen}>
        <ScrollView bounces={false} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={[styles.hero, { height: heroHeight, paddingTop: insets.top }]}>
            {STREAKS.map((streak, i) => (
              <View
                key={i}
                style={[styles.streak, { top: streak.top * heroHeight, left: streak.left, right: streak.right, width: streak.width }]}
              />
            ))}
            <View style={styles.tile}>
              <Animated.View style={[styles.logo, { transform: [{ translateX: bikeX }] }]}>
                <Image contentFit="contain" source={require('@/../assets/images/logo-icon.png')} style={styles.logoImage} />
              </Animated.View>
            </View>
            <Text accessibilityRole="header" style={styles.brand}>Parcel Moover</Text>
          </View>

          <View style={[styles.panel, { paddingBottom: 24 + insets.bottom }]}>
            <View style={styles.form}>
              <Text style={styles.title}>Staff log in</Text>

              {error ? (
                <View accessibilityLiveRegion="polite" style={styles.error}>
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              ) : null}

              <View style={styles.field}>
                <Text style={styles.label}>Email</Text>
                <TextInput
                  accessibilityLabel="Email"
                  autoCapitalize="none"
                  autoComplete="email"
                  autoCorrect={false}
                  keyboardType="email-address"
                  onChangeText={setEmail}
                  returnKeyType="next"
                  style={styles.input}
                  value={email}
                />
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>Password</Text>
                <View style={styles.passwordWrap}>
                  <TextInput
                    accessibilityLabel="Password"
                    autoCapitalize="none"
                    autoComplete="password"
                    onChangeText={setPassword}
                    onSubmitEditing={submit}
                    returnKeyType="go"
                    secureTextEntry={!showPassword}
                    style={[styles.input, styles.passwordInput]}
                    value={password}
                  />
                  <Pressable
                    accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                    accessibilityRole="button"
                    hitSlop={8}
                    onPress={() => setShowPassword((shown) => !shown)}
                    style={styles.eye}>
                    <Ionicons color={colors.muted} name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} />
                  </Pressable>
                </View>
              </View>

              <Pressable
                accessibilityRole="button"
                hitSlop={8}
                onPress={() => setShowForgot((shown) => !shown)}
                style={styles.forgot}>
                <Text style={styles.forgotText}>Forgot password?</Text>
              </Pressable>
              {showForgot ? (
                <Text accessibilityLiveRegion="polite" style={styles.forgotHelp}>
                  Ask your admin to reset your password.
                </Text>
              ) : null}

              <Button label="Log in" loading={submitting} onPress={submit} />
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.primary, flex: 1 },
  scroll: { flexGrow: 1 },
  hero: { alignItems: 'center', gap: 16, justifyContent: 'center', overflow: 'hidden', paddingBottom: 28 },
  streak: { backgroundColor: 'rgba(255, 255, 255, 0.22)', borderRadius: 3, height: 6, position: 'absolute' },
  tile: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 32,
    boxShadow: '0 12px 28px rgba(3, 7, 18, 0.18)',
    height: 112,
    justifyContent: 'center',
    width: 112,
  },
  logo: { height: 56, width: 78 },
  logoImage: { height: '100%', width: '100%' },
  brand: { color: '#FFFFFF', fontSize: 28, fontWeight: '700', letterSpacing: -0.8 },
  panel: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    flex: 1,
    marginTop: -28,
    paddingHorizontal: 20,
    paddingTop: 28,
  },
  form: { ...page, gap: 16, maxWidth: 440 },
  title: { color: colors.text, fontSize: 26, fontWeight: '700', letterSpacing: -0.6 },
  error: { backgroundColor: tones.danger.background, borderRadius: radius.small, padding: 12 },
  errorText: { color: tones.danger.text, fontSize: 14, fontWeight: '500' },
  field: { gap: 6 },
  label: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.small,
    borderWidth: 1,
    color: colors.text,
    fontSize: 16,
    minHeight: 48,
    paddingHorizontal: 14,
  },
  passwordWrap: { justifyContent: 'center' },
  passwordInput: { paddingRight: 46 },
  eye: { position: 'absolute', right: 14 },
  forgot: { alignSelf: 'flex-end' },
  forgotText: { color: colors.primaryText, fontSize: 14, fontWeight: '600' },
  forgotHelp: { color: colors.muted, fontSize: 14, fontWeight: '500' },
});
