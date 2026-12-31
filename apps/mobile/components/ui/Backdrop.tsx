import { colors } from '@/constants/theme';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet } from 'react-native';

/** Fond des écrans principaux : une lueur verte en haut, puis la couleur de fond. */
export function Backdrop(): React.JSX.Element {
  return (
    <LinearGradient
      colors={[colors.bgTop, colors.bg]}
      locations={[0, 0.45]}
      start={{ x: 0.35, y: 0 }}
      end={{ x: 0.65, y: 1 }}
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
    />
  );
}
