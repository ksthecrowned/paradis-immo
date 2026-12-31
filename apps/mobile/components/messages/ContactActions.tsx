import { Text } from '@/components/ui/Text';
import { colors, radii } from '@/constants/theme';
import { useOpenConversation } from '@/hooks/use-open-conversation';
import type { ConversationContext } from '@/lib/conversations';
import { Ionicons } from '@expo/vector-icons';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';

/** Écrire d'abord, appeler ensuite : les deux façons de joindre l'agence. */
export function ContactActions({
  contextType,
  contextId,
  returnTo,
  phone,
}: {
  contextType: ConversationContext;
  contextId: string;
  /** Écran où revenir après une connexion. */
  returnTo: string;
  phone?: string | null;
}): React.JSX.Element {
  const { opening, open } = useOpenConversation();

  return (
    <View style={styles.row}>
      <Pressable
        style={({ pressed }) => [styles.write, pressed && styles.pressed]}
        onPress={() => void open(contextType, contextId, returnTo)}
        disabled={opening}
        accessibilityRole="button"
        accessibilityState={{ busy: opening }}
      >
        {opening ? (
          <ActivityIndicator size="small" color={colors.onPrimary} />
        ) : (
          <>
            <Ionicons
              name="chatbubble-ellipses-outline"
              size={19}
              color={colors.onPrimary}
            />
            <Text style={styles.writeText}>Écrire</Text>
          </>
        )}
      </Pressable>
      {phone ? (
        <Pressable
          style={({ pressed }) => [styles.call, pressed && styles.pressed]}
          onPress={() =>
            void Linking.openURL(`tel:${phone.replace(/\s/g, '')}`)
          }
          accessibilityRole="button"
        >
          <Ionicons name="call-outline" size={19} color={colors.ink} />
          <Text style={styles.callText}>Appeler</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10, marginTop: 4 },
  write: {
    flex: 1,
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: radii.full,
    backgroundColor: colors.primary,
  },
  writeText: { fontSize: 15, fontWeight: '600', color: colors.onPrimary },
  call: {
    flex: 1,
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.border,
  },
  callText: { fontSize: 15, fontWeight: '600', color: colors.ink },
  pressed: { opacity: 0.85 },
});
