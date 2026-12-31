import { Text, TextInput } from '@/components/ui/Text';
import { colors, radii } from '@/constants/theme';
import { getErrorMessage } from '@/lib/feedback';
import {
  FINANCING_OPTIONS,
  type OfferFinancing,
  type OfferInput,
} from '@/lib/sale-offers';
import { formatFcfa } from '@/lib/format';
import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';

function digits(value: string): string {
  return value.replace(/\D/g, '').slice(0, 10);
}

function grouped(value: string): string {
  return value.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

export type OfferDraft = {
  price?: number;
  financing?: OfferFinancing;
  depositAmount?: number | null;
  installmentsCount?: number | null;
};

/** Prix et conditions, pour une première offre comme pour une réponse. */
export function OfferForm({
  initial,
  submitLabel,
  onSubmit,
}: {
  initial?: OfferDraft;
  submitLabel: string;
  onSubmit: (input: OfferInput) => Promise<void>;
}): React.JSX.Element {
  const [price, setPrice] = useState(String(initial?.price ?? ''));
  const [financing, setFinancing] = useState<OfferFinancing>(
    initial?.financing ?? 'CASH',
  );
  const [deposit, setDeposit] = useState(
    initial?.depositAmount ? String(initial.depositAmount) : '',
  );
  const [count, setCount] = useState(
    initial?.installmentsCount ? String(initial.installmentsCount) : '',
  );
  const [conditions, setConditions] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (): Promise<void> => {
    if (busy) return;
    const amount = Number(price);
    const depositAmount = Number(deposit);
    const installments = Number(count);
    if (!(amount > 0)) {
      setError('Indiquez le prix que vous proposez.');
      return;
    }
    if (depositAmount > amount) {
      setError('L’acompte ne peut pas dépasser le prix proposé.');
      return;
    }
    if (
      financing === 'INSTALLMENTS' &&
      !(installments >= 2 && installments <= 120)
    ) {
      setError('Indiquez un nombre de versements entre 2 et 120.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await onSubmit({
        price: amount,
        financing,
        ...(depositAmount > 0 ? { depositAmount } : {}),
        ...(financing === 'INSTALLMENTS'
          ? { installmentsCount: installments }
          : {}),
        ...(conditions.trim() ? { conditions: conditions.trim() } : {}),
      });
    } catch (err) {
      setError(getErrorMessage(err, 'L’offre n’est pas partie. Réessayez.'));
    } finally {
      setBusy(false);
    }
  };

  const amount = Number(price);
  const monthly =
    financing === 'INSTALLMENTS' && Number(count) >= 2 && amount > 0
      ? Math.floor((amount - Number(deposit)) / Number(count))
      : 0;

  return (
    <View style={styles.form}>
      <View>
        <Text style={styles.label}>Prix proposé</Text>
        <View style={styles.priceField}>
          <TextInput
            value={grouped(price)}
            onChangeText={(text) => setPrice(digits(text))}
            keyboardType="number-pad"
            placeholder="0"
            placeholderTextColor={colors.muted}
            style={styles.price}
            accessibilityLabel="Prix proposé en francs CFA"
          />
          <Text style={styles.currency}>FCFA</Text>
        </View>
      </View>

      <View>
        <Text style={styles.label}>Comment payez-vous ?</Text>
        <View style={styles.options}>
          {FINANCING_OPTIONS.map((option) => {
            const active = option.key === financing;
            return (
              <Pressable
                key={option.key}
                style={[styles.option, active && styles.optionActive]}
                onPress={() => setFinancing(option.key)}
                accessibilityRole="radio"
                accessibilityState={{ checked: active }}
              >
                <Text
                  style={[styles.optionText, active && styles.optionTextActive]}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.pair}>
        <View style={styles.half}>
          <Text style={styles.label}>Acompte (facultatif)</Text>
          <TextInput
            value={grouped(deposit)}
            onChangeText={(text) => setDeposit(digits(text))}
            keyboardType="number-pad"
            placeholder="0 FCFA"
            placeholderTextColor={colors.muted}
            style={styles.input}
          />
        </View>
        {financing === 'INSTALLMENTS' ? (
          <View style={styles.half}>
            <Text style={styles.label}>Versements</Text>
            <TextInput
              value={count}
              onChangeText={(text) => setCount(digits(text).slice(0, 3))}
              keyboardType="number-pad"
              placeholder="12"
              placeholderTextColor={colors.muted}
              style={styles.input}
            />
          </View>
        ) : null}
      </View>
      {monthly > 0 ? (
        <Text style={styles.hint}>
          Soit environ {formatFcfa(monthly)} par versement.
        </Text>
      ) : null}

      <View>
        <Text style={styles.label}>Vos conditions (facultatif)</Text>
        <TextInput
          value={conditions}
          onChangeText={setConditions}
          placeholder="Délai de signature, travaux, meubles inclus…"
          placeholderTextColor={colors.muted}
          style={[styles.input, styles.textarea]}
          multiline
          maxLength={500}
          textAlignVertical="top"
        />
      </View>

      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
      <Pressable
        style={({ pressed }) => [styles.cta, pressed && styles.ctaPressed]}
        onPress={() => void submit()}
        disabled={busy}
        accessibilityRole="button"
        accessibilityState={{ busy }}
      >
        {busy ? (
          <ActivityIndicator color={colors.onPrimary} />
        ) : (
          <Text style={styles.ctaText}>{submitLabel}</Text>
        )}
      </Pressable>
      <Text style={styles.hint}>
        Votre offre reste valable 7 jours. Elle ne vous engage qu’une fois le
        compromis signé.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 20 },
  label: { marginBottom: 8, fontSize: 15, fontWeight: '600', color: colors.ink },
  priceField: {
    height: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 18,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  price: {
    flex: 1,
    minWidth: 0,
    fontSize: 28,
    fontWeight: '700',
    color: colors.ink,
  },
  currency: { fontSize: 16, fontWeight: '600', color: colors.muted },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: {
    minHeight: 46,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  optionActive: {
    borderColor: colors.selected,
    backgroundColor: colors.selected,
  },
  optionText: { fontSize: 15, fontWeight: '500', color: colors.ink },
  optionTextActive: { color: colors.onSelected },
  pair: { flexDirection: 'row', gap: 12 },
  half: { flex: 1, minWidth: 0 },
  input: {
    minHeight: 54,
    paddingHorizontal: 16,
    fontSize: 16,
    color: colors.ink,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  textarea: { minHeight: 104, paddingTop: 14 },
  hint: { fontSize: 13, lineHeight: 19, color: colors.muted },
  error: { fontSize: 14, fontWeight: '600', color: colors.danger },
  cta: {
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.full,
    backgroundColor: colors.primary,
  },
  ctaPressed: { backgroundColor: colors.primaryHover },
  ctaText: { fontSize: 16, fontWeight: '600', color: colors.onPrimary },
});
