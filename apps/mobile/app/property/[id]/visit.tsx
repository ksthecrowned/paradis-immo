import { Backdrop } from '@/components/ui/Backdrop';
import { MonthCalendar } from '@/components/ui/MonthCalendar';
import { PropertySummaryCard } from '@/components/property/PropertySummaryCard';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { SuccessScreen } from '@/components/ui/SuccessScreen';
import { colors, radii, spacing } from '@/constants/theme';
import { useFeedback } from '@/context/FeedbackContext';
import { useCatalogProperty } from '@/hooks/use-catalog-property';
import { getAgency, getAgent } from '@/lib/agencies';
import { ensureAuthenticated } from '@/lib/auth-guard';
import { formatDayLongFr, todayKey } from '@/lib/calendar';
import { getErrorMessage } from '@/lib/feedback';
import { bookVisit, listVisitSlots } from '@/lib/visits';
import {
  groupVisitSlotsByDay,
  type VisitDay,
  type VisitSlotRow,
} from '@/lib/visit-ui';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Text } from '@/components/ui/Text';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function VisitScreen(): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const { showFeedback } = useFeedback();
  const { id } = useLocalSearchParams<{ id: string }>();
  const propertyId = String(id ?? '');
  const { property, loading } = useCatalogProperty(propertyId);
  const agency = useMemo(
    () => (property ? getAgency(property.agencyId) : undefined),
    [property],
  );
  const agent = useMemo(
    () => (property ? getAgent(property.agentId) : undefined),
    [property],
  );

  const [days, setDays] = useState<VisitDay[]>([]);
  const [slotsByDay, setSlotsByDay] = useState<
    (dayKey: string) => VisitSlotRow[]
  >(() => () => []);
  const [dayKey, setDayKey] = useState('');
  const [slotId, setSlotId] = useState<string | null>(null);
  const [slotsLoading, setSlotsLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [bookedStatus, setBookedStatus] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const slots = useMemo(() => slotsByDay(dayKey), [slotsByDay, dayKey]);
  const selected = slots.find((s) => s.id === slotId);
  const enabledDates = useMemo(
    () => new Set(days.map((d) => d.key)),
    [days],
  );

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void (async () => {
        const ok = await ensureAuthenticated(
          router,
          `/property/${propertyId}/visit`,
        );
        if (active) setReady(ok);
      })();
      return () => {
        active = false;
      };
    }, [propertyId]),
  );

  useEffect(() => {
    if (!property || !ready) return;
    let cancelled = false;
    void (async () => {
      setSlotsLoading(true);
      try {
        const from = new Date();
        const to = new Date();
        to.setDate(to.getDate() + 90);
        const raw = await listVisitSlots(property.id, from, to);
        if (cancelled) return;
        const grouped = groupVisitSlotsByDay(raw, property);
        setDays(grouped.days);
        setSlotsByDay(() => grouped.slotsForDay);
        setDayKey((prev) =>
          prev && grouped.days.some((d) => d.key === prev)
            ? prev
            : (grouped.days[0]?.key ?? ''),
        );
        setSlotId(null);
      } catch (err) {
        if (!cancelled) {
          showFeedback({
            type: 'error',
            title: 'Créneaux',
            message: getErrorMessage(
              err,
              'Impossible de charger les créneaux',
            ),
          });
          setDays([]);
          setSlotsByDay(() => () => []);
        }
      } finally {
        if (!cancelled) setSlotsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [property, ready, showFeedback]);

  const handleConfirm = async (): Promise<void> => {
    if (!property || !selected) return;
    setSubmitting(true);
    try {
      const booking = await bookVisit(property.id, selected.id);
      const isPaid = property.visitType === 'PAID';
      if (isPaid) {
        const amount = property.visitPrice ?? 0;
        const qs = new URLSearchParams({
          propertyId: property.id,
          amount: String(amount),
          currency: 'XAF',
          visitBookingId: booking.id,
          title: `Visite · ${property.title}`,
        });
        router.push(`/payment/checkout?${qs.toString()}`);
        return;
      }
      setBookedStatus(booking.status);
    } catch (err) {
      showFeedback({
        type: 'error',
        title: 'Visite',
        message: getErrorMessage(err, 'Impossible de réserver ce créneau'),
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || !property) {
    return (
      <View style={[styles.screen, styles.centered]}>
        {loading ? (
          <ActivityIndicator color={colors.primaryInk} />
        ) : (
          <Text style={styles.missing}>Bien introuvable</Text>
        )}
      </View>
    );
  }

  if (!ready) {
    return (
      <View style={[styles.screen, styles.centered]}>
        <ActivityIndicator color={colors.primaryInk} />
      </View>
    );
  }

  if (bookedStatus) {
    const confirmed = bookedStatus === 'CONFIRMED';
    return (
      <SuccessScreen
        icon="calendar"
        title={confirmed ? 'Visite confirmée' : 'Demande envoyée'}
        message={
          confirmed
            ? 'Votre créneau est réservé. Retrouvez-le dans Mon activité.'
            : 'L’agence doit encore confirmer votre visite. Vous recevrez une notification.'
        }
        primaryLabel="Voir mon activité"
        onPrimary={() => router.replace('/activity')}
        secondaryLabel="Retour au bien"
        onSecondary={() => router.replace(`/property/${property.id}`)}
      />
    );
  }

  return (
    <View style={styles.screen}>
      <Backdrop />
      <ScreenHeader title="Demander une visite" />

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + 100 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <PropertySummaryCard property={property} />
        <Text style={styles.attribution}>
          Avec {agent?.displayName ?? property.agentName ?? 'un agent'},{' '}
          {agency?.shortName ?? property.agencyName ?? 'agence partenaire'}
        </Text>

        {slotsLoading ? (
          <ActivityIndicator color={colors.primaryInk} />
        ) : days.length === 0 ? (
          <Text style={styles.empty}>Aucun créneau disponible.</Text>
        ) : (
          <>
            <MonthCalendar
              mode="single"
              selected={dayKey || undefined}
              enabledDates={enabledDates}
              minDate={todayKey()}
              onSelectDate={(iso) => {
                setDayKey(iso);
                setSlotId(null);
              }}
            />
          </>
        )}

        <Text style={styles.section}>Heure</Text>
        {slotsLoading ? null : !dayKey ? (
          <Text style={styles.empty}>Choisissez une date sur le calendrier.</Text>
        ) : slots.length === 0 ? (
          <Text style={styles.empty}>Aucun créneau pour ce jour.</Text>
        ) : (
          <View style={styles.slots}>
            {slots.map((slot) => {
              const active = slot.id === slotId;
              return (
                <Pressable
                  key={slot.id}
                  style={[styles.slot, active && styles.slotActive]}
                  onPress={() => setSlotId(slot.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`De ${slot.startLabel} à ${slot.endLabel}`}
                >
                  <Text
                    style={[styles.slotTime, active && styles.slotTimeActive]}
                  >
                    {slot.startLabel}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}
        {slots.length > 0 ? (
          <View style={styles.note}>
            <Ionicons
              name="information-circle-outline"
              size={20}
              color={colors.primaryInk}
            />
            <Text style={styles.noteText}>
              {slots.some((slot) => slot.paid)
                ? `Cette visite coûte ${slots.find((slot) => slot.paid)!.priceLabel}, à régler à l’étape suivante.`
                : 'La visite est gratuite.'}
            </Text>
          </View>
        ) : null}
      </ScrollView>

      <View
        style={[
          styles.footer,
          { paddingBottom: Math.max(insets.bottom, 12) + 8 },
        ]}
      >
        <Pressable
          style={({ pressed }) => [
            styles.cta,
            (!selected || submitting) && styles.ctaDisabled,
            pressed && selected && styles.ctaPressed,
          ]}
          disabled={!selected || submitting}
          onPress={() => {
            void handleConfirm();
          }}
          accessibilityRole="button"
        >
          {submitting ? (
            <ActivityIndicator color={colors.onPrimary} />
          ) : (
            <Text style={styles.ctaText}>
              {selected
                ? `Demander le ${formatDayLongFr(dayKey)} à ${selected.startLabel}`
                : 'Choisissez une heure'}
            </Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  centered: { alignItems: 'center', justifyContent: 'center' },
  missing: { fontSize: 17, fontWeight: '700', color: colors.ink },
  content: { paddingHorizontal: spacing.md, gap: spacing.md },
  attribution: {
    marginTop: -4,
    fontSize: 15,
    color: colors.muted,
  },
  section: {
    marginTop: 4,
    fontSize: 18,
    fontWeight: '600',
    color: colors.ink,
  },
  empty: { fontSize: 14, color: colors.muted },
  slots: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slot: {
    width: '31.5%',
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  slotActive: {
    backgroundColor: colors.selected,
    borderColor: colors.selected,
  },
  slotTime: { fontSize: 16, fontWeight: '500', color: colors.ink },
  slotTimeActive: { color: colors.onSelected },
  note: { flexDirection: 'row', gap: 10, marginTop: 4 },
  noteText: { flex: 1, fontSize: 15, lineHeight: 21, color: colors.muted },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing.md,
    paddingTop: 12,
    backgroundColor: colors.bg,
  },
  cta: {
    minHeight: 56,
    borderRadius: radii.full,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaPressed: { backgroundColor: colors.primaryHover },
  ctaDisabled: { opacity: 0.45 },
  ctaText: { fontSize: 16, fontWeight: '700', color: colors.onPrimary },
});
