import { ScrollView, Text, View } from 'react-native';

import { PasswordForm } from '@/rider/components/PasswordForm';
import { Button, Header, styles } from '@/rider/components/ui';
import { useAuth } from '@/lib/auth';

// Shown instead of the app until a forced password change is done.
export default function SetPasswordScreen() {
  const { logout } = useAuth();
  return (
    <View style={styles.screen}>
      <Header title="Set a new password" />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.muted}>The office asked you to change your password before you continue.</Text>
        <PasswordForm />
        <Button label="Log out" onPress={logout} />
      </ScrollView>
    </View>
  );
}
