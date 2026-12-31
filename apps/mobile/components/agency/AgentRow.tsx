import { colors, radii, spacing } from '@/constants/theme';
import { getAgency, getAgent } from '@/lib/agencies';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Text } from '@/components/ui/Text';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

export function AgentRow({
  agentId,
  fallbackName,
  fallbackPhone,
  fallbackAgencyId,
  listingCount: listingCountProp,
  showAgencyLink = false,
  showListingCount = false,
  showPhone = false,
  compact = false,
  onPressAgency,
  onPress,
}: {
  agentId: string;
  fallbackName?: string;
  fallbackPhone?: string | null;
  fallbackAgencyId?: string;
  listingCount?: number;
  showAgencyLink?: boolean;
  showListingCount?: boolean;
  showPhone?: boolean;
  /** Tighter row for sheets / lists. */
  compact?: boolean;
  onPressAgency?: () => void;
  onPress?: () => void;
}): React.JSX.Element {
  const agent = getAgent(agentId);
  const name =
    agent?.displayName ?? fallbackName ?? 'Conseiller Paradis Immo';
  const phone = agent?.phone || fallbackPhone || null;
  const agencyId = agent?.agencyId ?? fallbackAgencyId;
  const agency = agencyId ? getAgency(agencyId) : undefined;
  const listingCount = listingCountProp ?? 0;

  const handleAgency = (): void => {
    if (onPressAgency) {
      onPressAgency();
      return;
    }
    if (agencyId) router.push(`/agency/${agencyId}`);
  };

  const handleCall = (): void => {
    if (!phone) return;
    void Linking.openURL(`tel:${phone.replace(/\s/g, '')}`);
  };

  const initials =
    agent?.initials || (agent?.displayName ? agent.displayName.split(' ').map(part => part[0]?.toUpperCase() ?? '').join('') : '') ||
    'PI';
  const role = agent?.role ?? 'Conseiller';
  const specialty = agent
    ? `${agent.specialty} · ${agent.yearsExperience} ans d’exp.`
    : 'Accompagnement locatif et vente';

  const body = (
    <>
      <View
        style={[
          styles.avatar,
          compact && styles.avatarCompact,
          { backgroundColor: agency?.logoColor ?? colors.brandLeaf },
        ]}
      >
        <Text style={[styles.avatarText, compact && styles.avatarTextCompact]}>
          {initials}
        </Text>
      </View>
      <View style={styles.body}>
        <Text style={[styles.name, compact && styles.nameCompact]} numberOfLines={1}>
          {name}
        </Text>
        <Text style={styles.role} numberOfLines={1}>
          {role}
          {agency ? ` · ${agency.shortName}` : ''}
        </Text>
        {!compact ? (
          <Text style={styles.specialty} numberOfLines={1}>
            {specialty}
          </Text>
        ) : null}
        {showListingCount ? (
          <Text style={styles.count}>
            {listingCount} bien{listingCount > 1 ? 's' : ''}
          </Text>
        ) : null}
      </View>
      {showPhone && phone ? (
        <Pressable
          style={styles.iconBtn}
          onPress={handleCall}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={`Appeler ${name}`}
        >
          <Ionicons name="call-outline" size={18} color={colors.primaryInk} />
        </Pressable>
      ) : null}
      {showAgencyLink ? (
        <Pressable
          onPress={handleAgency}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Voir l’agence"
        >
          <Text style={styles.link}>Agence</Text>
        </Pressable>
      ) : null}
      {onPress && !showAgencyLink ? (
        <Ionicons name="chevron-forward" size={18} color={colors.muted} />
      ) : null}
    </>
  );

  if (onPress) {
    return (
      <Pressable
        style={[styles.row, compact && styles.rowCompact]}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${name}, ${role}`}
      >
        {body}
      </Pressable>
    );
  }

  return <View style={[styles.row, compact && styles.rowCompact]}>{body}</View>;
}

const styles = StyleSheet.create({
  row: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: spacing.sm,
  },
  rowCompact: {
    minHeight: 56,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarCompact: {
    width: 44,
    height: 44,
  },
  avatarText: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.onMedia,
  },
  avatarTextCompact: {
    fontSize: 13,
  },
  body: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  name: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.ink,
  },
  nameCompact: {
    fontSize: 15,
    fontWeight: '700',
  },
  role: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.muted,
  },
  specialty: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.muted,
  },
  count: {
    marginTop: 2,
    fontSize: 12,
    fontWeight: '700',
    color: colors.primaryInk,
  },
  link: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primaryInk,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: radii.full,
    backgroundColor: colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
