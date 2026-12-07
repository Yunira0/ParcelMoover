import { useRouter } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { PasswordForm } from '@/rider/components/PasswordForm';
import { Header, styles } from '@/rider/components/ui';

export default function ChangePasswordScreen() {
  const router = useRouter();
  return (
    <View style={styles.screen}>
      <Header back title="Change password" />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <PasswordForm onDone={() => router.back()} />
      </ScrollView>
    </View>
  );
}
