import { ContactActions } from '@/components/messages/ContactActions';
import { OfferForm } from '@/components/offers/OfferForm';
import { Backdrop } from '@/components/ui/Backdrop';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Text } from '@/components/ui/Text';
import { colors, radii, spacing } from '@/constants/theme';
import { useFeedback } from '@/context/FeedbackContext';
import { ensureAuthenticated } from '@/lib/auth-guard';
import { getErrorMessage } from '@/lib/feedback';
import { formatFcfa } from '@/lib/format';
import { formatDateFr } from '@/lib/format-date-fr';
import {
  answerOffer,
  counterOffer,
  financingLabel,
  getOfferThread,
  isOpenOffer,
  offerStatus,
  type SaleOffer,
} from '@/lib/sale-offers';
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

function sentence(offer: SaleOffer): string {
  if (isOpenOffer(offer)) {
    return offer.canDecide
      ? `Le vendeur vous propose ce prix jusqu’au ${formatDateFr(offer.validUntil)}.`
      : `Le vendeur a jusqu’au ${formatDateFr(offer.validUntil)} pour répondre.`;
  }
  switch (offer.status) {
    case 'ACCEPTED':
      return 'Le prix est convenu. L’agence prépare le compromis et vous contacte pour la suite.';
    case 'REJECTED':
      return offer.mine
        ? 'Le vendeur n’a pas retenu cette offre.'
        : 'Vous avez refusé cette proposition.';
    case 'WITHDRAWN':
      return 'Cette proposition n’est plus en cours.';
    case 'EXPIRED':
      return 'Le délai de réponse est passé.';
    default:
      return '';
  }
}

export default function OfferScreen(): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const { showFeedback } = useFeedback();
  const { id } = useLocalSearchParams<{ id: string }>();
  const offerId = String(id ?? '');
  const [thread, setThread] = useState<SaleOffer[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [countering, setCountering] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setThread(await getOfferThread(offerId));
    } catch (err) {
      setError(getErrorMessage(err, 'Impossible de charger cette offre'));
    }
  }, [offerId]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void (async () => {
        const ok = await ensureAuthenticated(router, `/offers/${offerId}`);
        if (active && ok) await load();
      })();
      return () => {
        active = false;
      };
    }, [load, offerId]),
  );

  const current = thread?.[thread.length - 1];

  const answer = (
    action: 'accept' | 'reject' | 'withdraw',
    title: string,
    message: string,
    confirm: string,
  ): void => {
    if (!current) return;
    showFeedback({
      type: 'warning',
      title,
      message,
      buttons: [
        { text: 'Annuler', style: 'cancel' },
        {
          text: confirm,
          style: action === 'accept' ? 'default' : 'destructive',
          onPress: () => {
            setBusy(true);
            void answerOffer(current.id, action)
              .then(() => load())
              .catch((err: unknown) => {
                showFeedback({
                  type: 'error',
                  title: 'Offre',
                  message: getErrorMessage(err, 'La réponse n’est pas partie.'),
                });
                return load();
              })
              .finally(() => setBusy(false));
          },
        },
      ],
    });
  };

  if (!current) {
    return (
      <View style={styles.screen}>
        <Backdrop />
        <ScreenHeader title="Mon offre" />
        {error ? (
          <View style={styles.failed}>
            <Text style={styles.sentence}>{error}</Text>
            <Pressable
              style={styles.primary}
              onPress={() => void load()}
              accessibilityRole="button"
            >
              <Text style={styles.primaryText}>Réessayer</Text>
            </Pressable>
          </View>
        ) : (
          <ActivityIndicator style={styles.loading} color={colors.primaryInk} />
        )}
      </View>
    );
  }

  const status = offerStatus(current);
  const open = isOpenOffer(current);
  const price = formatFcfa(Number(current.price));

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Backdrop />
      <ScreenHeader
        title="Mon offre"
        subtitle={current.propertyTitle ?? undefined}
      />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + 32 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.hero}>
          <StatusBadge label={status.label} tone={status.tone} />
          <Text style={styles.price}>{price}</Text>
          <Text style={styles.sentence}>{sentence(current)}</Text>
          {current.decisionNote ? (
            <Text style={styles.note}>« {current.decisionNote} »</Text>
          ) : null}
          <Terms offer={current} />
        </View>

        {countering ? (
          <View style={styles.block}>
            <Text style={styles.blockTitle}>Proposer un autre prix</Text>
            <OfferForm
              initial={{
                price: Number(current.price),
                financing: current.financing,
                depositAmount: Number(current.depositAmount ?? 0),
                installmentsCount: current.installmentsCount,
              }}
              submitLabel="Envoyer ma réponse"
              onSubmit={async (input) => {
                await counterOffer(current.id, input);
                setCountering(false);
                await load();
              }}
            />
            <Pressable
              style={styles.ghost}
              onPress={() => setCountering(false)}
              accessibilityRole="button"
            >
              <Text style={styles.ghostText}>Annuler</Text>
            </Pressable>
          </View>
        ) : open && busy ? (
          <ActivityIndicator color={colors.primaryInk} />
        ) : open && current.canDecide ? (
          <View style={styles.actions}>
            <Pressable
              style={styles.primary}
              onPress={() =>
                answer(
                  'accept',
                  `Accepter à ${price} ?`,
                  'Le bien sera réservé pour vous et l’agence préparera le compromis.',
                  'Accepter',
                )
              }
              accessibilityRole="button"
            >
              <Text style={styles.primaryText}>Accepter ce prix</Text>
            </Pressable>
            <Pressable
              style={styles.outline}
              onPress={() => setCountering(true)}
              accessibilityRole="button"
            >
              <Text style={styles.outlineText}>Proposer un autre prix</Text>
            </Pressable>
            <Pressable
              style={styles.ghost}
              onPress={() =>
                answer(
                  'reject',
                  'Refuser cette proposition ?',
                  'La négociation s’arrête là. Vous pourrez refaire une offre.',
                  'Refuser',
                )
              }
              accessibilityRole="button"
            >
              <Text style={styles.dangerText}>Refuser</Text>
            </Pressable>
          </View>
        ) : open ? (
          <Pressable
            style={styles.ghost}
            onPress={() =>
              answer(
                'withdraw',
                'Retirer votre offre ?',
                'Le vendeur ne pourra plus l’accepter.',
                'Retirer',
              )
            }
            accessibilityRole="button"
          >
            <Text style={styles.dangerText}>Retirer mon offre</Text>
          </Pressable>
        ) : current.status === 'ACCEPTED' ? (
          busy ? (
            <ActivityIndicator color={colors.primaryInk} />
          ) : (
            <Pressable
              style={styles.ghost}
              onPress={() =>
                answer(
                  'withdraw',
                  'Renoncer à cet achat ?',
                  'Le bien sera remis en vente. C’est possible tant que le compromis n’est pas commencé.',
                  'Renoncer',
                )
              }
              accessibilityRole="button"
            >
              <Text style={styles.dangerText}>Renoncer à cet achat</Text>
            </Pressable>
          )
        ) : (
          <Pressable
            style={styles.primary}
            onPress={() => router.push(`/property/${current.propertyId}/offer`)}
            accessibilityRole="button"
          >
            <Text style={styles.primaryText}>Faire une nouvelle offre</Text>
          </Pressable>
        )}

        {thread.length > 1 ? (
          <View style={styles.block}>
            <Text style={styles.blockTitle}>Échanges précédents</Text>
            {thread
              .slice(0, -1)
              .reverse()
              .map((offer, index) => (
                <View
                  key={offer.id}
                  style={[styles.past, index > 0 && styles.pastBorder]}
                >
                  <View style={styles.pastTexts}>
                    <Text style={styles.pastWho}>
                      {offer.mine ? 'Vous' : 'Le vendeur'}
                    </Text>
                    <Text style={styles.pastDate}>
                      {formatDateFr(offer.createdAt)}
                    </Text>
                  </View>
                  <View style={styles.pastRight}>
                    <Text style={styles.pastPrice}>
                      {formatFcfa(Number(offer.price))}
                    </Text>
                    <Text style={styles.pastDate}>
                      {offerStatus(offer).label}
                    </Text>
                  </View>
                </View>
              ))}
          </View>
        ) : null}

        <View style={styles.block}>
          <Text style={styles.blockTitle}>Une question ?</Text>
          <ContactActions
            contextType="PROPERTY"
            contextId={current.propertyId}
            returnTo={`/offers/${current.id}`}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Terms({ offer }: { offer: SaleOffer }): React.JSX.Element {
  const rows: Array<[string, string]> = [
    ['Paiement', financingLabel(offer.financing)],
  ];
  if (offer.depositAmount) {
    rows.push(['Acompte', formatFcfa(Number(offer.depositAmount))]);
  }
  if (offer.installmentsCount) {
    rows.push(['Versements', String(offer.installmentsCount)]);
  }
  return (
    <View style={styles.terms}>
      {rows.map(([label, value]) => (
        <View key={label} style={styles.term}>
          <Text style={styles.termLabel}>{label}</Text>
          <Text style={styles.termValue}>{value}</Text>
        </View>
      ))}
      {offer.conditions ? (
        <Text style={styles.conditions}>{offer.conditions}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  loading: { marginTop: 80 },
  failed: { gap: 16, padding: spacing.md },
  content: { paddingHorizontal: spacing.md, gap: 24 },
  hero: {
    padding: 20,
    gap: 8,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  price: {
    marginTop: 4,
    fontSize: 32,
    fontWeight: '700',
    letterSpacing: -0.8,
    color: colors.ink,
  },
  sentence: { fontSize: 15, lineHeight: 22, color: colors.muted },
  note: { fontSize: 15, lineHeight: 22, color: colors.ink },
  terms: {
    gap: 10,
    marginTop: 8,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  term: { flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
  termLabel: { fontSize: 15, color: colors.muted },
  termValue: { fontSize: 15, fontWeight: '600', color: colors.ink },
  conditions: { fontSize: 15, lineHeight: 22, color: colors.ink },
  actions: { gap: 10 },
  primary: {
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.full,
    backgroundColor: colors.primary,
  },
  primaryText: { fontSize: 16, fontWeight: '600', color: colors.onPrimary },
  outline: {
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  outlineText: { fontSize: 16, fontWeight: '600', color: colors.ink },
  ghost: { height: 48, alignItems: 'center', justifyContent: 'center' },
  ghostText: { fontSize: 15, fontWeight: '600', color: colors.ink },
  dangerText: { fontSize: 15, fontWeight: '600', color: colors.danger },
  block: { gap: 12 },
  blockTitle: { fontSize: 19, fontWeight: '700', color: colors.ink },
  past: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 16,
    paddingVertical: 12,
  },
  pastBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  pastTexts: { gap: 2 },
  pastRight: { alignItems: 'flex-end', gap: 2 },
  pastWho: { fontSize: 15, fontWeight: '600', color: colors.ink },
  pastPrice: { fontSize: 15, fontWeight: '600', color: colors.ink },
  pastDate: { fontSize: 13, color: colors.muted },
});
