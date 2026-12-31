import { Text } from '@/components/ui/Text';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { colors, radii } from '@/constants/theme';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Props = {
  contactName: string;
  contactRole: string;
  available: boolean;
  ctaLabel: string;
  blockedTitle: string;
  statusBadge: string | null;
  onCtaPress: () => void;
  onOpenActions: () => void;
};

/** Place à laisser sous le contenu pour la barre flottante. */
export const DETAIL_FOOTER_SPACE = 112;

export function PropertyDetailFooter({
  contactName,
  contactRole,
  available,
  ctaLabel,
  blockedTitle,
  statusBadge,
  onCtaPress,
  onOpenActions,
}: Props): React.JSX.Element {
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, 12) + 8 }]}
      pointerEvents="box-none"
    >
      <LinearGradient
        colors={[`${colors.bg}00`, colors.bg]}
        locations={[0, 0.6]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <View style={styles.bar}>
      {available ? (
        <>
          <UserAvatar name={contactName} size={48} />
          <View style={styles.contact}>
            <Text style={styles.name} numberOfLines={1}>
              {contactName}
            </Text>
            <Text style={styles.role} numberOfLines={1}>
              {contactRole}
            </Text>
          </View>
        </>
      ) : (
        <View style={[styles.contact, styles.blocked]}>
          <Text style={[styles.name, { color: colors.danger }]} numberOfLines={1}>
            {blockedTitle}
          </Text>
          {statusBadge ? (
            <Text style={styles.role} numberOfLines={1}>
              {statusBadge}
            </Text>
          ) : null}
        </View>
      )}
      <Pressable
        style={({ pressed }) => [styles.more, pressed && styles.pressed]}
        onPress={onOpenActions}
        accessibilityRole="button"
        accessibilityLabel="Appeler, partager et autres actions"
      >
        <Ionicons name="ellipsis-horizontal" size={21} color={colors.ink} />
      </Pressable>
      {available ? (
        <Pressable
          style={({ pressed }) => [styles.cta, pressed && styles.ctaPressed]}
          onPress={onCtaPress}
          accessibilityRole="button"
        >
          <Text style={styles.ctaText}>{ctaLabel}</Text>
        </Pressable>
      ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 36,
    paddingHorizontal: 14,
  },
  bar: {
    height: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 8,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.floating,
  },
  contact: { flex: 1, minWidth: 0 },
  blocked: { paddingLeft: 16 },
  name: { fontSize: 15, fontWeight: '600', color: colors.ink },
  role: { fontSize: 13, color: colors.muted },
  more: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pressed: { opacity: 0.7 },
  cta: {
    height: 54,
    justifyContent: 'center',
    paddingHorizontal: 24,
    borderRadius: radii.full,
    backgroundColor: colors.primary,
  },
  ctaPressed: { backgroundColor: colors.primaryHover },
  ctaText: { fontSize: 16, fontWeight: '600', color: colors.onPrimary },
});
