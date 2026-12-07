import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import type { ComponentProps, ReactNode } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, page, radius, tones, type Tone } from '@/hub/constants/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

export function Header({ title, subtitle, back, right }: { title: string; subtitle?: string; back?: boolean; right?: ReactNode }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
      <View style={styles.headerInner}>
        {back ? (
          <Pressable accessibilityLabel="Back" accessibilityRole="button" hitSlop={8} onPress={() => router.back()} style={styles.headerIcon}>
            <Ionicons color={colors.text} name="chevron-back" size={24} />
          </Pressable>
        ) : null}
        <View style={styles.flex}>
          <Text adjustsFontSizeToFit minimumFontScale={0.75} numberOfLines={1} style={styles.headerTitle}>
            {title}
          </Text>
          {subtitle ? <Text style={styles.muted}>{subtitle}</Text> : null}
        </View>
        {right}
      </View>
    </View>
  );
}

export function HeaderIcon({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityLabel={label} accessibilityRole="button" hitSlop={8} onPress={onPress} style={styles.headerIcon}>
      <Ionicons color={colors.muted} name={icon} size={22} />
    </Pressable>
  );
}

export function Box({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  if (!onPress) return <View style={[styles.box, style]}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.box, style, pressed && styles.pressed]}>
      {children}
    </Pressable>
  );
}

/** Grey heading that sits above a box. */
export function Heading({ children, count, tone }: { children: string; count?: number | string; tone?: 'danger' }) {
  return (
    <View style={styles.heading}>
      <Text style={[styles.muted, tone === 'danger' && { color: tones.danger.text }]}>{children}</Text>
      {count !== undefined ? <Text style={styles.muted}>{count}</Text> : null}
    </View>
  );
}

export function Row({
  label,
  value,
  first,
  strong,
  onPress,
}: {
  label: string;
  value?: string | number | null;
  first?: boolean;
  strong?: boolean;
  onPress?: () => void;
}) {
  if (value === undefined || value === null || value === '') return null;
  const body = (
    <>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={[styles.rowValue, strong && styles.strong]}>{value}</Text>
    </>
  );
  const style = [styles.row, first && styles.first];
  if (!onPress) return <View style={style}>{body}</View>;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [...style, pressed && styles.pressed]}>
      {body}
    </Pressable>
  );
}

/** A list row: name and amount on top, detail lines underneath. */
export function ListRow({
  title,
  right,
  lines,
  danger,
  first,
  onPress,
}: {
  title: string;
  right?: string;
  lines: string[];
  danger?: boolean;
  first?: boolean;
  onPress?: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.listRow, first && styles.first, pressed && styles.pressed]}>
      <View style={styles.between}>
        <Text numberOfLines={1} style={[styles.text, styles.flex]}>
          {title}
        </Text>
        {right ? <Text style={styles.text}>{right}</Text> : null}
      </View>
      {lines.filter(Boolean).map((line, index) => (
        <Text key={index} numberOfLines={2} style={[styles.muted, danger && { color: tones.danger.text }]}>
          {line}
        </Text>
      ))}
    </Pressable>
  );
}

export function Button({
  label,
  onPress,
  icon,
  variant = 'secondary',
  loading,
  style,
}: {
  label: string;
  onPress: () => void;
  icon?: IconName;
  variant?: 'primary' | 'secondary' | 'danger';
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const color = variant === 'primary' ? '#FFFFFF' : variant === 'danger' ? tones.danger.text : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy: loading }}
      disabled={loading}
      onPress={onPress}
      style={({ pressed }) => [styles.button, styles[variant], style, (pressed || loading) && styles.pressed]}>
      {loading ? (
        <ActivityIndicator color={color} />
      ) : (
        <>
          {icon ? <Ionicons color={color} name={icon} size={20} /> : null}
          <Text style={[styles.buttonText, { color }, variant === 'primary' && styles.primaryText]}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

export function Chip({ label, tone }: { label: string; tone: Tone }) {
  return (
    <View style={[styles.chip, { borderColor: tones[tone].text }]}>
      <Text style={[styles.chipText, { color: tones[tone].text }]}>{label}</Text>
    </View>
  );
}

export function Field({ label, ...input }: TextInputProps & { label: string }) {
  return (
    <View style={styles.field}>
      <Text style={styles.text}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor={colors.muted} style={styles.input} {...input} />
    </View>
  );
}

/** Radio-style list of choices in a bordered box. */
export function Choices({ options, value, onChange }: { options: string[]; value: string; onChange: (value: string) => void }) {
  return (
    <View style={styles.box}>
      {options.map((option, index) => {
        const on = option === value;
        return (
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            key={option}
            onPress={() => onChange(option)}
            style={[styles.choice, index === 0 && styles.first]}>
            <Text style={styles.text}>{option}</Text>
            <Ionicons color={on ? colors.primary : colors.muted} name={on ? 'radio-button-on' : 'radio-button-off'} size={22} />
          </Pressable>
        );
      })}
    </View>
  );
}

/** Bottom sheet popup. */
export function Sheet({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  return (
    <Modal animationType="slide" onRequestClose={onClose} transparent visible={open}>
      <Pressable accessibilityLabel="Close" onPress={onClose} style={styles.backdrop} />
      <SafeAreaView edges={['bottom']} style={styles.sheet}>
        <View style={styles.sheetInner}>
          <Text style={styles.sheetTitle}>{title}</Text>
          {children}
        </View>
      </SafeAreaView>
    </Modal>
  );
}

export function Loading() {
  return (
    <View style={styles.center}>
      <ActivityIndicator color={colors.primary} />
    </View>
  );
}

export function Message({ text, onRetry }: { text: string; onRetry?: () => void }) {
  return (
    <View style={styles.center}>
      <Text style={[styles.muted, styles.centerText]}>{text}</Text>
      {onRetry ? <Button label="Try again" onPress={onRetry} style={styles.retry} /> : null}
    </View>
  );
}

export const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { backgroundColor: colors.background, flex: 1 },
  // Capped so lists and buttons stay a readable width on tablets.
  content: { ...page, gap: 10, padding: 12, paddingBottom: 24 },
  header: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
    paddingBottom: 10,
    paddingHorizontal: 16,
  },
  headerInner: { ...page, alignItems: 'center', flexDirection: 'row', gap: 8 },
  headerTitle: { color: colors.text, fontSize: 18, fontWeight: '600' },
  headerIcon: { alignItems: 'center', height: 44, justifyContent: 'center', marginHorizontal: -10, width: 44 },
  box: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.small, borderWidth: 1 },
  heading: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: -4, marginHorizontal: 2, marginTop: 6 },
  row: {
    alignItems: 'center',
    borderTopColor: colors.border,
    borderTopWidth: 1,
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'space-between',
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  first: { borderTopWidth: 0 },
  rowLabel: { color: colors.muted, flexShrink: 0, fontSize: 14, fontWeight: '500' },
  rowValue: { color: colors.text, flexShrink: 1, fontSize: 15, fontVariant: ['tabular-nums'], fontWeight: '600', textAlign: 'right' },
  strong: { fontSize: 20 },
  listRow: { borderTopColor: colors.border, borderTopWidth: 1, gap: 2, paddingHorizontal: 14, paddingVertical: 11 },
  between: { flexDirection: 'row', gap: 8, justifyContent: 'space-between' },
  text: { color: colors.text, fontSize: 14, fontWeight: '500' },
  muted: { color: colors.muted, fontSize: 14, fontWeight: '500' },
  pressed: { opacity: 0.7 },
  button: {
    alignItems: 'center',
    borderRadius: radius.small,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: 16,
  },
  primary: { backgroundColor: colors.primary, borderColor: colors.primary },
  secondary: { backgroundColor: colors.surface, borderColor: colors.border },
  danger: { backgroundColor: colors.surface, borderColor: tones.danger.text },
  buttonText: { fontSize: 16, fontWeight: '600' },
  primaryText: { fontSize: 19 },
  chip: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 2 },
  chipText: { fontSize: 12, fontWeight: '500' },
  field: { gap: 6 },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.small,
    borderWidth: 1,
    color: colors.text,
    fontSize: 16,
    minHeight: 48,
    paddingHorizontal: 12,
  },
  choice: {
    alignItems: 'center',
    borderTopColor: colors.border,
    borderTopWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 48,
    paddingHorizontal: 14,
  },
  backdrop: { backgroundColor: 'rgba(3, 7, 18, 0.45)', flex: 1 },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.medium,
    borderTopRightRadius: radius.medium,
    padding: 12,
    paddingTop: 16,
  },
  sheetInner: { ...page, gap: 10 },
  sheetTitle: { color: colors.text, fontSize: 17, fontWeight: '600', marginHorizontal: 2 },
  center: { alignItems: 'center', flex: 1, gap: 12, justifyContent: 'center', padding: 24 },
  centerText: { textAlign: 'center' },
  retry: { alignSelf: 'stretch' },
});

/** Filled status pill in the dashboard's tone colours. */
export function Pill({ label, tone = 'neutral' }: { label: string; tone?: Tone }) {
  return (
    <View style={[extra.pill, { backgroundColor: tones[tone].background }]}>
      <Text style={[extra.pillText, { color: tones[tone].text }]}>{label}</Text>
    </View>
  );
}

export function Checkbox({ on }: { on: boolean }) {
  return (
    <View style={[extra.check, on ? { backgroundColor: colors.primary, borderColor: colors.primary } : null]}>
      {on ? <Ionicons color="#FFFFFF" name="checkmark" size={16} /> : null}
    </View>
  );
}

/** Row of rounded tabs, each with an optional count. */
export function Tabs<K extends string>({ tabs, value, onChange }: { tabs: { key: K; label: string; count?: number | null }[]; value: K; onChange: (key: K) => void }) {
  return (
    <View accessibilityRole="tablist" style={extra.tabs}>
      {tabs.map((tab) => {
        const on = tab.key === value;
        return (
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            key={tab.key}
            onPress={() => onChange(tab.key)}
            style={[extra.tab, on && extra.tabOn]}>
            <Text style={[extra.tabText, on && extra.tabTextOn]}>
              {tab.label}
              {tab.count !== undefined && tab.count !== null ? `  ${tab.count}` : ''}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const extra = StyleSheet.create({
  pill: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  pillText: { fontSize: 12, fontWeight: '600' },
  check: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 6,
    borderWidth: 1.5,
    height: 22,
    justifyContent: 'center',
    width: 22,
  },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tab: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 999, borderWidth: 1, minHeight: 36, justifyContent: 'center', paddingHorizontal: 14 },
  tabOn: { backgroundColor: '#FDE3D7', borderColor: colors.primary },
  tabText: { color: colors.text, fontSize: 13, fontWeight: '600' },
  tabTextOn: { color: colors.primaryText, fontWeight: '700' },
});
