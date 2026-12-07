import { Redirect } from 'expo-router';

import { useAuth } from '@/lib/auth';

// "/" opens the signed-in account's section.
export default function Index() {
  const { user, section } = useAuth();
  if (!user) return <Redirect href="/login" />;
  if (user.mustChangePassword) return <Redirect href="/set-password" />;
  return <Redirect href={`/${section ?? 'login'}`} />;
}
