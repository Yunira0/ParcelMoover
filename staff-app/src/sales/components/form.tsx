import { Ionicons } from '@expo/vector-icons';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { FlatList, Keyboard, Modal, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, page, radius, tones } from '@/sales/constants/theme';

export function Field({
  label,
  error,
  hint,
  multiline,
  ...input
}: TextInputProps & { label: string; error?: string; hint?: string }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        multiline={multiline}
        placeholderTextColor={colors.muted}
        style={[styles.input, multiline && styles.inputMultiline, error ? styles.inputError : null]}
        textAlignVertical={multiline ? 'top' : undefined}
        {...input}
      />
      {error ? <Text style={styles.error}>{error}</Text> : hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

export function FieldLabel({ children }: { children: string }) {
  return <Text style={styles.label}>{children}</Text>;
}

export type SelectOption = { id: string; label: string; description?: string };

export function SelectField({
  label,
  options,
  value,
  onChange,
  error,
  placeholder = 'Select',
  searchPlaceholder = 'Search',
  renderTrigger,
}: {
  label: string;
  options: SelectOption[];
  value: string;
  onChange: (id: string) => void;
  error?: string;
  placeholder?: string;
  searchPlaceholder?: string;
  /** Replaces the labelled field with a custom button that opens the same picker. */
  renderTrigger?: (open: () => void, selected?: SelectOption) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const selected = options.find((option) => option.id === value);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (option) => option.label.toLowerCase().includes(q) || option.description?.toLowerCase().includes(q),
    );
  }, [options, query]);

  const close = () => {
    setOpen(false);
    setQuery('');
  };

  return (
    <View style={renderTrigger ? undefined : styles.field}>
      {renderTrigger ? (
        renderTrigger(() => setOpen(true), selected)
      ) : (
        <>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        accessibilityLabel={label}
        accessibilityRole="button"
        onPress={() => setOpen(true)}
        style={[styles.input, styles.select, error ? styles.inputError : null]}>
        <Text numberOfLines={1} style={[styles.selectText, !selected && styles.selectPlaceholder]}>
          {selected?.label ?? placeholder}
        </Text>
        <Ionicons color={colors.muted} name="chevron-down" size={18} />
      </Pressable>
      {error ? <Text style={styles.error}>{error}</Text> : null}
        </>
      )}

      <Modal animationType="slide" onRequestClose={close} visible={open}>
        <SafeAreaView style={styles.modal}>
          <View style={styles.modalInner}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{label}</Text>
              <Pressable accessibilityLabel="Close" accessibilityRole="button" hitSlop={10} onPress={close}>
                <Ionicons color={colors.text} name="close" size={24} />
              </Pressable>
            </View>
            <TextInput
              accessibilityLabel={searchPlaceholder}
              autoCorrect={false}
              onChangeText={setQuery}
              placeholder={searchPlaceholder}
              placeholderTextColor={colors.muted}
              style={styles.input}
              value={query}
            />
            <FlatList
              data={matches}
              keyboardShouldPersistTaps="handled"
              keyExtractor={(option) => option.id}
              ListEmptyComponent={<Text style={styles.hint}>No matches.</Text>}
              renderItem={({ item }) => (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: item.id === value }}
                  onPress={() => {
                    onChange(item.id);
                    close();
                  }}
                  style={({ pressed }) => [styles.option, pressed && styles.optionPressed]}>
                  <Text style={[styles.optionLabel, item.id === value && styles.optionSelected]}>{item.label}</Text>
                  {item.description ? (
                    <Text numberOfLines={2} style={styles.hint}>
                      {item.description}
                    </Text>
                  ) : null}
                </Pressable>
              )}
            />
          </View>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const MAX_MATCHES = 8;

/** Type to search; matches drop down right under the field, and tapping one picks it. */
export function SearchField({
  label,
  options,
  value,
  onChange,
  error,
  placeholder = 'Start typing',
}: {
  label: string;
  options: SelectOption[];
  value: string;
  onChange: (id: string) => void;
  error?: string;
  placeholder?: string;
}) {
  const selected = options.find((option) => option.id === value);
  const [query, setQuery] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const text = query ?? selected?.label ?? '';

  const matches = useMemo(() => {
    const q = (query ?? '').trim().toLowerCase();
    if (!q) return options.slice(0, MAX_MATCHES);
    // Names that start with the text first, then ones that contain it, then branches covering a matching area.
    const starts = options.filter((option) => option.label.toLowerCase().startsWith(q));
    const contains = options.filter((option) => !starts.includes(option) && option.label.toLowerCase().includes(q));
    const covers = options.filter(
      (option) => !starts.includes(option) && !contains.includes(option) && option.description?.toLowerCase().includes(q),
    );
    return [...starts, ...contains, ...covers].slice(0, MAX_MATCHES);
  }, [options, query]);

  const pick = (option: SelectOption) => {
    onChange(option.id);
    setQuery(null);
    setOpen(false);
    Keyboard.dismiss();
  };

  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.input, styles.select, error ? styles.inputError : null, open && styles.inputOpen]}>
        <Ionicons color={colors.muted} name="search" size={18} />
        <TextInput
          accessibilityLabel={label}
          autoCorrect={false}
          onBlur={() => {
            // Wait a moment so a tap on a match lands before the list closes.
            blurTimer.current = setTimeout(() => {
              setOpen(false);
              setQuery(null);
            }, 200);
          }}
          onChangeText={(next) => {
            setQuery(next);
            setOpen(true);
            if (value) onChange('');
          }}
          onFocus={() => {
            if (blurTimer.current) clearTimeout(blurTimer.current);
            setOpen(true);
          }}
          placeholder={placeholder}
          placeholderTextColor={colors.muted}
          style={styles.searchText}
          value={text}
        />
        {text ? (
          <Pressable
            accessibilityLabel={`Clear ${label}`}
            hitSlop={8}
            onPress={() => {
              setQuery('');
              onChange('');
            }}>
            <Ionicons color={colors.muted} name="close-circle" size={18} />
          </Pressable>
        ) : null}
      </View>
      {open ? (
        <View accessibilityRole="list" style={styles.matches}>
          {matches.length === 0 ? <Text style={styles.noMatch}>No matches.</Text> : null}
          {matches.map((option, index) => (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: option.id === value }}
              key={option.id}
              onPress={() => pick(option)}
              style={({ pressed }) => [styles.match, index > 0 && styles.matchDivider, pressed && styles.optionPressed]}>
              <Text style={[styles.optionLabel, option.id === value && styles.optionSelected]}>{option.label}</Text>
              {option.description ? (
                <Text numberOfLines={1} style={styles.hint}>
                  {option.description}
                </Text>
              ) : null}
            </Pressable>
          ))}
        </View>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  label: { color: colors.text, fontSize: 14, fontWeight: '600' },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.small,
    borderWidth: 1,
    color: colors.text,
    fontSize: 16,
    minHeight: 48,
    paddingHorizontal: 14,
  },
  inputMultiline: { minHeight: 92, paddingVertical: 12 },
  inputError: { borderColor: tones.danger.text },
  error: { color: tones.danger.text, fontSize: 13, fontWeight: '500' },
  hint: { color: colors.muted, fontSize: 13, fontWeight: '500' },
  select: { alignItems: 'center', flexDirection: 'row', gap: 8, justifyContent: 'space-between' },
  selectText: { color: colors.text, flex: 1, fontSize: 16 },
  selectPlaceholder: { color: colors.muted },
  modal: { backgroundColor: colors.surface, flex: 1 },
  modalInner: { ...page, flex: 1, gap: 12, padding: 16 },
  modalHeader: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  modalTitle: { color: colors.text, fontSize: 18, fontWeight: '600' },
  option: { borderBottomColor: colors.border, borderBottomWidth: 1, gap: 2, paddingVertical: 12 },
  optionPressed: { backgroundColor: colors.primarySoft },
  optionLabel: { color: colors.text, fontSize: 15, fontWeight: '500' },
  optionSelected: { color: colors.primaryText, fontWeight: '700' },
  inputOpen: { borderColor: colors.primary },
  // The outer box shows focus, so the web input drops its own focus outline.
  searchText: { color: colors.text, flex: 1, fontSize: 16, minHeight: 46, minWidth: 0, outlineWidth: 0 },
  matches: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.small,
    borderWidth: 1,
    overflow: 'hidden',
  },
  match: { gap: 2, justifyContent: 'center', minHeight: 48, paddingHorizontal: 14, paddingVertical: 10 },
  matchDivider: { borderTopColor: colors.border, borderTopWidth: 1 },
  noMatch: { color: colors.muted, fontSize: 14, fontWeight: '500', padding: 14 },
});
