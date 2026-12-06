import { Redirect } from 'expo-router';

// The tab bar's + button opens the order form directly; a link to /create lands there too.
export default function CreateTab() {
  return <Redirect href="/orders/form" />;
}
