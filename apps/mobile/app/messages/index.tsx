import { Backdrop } from '@/components/ui/Backdrop';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Text } from '@/components/ui/Text';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { colors, radii, spacing } from '@/constants/theme';
import { ensureAuthenticated } from '@/lib/auth-guard';
import {
  conversationSubject,
  conversationTitle,
  listConversations,
  type Conversation,
} from '@/lib/conversations';
import { getErrorMessage } from '@/lib/feedback';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

function when(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  const today = new Date();
  if (date.toDateString() === today.toDateString()) {
    return date.toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}

export default function MessagesScreen(): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const [rows, setRows] = useState<Conversation[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const page = useRef(1);
  const loadingMore = useRef(false);

  const load = useCallback(async () => {
    try {
      const first = await listConversations();
      page.current = 1;
      setRows(first.data);
      setHasMore(first.hasMore);
      setError(null);
    } catch (err) {
      setError(getErrorMessage(err, 'Impossible de charger vos messages'));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void (async () => {
        const ok = await ensureAuthenticated(router, '/messages');
        if (active && ok) await load();
      })();
      return () => {
        active = false;
      };
    }, [load]),
  );

  const loadMore = async (): Promise<void> => {
    if (!hasMore || loadingMore.current) return;
    loadingMore.current = true;
    try {
      const next = await listConversations(page.current + 1);
      page.current += 1;
      setRows((current) => {
        const known = new Set((current ?? []).map((c) => c.id));
        return [
          ...(current ?? []),
          ...next.data.filter((c) => !known.has(c.id)),
        ];
      });
      setHasMore(next.hasMore);
    } catch (err) {
      setError(getErrorMessage(err, 'Impossible de charger la suite'));
    } finally {
      loadingMore.current = false;
    }
  };

  return (
    <View style={styles.screen}>
      <Backdrop />
      <ScreenHeader title="Messages" />
      <FlatList
        data={rows ?? []}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{
          paddingHorizontal: spacing.md,
          paddingBottom: insets.bottom + 24,
        }}
        onEndReached={() => void loadMore()}
        onEndReachedThreshold={0.4}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.primaryInk}
            onRefresh={() => {
              setRefreshing(true);
              void load().finally(() => setRefreshing(false));
            }}
          />
        }
        ListHeaderComponent={
          error ? (
            <View style={styles.error}>
              <Text style={styles.errorText}>{error}</Text>
              <Pressable
                onPress={() => void load()}
                hitSlop={10}
                accessibilityRole="button"
              >
                <Text style={styles.retry}>Réessayer</Text>
              </Pressable>
            </View>
          ) : null
        }
        ListEmptyComponent={
          rows ? (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>Aucun message</Text>
              <Text style={styles.emptyBody}>
                Ouvrez une annonce et touchez « Écrire » pour poser une question
                à l’agence.
              </Text>
              <Pressable
                style={styles.emptyCta}
                onPress={() => router.push('/search')}
                accessibilityRole="button"
              >
                <Text style={styles.emptyCtaText}>Voir les biens</Text>
              </Pressable>
            </View>
          ) : error ? null : (
            <ActivityIndicator
              style={styles.loading}
              color={colors.primaryInk}
            />
          )
        }
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        renderItem={({ item }) => {
          const unread = item.unreadCount > 0;
          const title = conversationTitle(item);
          return (
            <Pressable
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              onPress={() => router.push(`/messages/${item.id}`)}
              accessibilityRole="button"
              accessibilityLabel={`${title}, ${conversationSubject(item)}${
                unread ? `, ${item.unreadCount} non lus` : ''
              }`}
            >
              {item.property?.coverUrl ? (
                <Image
                  source={{ uri: item.property.coverUrl }}
                  style={styles.cover}
                />
              ) : (
                <UserAvatar name={title} size={56} />
              )}
              <View style={styles.texts}>
                <View style={styles.line}>
                  <Text style={styles.title} numberOfLines={1}>
                    {title}
                  </Text>
                  <Text style={[styles.time, unread && styles.timeUnread]}>
                    {when(item.lastMessageAt)}
                  </Text>
                </View>
                <Text style={styles.subject} numberOfLines={1}>
                  {conversationSubject(item)}
                </Text>
                <View style={styles.line}>
                  <Text
                    style={[styles.preview, unread && styles.previewUnread]}
                    numberOfLines={1}
                  >
                    {item.lastMessagePreview}
                  </Text>
                  {unread ? (
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>
                        {item.unreadCount > 99 ? '99+' : item.unreadCount}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 14,
  },
  pressed: { opacity: 0.7 },
  separator: { height: 1, marginLeft: 70, backgroundColor: colors.border },
  cover: {
    width: 56,
    height: 56,
    borderRadius: radii.lg,
    backgroundColor: colors.primaryMuted,
  },
  texts: { flex: 1, minWidth: 0, gap: 2 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { flex: 1, fontSize: 16, fontWeight: '600', color: colors.ink },
  time: { fontSize: 13, color: colors.muted },
  timeUnread: { color: colors.primaryInk, fontWeight: '600' },
  subject: { fontSize: 13, color: colors.muted },
  preview: { flex: 1, fontSize: 15, color: colors.muted },
  previewUnread: { color: colors.ink, fontWeight: '600' },
  badge: {
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  badgeText: { fontSize: 12, fontWeight: '700', color: colors.onPrimary },
  loading: { marginTop: 80 },
  error: {
    padding: spacing.md,
    marginBottom: 8,
    gap: 6,
    borderRadius: radii.lg,
    backgroundColor: colors.dangerSoft,
  },
  errorText: { fontSize: 14, color: colors.danger },
  retry: { fontSize: 14, fontWeight: '700', color: colors.ink },
  empty: { alignItems: 'center', paddingTop: 96, paddingHorizontal: 24, gap: 8 },
  emptyTitle: { fontSize: 20, fontWeight: '700', color: colors.ink },
  emptyBody: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    color: colors.muted,
  },
  emptyCta: {
    height: 50,
    justifyContent: 'center',
    paddingHorizontal: 26,
    marginTop: 12,
    borderRadius: radii.full,
    backgroundColor: colors.primary,
  },
  emptyCtaText: { fontSize: 15, fontWeight: '600', color: colors.onPrimary },
});
