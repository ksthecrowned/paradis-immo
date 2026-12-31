import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Text, TextInput } from '@/components/ui/Text';
import { colors } from '@/constants/theme';
import { useFeedback } from '@/context/FeedbackContext';
import { usePrivateData } from '@/hooks/use-private-data';
import { getErrorMessage } from '@/lib/feedback';
import { formatDateFr } from '@/lib/format-date-fr';
import {
  addReserve,
  conditionBadge,
  getInspection,
  inspectionTitle,
  signInspection,
  type Inspection,
} from '@/lib/tenancy';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

export default function InspectionScreen(): React.JSX.Element {
  const { showFeedback } = useFeedback();
  const { id } = useLocalSearchParams<{ id: string }>();
  const inspectionId = String(id ?? '');
  const {
    data: inspection,
    error,
    reload,
    setData,
  } = usePrivateData<Inspection>(
    `/inspections/${inspectionId}`,
    () => getInspection(inspectionId),
    'Impossible de charger l’état des lieux',
  );
  const [busy, setBusy] = useState<'sign' | 'reserve' | null>(null);
  const [text, setText] = useState('');

  const fail = (title: string, err: unknown): void =>
    showFeedback({
      type: 'error',
      title,
      message: getErrorMessage(err, 'Réessayez.'),
    });

  const sign = (): void =>
    showFeedback({
      type: 'warning',
      title: 'Signer l’état des lieux ?',
      message:
        'Vous confirmez l’état décrit ici. Vous pourrez encore ajouter une réserve pendant le délai indiqué.',
      buttons: [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Signer',
          onPress: () => {
            setBusy('sign');
            void signInspection(inspectionId)
              .then(setData)
              .catch((err: unknown) => fail('Signature non enregistrée', err))
              .finally(() => setBusy(null));
          },
        },
      ],
    });

  const reserve = async (): Promise<void> => {
    setBusy('reserve');
    try {
      setData(await addReserve(inspectionId, text.trim()));
      setText('');
    } catch (err) {
      fail('Réserve non envoyée', err);
    } finally {
      setBusy(null);
    }
  };

  const canReserve =
    inspection?.reservesUntil != null &&
    new Date(inspection.reservesUntil).getTime() > Date.now();

  return (
    <Screen
      title={inspection ? inspectionTitle(inspection.type) : 'État des lieux'}
      subtitle={
        inspection ? `Le ${formatDateFr(inspection.performedAt)}` : undefined
      }
      loading={!inspection}
      error={error}
      onRetry={() => void reload()}
    >
      {inspection ? (
        <>
          {inspection.tenantSignedAt ? (
            <Text style={styles.text}>
              Vous l’avez signé le {formatDateFr(inspection.tenantSignedAt)}.
            </Text>
          ) : (
            <Text style={styles.text}>
              Relisez chaque pièce. Si quelque chose ne correspond pas, ajoutez
              une réserve en bas de page.
            </Text>
          )}

          {inspection.rooms.map((room) => (
            <View key={room.id} style={styles.card}>
              <Text style={styles.heading}>{room.name}</Text>
              {room.items.map((item, index) => (
                <View
                  key={item.id}
                  style={[styles.item, index > 0 && styles.itemBorder]}
                >
                  <View style={styles.line}>
                    <Text style={styles.label}>{item.label}</Text>
                    <StatusBadge {...conditionBadge(item.condition)} />
                  </View>
                  {item.comment ? (
                    <Text style={styles.muted}>{item.comment}</Text>
                  ) : null}
                  {item.photoUrls.length > 0 ? (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.photos}
                    >
                      {item.photoUrls.map((url, photo) => (
                        <Pressable
                          key={url}
                          onPress={() => void Linking.openURL(url)}
                          accessibilityRole="imagebutton"
                          accessibilityLabel={`Photo ${photo + 1}, ${item.label}`}
                        >
                          <Image source={{ uri: url }} style={styles.photo} />
                        </Pressable>
                      ))}
                    </ScrollView>
                  ) : null}
                </View>
              ))}
            </View>
          ))}

          <View style={styles.card}>
            <Text style={styles.heading}>Compteurs et clés</Text>
            <Line label="Eau" value={inspection.meters?.water} />
            <Line label="Électricité" value={inspection.meters?.electricity} />
            {(inspection.keys ?? []).map((key) => (
              <Line
                key={key.label}
                label={key.label}
                value={String(key.count)}
              />
            ))}
          </View>

          {inspection.generalComment ? (
            <View style={styles.card}>
              <Text style={styles.heading}>Remarque</Text>
              <Text style={styles.text}>{inspection.generalComment}</Text>
            </View>
          ) : null}

          {inspection.tenantSignedAt || !inspection.managerSignedAt ? null : (
            <Button
              label="Signer l’état des lieux"
              busy={busy === 'sign'}
              disabled={busy !== null}
              onPress={sign}
            />
          )}

          {inspection.reserves.length > 0 || canReserve ? (
            <View style={styles.block}>
              <Text style={styles.heading}>Réserves</Text>
              {inspection.reserves.map((row) => (
                <View key={row.id} style={styles.card}>
                  <Text style={styles.text}>{row.text}</Text>
                  <Text style={styles.muted}>
                    {formatDateFr(row.createdAt)}
                  </Text>
                </View>
              ))}
              {canReserve ? (
                <>
                  <Text style={styles.muted}>
                    Vous avez jusqu’au {formatDateFr(inspection.reservesUntil!)}{' '}
                    pour signaler un défaut oublié.
                  </Text>
                  <TextInput
                    value={text}
                    onChangeText={setText}
                    multiline
                    maxLength={2000}
                    placeholder="Exemple : la fenêtre de la chambre ferme mal"
                    placeholderTextColor={colors.muted}
                    style={styles.input}
                    textAlignVertical="top"
                    accessibilityLabel="Votre réserve"
                  />
                  <Button
                    label="Ajouter la réserve"
                    variant="outline"
                    busy={busy === 'reserve'}
                    disabled={text.trim().length < 3 || busy !== null}
                    onPress={() => void reserve()}
                  />
                </>
              ) : null}
            </View>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

function Line({
  label,
  value,
}: {
  label: string;
  value?: string;
}): React.JSX.Element {
  return (
    <View style={styles.line}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={styles.value}>{value || 'Non relevé'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  text: { fontSize: 16, lineHeight: 23, color: colors.ink },
  muted: { fontSize: 15, lineHeight: 21, color: colors.muted },
  heading: { fontSize: 19, fontWeight: '700', color: colors.ink },
  block: { gap: 12 },
  card: {
    gap: 12,
    padding: 18,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  item: { gap: 8 },
  itemBorder: {
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 14,
  },
  label: { flex: 1, fontSize: 16, fontWeight: '500', color: colors.ink },
  value: { fontSize: 15, fontWeight: '600', color: colors.ink },
  photos: { gap: 10 },
  photo: {
    width: 104,
    height: 104,
    borderRadius: 16,
    backgroundColor: colors.primaryMuted,
  },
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
