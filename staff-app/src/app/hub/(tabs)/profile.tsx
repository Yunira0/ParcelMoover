import Constants from 'expo-constants';
import { ScrollView, View } from 'react-native';

import { Box, Button, Header, Row, styles } from '@/hub/components/ui';
import { useAuth } from '@/lib/auth';
import { confirm } from '@/lib/confirm';
import { SECTION_LABELS } from '@/lib/user';

export default function ProfileScreen() {
  const { user, logout, sections, section, switchSection } = useAuth();

  const logOut = async () => {
    if (await confirm('Log out?', 'You will need your email and password to log in again.', 'Log out')) logout();
  };

  return (
    <View style={styles.screen}>
      <Header back title="Profile" />
      <ScrollView contentContainerStyle={styles.content}>
        <Box>
          <Row first label="Name" value={user?.fullName} />
          <Row label="Hub" value={user?.locationName} />
          <Row label="Email" value={user?.email} />
          <Row label="App version" value={Constants.expoConfig?.version} />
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
