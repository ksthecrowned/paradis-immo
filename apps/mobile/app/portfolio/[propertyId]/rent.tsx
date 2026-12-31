import { OpenTicketCard } from '@/components/tenant/OpenTicketCard';
import { TenantQuickActions } from '@/components/tenant/TenantQuickActions';
import { TenantRentCard } from '@/components/tenant/TenantRentCard';
import { Backdrop } from '@/components/ui/Backdrop';
import { CircleIconButton } from '@/components/ui/CircleIconButton';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { colors, radii, spacing } from '@/constants/theme';
import { ensureAuthenticated } from '@/lib/auth-guard';
import { fetchCatalogProperty } from '@/lib/catalog';
import { getErrorMessage } from '@/lib/feedback';
import {
  canPayRentLine,
  getLeaseSchedule,
  leaseStatusLabel,
  leaseStatusTone,
  mapScheduleEntry,
  nextPendingDue,
  rentScheduleStatusLabel,
  type PublicLease,
  type RentLineView,
} from '@/lib/leases';
import {
  leaseDocTypeLabel,
  listLeaseDocuments,
  listMyDocuments,
  tenantDocTypeLabel,
  type LeaseDocumentItem,
  type TenantDocumentItem,
} from '@/lib/documents';
import { fetchActiveLeaseForProperty } from '@/lib/portfolio';
import {
  canCreateMaintenanceForLease,
  isOpenMaintenanceStatus,
  listMyMaintenanceTickets,
  type PublicMaintenanceTicket,
} from '@/lib/maintenance';
import type { Property } from '@/types/property';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useOpenConversation } from '@/hooks/use-open-conversation';
import { useCallback, useState } from 'react';
import { Text } from '@/components/ui/Text';
import {
  ActivityIndicator,
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function PortfolioRentHubScreen(): React.JSX.Element {
  const { opening, open: openConversation } = useOpenConversation();
  const insets = useSafeAreaInsets();
  const { propertyId } = useLocalSearchParams<{ propertyId: string }>();
  const id = String(propertyId ?? '');
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lease, setLease] = useState<PublicLease | null>(null);
  const [property, setProperty] = useState<Property | null>(null);
  const [schedule, setSchedule] = useState<RentLineView[]>([]);
  const [nextDue, setNextDue] = useState<RentLineView | undefined>();
  const [ticket, setTicket] = useState<PublicMaintenanceTicket | null>(null);
  const [idDocs, setIdDocs] = useState<TenantDocumentItem[]>([]);
  const [leaseDocs, setLeaseDocs] = useState<LeaseDocumentItem[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const active = await fetchActiveLeaseForProperty(id);
      if (!active) {
        setLease(null);
        setProperty(null);
        setSchedule([]);
        setNextDue(undefined);
        setTicket(null);
        setIdDocs([]);
        setLeaseDocs([]);
        return;
      }
      const [prop, rawSchedule, mine, contracts, tickets] = await Promise.all([
        fetchCatalogProperty(active.propertyId),
        getLeaseSchedule(active.id),
        listMyDocuments().catch(() => [] as TenantDocumentItem[]),
        listLeaseDocuments(active.id).catch(() => [] as LeaseDocumentItem[]),
        // Accessoire : l'écran du loyer reste utilisable sans cette liste.
        listMyMaintenanceTickets({ limit: 50, offset: 0 })
          .then((page) => page.data)
          .catch(() => [] as PublicMaintenanceTicket[]),
      ]);
      const lines = rawSchedule.map(mapScheduleEntry);
      setLease(active);
      setProperty(prop);
      const due = nextPendingDue(lines);
      // Les derniers loyers passés ; celui à régler est déjà dans la carte.
      setSchedule(
        lines
          .filter((line) => line.status !== 'PENDING' && line.id !== due?.id)
          .sort((a, b) => b.dueDate.localeCompare(a.dueDate))
          .slice(0, 4),
      );
      setNextDue(due);
      setTicket(
        tickets.find(
          (item) =>
            item.propertyId === active.propertyId &&
            isOpenMaintenanceStatus(item.status),
        ) ?? null,
      );
      setIdDocs(mine);
      setLeaseDocs(contracts);
    } catch (err) {
      setError(getErrorMessage(err, 'Impossible de charger le bail'));
      setLease(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void (async () => {
        const ok = await ensureAuthenticated(
          router,
          `/portfolio/${id}/rent`,
        );
        if (!active) return;
        setReady(ok);
        if (ok) await load();
      })();
      return () => {
        active = false;
      };
    }, [id, load]),
  );

  const onPay = async (): Promise<void> => {
    if (!lease || !property || !nextDue) return;
    const qs = new URLSearchParams({
      propertyId: property.id,
      amount: String(nextDue.amount),
      currency: nextDue.currency || 'XAF',
      rentScheduleId: nextDue.id,
      title: `Loyer · ${nextDue.label}`,
    });
    router.push(`/payment/checkout?${qs.toString()}`);
  };

  if (!ready || loading) {
    return (
      <View style={[styles.screen, styles.centered]}>
        <ActivityIndicator color={colors.primaryInk} />
      </View>
    );
  }

  if (error || !lease || !property) {
    return (
      <View style={[styles.screen, styles.centered]}>
        <Text style={styles.missing}>
          {error ?? 'Aucun bail actif sur ce bien'}
        </Text>
        <Pressable onPress={() => router.replace(`/portfolio/${id}`)}>
          <Text style={styles.link}>Voir l’historique</Text>
        </Pressable>
      </View>
    );
  }

  const contactPhone = property.agentPhone ?? undefined;
  const canPay = nextDue ? canPayRentLine(nextDue.status) : false;

  return (
    <View style={styles.screen}>
      <Backdrop />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: insets.top + spacing.sm,
            paddingBottom: insets.bottom + spacing.lg,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <CircleIconButton
            onPress={() => router.back()}
            accessibilityLabel="Retour"
          >
            <Ionicons name="chevron-back" size={22} color={colors.ink} />
          </CircleIconButton>
          <View style={styles.headerText}>
            <Text style={styles.headerLabel}>
              {property.agencyName ?? 'Votre logement'}
            </Text>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {property.title}
            </Text>
          </View>
          {property.coverImage ? (
            <Image
              source={{ uri: property.coverImage }}
              style={styles.headerImage}
              accessibilityIgnoresInvertColors
            />
          ) : null}
        </View>

        {nextDue ? (
          <TenantRentCard
            line={nextDue}
            canPay={canPay}
            onPay={() => void onPay()}
          />
        ) : (
          <View style={styles.infoCard}>
            <Text style={styles.infoTitle}>Aucun loyer à venir</Text>
            <Text style={styles.infoBody}>
              Votre échéancier est à jour pour le moment.
            </Text>
          </View>
        )}

        <TenantQuickActions
          actions={[
            ...(canCreateMaintenanceForLease(lease.status)
              ? [
                  {
                    key: 'report',
                    label: 'Signaler',
                    icon: 'construct-outline' as const,
                    onPress: () =>
                      router.push(`/leases/${lease.id}/maintenance/new`),
                  },
                ]
              : []),
            {
              key: 'receipts',
              label: 'Quittances',
              icon: 'receipt-outline',
              onPress: () =>
                router.push({ pathname: '/activity', params: { tab: 'payments' } }),
            },
            {
              key: 'lease',
              label: 'Mon bail',
              icon: 'document-text-outline',
              onPress: () => router.push(`/leases/${lease.id}`),
            },
            {
              key: 'contact',
              label: 'Écrire',
              icon: 'chatbubble-ellipses-outline',
              onPress: () =>
                void openConversation(
                  'LEASE',
                  lease.id,
                  `/portfolio/${lease.propertyId}/rent`,
                ),
              disabled: opening,
            },
          ]}
        />

        {ticket ? (
          <OpenTicketCard
            ticket={ticket}
            onPress={() => router.push(`/maintenance/${ticket.id}`)}
          />
        ) : null}

        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <Text style={styles.sectionTitle}>Derniers loyers</Text>
            <Pressable
              onPress={() => router.push(`/leases/${lease.id}`)}
              hitSlop={10}
              accessibilityRole="button"
            >
              <Text style={styles.link}>Tout voir</Text>
            </Pressable>
          </View>
          {schedule.length === 0 ? (
            <Text style={styles.emptyHint}>
              Vos loyers payés apparaîtront ici.
            </Text>
          ) : (
            <View>
              {schedule.map((line, index) => {
                const paid = line.status === 'PAID';
                return (
                  <View
                    key={line.id}
                    style={[styles.payment, index > 0 && styles.paymentBorder]}
                  >
                    <View
                      style={[styles.paymentIcon, !paid && styles.paymentIconDue]}
                    >
                      <Ionicons
                        name={paid ? 'checkmark' : 'alert'}
                        size={18}
                        color={paid ? colors.success : colors.danger}
                      />
                    </View>
                    <View style={styles.rowBody}>
                      <Text style={styles.paymentTitle}>{line.label}</Text>
                      <Text style={styles.paymentMeta}>
                        {rentScheduleStatusLabel(line.status)}
                      </Text>
                    </View>
                    <Text style={styles.paymentTitle}>
                      {line.amount.toLocaleString('fr-FR').replace(/\u202f/g, ' ')}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Mes documents</Text>
          {idDocs.length === 0 ? (
            <Text style={styles.emptyHint}>Aucun document pour l’instant</Text>
          ) : (
            idDocs.map((d) => (
              <Pressable
                key={d.id}
                style={styles.rowCard}
                onPress={() => void Linking.openURL(d.url)}
              >
                <View style={styles.rowBody}>
                  <Text style={styles.rowTitle}>{d.name}</Text>
                  <Text style={styles.rowMeta}>{tenantDocTypeLabel(d.type)}</Text>
                </View>
                <Ionicons name="open-outline" size={18} color={colors.primaryInk} />
              </Pressable>
            ))
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Contrat</Text>
          {leaseDocs.length === 0 ? (
            <Text style={styles.emptyHint}>Aucun contrat pour l’instant</Text>
          ) : (
            leaseDocs.map((d) => (
              <Pressable
                key={d.id}
                style={styles.rowCard}
                onPress={() => void Linking.openURL(d.url)}
              >
                <View style={styles.rowBody}>
                  <Text style={styles.rowTitle}>{d.name}</Text>
                  <Text style={styles.rowMeta}>{leaseDocTypeLabel(d.type)}</Text>
                </View>
                <Ionicons name="open-outline" size={18} color={colors.primaryInk} />
              </Pressable>
            ))
          )}
        </View>

        <View style={styles.section}>
          <View style={styles.leaseMeta}>
            <StatusBadge
              label={leaseStatusLabel(lease.status)}
              tone={leaseStatusTone(lease.status)}
            />
            <Text style={styles.emptyHint}>
              Début {lease.startDate.slice(0, 10)}
            </Text>
          </View>
        </View>

        <Pressable
          style={styles.solvencyLink}
          onPress={() => router.push('/cahier-loyer/solvency')}
          accessibilityRole="button"
        >
          <Ionicons
            name="shield-checkmark-outline"
            size={20}
            color={colors.primaryInk}
          />
          <Text style={styles.solvencyLinkText}>Demandes de solvabilité</Text>
          <Ionicons name="chevron-forward" size={18} color={colors.muted} />
        </Pressable>

        <Pressable
          style={styles.historique}
          onPress={() => router.push(`/portfolio/${id}`)}
        >
          <Text style={styles.historiqueText}>Historique du bien</Text>
          <Ionicons name="chevron-forward" size={18} color={colors.primaryInk} />
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  centered: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: spacing.md,
  },
  content: {
    paddingHorizontal: 14,
    gap: 14,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerText: { flex: 1, minWidth: 0 },
  headerLabel: { fontSize: 14, color: colors.muted },
  headerTitle: {
    fontSize: 20,
    fontWeight: '600',
    letterSpacing: -0.5,
    color: colors.ink,
  },
  headerImage: { width: 52, height: 52, borderRadius: 26 },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  payment: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
  },
  paymentBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  paymentIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.successSoft,
  },
  paymentIconDue: { backgroundColor: colors.dangerSoft },
  paymentTitle: { fontSize: 16, fontWeight: '500', color: colors.ink },
  paymentMeta: { fontSize: 14, color: colors.muted },
  section: {
    gap: 10,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.ink,
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  rowBody: {
    flex: 1,
    gap: 4,
    minWidth: 0,
  },
  rowTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.ink,
  },
  rowMeta: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.muted,
  },
  emptyHint: {
    fontSize: 13,
    fontWeight: '500',
    color: colors.muted,
  },
  leaseMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  infoCard: {
    gap: 4,
    padding: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  solvencyLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  solvencyLinkText: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: colors.ink,
  },
  infoTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.ink,
  },
  infoBody: {
    fontSize: 13,
    color: colors.muted,
    lineHeight: 18,
  },
  historique: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minHeight: 48,
  },
  historiqueText: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.primaryInk,
  },
  missing: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.ink,
    textAlign: 'center',
  },
  link: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.primaryInk,
  },
});
