import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Text } from '@/components/ui/Text';
import { colors, radii, spacing } from '@/constants/theme';
import { useFeedback } from '@/context/FeedbackContext';
import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const SUPPORT_EMAIL = 'contact@paradisimmo.cg';

const QUESTIONS = [
  {
    q: 'Comment réserver une visite ?',
    a: 'Ouvrez la fiche d’un bien, touchez « Réserver une visite », puis choisissez un jour et un créneau. L’agence confirme et vous êtes prévenu dans l’application.',
  },
  {
    q: 'Où trouver mes quittances ?',
    a: 'Dans l’onglet « Mes biens », ouvrez « Mon cahier de loyer ». Chaque échéance réglée y garde son reçu.',
  },
  {
    q: 'Comment signaler une panne dans mon logement ?',
    a: 'Depuis votre bail, touchez « Signaler un problème ». Vous suivez ensuite les étapes et les messages de l’agence dans « Mes demandes de maintenance ».',
  },
  {
    q: 'Un paiement ne s’affiche pas',
    a: 'Un paiement en espèces apparaît une fois validé par l’agence. Pour un paiement mobile, attendez quelques minutes, puis actualisez la page. S’il manque toujours, écrivez-nous avec la référence.',
  },
  {
    q: 'Comment supprimer mon compte ?',
    a: 'Dans « Profil », ouvrez « Réglages », puis « Supprimer mon compte ». Vous avez 30 jours pour changer d’avis.',
  },
] as const;

export default function HelpScreen(): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const { showFeedback } = useFeedback();
  const [open, setOpen] = useState<number | null>(0);

  const writeToUs = async (): Promise<void> => {
    try {
      await Linking.openURL(
        `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Aide Paradis Immo')}`,
      );
    } catch {
      showFeedback({
        type: 'info',
        title: 'Écrivez-nous',
        message: `Aucune messagerie n’est configurée sur ce téléphone. Notre adresse : ${SUPPORT_EMAIL}`,
      });
    }
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader title="Aide" />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + spacing.xl },
        ]}
      >
        <View style={styles.list}>
          {QUESTIONS.map((item, i) => {
            const expanded = open === i;
            return (
              <View key={item.q} style={i > 0 && styles.divider}>
                <Pressable
                  style={styles.question}
                  onPress={() => setOpen(expanded ? null : i)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded }}
                >
                  <Text style={styles.questionText}>{item.q}</Text>
                  <Ionicons
                    name={expanded ? 'chevron-up' : 'chevron-down'}
                    size={18}
                    color={colors.muted}
                  />
                </Pressable>
                {expanded ? <Text style={styles.answer}>{item.a}</Text> : null}
              </View>
            );
          })}
        </View>

        <View style={styles.contact}>
          <Text style={styles.contactTitle}>Vous n’avez pas trouvé ?</Text>
          <Text style={styles.contactText}>
            Écrivez-nous en précisant le bien ou la référence du paiement.
          </Text>
          <Pressable
            style={({ pressed }) => [styles.cta, pressed && styles.ctaPressed]}
            onPress={() => void writeToUs()}
            accessibilityRole="button"
          >
            <Ionicons name="mail-outline" size={18} color={colors.onPrimary} />
            <Text style={styles.ctaText}>Envoyer un e-mail</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.md, gap: spacing.md },
  list: {
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
  },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  question: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 18,
  },
  questionText: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
    color: colors.ink,
  },
  answer: {
    marginTop: -6,
    paddingBottom: 18,
    fontSize: 15,
    lineHeight: 23,
    color: colors.muted,
  },
  contact: {
    borderRadius: radii.xl,
    backgroundColor: colors.brand,
    padding: spacing.lg,
  },
  contactTitle: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.5,
    color: '#FFFFFF',
  },
  contactText: {
    marginTop: 6,
    fontSize: 15,
    lineHeight: 22,
    color: '#C9E0D6',
  },
  cta: {
    marginTop: spacing.md,
    minHeight: 50,
    flexDirection: 'row',
    gap: 8,
    borderRadius: radii.full,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaPressed: { backgroundColor: colors.primaryHover },
  ctaText: { fontSize: 15, fontWeight: '700', color: colors.onPrimary },
});
