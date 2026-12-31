import { Button } from '@/components/ui/Button';
import { MonthCalendar } from '@/components/ui/MonthCalendar';
import { Screen } from '@/components/ui/Screen';
import { SuccessScreen } from '@/components/ui/SuccessScreen';
import { Text, TextInput } from '@/components/ui/Text';
import { colors } from '@/constants/theme';
import { useFeedback } from '@/context/FeedbackContext';
import { usePrivateData } from '@/hooks/use-private-data';
import { getErrorMessage } from '@/lib/feedback';
import { formatDateFr } from '@/lib/format-date-fr';
import { getLease, type PublicLease } from '@/lib/leases';
import { giveNotice } from '@/lib/tenancy';
import { earliestExit } from '@/lib/tenancy-rules';
import { toDayKey } from '@/lib/calendar';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

export default function LeaveScreen(): React.JSX.Element {
  const { showFeedback } = useFeedback();
  const { id } = useLocalSearchParams<{ id: string }>();
  const leaseId = String(id ?? '');
  const {
    data: lease,
    error,
    reload,
  } = usePrivateData<PublicLease>(
    `/leases/${leaseId}/leave`,
    () => getLease(leaseId),
    'Impossible de charger le bail',
  );
  const [picked, setPicked] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<PublicLease | null>(null);

  if (done) {
    return (
      <SuccessScreen
        title="Congé envoyé"
        message={`L’agence est prévenue. Votre bail prend fin le ${formatDateFr(done.terminationEffectiveAt ?? '')}. Les loyers restent dus jusqu’à cette date.`}
        primaryLabel="Voir mon bail"
        onPrimary={() => router.replace(`/leases/${leaseId}`)}
      />
    );
  }

  const months = lease?.noticeMonthsTenant ?? 3;
  const earliest = toDayKey(earliestExit(months));
  const date = picked ?? earliest;

  const confirm = (): void => {
    showFeedback({
      type: 'warning',
      title: 'Donner congé ?',
      message: `Votre bail prendra fin le ${formatDateFr(date)}. L’agence sera prévenue tout de suite.`,
      buttons: [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Donner congé',
          style: 'destructive',
          onPress: () => {
            setBusy(true);
            void giveNotice(leaseId, {
              requestedEndDate: date,
              ...(reason.trim().length >= 3 ? { reason: reason.trim() } : {}),
            })
              .then(setDone)
              .catch((err: unknown) =>
                showFeedback({
                  type: 'error',
                  title: 'Congé non envoyé',
                  message: getErrorMessage(err, 'Réessayez.'),
                }),
              )
              .finally(() => setBusy(false));
          },
        },
      ],
    });
  };

  return (
    <Screen
      title="Quitter le logement"
      loading={!lease}
      error={error}
      onRetry={() => void reload()}
    >
      {lease && lease.status !== 'ACTIVE' ? (
        <Text style={styles.text}>
          {lease.status === 'TERMINATING'
            ? 'Un congé est déjà en cours sur ce bail.'
            : 'Le congé se donne sur un bail en cours.'}
        </Text>
      ) : (
        <>
          <Text style={styles.text}>
            Votre bail prévoit un préavis de {months} mois. Vous pouvez partir à
            partir du {formatDateFr(earliest)}.
          </Text>
          <View style={styles.block}>
            <Text style={styles.label}>Jour du départ</Text>
            <MonthCalendar
              initialMonth={earliest}
              minDate={earliest}
              selected={date}
              onSelectDate={setPicked}
            />
          </View>
          <View style={styles.block}>
            <Text style={styles.label}>Raison (facultatif)</Text>
            <TextInput
              value={reason}
              onChangeText={setReason}
              multiline
              maxLength={1000}
              placeholder="Mutation, achat, logement trop petit…"
              placeholderTextColor={colors.muted}
              style={styles.input}
              textAlignVertical="top"
            />
          </View>
          <Button
            label={`Partir le ${formatDateFr(date)}`}
            busy={busy}
            onPress={confirm}
          />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  text: { fontSize: 16, lineHeight: 23, color: colors.ink },
  block: { gap: 10 },
  label: { fontSize: 15, fontWeight: '600', color: colors.ink },
  input: {
    minHeight: 100,
    padding: 16,
    fontSize: 16,
    color: colors.ink,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
});
