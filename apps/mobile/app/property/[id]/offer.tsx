import { OfferForm } from '@/components/offers/OfferForm';
import { PropertySummaryCard } from '@/components/property/PropertySummaryCard';
import { Backdrop } from '@/components/ui/Backdrop';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { SuccessScreen } from '@/components/ui/SuccessScreen';
import { Text } from '@/components/ui/Text';
import { colors, radii, spacing } from '@/constants/theme';
import { useCatalogProperty } from '@/hooks/use-catalog-property';
import { ensureAuthenticated } from '@/lib/auth-guard';
import { getErrorMessage } from '@/lib/feedback';
import {
  createOffer,
  isOpenOffer,
  listMyOffers,
  type SaleOffer,
} from '@/lib/sale-offers';
import { isConversionBlocked } from '@/types/property';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function NewOfferScreen(): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const propertyId = String(id ?? '');
  const { property, loading } = useCatalogProperty(propertyId);
  /** `undefined` tant que l'API n'a pas répondu. */
  const [current, setCurrent] = useState<SaleOffer | null | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<SaleOffer | null>(null);

  const check = useCallback(async () => {
    setError(null);
    try {
      const mine = await listMyOffers();
      setCurrent(
        mine.find(
          (offer) =>
            offer.propertyId === propertyId &&
            (isOpenOffer(offer) || offer.status === 'ACCEPTED'),
        ) ?? null,
      );
    } catch (err) {
      setError(getErrorMessage(err, 'Impossible de vérifier vos offres'));
    }
  }, [propertyId]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void (async () => {
        const ok = await ensureAuthenticated(
          router,
          `/property/${propertyId}/offer`,
        );
        if (active && ok) await check();
      })();
      return () => {
        active = false;
      };
    }, [check, propertyId]),
  );

  if (sent) {
    return (
      <SuccessScreen
        title="Offre envoyée"
        message="Le vendeur a 7 jours pour répondre. Vous serez prévenu dès qu’il accepte, refuse ou propose un autre prix."
        primaryLabel="Suivre mon offre"
        onPrimary={() => router.replace(`/offers/${sent.id}`)}
        secondaryLabel="Retour au bien"
        onSecondary={() => router.replace(`/property/${propertyId}`)}
      />
    );
  }

  const waiting = loading || (current === undefined && !error);
  const unavailable =
    !property || property.mode !== 'SALE' || isConversionBlocked(property);

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Backdrop />
      <ScreenHeader title="Faire une offre" />
      {waiting ? (
        <ActivityIndicator style={styles.loading} color={colors.primaryInk} />
      ) : (
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: insets.bottom + 32 },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          {property ? <PropertySummaryCard property={property} /> : null}
          {error ? (
            <Notice
              text={error}
              label="Réessayer"
              onPress={() => void check()}
            />
          ) : current ? (
            <Notice
              text="Vous avez déjà une offre en cours sur ce bien."
              label="Voir mon offre"
              onPress={() => router.replace(`/offers/${current.id}`)}
            />
          ) : unavailable ? (
            <Notice
              text="Ce bien n’accepte pas d’offre pour le moment."
              label="Voir d’autres biens"
              onPress={() => router.replace('/search')}
            />
          ) : (
            <OfferForm
              initial={{ price: Math.round(property.priceAmount) }}
              submitLabel="Envoyer mon offre"
              onSubmit={async (input) => {
                setSent(await createOffer(propertyId, input));
              }}
            />
          )}
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}

function Notice({
  text,
  label,
  onPress,
}: {
  text: string;
  label: string;
  onPress: () => void;
}): React.JSX.Element {
  return (
    <View style={styles.notice}>
      <Text style={styles.noticeText}>{text}</Text>
      <Pressable
        style={styles.noticeCta}
        onPress={onPress}
        accessibilityRole="button"
      >
        <Text style={styles.noticeCtaText}>{label}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  loading: { marginTop: 80 },
  content: { paddingHorizontal: spacing.md, gap: 24 },
  notice: { gap: 16, alignItems: 'flex-start' },
  noticeText: { fontSize: 16, lineHeight: 23, color: colors.ink },
  noticeCta: {
    height: 50,
    justifyContent: 'center',
    paddingHorizontal: 24,
    borderRadius: radii.full,
    backgroundColor: colors.primary,
  },
  noticeCtaText: { fontSize: 15, fontWeight: '600', color: colors.onPrimary },
});
