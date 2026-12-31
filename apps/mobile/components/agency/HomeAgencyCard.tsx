import { Text } from '@/components/ui/Text';
import { colors, radii, spacing } from '@/constants/theme';
import type { Agency } from '@/lib/agencies';
import { Octicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

type Props = {
  agency: Agency;
  onPress?: () => void;
};

export function HomeAgencyCard({
  agency,
  onPress,
}: Props): React.JSX.Element {
  const title = agency.shortName || agency.name;
  const subtitle =
    agency.tagline?.trim() ||
    (agency.city ? `Agence à ${agency.city}` : 'Agence immobilière');

  return (
    <Pressable
      onPress={onPress ?? (() => router.push(`/agency/${agency.id}`))}
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
      accessibilityRole="button"
      accessibilityLabel={`Agence ${agency.name}`}
    >
      <View style={styles.head}>
        <View
          style={[
            styles.logo,
            { backgroundColor: agency.logoColor || colors.brandLeaf },
          ]}
        >
          <Text style={styles.logoText}>{title.slice(0, 1).toUpperCase()}</Text>
        </View>
        {agency.isOfficial ? (
          <Octicons name="verified" size={18} color={colors.success} />
        ) : null}
      </View>
      <Text style={styles.title} numberOfLines={1}>
        {title}
      </Text>
      <Text style={styles.subtitle} numberOfLines={2}>
        {subtitle}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    width: 190,
    padding: spacing.md,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  cardPressed: { backgroundColor: colors.primaryMuted },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  logo: {
    width: 44,
    height: 44,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: { fontSize: 20, fontWeight: '800', color: colors.onMedia },
  title: { fontSize: 16, fontWeight: '700', color: colors.ink },
  subtitle: {
    marginTop: 3,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
});
