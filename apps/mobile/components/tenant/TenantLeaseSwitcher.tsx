import { colors, radii, spacing } from '@/constants/theme';
import type { PublicLease } from '@/lib/leases';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '@/components/ui/Text';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

export type LeaseSwitcherItem = {
  lease: PublicLease;
  title: string;
  location: string;
};

type Props = {
  leases: LeaseSwitcherItem[];
  selectedId: string;
  onSelect: (leaseId: string) => void;
};

export function TenantLeaseSwitcher({
  leases,
  selectedId,
  onSelect,
}: Props): React.JSX.Element | null {
  if (leases.length < 2) return null;

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>Vos biens</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        {leases.map(({ lease, title, location }) => {
          const selected = lease.id === selectedId;
          return (
            <Pressable
              key={lease.id}
              style={[styles.card, selected && styles.cardActive]}
              onPress={() => onSelect(lease.id)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={title}
            >
              <View
                style={[styles.iconWrap, selected && styles.iconWrapActive]}
              >
                <Ionicons
                  name="home"
                  size={16}
                  color={selected ? colors.onSelected : colors.primaryInk}
                />
              </View>
              <View style={styles.body}>
                <Text
                  style={[styles.title, selected && styles.titleActive]}
                  numberOfLines={1}
                >
                  {title}
                </Text>
                <Text
                  style={[styles.meta, selected && styles.metaActive]}
                  numberOfLines={1}
                >
                  {location}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 8,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.muted,
  },
  row: {
    gap: 10,
    paddingRight: spacing.md,
  },
  card: {
    width: 200,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  cardActive: {
    borderColor: colors.primaryInk,
    backgroundColor: colors.primaryMuted,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: radii.full,
    backgroundColor: colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapActive: {
    backgroundColor: colors.selected,
  },
  body: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.ink,
  },
  titleActive: {
    color: colors.primaryInk,
  },
  meta: {
    fontSize: 11,
    fontWeight: '500',
    color: colors.muted,
  },
  metaActive: {
    color: colors.primaryInk,
  },
});
