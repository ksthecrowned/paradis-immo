import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { SuccessScreen } from '@/components/ui/SuccessScreen';
import { Text, TextInput } from '@/components/ui/Text';
import { colors } from '@/constants/theme';
import { ApiError } from '@/lib/api';
import { ensureAuthenticated } from '@/lib/auth-guard';
import { getErrorMessage } from '@/lib/feedback';
import { postAgencyReview, type ReviewSource } from '@/lib/tenancy';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

const MIN_LENGTH = 20;
const WORDS = ['', 'Mauvais', 'Décevant', 'Correct', 'Bien', 'Excellent'];

export default function ReviewScreen(): React.JSX.Element {
  const params = useLocalSearchParams<{
    agencyId: string;
    agencyName?: string;
    source: ReviewSource;
    sourceId: string;
  }>();
  const agencyId = String(params.agencyId ?? '');
  const name = String(params.agencyName || 'l’agence');
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState<'sent' | 'already' | null>(null);

  const submit = async (): Promise<void> => {
    setBusy(true);
    setProblem(null);
    try {
      if (!(await ensureAuthenticated(router, '/activity'))) return;
      await postAgencyReview(agencyId, {
        sourceType: params.source,
        sourceId: String(params.sourceId ?? ''),
        rating,
        comment: comment.trim(),
      });
      setDone('sent');
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) setDone('already');
      else setProblem(getErrorMessage(err, 'Votre avis n’est pas parti.'));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <SuccessScreen
        icon="star"
        title={done === 'sent' ? 'Merci pour votre avis' : 'Déjà noté'}
        message={
          done === 'sent'
            ? 'Il aidera les prochains clients à choisir leur agence.'
            : 'Vous avez déjà donné votre avis sur cet échange.'
        }
        primaryLabel="Voir l’agence"
        onPrimary={() => router.replace(`/agency/${agencyId}`)}
        secondaryLabel="Retour"
        onSecondary={() => router.back()}
      />
    );
  }

  const missing = MIN_LENGTH - comment.trim().length;

  return (
    <Screen title="Donner mon avis">
      <Text style={styles.question}>
        Comment s’est passé votre échange avec {name} ?
      </Text>
      <View style={styles.stars}>
        {[1, 2, 3, 4, 5].map((value) => (
          <Pressable
            key={value}
            onPress={() => setRating(value)}
            hitSlop={6}
            accessibilityRole="radio"
            accessibilityState={{ checked: rating === value }}
            accessibilityLabel={`${value} sur 5, ${WORDS[value]}`}
          >
            <Ionicons
              name={value <= rating ? 'star' : 'star-outline'}
              size={42}
              color={value <= rating ? colors.primary : colors.muted}
            />
          </Pressable>
        ))}
      </View>
      <Text style={styles.word}>{WORDS[rating] || 'Touchez une étoile'}</Text>
      <TextInput
        value={comment}
        onChangeText={setComment}
        multiline
        maxLength={1000}
        placeholder="Accueil, clarté, délais, état du logement…"
        placeholderTextColor={colors.muted}
        style={styles.input}
        textAlignVertical="top"
        accessibilityLabel="Votre commentaire"
      />
      <Text style={styles.hint}>
        {missing > 0
          ? `Encore ${missing} caractères au minimum. Votre nom sera affiché avec l’avis.`
          : 'Votre nom sera affiché avec l’avis.'}
      </Text>
      {problem ? <Text style={styles.problem}>{problem}</Text> : null}
      <Button
        label="Publier mon avis"
        busy={busy}
        disabled={rating === 0 || missing > 0}
        onPress={() => void submit()}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  question: {
    fontSize: 22,
    lineHeight: 29,
    fontWeight: '700',
    color: colors.ink,
  },
  stars: { flexDirection: 'row', justifyContent: 'center', gap: 12 },
  word: {
    marginTop: -10,
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
    color: colors.ink,
  },
  input: {
    minHeight: 150,
    padding: 16,
    fontSize: 16,
    lineHeight: 22,
    color: colors.ink,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  hint: { marginTop: -12, fontSize: 14, color: colors.muted },
  problem: { fontSize: 14, fontWeight: '600', color: colors.danger },
});
