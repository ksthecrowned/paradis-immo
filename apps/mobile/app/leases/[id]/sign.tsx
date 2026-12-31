import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { SuccessScreen } from '@/components/ui/SuccessScreen';
import { Text, TextInput } from '@/components/ui/Text';
import { colors } from '@/constants/theme';
import { usePrivateData } from '@/hooks/use-private-data';
import { getErrorMessage } from '@/lib/feedback';
import { formatFcfa } from '@/lib/format';
import { formatDateFr } from '@/lib/format-date-fr';
import { listLeaseDocuments, type LeaseDocumentItem } from '@/lib/documents';
import { getLease, type PublicLease } from '@/lib/leases';
import { signLease } from '@/lib/tenancy';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

export default function SignLeaseScreen(): React.JSX.Element {
  const { id } = useLocalSearchParams<{ id: string }>();
  const leaseId = String(id ?? '');
  const { data, error, reload } = usePrivateData<{
    lease: PublicLease;
    contract: LeaseDocumentItem | undefined;
  }>(
    `/leases/${leaseId}/sign`,
    async () => {
      const [lease, documents] = await Promise.all([
        getLease(leaseId),
        listLeaseDocuments(leaseId),
      ]);
      return { lease, contract: documents.find((d) => d.url) };
    },
    'Impossible de charger le bail',
  );
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [signed, setSigned] = useState<PublicLease | null>(null);

  const run = async (otp?: string): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      const result = await signLease(leaseId, otp);
      if (otp) setSigned(result);
      else setCodeSent(true);
    } catch (err) {
      setProblem(getErrorMessage(err, 'La signature a échoué. Réessayez.'));
      setCode('');
    } finally {
      setBusy(false);
    }
  };

  if (signed) {
    const active = signed.status === 'ACTIVE';
    return (
      <SuccessScreen
        title={active ? 'Le bail est actif' : 'Bail signé'}
        message={
          active
            ? 'Les deux parties ont signé. Vos loyers sont maintenant visibles dans l’app.'
            : 'Votre signature est enregistrée. Il manque celle du bailleur : vous serez prévenu.'
        }
        primaryLabel="Voir mon bail"
        onPrimary={() => router.replace(`/leases/${leaseId}`)}
      />
    );
  }

  const lease = data?.lease;
  const waiting =
    lease?.status === 'PENDING_SIGNATURE' && !lease.tenantSignedAt;

  return (
    <Screen
      title="Signer le bail"
      loading={!lease}
      error={error}
      onRetry={() => void reload()}
    >
      {lease ? (
        <>
          <View style={styles.card}>
            <Row
              label="Loyer"
              value={`${formatFcfa(Number(lease.monthlyRent))} / mois`}
            />
            {Number(lease.chargesAmount ?? 0) > 0 ? (
              <Row
                label="Charges"
                value={`${formatFcfa(Number(lease.chargesAmount))} / mois`}
              />
            ) : null}
            <Row
              label="Dépôt de garantie"
              value={formatFcfa(Number(lease.deposit))}
            />
            <Row label="Début" value={formatDateFr(lease.startDate)} />
            <Row label="Fin" value={formatDateFr(lease.endDate)} />
            <Row
              label="Loyer à payer"
              value={`le ${lease.dueDay ?? 5} du mois`}
            />
            <Row
              label="Votre préavis"
              value={`${lease.noticeMonthsTenant ?? 3} mois`}
            />
          </View>

          {data.contract?.url ? (
            <Button
              label="Lire le contrat"
              variant="outline"
              onPress={() => void Linking.openURL(data.contract!.url!)}
            />
          ) : (
            <Text style={styles.hint}>
              Le contrat n’a pas été déposé dans l’app. Demandez-le à l’agence
              avant de signer si vous ne l’avez pas lu.
            </Text>
          )}

          {!waiting ? (
            <Text style={styles.text}>
              {lease.tenantSignedAt
                ? 'Vous avez déjà signé ce bail.'
                : 'Ce bail n’attend pas votre signature.'}
            </Text>
          ) : codeSent ? (
            <View style={styles.block}>
              <Text style={styles.text}>
                Un code à 6 chiffres vous a été envoyé sur WhatsApp. Le saisir
                vaut signature du bail.
              </Text>
              <TextInput
                value={code}
                onChangeText={(value) =>
                  setCode(value.replace(/\D/g, '').slice(0, 6))
                }
                keyboardType="number-pad"
                textContentType="oneTimeCode"
                autoComplete="sms-otp"
                placeholder="000000"
                placeholderTextColor={colors.muted}
                style={styles.code}
                accessibilityLabel="Code de signature"
              />
              {problem ? <Text style={styles.problem}>{problem}</Text> : null}
              <Button
                label="Signer le bail"
                busy={busy}
                disabled={code.length !== 6}
                onPress={() => void run(code)}
              />
              <Button
                label="Renvoyer un code"
                variant="ghost"
                disabled={busy}
                onPress={() => void run()}
              />
            </View>
          ) : (
            <View style={styles.block}>
              {problem ? <Text style={styles.problem}>{problem}</Text> : null}
              <Button
                label="Recevoir mon code de signature"
                busy={busy}
                onPress={() => void run()}
              />
              <Text style={styles.hint}>
                Le code arrive sur WhatsApp. Rien n’est signé tant que vous ne
                l’avez pas saisi.
              </Text>
            </View>
          )}
        </>
      ) : null}
    </Screen>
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
  card: {
    gap: 14,
    padding: 20,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
  rowLabel: { fontSize: 15, color: colors.muted },
  rowValue: {
    flexShrink: 1,
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'right',
    color: colors.ink,
  },
  block: { gap: 14 },
  text: { fontSize: 16, lineHeight: 23, color: colors.ink },
  hint: { fontSize: 14, lineHeight: 20, color: colors.muted },
  problem: { fontSize: 14, fontWeight: '600', color: colors.danger },
  code: {
    height: 72,
    fontSize: 30,
    fontWeight: '700',
    letterSpacing: 10,
    textAlign: 'center',
    color: colors.ink,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
});
