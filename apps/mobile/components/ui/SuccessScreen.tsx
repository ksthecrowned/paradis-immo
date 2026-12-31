import { colors, radii, spacing } from '@/constants/theme';
import { Backdrop } from '@/components/ui/Backdrop';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '@/components/ui/Text';
import { Pressable, StyleSheet, View } from 'react-native';

export function SuccessScreen({
  title,
  message,
  primaryLabel,
  onPrimary,
  secondaryLabel,
  onSecondary,
  icon = 'checkmark',
}: {
  title: string;
  message: string;
  primaryLabel: string;
  onPrimary: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
}): React.JSX.Element {
  return (
    <View style={styles.screen}>
      <Backdrop />
      <View style={styles.halo}>
        <View style={styles.disc}>
          <Ionicons name={icon} size={34} color={colors.onPrimary} />
        </View>
      </View>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.message}>{message}</Text>
      <Pressable
        style={({ pressed }) => [styles.primary, pressed && styles.primaryPressed]}
        onPress={onPrimary}
        accessibilityRole="button"
        accessibilityLabel={primaryLabel}
      >
        <Text style={styles.primaryText}>{primaryLabel}</Text>
      </Pressable>
      {secondaryLabel && onSecondary ? (
        <Pressable
          onPress={onSecondary}
          accessibilityRole="button"
          accessibilityLabel={secondaryLabel}
          hitSlop={8}
        >
          <Text style={styles.secondaryText}>{secondaryLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  halo: {
    width: 104,
    height: 104,
    borderRadius: 52,
    marginBottom: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 182, 39, 0.18)',
  },
  disc: {
    width: 70,
    height: 70,
    borderRadius: 35,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  title: {
    fontSize: 28,
    fontWeight: '600',
    letterSpacing: -0.7,
    color: colors.ink,
    textAlign: 'center',
  },
  message: {
    fontSize: 17,
    lineHeight: 25,
    color: colors.muted,
    textAlign: 'center',
    marginBottom: spacing.md,
  },
  primary: {
    alignSelf: 'stretch',
    minHeight: 56,
    borderRadius: radii.full,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryPressed: {
    backgroundColor: colors.primaryHover,
  },
  primaryText: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.onPrimary,
  },
  secondaryText: {
    marginTop: spacing.sm,
    fontSize: 14,
    fontWeight: '700',
    color: colors.primaryInk,
  },
});
