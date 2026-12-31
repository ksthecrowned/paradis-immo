import { BrandGlyph } from '@/components/brand/BrandGlyph';
import { Text } from '@/components/ui/Text';
import { colors, radii, spacing } from '@/constants/theme';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { LightStatusBar } from '@/components/ui/LightStatusBar';
import {
  Image,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Cet écran reste sombre dans les deux thèmes : il est posé sur une photo. */
const NIGHT = '#0A120F';

export default function WelcomeScreen(): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();

  return (
    <View
      style={[
        styles.screen,
        {
          paddingTop: insets.top + spacing.lg,
          paddingBottom: insets.bottom + spacing.lg,
        },
      ]}
    >
      <LightStatusBar />
      <Image
        source={require('@/assets/images/welcome-house.jpg')}
        style={[styles.photo, { height: height * 0.66 }]}
        resizeMode="cover"
        accessibilityIgnoresInvertColors
      />
      <LinearGradient
        colors={['#0A120F8C', '#0A120F00', '#0A120F1A', NIGHT]}
        locations={[0, 0.3, 0.55, 1]}
        style={[styles.photo, { height: height * 0.66 + 1 }]}
      />
      <View style={styles.brand}>
        <BrandGlyph height={38} color="#FFFFFF" />
        <Text style={styles.brandName}>{'Paradis\nImmo'}</Text>
      </View>
      <View style={styles.spacer} />

      <Text style={styles.headline}>Votre immobilier, au bout des doigts</Text>
      <Text style={styles.subtitle}>
        Louez, achetez ou séjournez, puis suivez votre logement au même endroit.
      </Text>

      <View style={styles.buttons}>
        <Pressable
          style={({ pressed }) => [styles.cta, pressed && styles.ctaPressed]}
          onPress={() => router.push('/(auth)/register')}
          accessibilityRole="button"
        >
          <Text style={styles.ctaText}>Créer un compte</Text>
        </Pressable>
        <Pressable
          style={({ pressed }) => [
            styles.cta,
            styles.ctaSecondary,
            pressed && styles.ctaSecondaryPressed,
          ]}
          onPress={() => router.push('/(auth)/login')}
          accessibilityRole="button"
        >
          <Text style={[styles.ctaText, styles.ctaSecondaryText]}>
            Se connecter
          </Text>
        </Pressable>
        <Pressable
          onPress={() => router.replace('/(tabs)')}
          hitSlop={8}
          style={styles.guest}
          accessibilityRole="button"
        >
          <Text style={styles.guestText}>Voir les biens sans compte</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: spacing.lg,
    backgroundColor: NIGHT,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandName: {
    fontSize: 20,
    lineHeight: 21,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  photo: { position: 'absolute', top: 0, left: 0, right: 0, width: undefined },
  spacer: { flex: 1 },
  headline: {
    fontSize: 40,
    lineHeight: 43,
    fontWeight: '600',
    letterSpacing: -1.3,
    color: '#FFFFFF',
  },
  subtitle: {
    marginTop: 12,
    fontSize: 16,
    lineHeight: 24,
    color: '#C6D3CD',
  },
  buttons: { marginTop: 28, gap: 12 },
  cta: {
    minHeight: 56,
    borderRadius: radii.full,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaPressed: { backgroundColor: colors.primaryHover },
  ctaSecondary: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  ctaSecondaryPressed: { backgroundColor: 'rgba(255,255,255,0.16)' },
  ctaText: { fontSize: 16, fontWeight: '700', color: colors.onPrimary },
  ctaSecondaryText: { color: '#FFFFFF' },
  guest: { alignItems: 'center', paddingVertical: 10 },
  guestText: { fontSize: 15, fontWeight: '600', color: '#C6D3CD' },
});
