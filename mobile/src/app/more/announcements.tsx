import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { Card, Loading, Message } from '@/components/ui';
import { colors, page } from '@/constants/theme';
import { request } from '@/lib/api';
import { formatDate } from '@/lib/format';
import type { Announcement } from '@/lib/types';
import { useFetch } from '@/lib/use-fetch';

const fetchAnnouncements = (signal: AbortSignal) =>
  request<{ data: Announcement[] }>('/announcements/active', { signal }).then((response) => response.data);

export default function AnnouncementsScreen() {
  const { data, error, loading, refreshing, refresh } = useFetch(fetchAnnouncements);
  const [openId, setOpenId] = useState<string | null>(null);

  if (loading && !data) return <Loading />;
  if (!data) return <Message title="Could not load updates" detail={error ?? undefined} onRetry={refresh} />;

  return (
    <FlatList
      contentContainerStyle={styles.list}
      data={data}
      keyExtractor={(item) => item.id}
      ListEmptyComponent={<Message title="No updates right now" />}
      refreshControl={<RefreshControl onRefresh={refresh} refreshing={refreshing} tintColor={colors.primary} />}
      renderItem={({ item }) => {
        const open = item.id === openId;
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            onPress={() => setOpenId(open ? null : item.id)}>
            <Card style={styles.card}>
              <View style={styles.header}>
                <Text style={styles.title}>{item.title}</Text>
                <Ionicons color={colors.muted} name={open ? 'chevron-up' : 'chevron-down'} size={18} />
              </View>
              <Text style={styles.date}>{formatDate(item.createdAt)}</Text>
              {open ? <Text style={styles.body}>{item.body}</Text> : null}
            </Card>
          </Pressable>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  list: { ...page, flexGrow: 1, gap: 10, padding: 16 },
  card: { gap: 4 },
  header: { alignItems: 'flex-start', flexDirection: 'row', gap: 10, justifyContent: 'space-between' },
  title: { color: colors.text, flex: 1, fontSize: 15, fontWeight: '600' },
  date: { color: colors.muted, fontSize: 13, fontWeight: '500' },
  body: { color: colors.text, fontSize: 14, fontWeight: '500', lineHeight: 21, marginTop: 8 },
});
