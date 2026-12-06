import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from 'expo-router';
import { Children, createContext, Fragment, useContext, useLayoutEffect, type ComponentProps, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type ViewProps,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radius, tones, type Tone } from '@/constants/theme';
import { formatDateTime, formatMoney } from '@/lib/format';
import { STATUS_LABELS, statusTone } from '@/lib/order-status';
import type { ParcelStatus } from '@/lib/types';

const InPanel = createContext(false);

export function Card({ style, ...props }: ViewProps) {
  return <View style={[styles.card, style]} {...props} />;
}

// A section label over a rounded card whose rows are split by 1px lines.
export function Panel({ title, style, children }: { title?: string; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  return (
    <View style={styles.panelWrap}>
      {title ? <Text style={styles.panelTitle}>{title}</Text> : null}
      <View style={styles.panel}>
        <View style={[styles.panelBody, style]}>
          <InPanel.Provider value={true}>{children}</InPanel.Provider>
        </View>
      </View>
    </View>
  );
}

export function SectionTitle({ children }: { children: string }) {
  return <Text style={styles.sectionTitle}>{children}</Text>;
}

export function Row({ label, value, strong }: { label: string; value?: string | number | null; strong?: boolean }) {
  const inPanel = useContext(InPanel);
  if (value === undefined || value === null || value === '') return null;
  return (
    <View style={[styles.row, inPanel && styles.rowInPanel]}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={[styles.rowValue, strong && styles.rowValueStrong]}>{value}</Text>
    </View>
  );
}

export function Chip({ label, tone, dot }: { label: string; tone: Tone; dot?: boolean }) {
  return (
    <View style={[styles.chip, { backgroundColor: tones[tone].background }]}>
      {dot ? <View style={[styles.chipDot, { backgroundColor: tones[tone].text }]} /> : null}
      <Text style={[styles.chipText, { color: tones[tone].text }]}>{label}</Text>
    </View>
  );
}

export function StatusChip({ status }: { status: ParcelStatus }) {
  return <Chip dot label={STATUS_LABELS[status] ?? status} tone={statusTone(status)} />;
}

/** One card whose children are split by 1px lines. */
export function Group({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const items = Children.toArray(children).filter(Boolean);
  return (
    <View style={[styles.group, style]}>
      {items.map((child, i) => (
        <Fragment key={i}>
          {i > 0 ? <View style={styles.divider} /> : null}
          {child}
        </Fragment>
      ))}
    </View>
  );
}

/** A row of a list that reads as one card: FlatList items pass first/last to round the ends. */
export function GroupItem({
  first,
  last,
  onPress,
  children,
  style,
}: {
  first: boolean;
  last: boolean;
  onPress?: () => void;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [
        styles.groupItem,
        first && styles.groupItemFirst,
        last && styles.groupItemLast,
        pressed && styles.groupItemPressed,
        style,
      ]}>
      {children}
    </Pressable>
  );
}

export function Avatar({ name, muted, size = 40 }: { name: string; muted?: boolean; size?: number }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
  return (
    <View style={[styles.avatar, { borderRadius: size / 2, height: size, width: size }, muted && styles.avatarMuted]}>
      <Text style={[styles.avatarText, { fontSize: size * 0.36 }, muted && styles.avatarTextMuted]}>{initials || '?'}</Text>
    </View>
  );
}

/** A bar fixed to the bottom of a screen, for its main action. */
export function BottomBar({ children, safeArea = true }: { children: ReactNode; safeArea?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bottomBar, { paddingBottom: 12 + (safeArea ? insets.bottom : 0) }]}>
      <View style={styles.bottomBarInner}>{children}</View>
    </View>
  );
}

/** A detail screen header: title over a muted line, with an optional pill or button on the right. */
export function useDetailHeader(title: string | undefined, subtitle?: string, right?: ReactNode) {
  const navigation = useNavigation();
  useLayoutEffect(() => {
    if (!title) return;
    navigation.setOptions({
      headerTitle: () => (
        <View style={styles.headerTitleWrap}>
          <Text numberOfLines={1} selectable style={styles.headerTitle}>
            {title}
          </Text>
          {subtitle ? (
            <Text numberOfLines={1} style={styles.headerSubtitle}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      ),
      headerRight: right ? () => <View style={styles.headerRight}>{right}</View> : undefined,
    });
  }, [navigation, title, subtitle, right]);
}

/** A chat message: yours on the right in orange, others on the left in white. */
export function Bubble({ mine, meta, children }: { mine: boolean; meta: string; children: string }) {
  return (
    <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleTheirs]}>
      <Text style={styles.bubbleMeta}>{meta}</Text>
      <Text selectable style={styles.bubbleText}>
        {children}
      </Text>
    </View>
  );
}

/** A one-line message box with a Send button beside it. */
export function MessageInput({
  value,
  onChangeText,
  onSend,
  sending,
  placeholder,
}: {
  value: string;
  onChangeText: (text: string) => void;
  onSend: () => void;
  sending: boolean;
  placeholder: string;
}) {
  const disabled = sending || !value.trim();
  return (
    <View style={styles.messageInput}>
      <TextInput
        accessibilityLabel={placeholder}
        multiline
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        style={styles.messageField}
        value={value}
      />
      <Pressable
        accessibilityRole="button"
        disabled={disabled}
        onPress={onSend}
        style={({ pressed }) => [styles.sendButton, (pressed || disabled) && styles.pressed]}>
        {sending ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Send</Text>}
      </Pressable>
    </View>
  );
}

/** Two or three tabs in a grey track; the chosen one sits on a white tile. */
export function Segmented<K extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly { key: K; label: string }[];
  value: K;
  onChange: (key: K) => void;
}) {
  return (
    <View accessibilityRole="tablist" style={styles.segmented}>
      {options.map((option) => {
        const active = option.key === value;
        return (
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            key={option.key}
            onPress={() => onChange(option.key)}
            style={[styles.segment, active && styles.segmentActive]}>
            <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Notice({ tone, children, onPress }: { tone: Tone; children: string; onPress?: () => void }) {
  return (
    <Pressable
      accessibilityLiveRegion="polite"
      accessibilityRole={onPress ? 'button' : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={[styles.notice, { backgroundColor: tones[tone].background }]}>
      <Text style={[styles.noticeText, { color: tones[tone].text }]}>{children}</Text>
    </Pressable>
  );
}

export function Button({
  label,
  onPress,
  loading,
  disabled,
  variant = 'primary',
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'danger';
}) {
  const secondary = variant !== 'primary';
  const danger = variant === 'danger';
  return (
    <Pressable
      accessibilityRole="button"
      disabled={loading || disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        secondary && styles.buttonSecondary,
        danger && styles.buttonDanger,
        (pressed || loading || disabled) && styles.pressed,
      ]}>
      {loading ? (
        <ActivityIndicator color={danger ? tones.danger.text : secondary ? colors.primaryText : '#fff'} />
      ) : (
        <Text style={[styles.buttonText, secondary && styles.buttonTextSecondary, danger && styles.buttonTextDanger]}>{label}</Text>
      )}
    </Pressable>
  );
}

export function HeaderButton({
  icon,
  label,
  onPress,
  primary,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  label: string;
  onPress: () => void;
  primary?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [styles.headerButton, primary && styles.headerButtonPrimary, pressed && styles.headerButtonPressed]}>
      <Ionicons color={primary ? '#FFFFFF' : colors.primaryText} name={icon} size={20} />
      <Text style={[styles.headerButtonText, primary && styles.headerButtonTextPrimary]}>{label}</Text>
    </Pressable>
  );
}

export function MenuRow({
  icon,
  label,
  value,
  badge,
  onPress,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  label: string;
  value?: string;
  badge?: number;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.menuRow, pressed && styles.menuRowPressed]}>
      <Ionicons color={colors.primaryText} name={icon} size={20} />
      <Text style={styles.menuLabel}>{label}</Text>
      {value ? <Text style={styles.menuValue}>{value}</Text> : null}
      {badge ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge > 99 ? '99+' : badge}</Text>
        </View>
      ) : null}
      <Ionicons color={colors.muted} name="chevron-forward" size={18} />
    </Pressable>
  );
}

export function Pills<K extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly { key: K; label: string }[];
  value: K;
  onChange: (key: K) => void;
}) {
  return (
    <View accessibilityRole="radiogroup" style={styles.pills}>
      {options.map((option) => {
        const active = option.key === value;
        return (
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
            key={option.key}
            onPress={() => onChange(option.key)}
            style={[styles.pill, active && styles.pillActive]}>
            <Text style={[styles.pillText, active && styles.pillTextActive]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Last COD payment: amount on the left, BS date and time on the right. */
export function LastPayment({ amount, at }: { amount: number; at: string }) {
  const [date, time] = formatDateTime(at).split(' ');
  return (
    <View style={styles.lastPayment}>
      <View style={styles.lastPaymentSide}>
        <Text style={styles.lastPaymentLabel}>Last payment</Text>
        <Text style={styles.lastPaymentAmount}>{formatMoney(amount)}</Text>
      </View>
      <View style={[styles.lastPaymentSide, styles.lastPaymentWhen]}>
        <Text style={styles.lastPaymentLabel}>{date}</Text>
        {time ? <Text style={styles.lastPaymentTime}>{time}</Text> : null}
      </View>
    </View>
  );
}

export function Loading() {
  return (
    <View style={styles.center}>
      <ActivityIndicator color={colors.primary} size="large" />
    </View>
  );
}

export function Message({ title, detail, onRetry }: { title: string; detail?: string; onRetry?: () => void }) {
  return (
    <View style={styles.center}>
      <Text style={styles.messageTitle}>{title}</Text>
      {detail ? <Text style={styles.messageDetail}>{detail}</Text> : null}
      {onRetry ? <Button label="Try again" variant="secondary" onPress={onRetry} /> : null}
    </View>
  );
}

// Shown when a screen is reached without its permission (a deep link, or a
// permission revoked while the app is open). The server enforces the same
// boundary; this only replaces a confusing 403 with a clear explanation.
export function NoAccess() {
  return <Message title="You don't have access" detail="Ask the account owner to grant you this permission." />;
}

export function MoreLoader({ active }: { active: boolean }) {
  return active ? <ActivityIndicator color={colors.primary} style={styles.more} /> : null;
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.medium,
    borderWidth: 1,
    padding: 16,
  },
  panelWrap: { gap: 8 },
  panel: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.medium,
    borderWidth: 1,
    overflow: 'hidden',
  },
  panelTitle: { color: colors.muted, fontSize: 13, fontWeight: '600', paddingHorizontal: 4 },
  // Pulled up 1px so the first row's line hides under the card's top edge.
  panelBody: { marginTop: -1, paddingHorizontal: 16 },
  sectionTitle: { color: colors.text, fontSize: 14, fontWeight: '700', marginBottom: 6 },
  row: { flexDirection: 'row', gap: 16, justifyContent: 'space-between', paddingVertical: 6 },
  rowInPanel: { borderTopColor: colors.border, borderTopWidth: 1, paddingVertical: 13 },
  rowLabel: { color: colors.muted, flexShrink: 1, fontSize: 14, fontWeight: '500' },
  rowValue: { color: colors.text, flexShrink: 1, fontSize: 14, fontWeight: '500', textAlign: 'right' },
  rowValueStrong: { fontWeight: '700' },
  chip: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: 999,
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  chipDot: { borderRadius: 3, height: 6, width: 6 },
  chipText: { fontSize: 12, fontWeight: '600', lineHeight: 16 },
  group: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.medium,
    borderWidth: 1,
    overflow: 'hidden',
  },
  divider: { backgroundColor: colors.border, height: 1 },
  // Shared side borders, a 1px line between rows, rounded ends.
  groupItem: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderTopWidth: 1,
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  groupItemFirst: { borderTopLeftRadius: radius.medium, borderTopRightRadius: radius.medium },
  groupItemLast: { borderBottomLeftRadius: radius.medium, borderBottomRightRadius: radius.medium, borderBottomWidth: 1 },
  groupItemPressed: { backgroundColor: colors.background },
  avatar: { alignItems: 'center', backgroundColor: '#FDE3D7', justifyContent: 'center' },
  avatarMuted: { backgroundColor: tones.neutral.background },
  avatarText: { color: colors.primaryText, fontWeight: '700' },
  avatarTextMuted: { color: tones.neutral.text },
  bottomBar: {
    backgroundColor: colors.surface,
    borderTopColor: colors.border,
    borderTopWidth: 1,
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  headerTitleWrap: { maxWidth: 220 },
  headerTitle: { color: colors.text, fontSize: 17, fontWeight: '600' },
  headerSubtitle: { color: colors.muted, fontSize: 13, fontWeight: '500' },
  headerRight: { paddingRight: 12 },
  bubble: { borderRadius: 16, gap: 2, maxWidth: '85%', paddingHorizontal: 12, paddingVertical: 10 },
  bubbleMine: { alignSelf: 'flex-end', backgroundColor: '#FDE3D7', borderBottomRightRadius: 4 },
  bubbleTheirs: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surface,
    borderBottomLeftRadius: 4,
    borderColor: colors.border,
    borderWidth: 1,
  },
  bubbleMeta: { color: colors.muted, fontSize: 12, fontWeight: '500' },
  bubbleText: { color: colors.text, fontSize: 14, fontWeight: '500', lineHeight: 20 },
  messageInput: { alignItems: 'flex-end', flexDirection: 'row', gap: 8 },
  messageField: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.small,
    borderWidth: 1,
    color: colors.text,
    flex: 1,
    fontSize: 16,
    maxHeight: 120,
    minHeight: 46,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  sendButton: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: radius.small,
    justifyContent: 'center',
    minHeight: 46,
    paddingHorizontal: 18,
  },
  bottomBarInner: { alignSelf: 'center', gap: 8, maxWidth: 720, width: '100%' },
  segmented: { backgroundColor: colors.elevated, borderRadius: radius.small, flexDirection: 'row', padding: 4 },
  segment: { alignItems: 'center', borderRadius: 9, flex: 1, justifyContent: 'center', minHeight: 40 },
  segmentActive: { backgroundColor: colors.surface },
  segmentText: { color: colors.muted, fontSize: 14, fontWeight: '600' },
  segmentTextActive: { color: colors.text, fontWeight: '700' },
  notice: { borderRadius: radius.small, padding: 12 },
  noticeText: { fontSize: 14, fontWeight: '500' },
  button: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderColor: colors.primary,
    borderRadius: radius.small,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 50,
    paddingHorizontal: 16,
  },
  buttonSecondary: { backgroundColor: colors.surface, borderColor: colors.border },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  buttonTextSecondary: { color: colors.text },
  buttonDanger: { backgroundColor: tones.danger.background, borderColor: '#FECACA' },
  buttonTextDanger: { color: tones.danger.text },
  pressed: { opacity: 0.6 },
  headerButton: { alignItems: 'center', flexDirection: 'row', gap: 4, minHeight: 44, paddingHorizontal: 16 },
  headerButtonText: { color: colors.primaryText, fontSize: 14, fontWeight: '500' },
  headerButtonPrimary: { backgroundColor: colors.primary, borderRadius: 999, marginRight: 12, paddingHorizontal: 14 },
  headerButtonTextPrimary: { color: '#FFFFFF', fontWeight: '600' },
  headerButtonPressed: { opacity: 0.7 },
  menuRow: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    flexDirection: 'row',
    gap: 12,
    minHeight: 52,
    paddingHorizontal: 16,
  },
  menuRowPressed: { backgroundColor: colors.primarySoft },
  menuLabel: { color: colors.text, flex: 1, fontSize: 14, fontWeight: '500' },
  badge: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: 11,
    height: 22,
    justifyContent: 'center',
    minWidth: 22,
    paddingHorizontal: 7,
  },
  badgeText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  menuValue: { color: colors.muted, fontSize: 14, fontWeight: '500' },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 14,
  },
  pillActive: { backgroundColor: '#FDE3D7', borderColor: colors.primary },
  pillText: { color: colors.text, fontSize: 14, fontWeight: '500' },
  pillTextActive: { color: colors.primaryText, fontWeight: '700' },
  lastPayment: {
    borderTopColor: colors.border,
    borderTopWidth: 1,
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'space-between',
    paddingTop: 12,
  },
  lastPaymentSide: { gap: 2 },
  lastPaymentWhen: { alignItems: 'flex-end' },
  lastPaymentLabel: { color: colors.muted, fontSize: 12, fontWeight: '500' },
  lastPaymentAmount: { color: colors.text, fontSize: 15, fontVariant: ['tabular-nums'], fontWeight: '700' },
  lastPaymentTime: { color: colors.text, fontSize: 13, fontVariant: ['tabular-nums'], fontWeight: '600' },
  center: { alignItems: 'center', flex: 1, gap: 10, justifyContent: 'center', padding: 32 },
  messageTitle: { color: colors.text, fontSize: 14, fontWeight: '700', textAlign: 'center' },
  messageDetail: { color: colors.muted, fontSize: 14, fontWeight: '500', textAlign: 'center' },
  more: { padding: 16 },
});
