import { colors } from '@/constants/theme';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '@/components/ui/Text';
import { Pressable, StyleSheet, View } from 'react-native';

type Action = {
  key: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  disabled?: boolean;
};

type Props = {
  actions: Action[];
};

export function TenantQuickActions({ actions }: Props): React.JSX.Element {
  return (
    <View style={styles.row}>
      {actions.map((action) => (
        <Pressable
          key={action.key}
          style={({ pressed }) => [
            styles.btn,
            action.disabled && styles.btnDisabled,
            pressed && !action.disabled && styles.btnPressed,
          ]}
          onPress={action.onPress}
          disabled={action.disabled}
          accessibilityRole="button"
          accessibilityLabel={action.label}
          accessibilityState={{ disabled: Boolean(action.disabled) }}
        >
          <Ionicons name={action.icon} size={23} color={colors.primaryInk} />
          <Text style={styles.label} numberOfLines={1}>
            {action.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 8,
  },
  btn: {
    flex: 1,
    alignItems: 'center',
    gap: 8,
    justifyContent: 'center',
    minHeight: 86,
    paddingHorizontal: 4,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  btnPressed: {
    opacity: 0.94,
  },
  btnDisabled: {
    opacity: 0.45,
  },
  label: {
    fontSize: 13,
    fontWeight: '500',
    color: colors.ink,
    textAlign: 'center',
  },
});
