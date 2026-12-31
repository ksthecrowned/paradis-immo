import { CircleIconButton } from '@/components/ui/CircleIconButton';
import { Text, TextInput } from '@/components/ui/Text';
import { colors, radii, spacing } from '@/constants/theme';
import { useFeedback } from '@/context/FeedbackContext';
import { ensureAuthenticated } from '@/lib/auth-guard';
import { canDeleteMessage, mergeMessages } from '@/lib/conversation-messages';
import {
  conversationSubject,
  conversationTitle,
  deleteMessage,
  getConversation,
  listMessages,
  markConversationRead,
  sendMessage,
  type ChatMessage,
  type ConversationDetail,
} from '@/lib/conversations';
import { getErrorMessage } from '@/lib/feedback';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** L'API n'a pas de temps réel : on relit la conversation ouverte. */
const POLL_MS = 5000;
const PAGE = 50;

function dayLabel(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const yesterday = new Date(now.getTime() - 86_400_000);
  if (date.toDateString() === now.toDateString()) return 'Aujourd’hui';
  if (date.toDateString() === yesterday.toDateString()) return 'Hier';
  return date.toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

function hour(iso: string): string {
  return new Date(iso).toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function ConversationScreen(): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const { showFeedback } = useFeedback();
  const { id } = useLocalSearchParams<{ id: string }>();
  const conversationId = String(id ?? '');
  const [conversation, setConversation] = useState<ConversationDetail | null>(
    null,
  );
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [hasOlder, setHasOlder] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const loadingOlder = useRef(false);
  const lastReadId = useRef<string | null>(null);

  const refresh = useCallback(async () => {
    const [detail, latest] = await Promise.all([
      getConversation(conversationId),
      listMessages(conversationId),
    ]);
    setConversation(detail);
    setMessages((current) => mergeMessages(current, latest));
    const last = latest[latest.length - 1];
    if (last && last.id !== lastReadId.current) {
      await markConversationRead(conversationId, last.id);
      lastReadId.current = last.id;
    }
    return latest;
  }, [conversationId]);

  const start = useCallback(async () => {
    setError(null);
    try {
      const latest = await refresh();
      setHasOlder((older) => older || latest.length === PAGE);
    } catch (err) {
      setError(getErrorMessage(err, 'Impossible d’ouvrir la conversation'));
    }
  }, [refresh]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const poll = (): void => {
        timer = setTimeout(() => {
          void refresh()
            .then(() => active && setOffline(false))
            .catch(() => active && setOffline(true))
            .finally(() => {
              if (active) poll();
            });
        }, POLL_MS);
      };
      void (async () => {
        const ok = await ensureAuthenticated(
          router,
          `/messages/${conversationId}`,
        );
        if (!active || !ok) return;
        await start();
        if (active) poll();
      })();
      return () => {
        active = false;
        if (timer) clearTimeout(timer);
      };
    }, [conversationId, refresh, start]),
  );

  const loadOlder = async (): Promise<void> => {
    const oldest = messages[0];
    if (!hasOlder || loadingOlder.current || !oldest) return;
    loadingOlder.current = true;
    try {
      const older = await listMessages(conversationId, {
        before: oldest.createdAt,
      });
      setMessages((current) => mergeMessages(current, older));
      setHasOlder(older.length === PAGE);
    } catch {
      setOffline(true);
    } finally {
      loadingOlder.current = false;
    }
  };

  const submit = async (): Promise<void> => {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      const sent = await sendMessage(conversationId, body);
      setMessages((current) => mergeMessages(current, [sent]));
      setDraft('');
    } catch (err) {
      // Le texte reste dans le champ : rien n'est perdu.
      showFeedback({
        type: 'error',
        title: 'Message non envoyé',
        message: getErrorMessage(err, 'Vérifiez votre connexion et réessayez.'),
      });
    } finally {
      setSending(false);
    }
  };

  const askDelete = (message: ChatMessage): void => {
    if (!canDeleteMessage(message)) return;
    showFeedback({
      type: 'warning',
      title: 'Supprimer ce message ?',
      message: 'Il sera remplacé par « Message supprimé ».',
      buttons: [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: () => {
            void deleteMessage(message.id)
              .then(() => refresh())
              .catch((err: unknown) =>
                showFeedback({
                  type: 'error',
                  title: 'Message non supprimé',
                  message: getErrorMessage(err, 'Réessayez.'),
                }),
              );
          },
        },
      ],
    });
  };

  const reversed = useMemo(() => [...messages].reverse(), [messages]);
  const lastMine = useMemo(
    () => reversed.find((m) => m.mine && !m.deletedAt),
    [reversed],
  );
  const lastMineRead =
    lastMine != null &&
    conversation?.otherLastReadAt != null &&
    conversation.otherLastReadAt >= lastMine.createdAt;
  const closed = conversation != null && conversation.status !== 'OPEN';

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
        <CircleIconButton
          onPress={() =>
            router.canGoBack() ? router.back() : router.replace('/messages')
          }
          accessibilityLabel="Retour"
        >
          <Ionicons name="chevron-back" size={22} color={colors.ink} />
        </CircleIconButton>
        <Pressable
          style={styles.context}
          disabled={!conversation?.property}
          onPress={() =>
            conversation?.property &&
            router.push(`/property/${conversation.property.id}`)
          }
          accessibilityRole="button"
          accessibilityHint="Ouvre l’annonce"
        >
          {conversation?.property?.coverUrl ? (
            <Image
              source={{ uri: conversation.property.coverUrl }}
              style={styles.contextImage}
            />
          ) : null}
          <View style={styles.contextTexts}>
            <Text style={styles.name} numberOfLines={1}>
              {conversation ? conversationTitle(conversation) : ' '}
            </Text>
            <Text style={styles.subject} numberOfLines={1}>
              {conversation ? conversationSubject(conversation) : ' '}
            </Text>
          </View>
        </Pressable>
      </View>
      {offline ? (
        <Text style={styles.offline} accessibilityLiveRegion="polite">
          Connexion perdue. Les nouveaux messages arriveront dès le retour du
          réseau.
        </Text>
      ) : null}

      {error ? (
        <View style={styles.centered}>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable
            style={styles.retry}
            onPress={() => void start()}
            accessibilityRole="button"
          >
            <Text style={styles.retryText}>Réessayer</Text>
          </Pressable>
        </View>
      ) : !conversation ? (
        <View style={styles.centered}>
          <ActivityIndicator color={colors.primaryInk} />
        </View>
      ) : (
        <FlatList
          data={reversed}
          inverted
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
          onEndReached={() => void loadOlder()}
          onEndReachedThreshold={0.4}
          renderItem={({ item, index }) => {
            const older = reversed[index + 1];
            const newDay =
              !older ||
              new Date(older.createdAt).toDateString() !==
                new Date(item.createdAt).toDateString();
            const newAuthor =
              newDay || older?.side !== item.side ||
              older?.senderName !== item.senderName;
            return (
              <View>
                {newDay ? (
                  <Text style={styles.day}>{dayLabel(item.createdAt)}</Text>
                ) : null}
                {item.side === 'SYSTEM' ? (
                  <Text style={styles.system}>{item.displayBody}</Text>
                ) : (
                  <Pressable
                    onLongPress={() => askDelete(item)}
                    style={[
                      styles.bubble,
                      item.mine ? styles.bubbleMine : styles.bubbleOther,
                      newAuthor && styles.bubbleSpaced,
                    ]}
                    accessibilityHint={
                      canDeleteMessage(item)
                        ? 'Appui long pour supprimer'
                        : undefined
                    }
                  >
                    {!item.mine && newAuthor && item.senderName ? (
                      <Text style={styles.sender}>{item.senderName}</Text>
                    ) : null}
                    <Text
                      style={[
                        styles.body,
                        item.mine && styles.bodyMine,
                        item.deletedAt != null && styles.deleted,
                      ]}
                    >
                      {item.displayBody}
                    </Text>
                    <Text style={[styles.hour, item.mine && styles.hourMine]}>
                      {hour(item.createdAt)}
                    </Text>
                  </Pressable>
                )}
                {item.id === lastMine?.id ? (
                  <Text style={styles.receipt}>
                    {lastMineRead ? 'Lu' : 'Envoyé'}
                  </Text>
                ) : null}
              </View>
            );
          }}
        />
      )}

      {conversation ? (
        <View
          style={[
            styles.composer,
            { paddingBottom: Math.max(insets.bottom, 12) },
          ]}
        >
          {closed ? (
            <Text style={styles.closed}>Cette conversation est fermée.</Text>
          ) : (
            <>
              <TextInput
                value={draft}
                onChangeText={setDraft}
                placeholder="Votre message"
                placeholderTextColor={colors.muted}
                style={styles.input}
                multiline
                maxLength={5000}
                accessibilityLabel="Votre message"
              />
              <Pressable
                style={({ pressed }) => [
                  styles.send,
                  !draft.trim() && styles.sendIdle,
                  pressed && styles.pressed,
                ]}
                onPress={() => void submit()}
                disabled={!draft.trim() || sending}
                accessibilityRole="button"
                accessibilityLabel="Envoyer"
                accessibilityState={{ busy: sending, disabled: !draft.trim() }}
              >
                {sending ? (
                  <ActivityIndicator size="small" color={colors.onPrimary} />
                ) : (
                  <Ionicons
                    name="arrow-up"
                    size={23}
                    color={draft.trim() ? colors.onPrimary : colors.muted}
                  />
                )}
              </Pressable>
            </>
          )}
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: spacing.md,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  context: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  contextImage: {
    width: 46,
    height: 46,
    borderRadius: radii.md,
    backgroundColor: colors.primaryMuted,
  },
  contextTexts: { flex: 1, minWidth: 0 },
  name: { fontSize: 17, fontWeight: '700', color: colors.ink },
  subject: { fontSize: 13, color: colors.muted },
  offline: {
    paddingVertical: 8,
    paddingHorizontal: spacing.md,
    fontSize: 13,
    textAlign: 'center',
    color: colors.warning,
    backgroundColor: colors.warningSoft,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    padding: 24,
  },
  errorText: { fontSize: 15, textAlign: 'center', color: colors.ink },
  retry: {
    height: 46,
    justifyContent: 'center',
    paddingHorizontal: 24,
    borderRadius: radii.full,
    backgroundColor: colors.primary,
  },
  retryText: { fontSize: 15, fontWeight: '600', color: colors.onPrimary },
  list: { paddingHorizontal: spacing.md, paddingVertical: 12 },
  day: {
    marginTop: 18,
    marginBottom: 6,
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
    color: colors.muted,
  },
  system: {
    marginVertical: 6,
    fontSize: 13,
    textAlign: 'center',
    color: colors.muted,
  },
  bubble: {
    maxWidth: '82%',
    marginTop: 4,
    paddingHorizontal: 15,
    paddingTop: 10,
    paddingBottom: 8,
    borderRadius: 20,
  },
  bubbleSpaced: { marginTop: 12 },
  bubbleMine: {
    alignSelf: 'flex-end',
    borderBottomRightRadius: 6,
    backgroundColor: colors.primary,
  },
  bubbleOther: {
    alignSelf: 'flex-start',
    borderBottomLeftRadius: 6,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  sender: {
    marginBottom: 2,
    fontSize: 13,
    fontWeight: '600',
    color: colors.primaryInk,
  },
  body: { fontSize: 16, lineHeight: 22, color: colors.ink },
  bodyMine: { color: colors.onPrimary },
  deleted: { opacity: 0.65 },
  hour: {
    alignSelf: 'flex-end',
    marginTop: 2,
    fontSize: 12,
    color: colors.muted,
  },
  hourMine: { color: colors.onPrimary, opacity: 0.75 },
  receipt: {
    alignSelf: 'flex-end',
    marginTop: 4,
    marginRight: 6,
    fontSize: 12,
    color: colors.muted,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
    paddingTop: 10,
    paddingHorizontal: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  closed: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 14,
    textAlign: 'center',
    color: colors.muted,
  },
  input: {
    flex: 1,
    minHeight: 50,
    maxHeight: 130,
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 14,
    fontSize: 16,
    color: colors.ink,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.search,
  },
  send: {
    width: 50,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.full,
    backgroundColor: colors.primary,
  },
  sendIdle: { backgroundColor: colors.primaryMuted },
  pressed: { opacity: 0.8 },
});
