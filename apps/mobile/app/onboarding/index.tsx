import { BrandGlyph } from '@/components/brand/BrandGlyph';
import { ClaustraWall } from '@/components/brand/ClaustraWall';
import { Text } from '@/components/ui/Text';
import { ONBOARDING_SLIDES } from '@/constants/onboarding';
import { colors, radii, spacing } from '@/constants/theme';
import { setOnboardingComplete } from '@/lib/onboarding-storage';
import { router } from 'expo-router';
import { LightStatusBar } from '@/components/ui/LightStatusBar';
import { useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function OnboardingScreen(): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const list = useRef<FlatList>(null);
  const [index, setIndex] = useState(0);
  const [slideHeight, setSlideHeight] = useState(0);
  const last = index === ONBOARDING_SLIDES.length - 1;
  const wallWidth = Math.min(width - spacing.lg * 2, height * 0.52);

  const finish = (): void => {
    void setOnboardingComplete().finally(() => router.replace('/welcome'));
  };

  const next = (): void => {
    if (last) {
      finish();
      return;
    }
    list.current?.scrollToIndex({ index: index + 1, animated: true });
    setIndex(index + 1);
  };

  return (
    <View
      style={[
        styles.screen,
        {
          paddingTop: insets.top + spacing.md,
          paddingBottom: insets.bottom + spacing.lg,
        },
      ]}
    >
      <LightStatusBar />
      <View style={styles.top}>
        <BrandGlyph height={34} color="#FFFFFF" />
        <Pressable
          onPress={finish}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Passer la présentation"
        >
          <Text style={styles.skip}>Passer</Text>
        </Pressable>
      </View>

      <FlatList
        ref={list}
        style={styles.slides}
        onLayout={(e) => setSlideHeight(e.nativeEvent.layout.height)}
        data={ONBOARDING_SLIDES}
        keyExtractor={(slide) => slide.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        getItemLayout={(_, i) => ({
          length: width,
          offset: width * i,
          index: i,
        })}
        onMomentumScrollEnd={(e) =>
          setIndex(Math.round(e.nativeEvent.contentOffset.x / width))
        }
        renderItem={({ item }) => (
          <View style={[styles.slide, { width, height: slideHeight || undefined }]}>
            <View style={styles.art}>
              <ClaustraWall source={item.image} width={wallWidth} />
            </View>
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.subtitle}>{item.subtitle}</Text>
          </View>
        )}
      />

      <View style={styles.bottom}>
        <View
          style={styles.dots}
          accessibilityLabel={`Étape ${index + 1} sur ${ONBOARDING_SLIDES.length}`}
        >
          {ONBOARDING_SLIDES.map((slide, i) => (
            <View
              key={slide.id}
              style={[styles.dot, i === index && styles.dotActive]}
            />
          ))}
        </View>
        <Pressable
          onPress={next}
          style={({ pressed }) => [styles.cta, pressed && styles.ctaPressed]}
          accessibilityRole="button"
        >
          <Text style={styles.ctaText}>{last ? 'Commencer' : 'Continuer'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0A120F' },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
  },
  skip: { fontSize: 15, fontWeight: '600', color: '#C9E0D6' },
  slides: { flex: 1 },
  slide: { paddingHorizontal: spacing.lg, justifyContent: 'flex-end' },
  art: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.lg,
  },
  title: {
    fontSize: 34,
    lineHeight: 38,
    fontWeight: '800',
    letterSpacing: -1.2,
    color: '#FFFFFF',
  },
  subtitle: {
    marginTop: 12,
    minHeight: 72,
    fontSize: 16,
    lineHeight: 24,
    color: '#C9E0D6',
  },
  bottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
  },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 10, height: 10, borderRadius: 3, backgroundColor: '#1F7A55' },
  dotActive: { width: 28, backgroundColor: colors.primary },
  cta: {
    paddingVertical: 17,
    paddingHorizontal: 32,
    borderRadius: radii.full,
    backgroundColor: colors.primary,
  },
  ctaPressed: { backgroundColor: colors.primaryHover },
  ctaText: { fontSize: 16, fontWeight: '700', color: colors.onPrimary },
});
