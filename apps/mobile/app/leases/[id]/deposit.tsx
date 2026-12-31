import { ContactActions } from '@/components/messages/ContactActions';
import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Text, TextInput } from '@/components/ui/Text';
import { colors } from '@/constants/theme';
import { usePrivateData } from '@/hooks/use-private-data';
import { getErrorMessage } from '@/lib/feedback';
import { formatFcfa } from '@/lib/format';
import { formatDateFr } from '@/lib/format-date-fr';
import {
  answerDeduction,
  deductionStatus,
  getDeposit,
  type DepositDeduction,
  type DepositSummary,
} from '@/lib/tenancy';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

export default function DepositScreen(): React.JSX.Element {
  const { id } = useLocalSearchParams<{ id: string }>();
  const leaseId = String(id ?? '');
  const {
    data: deposit,
    error,
    reload,
  } = usePrivateData<DepositSummary>(
    `/leases/${leaseId}/deposit`,
    () => getDeposit(leaseId),
    'Impossible de charger le dépôt',
  );

  const held = Number(deposit?.heldAmount ?? 0);
  const closing = ['TERMINATING', 'TERMINATED'].includes(
    deposit?.leaseStatus ?? '',
  );
  const amount = deposit?.settlement
    ? Number(deposit.settlement.refundAmount)
    : held;

  return (
    <Screen
      title="Dépôt de garantie"
      loading={!deposit}
      error={error}
      onRetry={() => void reload()}
    >
      {deposit ? (
        <>
          <View style={styles.hero}>
            <Text style={styles.muted}>
              {deposit.settlement ? 'À vous rendre' : 'Versé à l’agence'}
            </Text>
            <Text style={styles.amount}>{formatFcfa(amount)}</Text>
            <Text style={styles.muted}>
              {deposit.settlement
                ? 'Le dépôt est soldé. L’agence vous remet cette somme.'
                : held < Number(deposit.depositAmount)
                  ? `Le bail prévoit ${formatFcfa(Number(deposit.depositAmount))}.`
                  : closing && deposit.refundDeadline
                    ? `À vous rendre avant le ${formatDateFr(deposit.refundDeadline)}, moins les retenues.`
                    : 'Cette somme vous est rendue après votre départ, moins les retenues justifiées.'}
            </Text>
          </View>

          {deposit.deductions.length > 0 ? (
            <View style={styles.block}>
              <Text style={styles.heading}>
                {deposit.settlement ? 'Retenues' : 'Retenues proposées'}
              </Text>
              {deposit.deductions.map((deduction) => (
                <DeductionCard
                  key={deduction.id}
                  deduction={deduction}
                  settled={deposit.settlement !== null}
                  onChanged={reload}
                />
              ))}
            </View>
          ) : closing ? (
            <Text style={styles.text}>
              L’agence n’a proposé aucune retenue pour le moment.
            </Text>
          ) : null}

          <View style={styles.block}>
            <Text style={styles.heading}>Une question ?</Text>
            <ContactActions
              contextType="LEASE"
              contextId={leaseId}
              returnTo={`/leases/${leaseId}/deposit`}
            />
          </View>
        </>
      ) : null}
    </Screen>
  );
}

function DeductionCard({
  deduction,
  settled,
  onChanged,
}: {
  deduction: DepositDeduction;
  settled: boolean;
  onChanged: () => Promise<void>;
}): React.JSX.Element {
  const [contesting, setContesting] = useState(false);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const status = deductionStatus(deduction);
  const canAnswer = deduction.contestable && !settled;

  const send = async (
    input: Parameters<typeof answerDeduction>[1],
  ): Promise<void> => {
    setBusy(input.status);
    setProblem(null);
    try {
      await answerDeduction(deduction.id, input);
      setContesting(false);
      await onChanged();
    } catch (err) {
      setProblem(getErrorMessage(err, 'Votre réponse n’est pas partie.'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.line}>
        <Text style={styles.label}>{deduction.label}</Text>
        <Text style={styles.value}>{formatFcfa(Number(deduction.amount))}</Text>
      </View>
      <StatusBadge label={status.label} tone={status.tone} />
      {deduction.tenantComment ? (
        <Text style={styles.muted}>
          Votre réponse : « {deduction.tenantComment} »
        </Text>
      ) : null}
      {canAnswer ? (
        <Text style={styles.muted}>
          Répondez avant le {formatDateFr(deduction.contestableUntil)}. Sans
          réponse, l’agence pourra la maintenir.
        </Text>
      ) : null}
      {canAnswer && contesting ? (
        <TextInput
          value={comment}
          onChangeText={setComment}
          multiline
          maxLength={1000}
          autoFocus
          placeholder="Pourquoi vous n’êtes pas d’accord"
          placeholderTextColor={colors.muted}
          style={styles.input}
          textAlignVertical="top"
        />
      ) : null}
      {problem ? <Text style={styles.problem}>{problem}</Text> : null}
      {canAnswer ? (
        contesting ? (
          <View style={styles.actions}>
            <Button
              label="Envoyer ma contestation"
              busy={busy === 'CONTESTED'}
              disabled={comment.trim().length < 3}
              onPress={() =>
                void send({
                  status: 'CONTESTED',
                  tenantComment: comment.trim(),
                })
              }
            />
            <Button
              label="Annuler"
              variant="ghost"
              onPress={() => setContesting(false)}
            />
          </View>
        ) : (
          <View style={styles.actions}>
            <Button
              label="Contester"
              disabled={busy !== null}
              onPress={() => setContesting(true)}
            />
            <Button
              label="Accepter la retenue"
              variant="outline"
              busy={busy === 'ACCEPTED'}
              onPress={() => void send({ status: 'ACCEPTED' })}
            />
          </View>
        )
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    gap: 6,
    padding: 20,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  amount: {
    fontSize: 32,
    fontWeight: '700',
    letterSpacing: -0.8,
    color: colors.ink,
  },
  muted: { fontSize: 15, lineHeight: 21, color: colors.muted },
  text: { fontSize: 16, lineHeight: 23, color: colors.ink },
  block: { gap: 12 },
  heading: { fontSize: 19, fontWeight: '700', color: colors.ink },
  card: {
    gap: 12,
    padding: 18,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 14 },
  label: { flex: 1, fontSize: 16, fontWeight: '600', color: colors.ink },
  value: { fontSize: 16, fontWeight: '600', color: colors.ink },
  actions: { gap: 8 },
  problem: { fontSize: 14, fontWeight: '600', color: colors.danger },
  input: {
    minHeight: 96,
    padding: 14,
    fontSize: 16,
    color: colors.ink,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
  },
});
