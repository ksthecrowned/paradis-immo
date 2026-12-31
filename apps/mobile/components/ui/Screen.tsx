import { Backdrop } from '@/components/ui/Backdrop';
import { Button } from '@/components/ui/Button';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Text } from '@/components/ui/Text';
import { colors, spacing } from '@/constants/theme';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Page à un sujet : en-tête, défilement, chargement et erreur. */
export function Screen({
  title,
  subtitle,
  loading = false,
  error,
  onRetry,
  children,
}: {
  title: string;
  subtitle?: string;
  loading?: boolean;
  /** Erreur qui empêche d'afficher la page. */
  error?: string | null;
  onRetry?: () => void;
  children?: ReactNode;
}): React.JSX.Element {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Backdrop />
      <ScreenHeader title={title} subtitle={subtitle} />
      {error ? (
        <View style={styles.failed}>
          <Text style={styles.error}>{error}</Text>
          {onRetry ? <Button label="Réessayer" onPress={onRetry} /> : null}
        </View>
      ) : loading ? (
        <ActivityIndicator style={styles.loading} color={colors.primaryInk} />
      ) : (
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: insets.bottom + 32 },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  loading: { marginTop: 80 },
  failed: { gap: 18, padding: spacing.md },
  error: { fontSize: 16, lineHeight: 23, color: colors.ink },
  content: { paddingHorizontal: spacing.md, gap: 24 },
});
