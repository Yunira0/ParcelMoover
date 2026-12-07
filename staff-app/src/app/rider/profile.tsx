import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import type { ComponentProps } from 'react';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';

import { Box, Button, Header, Row, styles } from '@/rider/components/ui';
import { colors } from '@/rider/constants/theme';
import { useAuth } from '@/lib/auth';
import { confirm } from '@/lib/confirm';
import { SECTION_LABELS } from '@/lib/user';

const OFFICE_PHONE = process.env.EXPO_PUBLIC_OFFICE_PHONE ?? '';

export default function ProfileScreen() {
  const router = useRouter();
  const { user, logout, sections, section, switchSection } = useAuth();

  const logOut = async () => {
    if (await confirm('Log out?', 'You will need your email and password to log in again.', 'Log out')) logout();
  };

  return (
    <View style={styles.screen}>
      <Header title="Profile" />
      <ScrollView contentContainerStyle={styles.content}>
        <Box>
          <Row first label="Name" value={user?.fullName} />
          <Row label="Phone" value={user?.phone} />
          <Row label="Email" value={user?.email} />
        </Box>
        <Box>
          <Item first icon="lock-closed-outline" label="Change password" onPress={() => router.push('/rider/change-password')} />
          {OFFICE_PHONE ? <Item icon="call-outline" label="Call the office" onPress={() => Linking.openURL(`tel:${OFFICE_PHONE}`)} /> : null}
          <Item icon="information-circle-outline" label="App version" value={Constants.expoConfig?.version} />
        </Box>
        {sections
          .filter((other) => other !== section)
          .map((other) => (
            <Button icon="swap-horizontal-outline" key={other} label={`Switch to ${SECTION_LABELS[other]}`} onPress={() => switchSection(other)} />
          ))}
        <Button icon="log-out-outline" label="Log out" onPress={logOut} variant="danger" />
      </ScrollView>
    </View>
  );
}

function Item({
  icon,
  label,
  value,
  first,
  onPress,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  label: string;
  value?: string;
  first?: boolean;
  onPress?: () => void;
}) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.row, first && styles.first, { minHeight: 48 }, pressed && styles.pressed]}>
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: 10 }}>
        <Ionicons color={colors.muted} name={icon} size={20} />
        <Text style={styles.text}>{label}</Text>
      </View>
      {value ? <Text style={styles.muted}>{value}</Text> : null}
    </Pressable>
  );
}
