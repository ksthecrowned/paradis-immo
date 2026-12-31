import { Text } from '@/components/ui/Text';
import { colors, radii } from '@/constants/theme';
import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';

export function Button({
  label,
  onPress,
  variant = 'primary',
  busy = false,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'outline' | 'ghost' | 'danger';
  busy?: boolean;
  disabled?: boolean;
}): React.JSX.Element {
  const inactive = disabled || busy;
  return (
    <Pressable
      style={({ pressed }) => [
        styles.base,
        variant === 'primary' && styles.primary,
        variant === 'outline' && styles.outline,
        (pressed || inactive) && styles.dimmed,
      ]}
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityState={{ busy, disabled: inactive }}
    >
      {busy ? (
        <ActivityIndicator
          color={variant === 'primary' ? colors.onPrimary : colors.primaryInk}
        />
      ) : (
        <Text
          style={[
            styles.text,
            variant === 'primary' && styles.primaryText,
            variant === 'danger' && styles.dangerText,
          ]}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 22,
    borderRadius: radii.full,
  },
  primary: { backgroundColor: colors.primary },
  outline: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  dimmed: { opacity: 0.6 },
  text: { fontSize: 16, fontWeight: '600', color: colors.ink },
  primaryText: { color: colors.onPrimary },
  dangerText: { color: colors.danger },
});
