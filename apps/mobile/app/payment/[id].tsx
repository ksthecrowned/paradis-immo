import { PropertySummaryCard } from '@/components/property/PropertySummaryCard';
import { Backdrop } from '@/components/ui/Backdrop';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { colors, radii, spacing } from '@/constants/theme';
import { useFeedback } from '@/context/FeedbackContext';
import { useCatalogProperty } from '@/hooks/use-catalog-property';
import { ensureAuthenticated } from '@/lib/auth-guard';
import { getErrorMessage } from '@/lib/feedback';
import {
  getPayment,
  initiatePayment,
  paymentMethodLabel,
  paymentStatusLabel,
  paymentStatusTone,
  type MobileProvider,
  type PublicPayment,
} from '@/lib/payments';
import { canDispute } from '@/lib/tenancy-rules';
import { getReceiptForPayment } from '@/lib/receipts';
import { ApiError } from '@/lib/api';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { Text, TextInput } from '@/components/ui/Text';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const PROVIDERS: Array<{
  key: MobileProvider;
  label: string;
  short: string;
  bg: string;
  fg: string;
}> = [
  { key: 'MOMO', label: 'MTN MoMo', short: 'MTN', bg: '#FFD84D', fg: '#13201B' },
  {
    key: 'AIRTEL',
    label: 'Airtel Money',
    short: 'Airtel',
    bg: '#C8202B',
    fg: '#FFFFFF',
  },
];

function paramValue(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
}

function paymentProviderLabel(provider: string | null | undefined): string {
  return (
    PROVIDERS.find((item) => item.key === provider)?.label ?? 'Mobile Money'
  );
}

function isWaiting(status: string): boolean {
  return ['INITIATED', 'PENDING', 'PENDING_VALIDATION'].includes(status);
}

function formatXaf(value: number): string {
  return `${value.toLocaleString('fr-FR').replace(/\u202f/g, ' ')} FCFA`;
}

function buildIdempotencyKey(opts: {
  rentScheduleId?: string;
  saleInstallmentId?: string;
  visitBookingId?: string;
  bookingId?: string;
  propertyId: string;
  amount: number;
}): string {
  if (opts.rentScheduleId) return `mm-rent-${opts.rentScheduleId}-${opts.amount}`;
  if (opts.saleInstallmentId) return `mm-sale-${opts.saleInstallmentId}`;
  if (opts.visitBookingId) return `mm-visit-${opts.visitBookingId}`;
  if (opts.bookingId) return `mm-booking-${opts.bookingId}`;
  return `mm-pay-${opts.propertyId}-${opts.amount}`;
}

export default function PaymentScreen(): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const { showFeedback } = useFeedback();
  const params = useLocalSearchParams<{
    id: string;
    propertyId?: string;
    visitBookingId?: string;
    bookingId?: string;
    holdExpiresAt?: string;
    amount?: string;
    currency?: string;
    rentScheduleId?: string;
    saleInstallmentId?: string;
    title?: string;
  }>();

  const paymentId = paramValue(params.id);
  const isCheckout = paymentId === 'checkout';

  const propertyId = paramValue(params.propertyId);
  const visitBookingId = paramValue(params.visitBookingId) || undefined;
  const bookingId = paramValue(params.bookingId) || undefined;
  const holdExpiresAtIso = paramValue(params.holdExpiresAt) || undefined;
  const rentScheduleId = paramValue(params.rentScheduleId) || undefined;
  const saleInstallmentId = paramValue(params.saleInstallmentId) || undefined;
  const titleParam = paramValue(params.title);
  const currency = paramValue(params.currency) || 'XAF';
  const amount = Number(paramValue(params.amount) || 0);

  const { property: catalogProperty, loading: propertyLoading } =
    useCatalogProperty(propertyId);
  const property = catalogProperty;

  const [ready, setReady] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [provider, setProvider] = useState<MobileProvider>('AIRTEL');
  const [phone, setPhone] = useState('');
  const [existing, setExisting] = useState<PublicPayment | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadingPayment, setLoadingPayment] = useState(!isCheckout);
  const [refreshingPayment, setRefreshingPayment] = useState(false);
  const [receiptUrl, setReceiptUrl] = useState<string | null>(null);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [loadingReceipt, setLoadingReceipt] = useState(false);
  /** Spec 07 — compte à rebours du hold de séjour (15 min ou 2 h). */
  const [holdRemainingSec, setHoldRemainingSec] = useState<number | null>(
    holdExpiresAtIso ? Math.max(0, Math.floor((new Date(holdExpiresAtIso).getTime() - Date.now()) / 1000)) : null,
  );

  const refreshPayment = useCallback(async (): Promise<void> => {
    if (isCheckout) return;
    setRefreshingPayment(true);
    try {
      const payment = await getPayment(paymentId);
      setExisting(payment);
      setLoadError(null);
    } catch (err) {
      setLoadError(getErrorMessage(err, 'Impossible d’actualiser le paiement'));
    } finally {
      setRefreshingPayment(false);
    }
  }, [isCheckout, paymentId]);

  useEffect(() => {
    if (
      isCheckout ||
      !existing ||
      !['INITIATED', 'PENDING', 'PENDING_VALIDATION'].includes(existing.status)
    ) {
      return;
    }
    const timer = setInterval(() => void refreshPayment(), 8000);
    return () => clearInterval(timer);
  }, [existing?.status, isCheckout, refreshPayment]);

  const loadReceipt = useCallback(async (): Promise<void> => {
    if (!existing || existing.status !== 'VALIDATED') return;
    setLoadingReceipt(true);
    setReceiptError(null);
    try {
      const receipt = await getReceiptForPayment(existing.id);
      setReceiptUrl(receipt.url);
    } catch (err) {
      setReceiptUrl(null);
      setReceiptError(
        err instanceof ApiError && err.status === 404
          ? 'Reçu en attente d’émission.'
          : getErrorMessage(err, 'Impossible de charger le reçu'),
      );
    } finally {
      setLoadingReceipt(false);
    }
  }, [existing?.id, existing?.status]);

  useEffect(() => {
    if (existing?.status === 'VALIDATED' && !existing.isDepositRefund) {
      void loadReceipt();
    }
  }, [existing?.isDepositRefund, existing?.status, loadReceipt]);

  useEffect(() => {
    if (!holdExpiresAtIso) return;
    const target = new Date(holdExpiresAtIso).getTime();
    const tick = (): void => {
      const remaining = Math.max(0, Math.floor((target - Date.now()) / 1000));
      setHoldRemainingSec(remaining);
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [holdExpiresAtIso]);

  const returnHref = useMemo(() => {
    const qs = new URLSearchParams();
    if (propertyId) qs.set('propertyId', propertyId);
    if (amount > 0) qs.set('amount', String(amount));
    if (currency) qs.set('currency', currency);
    if (visitBookingId) qs.set('visitBookingId', visitBookingId);
    if (bookingId) qs.set('bookingId', bookingId);
    if (holdExpiresAtIso) qs.set('holdExpiresAt', holdExpiresAtIso);
    if (rentScheduleId) qs.set('rentScheduleId', rentScheduleId);
    if (saleInstallmentId) qs.set('saleInstallmentId', saleInstallmentId);
    if (titleParam) qs.set('title', titleParam);
    const q = qs.toString();
    return `/payment/${paymentId}${q ? `?${q}` : ''}`;
  }, [
    paymentId,
    propertyId,
    amount,
    currency,
    visitBookingId,
    bookingId,
    holdExpiresAtIso,
    rentScheduleId,
    saleInstallmentId,
    titleParam,
  ]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void (async () => {
        const ok = await ensureAuthenticated(router, returnHref);
        if (!active) return;
        setReady(ok);
        if (!ok || isCheckout) {
          setLoadingPayment(false);
          return;
        }
        setLoadingPayment(true);
        setLoadError(null);
        try {
          const payment = await getPayment(paymentId);
          if (active) setExisting(payment);
        } catch (err) {
          if (active) {
            setExisting(null);
            setLoadError(
              getErrorMessage(err, 'Impossible de charger le paiement'),
            );
          }
        } finally {
          if (active) setLoadingPayment(false);
        }
      })();
      return () => {
        active = false;
      };
    }, [returnHref, isCheckout, paymentId]),
  );

  const displayAmount = useMemo(() => {
    if (existing) return formatXaf(Number(existing.amount));
    if (amount > 0) return formatXaf(amount);
    return '—';
  }, [existing, amount]);

  const payTitle =
    titleParam ||
    (existing?.isDepositRefund
      ? 'Dépôt de garantie rendu'
      : property
        ? `Paiement · ${property.title}`
        : 'Paiement');

  const agencyName = property?.agencyName ?? 'l’agence';
  const agentName = property?.agentName;

  const handleConfirm = async (): Promise<void> => {
    if (!isCheckout) {
      router.back();
      return;
    }

    if (!propertyId || amount <= 0) {
      showFeedback({
        type: 'error',
        title: 'Paiement',
        message: 'Montant ou bien manquant.',
      });
      return;
    }

    const digits = phone.replace(/\D/g, '');
    if (digits.length < 9) {
      showFeedback({
        type: 'error',
        title: 'Mobile Money',
        message: 'Indiquez un numéro de téléphone valide.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const payment = await initiatePayment({
        amount,
        currency,
        method: 'MOBILE_MONEY',
        provider,
        phone: phone.trim(),
        idempotencyKey: buildIdempotencyKey({
          rentScheduleId,
          saleInstallmentId,
          visitBookingId,
          bookingId,
          propertyId,
          amount,
        }),
        ...(rentScheduleId ? { rentScheduleId } : {}),
        ...(saleInstallmentId ? { saleInstallmentId } : {}),
        ...(visitBookingId ? { visitBookingId } : {}),
        ...(bookingId ? { bookingId } : {}),
      });
      setExisting(payment);
      router.replace({
        pathname: '/payment/[id]',
        params: {
          id: payment.id,
          propertyId,
          amount: payment.amount,
          currency: payment.currency,
          ...(visitBookingId ? { visitBookingId } : {}),
          ...(bookingId ? { bookingId } : {}),
          ...(holdExpiresAtIso ? { holdExpiresAt: holdExpiresAtIso } : {}),
          ...(rentScheduleId ? { rentScheduleId } : {}),
          ...(saleInstallmentId ? { saleInstallmentId } : {}),
          ...(titleParam ? { title: titleParam } : {}),
        },
      });
    } catch (err) {
      showFeedback({
        type: 'error',
        title: 'Paiement',
        message: getErrorMessage(err, 'Impossible d’initier le paiement'),
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (
    !ready ||
    loadingPayment ||
    (propertyLoading && !property && !!propertyId)
  ) {
    return (
      <View style={[styles.screen, styles.centered]}>
        <ActivityIndicator color={colors.primaryInk} />
      </View>
    );
  }

  if (!isCheckout && !existing) {
    return (
      <View style={[styles.screen, styles.centered, { padding: spacing.lg }]}>
        <Text style={styles.missing}>Paiement introuvable</Text>
        <Text style={styles.missingHint}>
          {loadError ?? 'Référence manquante ou invalide.'}
        </Text>
        <Pressable style={styles.backLink} onPress={() => router.back()}>
          <Text style={styles.backLinkText}>Retour</Text>
        </Pressable>
      </View>
    );
  }

  if (isCheckout && (!propertyId || !property || amount <= 0)) {
    return (
      <View style={[styles.screen, styles.centered, { padding: spacing.lg }]}>
        <Text style={styles.missing}>Paiement introuvable</Text>
        <Text style={styles.missingHint}>
          {!propertyId
            ? 'Bien manquant pour ce paiement.'
            : amount <= 0
              ? 'Montant manquant.'
              : 'Impossible de charger le bien associé.'}
        </Text>
        <Pressable style={styles.backLink} onPress={() => router.back()}>
          <Text style={styles.backLinkText}>Retour</Text>
        </Pressable>
      </View>
    );
  }

  const showCheckoutForm = isCheckout;
  const showExisting = !isCheckout && existing;

  return (
    <View style={styles.screen}>
      <Backdrop />
      <ScreenHeader title="Paiement" />

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + 100 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        {bookingId && holdRemainingSec !== null ? (
          <View style={styles.holdBanner}>
            <Ionicons
              name={holdRemainingSec > 0 ? 'time-outline' : 'warning-outline'}
              size={18}
              color={holdRemainingSec > 0 ? colors.primaryInk : colors.danger}
            />
            <Text
              style={[
                styles.holdText,
                holdRemainingSec === 0 && styles.holdExpiredText,
              ]}
            >
              {holdRemainingSec > 0
                ? `Dates bloquées encore ${Math.floor(holdRemainingSec / 60)} min ${holdRemainingSec % 60} s`
                : 'Le délai est dépassé. Retournez au bien pour refaire une réservation.'}
            </Text>
          </View>
        ) : null}

        <View style={styles.amountCard}>
          <Text style={styles.amountValue}>{displayAmount}</Text>
          <Text style={styles.amountLabel}>{payTitle}</Text>
          {showExisting ? (
            <View style={styles.statusRow}>
              <StatusBadge
                label={paymentStatusLabel(existing.status)}
                tone={paymentStatusTone(existing.status)}
              />
              <Text style={styles.refText}>
                Réf. {existing.reference || existing.id.slice(-8).toUpperCase()}
              </Text>
            </View>
          ) : null}
        </View>

        {property ? <PropertySummaryCard property={property} /> : null}

        {showCheckoutForm ? (
          <>
            <Text style={styles.section}>Payer avec</Text>
            <View style={styles.providers}>
              {PROVIDERS.map((item) => {
                const active = provider === item.key;
                return (
                  <Pressable
                    key={item.key}
                    style={[styles.provider, active && styles.providerActive]}
                    onPress={() => setProvider(item.key)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                  >
                    <View
                      style={[styles.providerMark, { backgroundColor: item.bg }]}
                    >
                      <Text style={[styles.providerMarkText, { color: item.fg }]}>
                        {item.short}
                      </Text>
                    </View>
                    <Text style={styles.providerName}>{item.label}</Text>
                    <View style={[styles.radio, active && styles.radioActive]}>
                      {active ? <View style={styles.radioDot} /> : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
            <Text style={styles.section}>Numéro à débiter</Text>
            <TextInput
              style={styles.phoneInput}
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              placeholder="06 XXX XX XX"
              placeholderTextColor={colors.muted}
              autoComplete="tel"
              accessibilityLabel="Numéro Mobile Money à débiter"
            />
            <Text style={styles.mmHint}>
              Vous recevrez une demande de confirmation sur ce numéro
              {__DEV__ ? ' (simulée en environnement de test)' : ''}.
            </Text>
            <View style={styles.cashNote}>
              <Text style={styles.cashNoteText}>
                {`En espèces : remettez l’argent à ${
                  agentName ? agentName : `un agent de ${agencyName}`
                }, qui l’enregistre pour vous. Rien à faire dans l’app.`}
              </Text>
            </View>
          </>
        ) : null}

        {showExisting ? (
          <View style={styles.cashNote}>
            <Text style={styles.cashNoteText}>
              {existing.method === 'MOBILE_MONEY'
                ? `${paymentProviderLabel(existing.provider)} : ${paymentStatusLabel(existing.status).toLowerCase()}.${isWaiting(existing.status) ? ' Confirmez sur votre téléphone avec votre code secret.' : ''}`
                : `Espèces : ${paymentStatusLabel(existing.status).toLowerCase()}. L’agence enregistre ce paiement.`}
            </Text>
            <Text style={styles.mmHint}>
              Mode : {paymentMethodLabel(existing.method)}
            </Text>
            {existing.status === 'INITIATED' ||
            existing.status === 'PENDING' ||
            existing.status === 'PENDING_VALIDATION' ? (
              <Text style={styles.mmHint}>
                {existing.isDepositRefund
                  ? 'L’agence n’a pas encore confirmé la remise de l’argent.'
                  : 'Ce paiement est en attente de confirmation ; il n’est pas encore validé.'}
              </Text>
            ) : null}
            <Pressable
              style={styles.statusAction}
              onPress={() => void refreshPayment()}
              disabled={refreshingPayment}
              accessibilityRole="button"
              accessibilityLabel="Actualiser le statut du paiement"
            >
              <Text style={styles.statusActionText}>
                {refreshingPayment ? 'Actualisation…' : 'Actualiser le statut'}
              </Text>
            </Pressable>
            {existing.isDepositRefund ? (
              <Text style={styles.mmHint}>
                L’agence vous rend cette somme : c’est votre dépôt de garantie.
              </Text>
            ) : null}
            {canDispute(existing) || existing.status === 'DISPUTED' ? (
              <Pressable
                style={styles.statusAction}
                onPress={() => router.push(`/disputes/${existing.id}`)}
                accessibilityRole="button"
              >
                <Text style={styles.statusActionText}>
                  {existing.status === 'DISPUTED'
                    ? 'Voir ma contestation'
                    : 'Contester ce paiement'}
                </Text>
              </Pressable>
            ) : null}
            {existing.status === 'VALIDATED' && !existing.isDepositRefund ? (
              receiptUrl ? (
                <Pressable
                  style={styles.statusAction}
                  onPress={() => void Linking.openURL(receiptUrl)}
                  accessibilityRole="button"
                  accessibilityLabel="Ouvrir le reçu de paiement"
                >
                  <Text style={styles.statusActionText}>Ouvrir le reçu</Text>
                </Pressable>
              ) : (
                <>
                  <Text style={styles.mmHint}>
                    {loadingReceipt
                      ? 'Chargement du reçu…'
                      : receiptError ?? 'Reçu en attente d’émission.'}
                  </Text>
                  <Pressable
                    style={styles.statusAction}
                    onPress={() => void loadReceipt()}
                    disabled={loadingReceipt}
                    accessibilityRole="button"
                    accessibilityLabel="Actualiser le reçu"
                  >
                    <Text style={styles.statusActionText}>
                      {loadingReceipt ? 'Chargement…' : 'Actualiser le reçu'}
                    </Text>
                  </Pressable>
                </>
              )
            ) : null}
            {loadError ? (
              <Text style={styles.errorText} accessibilityRole="alert">
                {loadError}
              </Text>
            ) : null}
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
            submitting && styles.ctaDisabled,
            pressed && styles.ctaPressed,
          ]}
          disabled={submitting}
          onPress={() => void handleConfirm()}
          accessibilityRole="button"
          accessibilityLabel={
            isCheckout ? 'Initier le paiement Mobile Money' : 'Fermer'
          }
        >
          {submitting ? (
            <ActivityIndicator color={colors.onPrimary} />
          ) : (
            <Text style={styles.ctaText}>
              {isCheckout ? `Payer ${displayAmount}` : 'Fermer'}
            </Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  centered: { alignItems: 'center', justifyContent: 'center', gap: 12 },
  missing: { fontSize: 17, fontWeight: '700', color: colors.ink },
  missingHint: {
    fontSize: 14,
    fontWeight: '500',
    color: colors.muted,
    textAlign: 'center',
    maxWidth: 280,
  },
  errorText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    color: colors.danger,
  },
  backLink: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: radii.full,
    backgroundColor: colors.primary,
  },
  backLinkText: { color: colors.onPrimary, fontWeight: '700' },
  content: { paddingHorizontal: spacing.md, gap: spacing.md },
  holdBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surface ?? '#fff',
    borderColor: colors.border ?? '#e2e2e2',
    borderWidth: 1,
    borderRadius: radii.sm,
    padding: 10,
    marginBottom: 10,
  },
  holdText: {
    flex: 1,
    fontSize: 12,
    color: colors.muted,
  },
  holdExpiredText: {
    color: colors.danger,
    fontWeight: '700' as const,
  },
  amountCard: { alignItems: 'center', gap: 6, paddingVertical: 14 },
  amountLabel: { fontSize: 16, color: colors.muted, textAlign: 'center' },
  amountValue: {
    fontSize: 44,
    lineHeight: 50,
    fontWeight: '600',
    letterSpacing: -1.8,
    color: colors.ink,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
  },
  refText: { fontSize: 12, fontWeight: '600', color: colors.muted },
  section: {
    marginTop: 4,
    marginBottom: -4,
    fontSize: 18,
    fontWeight: '600',
    color: colors.ink,
  },
  providers: { gap: 10 },
  provider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 13,
    paddingLeft: 13,
    paddingRight: 18,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  providerActive: { borderColor: colors.primary },
  providerMark: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  providerMarkText: { fontSize: 13, fontWeight: '900' },
  providerName: { flex: 1, fontSize: 16, fontWeight: '600', color: colors.ink },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.muted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioActive: { borderColor: colors.primary },
  radioDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.primary,
  },
  phoneInput: {
    minHeight: 56,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 22,
    fontSize: 17,
    fontWeight: '500',
    color: colors.ink,
    backgroundColor: colors.surface,
  },
  mmHint: {
    fontSize: 14,
    color: colors.muted,
    lineHeight: 20,
  },
  cashNote: {
    padding: 14,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 8,
  },
  cashNoteText: { fontSize: 14, lineHeight: 20, color: colors.muted },
  statusAction: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.full,
    backgroundColor: colors.primaryMuted,
  },
  statusActionText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.primaryInk,
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 12,
    paddingHorizontal: spacing.md,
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
