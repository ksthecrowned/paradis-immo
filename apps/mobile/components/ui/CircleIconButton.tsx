import { colors, radii } from '@/constants/theme';
import {
  Pressable,
  StyleSheet,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

type CircleIconButtonProps = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
  size?: number;
};

/** Circular icon button — same style as auth back buttons. */
export function CircleIconButton({
  style,
  size = 48,
  children,
  accessibilityRole = 'button',
  ...rest
}: CircleIconButtonProps): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole={accessibilityRole}
      style={[styles.btn, style, { width: size, height: size }]}
      {...rest}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
