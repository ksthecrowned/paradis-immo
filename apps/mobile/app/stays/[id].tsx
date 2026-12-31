import { ContactActions } from '@/components/messages/ContactActions';
import { CircleIconButton } from '@/components/ui/CircleIconButton';
import { ReviewLink } from '@/components/agency/ReviewLink';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { colors, radii, spacing } from '@/constants/theme';
import { useFeedback } from '@/context/FeedbackContext';
import { ensureAuthenticated } from '@/lib/auth-guard';
import {
  canCancelBooking,
  bookingStatusLabel,
  bookingStatusTone,
  cancelBooking,
  getBookingCancellationPreview,
  listMyBookings,
  type PublicBooking,
} from '@/lib/bookings';
import { getStayArrival, type StayArrival } from '@/lib/bookings';
import { fetchCatalogProperty } from '@/lib/catalog';
import { getErrorMessage } from '@/lib/feedback';
import { formatDateFr } from '@/lib/format-date-fr';
import type { Property } from '@/types/property';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text } from '@/components/ui/Text';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

function formatFcfa(amount: number): string {
  return `${amount.toLocaleString('fr-FR').replace(/\u202f/g, ' ')} FCFA`;
}

function nightsBetween(start: string, end: string): number {
  const a = new Date(start.slice(0, 10));
  const b = new Date(end.slice(0, 10));
  return Math.max(1, Math.round((b.getTime() - a.getTime()) / 86_400_000));
}

export default function StayDetailScreen(): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const { showFeedback } = useFeedback();
  const { id } = useLocalSearchParams<{ id: string }>();
  const stayId = String(id ?? '');
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [stay, setStay] = useState<PublicBooking | null>(null);
  const [property, setProperty] = useState<Property | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [arrival, setArrival] = useState<StayArrival | 'failed' | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const bookings = await listMyBookings();
      const found = bookings.find((b) => b.id === stayId) ?? null;
      setStay(found);
      if (found) {
        const [prop, info] = await Promise.all([
          fetchCatalogProperty(found.propertyId),
          // L'arrivée est un complément : le séjour reste lisible sans elle.
          ['CONFIRMED', 'CHECKED_IN'].includes(found.status)
            ? getStayArrival(found.id).catch(() => 'failed' as const)
            : null,
        ]);
        setProperty(prop);
        setArrival(info);
      } else {
        setProperty(null);
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Impossible de charger le séjour'));
      setStay(null);
    } finally {
      setLoading(false);
    }
  }, [stayId]);

  const requestCancellation = async (): Promise<void> => {
    if (!stay || cancelling || !canCancelBooking(stay.status)) return;
    setCancelling(true);
    try {
      const preview = await getBookingCancellationPreview(stay.id);
      showFeedback({
        type: 'warning',
        title: 'Annuler ce séjour ?',
        message: `Remboursement estimé : ${Number(preview.refundAmount).toLocaleString('fr-FR')} ${preview.currency} (${preview.refundPercent} %). Le remboursement éventuel sera traité séparément.`,
        buttons: [
          {
            text: 'Garder le séjour',
            style: 'cancel',
            onPress: () => setCancelling(false),
          },
          {
            text: 'Confirmer l’annulation',
            style: 'destructive',
            onPress: () => {
              void (async () => {
                try {
                  const updated = await cancelBooking(stay.id);
                  setStay(updated);
                  showFeedback({
                    type: 'success',
                    title: 'Demande enregistrée',
                    message: `Le séjour est annulé. Remboursement annoncé : ${Number(updated.refundAmount ?? preview.refundAmount).toLocaleString('fr-FR')} ${updated.currency}.`,
                  });
                } catch (err) {
                  showFeedback({
                    type: 'error',
                    title: 'Annulation impossible',
                    message: getErrorMessage(
                      err,
                      'Le séjour n’a pas été annulé.',
                    ),
                  });
                } finally {
                  setCancelling(false);
                }
              })();
            },
          },
        ],
        onDismiss: () => setCancelling(false),
      });
    } catch (err) {
      setCancelling(false);
      showFeedback({
        type: 'error',
        title: 'Aperçu indisponible',
        message: getErrorMessage(
          err,
          'Impossible de calculer le remboursement. Le séjour n’a pas été annulé.',
        ),
      });
    }
  };

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void (async () => {
        const ok = await ensureAuthenticated(router, `/stays/${stayId}`);
        if (!active) return;
        setReady(ok);
        if (ok) await load();
      })();
      return () => {
        active = false;
      };
    }, [stayId, load]),
  );

  if (!ready || loading) {
    return (
      <View style={[styles.screen, styles.centered]}>
        <ActivityIndicator color={colors.primaryInk} />
      </View>
    );
  }

  if (error || !stay || !property) {
    return (
      <View style={[styles.screen, styles.centered]}>
        <Text style={styles.missing}>{error ?? 'Séjour introuvable'}</Text>
        <Pressable onPress={() => router.back()}>
          <Text style={styles.link}>Retour</Text>
        </Pressable>
      </View>
    );
  }

  const nights = nightsBetween(stay.startDate, stay.endDate);
  const phone = property.agentPhone;

  return (
    <View style={styles.screen}>
      <View style={[styles.topBar, { paddingTop: insets.top + spacing.sm }]}>
        <CircleIconButton
          onPress={() => router.back()}
          accessibilityLabel="Retour"
        >
          <Ionicons name="chevron-back" size={24} color={colors.ink} />
        </CircleIconButton>
        <Text style={styles.topTitle}>Séjour</Text>
        <View style={styles.spacer} />
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + spacing.lg },
        ]}
      >
        <View style={styles.hero}>
          <StatusBadge
            label={bookingStatusLabel(stay.status)}
            tone={bookingStatusTone(stay.status)}
          />
          <Text style={styles.title}>{property.title}</Text>
          <Text style={styles.location}>{property.location}</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Dates</Text>
          <Row label="Arrivée" value={formatDateFr(stay.startDate)} />
          <Row label="Départ" value={formatDateFr(stay.endDate)} />
          <Row label="Nuits" value={`${nights}`} />
        </View>

        {arrival ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Votre arrivée</Text>
            {arrival === 'failed' ? (
              <Text style={styles.hint}>
                Les informations d’arrivée n’ont pas pu être chargées. Rouvrez
                cette page dans un instant.
              </Text>
            ) : (
              <>
                <Row label="Arrivée à partir de" value={arrival.checkInFrom} />
                <Row label="Départ avant" value={arrival.checkOutBefore} />
                {arrival.maskedBefore ? (
                  <Text style={styles.hint}>
                    L’adresse exacte et les consignes s’affichent ici 48 heures
                    avant votre arrivée.
                  </Text>
                ) : (
                  <>
                    {arrival.address ? (
                      <Row label="Adresse" value={arrival.address} />
                    ) : null}
                    <Text style={styles.body}>
                      {arrival.arrivalInstructions ??
                        'L’hôte n’a pas laissé de consigne. Écrivez-lui avant de partir.'}
                    </Text>
                  </>
                )}
              </>
            )}
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Paiement</Text>
          <Text style={styles.amount}>
            {formatFcfa(Number(stay.totalPrice))}
          </Text>
          <Text style={styles.hint}>Total séjour · location journalière</Text>
        </View>

        {(property.agencyName || phone) && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Agence</Text>
            <Text style={styles.body}>
              {property.agencyName ?? 'Agence'}
              {property.agentName ? ` · ${property.agentName}` : ''}
            </Text>
            <ContactActions
              contextType="BOOKING"
              contextId={stay.id}
              returnTo={`/stays/${stay.id}`}
              phone={phone}
            />
          </View>
        )}

        {['COMPLETED', 'CHECKED_OUT'].includes(stay.status) ? (
          <ReviewLink property={property} source="BOOKING" sourceId={stay.id} />
        ) : null}

        {canCancelBooking(stay.status) ? (
          <Pressable
            style={[styles.cancelBtn, cancelling && styles.cancelBtnDisabled]}
            onPress={() => void requestCancellation()}
            disabled={cancelling}
            accessibilityRole="button"
          >
            <Text style={styles.cancelText}>
              {cancelling ? 'Calcul du remboursement…' : 'Annuler le séjour'}
            </Text>
          </Pressable>
        ) : null}

        <Pressable
          style={styles.secondaryBtn}
          onPress={() => router.push(`/property/${property.id}`)}
        >
          <Text style={styles.secondaryText}>Voir l’annonce</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

function Row({
  label,
  value,
}: {
  label: string;
  value: string;
}): React.JSX.Element {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  centered: { alignItems: 'center', justifyContent: 'center', gap: 12 },
  missing: { fontSize: 16, fontWeight: '700', color: colors.ink },
  link: { fontSize: 14, fontWeight: '700', color: colors.primaryInk },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
  },
  topTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '800',
    color: colors.ink,
  },
  spacer: { width: 44 },
  content: { paddingHorizontal: spacing.md, gap: spacing.md },
  hero: { gap: 8 },
  title: { fontSize: 22, fontWeight: '800', color: colors.ink },
  location: { fontSize: 14, color: colors.muted, fontWeight: '500' },
  card: {
    gap: 10,
    padding: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardTitle: { fontSize: 15, fontWeight: '800', color: colors.ink },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  rowLabel: { fontSize: 14, color: colors.muted, fontWeight: '500' },
  rowValue: {
    flexShrink: 1,
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'right',
    color: colors.ink,
  },
  amount: { fontSize: 24, fontWeight: '800', color: colors.primaryInk },
  hint: { fontSize: 13, color: colors.muted },
  body: { fontSize: 14, color: colors.ink, fontWeight: '500' },
  contactBtn: {
    marginTop: 4,
    minHeight: 44,
    borderRadius: radii.full,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  contactText: { fontSize: 14, fontWeight: '700', color: colors.onPrimary },
  secondaryBtn: {
    minHeight: 48,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: { fontSize: 15, fontWeight: '700', color: colors.ink },
  cancelBtn: {
    minHeight: 48,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnDisabled: { opacity: 0.6 },
  cancelText: { fontSize: 15, fontWeight: '700', color: colors.danger },
});
