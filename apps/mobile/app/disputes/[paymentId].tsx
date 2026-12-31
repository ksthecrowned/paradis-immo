import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Text, TextInput } from '@/components/ui/Text';
import { colors, radii } from '@/constants/theme';
import { usePrivateData } from '@/hooks/use-private-data';
import { getErrorMessage } from '@/lib/feedback';
import { formatFcfa } from '@/lib/format';
import { formatDateFr } from '@/lib/format-date-fr';
import { getPayment, type PublicPayment } from '@/lib/payments';
import {
  DISPUTE_REASONS,
  disputeStatus,
  listMyDisputes,
  openDispute,
  type PaymentDispute,
} from '@/lib/tenancy';
import { canDispute } from '@/lib/tenancy-rules';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

export default function DisputeScreen(): React.JSX.Element {
  const params = useLocalSearchParams<{ paymentId: string }>();
  const paymentId = String(params.paymentId ?? '');
  const { data, error, reload } = usePrivateData<{
    payment: PublicPayment;
    dispute: PaymentDispute | undefined;
  }>(
    `/disputes/${paymentId}`,
    async () => {
      const [payment, disputes] = await Promise.all([
        getPayment(paymentId),
        listMyDisputes(),
      ]);
      return {
        payment,
        dispute: disputes.find((d) => d.paymentId === paymentId),
      };
    },
    'Impossible de charger ce paiement',
  );
  const [reason, setReason] = useState<string | null>(null);
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const submit = async (): Promise<void> => {
    if (!reason || busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await openDispute(paymentId, {
        reason,
        description: description.trim(),
      });
      await reload();
    } catch (err) {
      setProblem(getErrorMessage(err, 'La contestation n’est pas partie.'));
    } finally {
      setBusy(false);
    }
  };

  const dispute = data?.dispute;
  const status = dispute ? disputeStatus(dispute.status) : null;

  return (
    <Screen
      title={dispute ? 'Ma contestation' : 'Contester un paiement'}
      loading={!data}
      error={error}
      onRetry={() => void reload()}
    >
      {data ? (
        <>
          <View style={styles.card}>
            <Text style={styles.muted}>
              Paiement du {formatDateFr(data.payment.createdAt)}
            </Text>
            <Text style={styles.amount}>
              {formatFcfa(Number(data.payment.amount))}
            </Text>
          </View>
          {dispute && status ? (
            <View style={styles.card}>
              <StatusBadge label={status.label} tone={status.tone} />
              <Text style={styles.label}>
                {DISPUTE_REASONS.find((r) => r.key === dispute.reason)?.label ??
                  'Problème signalé'}
              </Text>
              <Text style={styles.text}>{dispute.description}</Text>
              {dispute.resolution ? (
                <View style={styles.answer}>
                  <Text style={styles.muted}>Réponse de l’agence</Text>
                  <Text style={styles.text}>{dispute.resolution}</Text>
                </View>
              ) : (
                <Text style={styles.muted}>
                  Envoyée le {formatDateFr(dispute.createdAt)}. L’agence doit
                  répondre sous 72 heures.
                </Text>
              )}
            </View>
          ) : !canDispute(data.payment) ? (
            <Text style={styles.text}>
              Seul un paiement validé depuis moins de 30 jours peut être
              contesté. Pour toute autre question, écrivez à l’agence.
            </Text>
          ) : (
            <>
              <View style={styles.block}>
                <Text style={styles.label}>Que s’est-il passé ?</Text>
                {DISPUTE_REASONS.map((option) => {
                  const active = option.key === reason;
                  return (
                    <Pressable
                      key={option.key}
                      style={[styles.option, active && styles.optionActive]}
                      onPress={() => setReason(option.key)}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: active }}
                    >
                      <Text
                        style={[
                          styles.optionText,
                          active && styles.optionTextActive,
                        ]}
                      >
                        {option.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <View style={styles.block}>
                <Text style={styles.label}>Expliquez en quelques mots</Text>
                <TextInput
                  value={description}
                  onChangeText={setDescription}
                  multiline
                  maxLength={1000}
                  placeholder="Date, montant, référence du SMS de l’opérateur…"
                  placeholderTextColor={colors.muted}
                  style={styles.input}
                  textAlignVertical="top"
                />
              </View>
              {problem ? <Text style={styles.problem}>{problem}</Text> : null}
              <Button
                label="Envoyer la contestation"
                busy={busy}
                disabled={!reason || description.trim().length < 5}
                onPress={() => void submit()}
              />
            </>
          )}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 10,
    padding: 18,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  amount: {
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: -0.6,
    color: colors.ink,
  },
  text: { fontSize: 16, lineHeight: 23, color: colors.ink },
  muted: { fontSize: 15, lineHeight: 21, color: colors.muted },
  label: { fontSize: 16, fontWeight: '600', color: colors.ink },
  answer: {
    gap: 4,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  block: { gap: 10 },
  option: {
    minHeight: 52,
    justifyContent: 'center',
    paddingHorizontal: 18,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  optionActive: {
    borderColor: colors.selected,
    backgroundColor: colors.selected,
  },
  optionText: { fontSize: 16, fontWeight: '500', color: colors.ink },
  optionTextActive: { color: colors.onSelected },
  problem: { fontSize: 14, fontWeight: '600', color: colors.danger },
  input: {
    minHeight: 110,
    padding: 16,
    fontSize: 16,
    color: colors.ink,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
});
