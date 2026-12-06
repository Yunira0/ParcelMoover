import Constants from 'expo-constants';
import { ScrollView, View } from 'react-native';

import { Box, Button, Header, Row, styles } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { confirm } from '@/lib/confirm';

export default function ProfileScreen() {
  const { user, logout } = useAuth();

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
        <Button icon="log-out-outline" label="Log out" onPress={logOut} variant="danger" />
      </ScrollView>
    </View>
  );
}
