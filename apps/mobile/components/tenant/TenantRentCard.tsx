import { Text } from '@/components/ui/Text';
import { colors, radii } from '@/constants/theme';
import { daysUntil, formatDateFr, formatRelativeDue } from '@/lib/format-date-fr';
import type { RentLineView } from '@/lib/leases';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

function formatFcfa(amount: number): string {
  return `${amount.toLocaleString('fr-FR').replace(/\u202f/g, ' ')} FCFA`;
}

/** Encre fixe : la carte est mangue dans les deux thèmes. */
const INK = '#13201B';

type Props = {
  line: RentLineView;
  canPay: boolean;
  onPay: () => void;
};

export function TenantRentCard({
  line,
  canPay,
  onPay,
}: Props): React.JSX.Element {
  const late = daysUntil(line.dueDate) < 0;
  const relative = formatRelativeDue(line.dueDate);
  const month = line.label.split(' ')[0]!.toLowerCase();

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Text style={styles.label}>
          Loyer {/^[aeiouyâàéèêô]/.test(month) ? 'd’' : 'de '}
          {month}
        </Text>
        <View style={[styles.when, late && styles.whenLate]}>
          <Text style={[styles.whenText, late && styles.whenTextLate]}>
            {relative.charAt(0).toUpperCase() + relative.slice(1)}
          </Text>
        </View>
      </View>
      <Text style={styles.amount}>{formatFcfa(line.amount)}</Text>
      <Text style={styles.due}>
        {late ? 'Attendu le' : 'À payer avant le'} {formatDateFr(line.dueDate)}
      </Text>
      {canPay ? (
        <Pressable
          style={({ pressed }) => [styles.pay, pressed && styles.payPressed]}
          onPress={onPay}
          accessibilityRole="button"
        >
          <Text style={styles.payText}>Payer mon loyer</Text>
          <View style={styles.payIcon}>
            <Ionicons
              name="arrow-forward"
              size={18}
              color={INK}
              style={styles.payArrow}
            />
          </View>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 20,
    borderRadius: 30,
    backgroundColor: colors.primary,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  label: { flexShrink: 1, fontSize: 16, fontWeight: '500', color: INK },
  when: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: radii.full,
    backgroundColor: 'rgba(19, 32, 27, 0.12)',
  },
  whenLate: { backgroundColor: '#8F2114' },
  whenText: { fontSize: 14, fontWeight: '600', color: INK },
  whenTextLate: { color: '#FFFFFF' },
  amount: {
    marginTop: 8,
    fontSize: 38,
    lineHeight: 44,
    fontWeight: '600',
    letterSpacing: -1.5,
    color: INK,
  },
  due: { marginTop: 2, fontSize: 16, color: INK },
  pay: {
    height: 56,
    marginTop: 16,
    paddingLeft: 24,
    paddingRight: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: radii.full,
    backgroundColor: INK,
  },
  payPressed: { opacity: 0.88 },
  payText: { fontSize: 16, fontWeight: '600', color: '#FFFFFF' },
  payIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  payArrow: { transform: [{ rotate: '-45deg' }] },
});
