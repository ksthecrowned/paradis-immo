import { colors, spacing } from '@/constants/theme';
import { isAuthenticated } from '@/lib/auth';
import { hasCompletedOnboarding } from '@/lib/onboarding-storage';
import { Redirect, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Boot gate only. Welcome lives at `/welcome` because `(tabs)/index` also
 * resolves to `/`, so `router.replace('/')` from tabs is a no-op.
 */
export default function IndexScreen(): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const [ready, setReady] = useState(false);
  const [authed, setAuthed] = useState(false);
  const [introSeen, setIntroSeen] = useState(true);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setReady(false);
      void Promise.all([
        isAuthenticated(),
        hasCompletedOnboarding().catch(() => true),
      ]).then(([ok, seen]) => {
        if (!active) return;
        setAuthed(ok);
        setIntroSeen(seen);
        setReady(true);
      });
      return () => {
        active = false;
      };
    }, []),
  );

  if (!ready) {
    return (
      <View style={[styles.boot, { paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.logoContainer}>
          <Image
            source={require('@/assets/logo-paradis-immo-white.png')}
            style={styles.logo}
            resizeMode="contain"
          />
        </View>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (authed) {
    return <Redirect href="/(tabs)" />;
  }

  return <Redirect href={introSeen ? '/welcome' : '/onboarding'} />;
}

const styles = StyleSheet.create({
  boot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brand,
  },
  logoContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.md,
  },
  logo: {
    width: 250,
    height: 250,
    resizeMode: 'contain',
  },
});
