import { ContactActions } from '@/components/messages/ContactActions';
import { CircleIconButton } from '@/components/ui/CircleIconButton';
import { ReviewLink } from '@/components/agency/ReviewLink';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { colors, radii, spacing } from '@/constants/theme';
import { useFeedback } from '@/context/FeedbackContext';
import { ensureAuthenticated } from '@/lib/auth-guard';
import { fetchCatalogProperty } from '@/lib/catalog';
import { formatDateFr, formatDueLabel } from '@/lib/format-date-fr';
import { getErrorMessage } from '@/lib/feedback';
import {
  canPayRentLine,
  getLease,
  getLeaseSchedule,
  isCurrentLease,
  leaseStatusLabel,
  leaseStatusTone,
  mapScheduleEntry,
  rentScheduleStatusLabel,
  rentScheduleStatusTone,
  type PublicLease,
  type RentLineView,
} from '@/lib/leases';
import {
  getDeposit,
  inspectionTitle,
  listInspections,
  withdrawNotice,
  type Inspection,
} from '@/lib/tenancy';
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

export default function LeaseDetailScreen(): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const { showFeedback } = useFeedback();
  const { id } = useLocalSearchParams<{ id: string }>();
  const leaseId = String(id ?? '');
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [lease, setLease] = useState<PublicLease | null>(null);
  const [property, setProperty] = useState<Property | null>(null);
  const [schedule, setSchedule] = useState<RentLineView[]>([]);
  const [error, setError] = useState<string | null>(null);
  /** null : la lecture a échoué, à ne pas confondre avec « aucun ». */
  const [inspections, setInspections] = useState<Inspection[] | null>([]);
  const [toAnswer, setToAnswer] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const found = await getLease(leaseId);
      const [prop, raw, reports, deposit] = await Promise.all([
        fetchCatalogProperty(found.propertyId),
        getLeaseSchedule(found.id),
        listInspections(found.id).catch(() => null),
        // Sert seulement à signaler une réponse attendue ; l'écran du dépôt
        // affiche lui-même ses erreurs.
        found.status === 'TERMINATING' || found.status === 'TERMINATED'
          ? getDeposit(found.id).catch(() => null)
          : null,
      ]);
      setLease(found);
      setInspections(reports);
      setToAnswer(
        deposit && !deposit.settlement
          ? deposit.deductions.filter((d) => d.contestable).length
          : 0,
      );
      setProperty(prop);
      setSchedule(raw.map(mapScheduleEntry));
    } catch (err) {
      setError(getErrorMessage(err, 'Impossible de charger le bail'));
      setLease(null);
    } finally {
      setLoading(false);
    }
  }, [leaseId]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void (async () => {
        const ok = await ensureAuthenticated(router, `/leases/${leaseId}`);
        if (!active) return;
        setReady(ok);
        if (ok) await load();
      })();
      return () => {
        active = false;
      };
    }, [leaseId, load]),
  );

  const onPay = async (line: RentLineView): Promise<void> => {
    if (!lease || !property) return;
    const qs = new URLSearchParams({
      propertyId: property.id,
      amount: String(line.amount),
      currency: line.currency || 'XAF',
      rentScheduleId: line.id,
      title: line.kind === 'RENT' ? `Loyer · ${line.label}` : line.label,
    });
    router.push(`/payment/checkout?${qs.toString()}`);
  };

  const onWithdraw = (): void =>
    showFeedback({
      type: 'warning',
      title: 'Annuler votre congé ?',
      message: 'Votre bail continue comme avant. L’agence sera prévenue.',
      buttons: [
        { text: 'Garder le congé', style: 'cancel' },
        {
          text: 'Annuler le congé',
          onPress: () => {
            setWithdrawing(true);
            void withdrawNotice(leaseId)
              .then(load)
              .catch((err: unknown) =>
                showFeedback({
                  type: 'error',
                  title: 'Congé toujours en cours',
                  message: getErrorMessage(err, 'Réessayez.'),
                }),
              )
              .finally(() => setWithdrawing(false));
          },
        },
      ],
    });

  if (!ready || (loading && !lease)) {
    return (
      <View style={[styles.screen, styles.centered]}>
        <ActivityIndicator color={colors.primaryInk} />
      </View>
    );
  }

  if (error || !lease || !property) {
    return (
      <View style={[styles.screen, styles.centered, { padding: spacing.lg }]}>
        <Text style={styles.missing}>{error ?? 'Bail introuvable'}</Text>
        <Pressable style={styles.backLink} onPress={() => router.back()}>
          <Text style={styles.backLinkText}>Retour</Text>
        </Pressable>
      </View>
    );
  }

  const phone = property.agentPhone;
  const current = isCurrentLease(lease);
  // Les retards et les prochaines échéances ; le reste se déplie.
  const open = schedule.filter((line) => canPayRentLine(line.status));
  const settled = schedule
    .filter((line) => !canPayRentLine(line.status))
    .reverse();
  const late = open.filter((line) => line.status === 'OVERDUE').length;
  const lines = showAll ? [...open, ...settled] : open.slice(0, late + 2);
  const unsigned = (inspections ?? []).filter((i) => !i.tenantSignedAt);

  return (
    <View style={styles.screen}>
      <View style={[styles.topBar, { paddingTop: insets.top + spacing.sm }]}>
        <CircleIconButton
          onPress={() => router.back()}
          accessibilityLabel="Retour"
        >
          <Ionicons name="chevron-back" size={24} color={colors.ink} />
        </CircleIconButton>
        <Text style={styles.topTitle}>Mon bail</Text>
        <View style={styles.spacer} />
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + spacing.lg },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {lease.status === 'PENDING_SIGNATURE' ? (
          <View style={styles.notice}>
            <Text style={styles.noticeTitle}>
              {lease.tenantSignedAt
                ? 'Vous avez signé'
                : 'Ce bail attend votre signature'}
            </Text>
            <Text style={styles.noticeText}>
              {lease.tenantSignedAt
                ? 'Il manque la signature du bailleur. Vous serez prévenu dès que le bail est actif.'
                : 'Relisez les conditions, puis signez avec un code reçu sur WhatsApp.'}
            </Text>
            {lease.tenantSignedAt ? null : (
              <Button
                label="Lire et signer"
                onPress={() => router.push(`/leases/${lease.id}/sign`)}
              />
            )}
          </View>
        ) : null}

        {lease.status === 'TERMINATING' ? (
          <View style={styles.notice}>
            <Text style={styles.noticeTitle}>
              {lease.terminationEffectiveAt
                ? `Départ le ${formatDateFr(lease.terminationEffectiveAt)}`
                : 'Congé en cours'}
            </Text>
            <Text style={styles.noticeText}>
              {lease.terminationInitiator === 'TENANT'
                ? 'Vous avez donné congé. Les loyers restent dus jusqu’au départ.'
                : 'Le bailleur a donné congé. Les loyers restent dus jusqu’au départ.'}
            </Text>
            {lease.terminationInitiator === 'TENANT' ? (
              <Button
                label="Annuler mon congé"
                variant="outline"
                busy={withdrawing}
                onPress={onWithdraw}
              />
            ) : null}
          </View>
        ) : null}

        {unsigned.map((inspection) => (
          <View key={inspection.id} style={styles.notice}>
            <Text style={styles.noticeTitle}>
              {inspectionTitle(inspection.type)} à signer
            </Text>
            <Text style={styles.noticeText}>
              L’agence l’a rempli et signé. Vérifiez chaque pièce avant de
              signer à votre tour.
            </Text>
            <Button
              label="Vérifier"
              onPress={() => router.push(`/inspections/${inspection.id}`)}
            />
          </View>
        ))}

        {toAnswer > 0 ? (
          <View style={styles.notice}>
            <Text style={styles.noticeTitle}>
              {toAnswer === 1
                ? 'Une retenue sur votre dépôt'
                : `${toAnswer} retenues sur votre dépôt`}
            </Text>
            <Text style={styles.noticeText}>
              Vous pouvez accepter ou contester avant que le dépôt soit soldé.
            </Text>
            <Button
              label="Répondre"
              onPress={() => router.push(`/leases/${lease.id}/deposit`)}
            />
          </View>
        ) : null}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Bail</Text>
          <Pressable
            style={styles.card}
            onPress={() => router.push(`/property/${property.id}`)}
            accessibilityRole="button"
          >
            <View style={styles.rowBetween}>
              <StatusBadge
                label={leaseStatusLabel(lease.status)}
                tone={leaseStatusTone(lease.status)}
              />
              <Ionicons name="chevron-forward" size={18} color={colors.muted} />
            </View>
            <Text style={styles.cardTitle}>{property.title}</Text>
            <Text style={styles.muted}>{property.location}</Text>
            <Text style={styles.metaLine}>
              Loyer · {formatFcfa(Number(lease.monthlyRent))} / mois
            </Text>
            <Text style={styles.metaLine}>
              Dépôt de garantie · {formatFcfa(Number(lease.deposit))}
            </Text>
            <Text style={styles.metaLine}>
              Début · {formatDateFr(lease.startDate)}
              {lease.endDate ? ` · Fin · ${formatDateFr(lease.endDate)}` : ''}
            </Text>
            {property.agencyName ? (
              <Text style={styles.metaLine}>
                {property.agencyName}
                {property.agentName ? ` · ${property.agentName}` : ''}
              </Text>
            ) : null}
          </Pressable>
          <ContactActions
            contextType="LEASE"
            contextId={lease.id}
            returnTo={`/leases/${lease.id}`}
            phone={phone}
          />
        </View>

        {lease.status === 'DRAFT' || lease.status === 'CANCELLED' ? null : (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Mon dossier</Text>
            <View style={[styles.card, styles.links]}>
              <LinkRow
                label="Dépôt de garantie"
                onPress={() => router.push(`/leases/${lease.id}/deposit`)}
              />
              {(inspections ?? []).map((inspection) => (
                <LinkRow
                  key={inspection.id}
                  label={inspectionTitle(inspection.type)}
                  detail={inspection.tenantSignedAt ? 'Signé' : 'À signer'}
                  onPress={() => router.push(`/inspections/${inspection.id}`)}
                />
              ))}
              {inspections === null ? (
                <Text style={[styles.muted, styles.linkRow]}>
                  Les états des lieux n’ont pas pu être chargés.
                </Text>
              ) : null}
              {lease.status === 'ACTIVE' ? (
                <LinkRow
                  label="Quitter le logement"
                  onPress={() => router.push(`/leases/${lease.id}/leave`)}
                />
              ) : null}
            </View>
          </View>
        )}

        {current || lease.status === 'TERMINATED' ? (
          <ReviewLink property={property} source="LEASE" sourceId={lease.id} />
        ) : null}

        {current ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Maintenance</Text>
            <View style={styles.card}>
              <Text style={styles.muted}>
                Signalez un problème dans le logement et suivez les mises à
                jour.
              </Text>
              <Pressable
                style={styles.payBtn}
                onPress={() =>
                  router.push(`/leases/${lease.id}/maintenance/new`)
                }
                accessibilityRole="button"
              >
                <Text style={styles.payBtnText}>Signaler un problème</Text>
              </Pressable>
              <Pressable
                style={styles.maintenanceLink}
                onPress={() => router.push('/maintenance')}
                accessibilityRole="button"
              >
                <Text style={styles.maintenanceLinkText}>
                  Voir mes demandes
                </Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Échéancier</Text>
          <View style={styles.card}>
            {schedule.length === 0 ? (
              <Text style={styles.muted}>Aucune échéance</Text>
            ) : (
              lines.map((line, index) => (
                <View
                  key={line.id}
                  style={[
                    styles.lineRow,
                    index < lines.length - 1 && styles.lineBorder,
                  ]}
                >
                  <View style={styles.lineMain}>
                    <Text style={styles.lineTitle}>{line.label}</Text>
                    <Text style={styles.muted}>
                      {formatFcfa(line.amount)} ·{' '}
                      {line.status === 'PAID'
                        ? formatDateFr(line.dueDate)
                        : formatDueLabel(line.dueDate)}
                    </Text>
                    <StatusBadge
                      label={rentScheduleStatusLabel(line.status)}
                      tone={rentScheduleStatusTone(line.status)}
                    />
                  </View>
                  {canPayRentLine(line.status) &&
                  (current || lease.status === 'TERMINATED') ? (
                    <Pressable
                      style={styles.payBtn}
                      onPress={() => void onPay(line)}
                      accessibilityRole="button"
                      accessibilityLabel={`Payer ${line.label}`}
                    >
                      <Text style={styles.payBtnText}>Payer</Text>
                    </Pressable>
                  ) : null}
                </View>
              ))
            )}
            {schedule.length > 0 && open.length === 0 && !showAll ? (
              <Text style={styles.muted}>Tout est réglé.</Text>
            ) : null}
            {schedule.length > lines.length || showAll ? (
              <Button
                label={
                  showAll
                    ? 'Réduire l’échéancier'
                    : `Voir tout l’échéancier (${schedule.length})`
                }
                variant="ghost"
                onPress={() => setShowAll((value) => !value)}
              />
            ) : null}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

function LinkRow({
  label,
  detail,
  onPress,
}: {
  label: string;
  detail?: string;
  onPress: () => void;
}): React.JSX.Element {
  return (
    <Pressable
      style={({ pressed }) => [styles.linkRow, pressed && { opacity: 0.6 }]}
      onPress={onPress}
      accessibilityRole="button"
    >
      <Text style={styles.linkText}>{label}</Text>
      {detail ? <Text style={styles.muted}>{detail}</Text> : null}
      <Ionicons name="chevron-forward" size={18} color={colors.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  notice: {
    gap: 12,
    padding: 20,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  noticeTitle: { fontSize: 19, fontWeight: '700', color: colors.ink },
  noticeText: { fontSize: 15, lineHeight: 21, color: colors.muted },
  links: { gap: 0, paddingVertical: 4 },
  linkRow: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 14,
  },
  linkText: { flex: 1, fontSize: 16, fontWeight: '500', color: colors.ink },
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  centered: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    gap: 12,
  },
  topTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: '800',
    color: colors.ink,
  },
  spacer: { width: 44 },
  content: {
    paddingHorizontal: spacing.md,
    gap: spacing.lg,
  },
  section: {
    gap: 10,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.ink,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 10,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.ink,
  },
  muted: {
    fontSize: 13,
    fontWeight: '500',
    color: colors.muted,
  },
  metaLine: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.ink,
  },
  lineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
  },
  lineBorder: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  lineMain: {
    flex: 1,
    gap: 6,
  },
  lineTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.ink,
  },
  payBtn: {
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderRadius: radii.full,
    backgroundColor: colors.primary,
  },
  payBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.onPrimary,
  },
  maintenanceLink: {
    alignSelf: 'flex-start',
    paddingVertical: 8,
  },
  maintenanceLinkText: {
    color: colors.primaryInk,
    fontSize: 13,
    fontWeight: '700',
  },
  contactBtn: {
    minHeight: 48,
    borderRadius: radii.full,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactText: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.onPrimary,
  },
  missing: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.ink,
    marginBottom: 12,
  },
  backLink: {
    padding: 12,
  },
  backLinkText: {
    color: colors.primaryInk,
    fontWeight: '700',
  },
});
