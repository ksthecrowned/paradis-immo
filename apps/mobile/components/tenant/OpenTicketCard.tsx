import { Text } from '@/components/ui/Text';
import { colors } from '@/constants/theme';
import { formatDateFr } from '@/lib/format-date-fr';
import {
  maintenanceStatusLabel,
  maintenanceStep,
  type PublicMaintenanceTicket,
} from '@/lib/maintenance';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

const STEPS = ['Signalée', 'Prise en charge', 'Réparée'];

/** Avancement d'une demande de réparation, en trois étapes lisibles. */
export function OpenTicketCard({
  ticket,
  onPress,
}: {
  ticket: PublicMaintenanceTicket;
  onPress: () => void;
}): React.JSX.Element {
  const step = maintenanceStep(ticket.status);

  return (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${ticket.title}, ${maintenanceStatusLabel(ticket.status)}`}
    >
      <View style={styles.head}>
        <Text style={styles.title} numberOfLines={1}>
          {ticket.title}
        </Text>
        <Ionicons name="chevron-forward" size={17} color={colors.muted} />
      </View>
      <Text style={styles.sub}>
        {ticket.scheduledAt
          ? `Passage prévu le ${formatDateFr(ticket.scheduledAt)}`
          : `Signalée le ${formatDateFr(ticket.createdAt)}`}
      </Text>
      <View style={styles.steps}>
        {STEPS.map((label, index) => (
          <View key={label} style={styles.step}>
            <View style={[styles.bar, index <= step && styles.barDone]} />
            <Text
              style={[styles.stepText, index <= step && styles.stepTextDone]}
              numberOfLines={1}
            >
              {label}
            </Text>
          </View>
        ))}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingHorizontal: 18,
    paddingVertical: 15,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flex: 1, fontSize: 16, fontWeight: '600', color: colors.ink },
  sub: { marginTop: 2, fontSize: 15, color: colors.muted },
  steps: { flexDirection: 'row', gap: 6, marginTop: 12 },
  step: { flex: 1, gap: 7 },
  bar: { height: 4, borderRadius: 2, backgroundColor: colors.border },
  barDone: { backgroundColor: colors.primary },
  stepText: { fontSize: 13, color: colors.muted },
  stepTextDone: { color: colors.ink },
});
