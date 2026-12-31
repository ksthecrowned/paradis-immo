import { colors, radii, spacing } from '@/constants/theme';
import {
  isGrayscaleCard,
  listingStatusCardLabel,
} from '@/lib/listing-status';
import { propertyStatusLabel, type Property } from '@/types/property';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '@/components/ui/Text';
import { StyleSheet, View } from 'react-native';

type OverlayProps = {
  property: Property;
};

/** Status pill over the photo — default (tall) cards only. */
function Overlay({ property }: OverlayProps): React.JSX.Element {
  const grayscale = isGrayscaleCard(property);
  const label =
    listingStatusCardLabel(property) ?? propertyStatusLabel(property);

  return (
    <View
      style={[
        styles.badge,
        grayscale && { backgroundColor: '#6B7280', opacity: 0.75 },
      ]}
    >
      <Text
        style={[styles.badgeText, grayscale && { color: '#FEFEFE' }]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </View>
  );
}

type FeaturedProps = {
  property: Property;
  horizontalSpacing: boolean;
};

function FeaturedRibbon({
  property,
  horizontalSpacing,
}: FeaturedProps): React.JSX.Element | null {
  if (!property.isFeatured) return null;

  return (
    <View
      style={[
        styles.featured,
        { left: (horizontalSpacing ? spacing.md : 0) + 20 },
      ]}
      pointerEvents="none"
    >
      <Ionicons name="sparkles" size={13} color={colors.primaryInk} />
      <Text style={styles.featuredText}>Coup de cœur</Text>
    </View>
  );
}

type CompactMetaProps = {
  property: Property;
};

/**
 * Compact cards: status + featured live in the text column so the
 * 96×96 thumb stays readable.
 */
function CompactMeta({
  property,
}: CompactMetaProps): React.JSX.Element | null {
  const grayscale = isGrayscaleCard(property);
  const status = listingStatusCardLabel(property);
  const featured = property.isFeatured;

  if (!status && !featured) return null;

  return (
    <View style={styles.compactMeta}>
      {featured ? (
        <View
          style={[
            styles.compactChip,
            styles.compactFeatured,
            grayscale && styles.compactChipMuted,
          ]}
          accessibilityLabel="Coup de cœur"
        >
          <Ionicons
            name="sparkles"
            size={10}
            color={grayscale ? '#FEFEFE' : colors.primaryInk}
          />
          {/* Label only when there is room (no status competing). */}
          {!status ? (
            <Text
              style={[
                styles.compactChipText,
                styles.compactFeaturedText,
                grayscale && { color: '#FEFEFE' },
              ]}
              numberOfLines={1}
            >
              Coup de cœur
            </Text>
          ) : null}
        </View>
      ) : null}
      {status ? (
        <View
          style={[
            styles.compactChip,
            styles.compactStatus,
            grayscale && styles.compactChipMuted,
          ]}
        >
          <Text
            style={[
              styles.compactChipText,
              styles.compactStatusText,
              grayscale && { color: '#FEFEFE' },
            ]}
            numberOfLines={1}
          >
            {status}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

export const PropertyCardBadges = {
  Overlay,
  FeaturedRibbon,
  CompactMeta,
};

const styles = StyleSheet.create({
  badge: {
    position: 'absolute',
    top: 12,
    left: 12,
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radii.full,
  },
  badgeText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.onPrimary,
  },
  featured: {
    position: 'absolute',
    top: 180,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.full,
    backgroundColor: colors.floating,
  },
  featuredText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primaryInk,
  },
  compactMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 4,
  },
  compactChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: radii.full,
    maxWidth: '100%',
  },
  compactFeatured: {
    backgroundColor: colors.primaryMuted,
  },
  compactStatus: {
    backgroundColor: colors.primary,
  },
  compactChipMuted: {
    backgroundColor: '#6B7280',
  },
  compactChipText: {
    fontSize: 10,
    fontWeight: '700',
  },
  compactFeaturedText: {
    color: colors.primaryInk,
  },
  compactStatusText: {
    color: colors.onPrimary,
  },
});
