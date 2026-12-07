import { Redirect } from 'expo-router';

// Only here to hold the Scan button's place in the tab bar; the button opens /scan directly.
export default function ScanButtonRoute() {
  return <Redirect href="/hub/scan" />;
}
