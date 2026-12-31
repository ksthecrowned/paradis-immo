import { colors, radii, spacing } from '@/constants/theme';
import {
  isGrayscaleCard,
  listingStatusCardLabel,
} from '@/lib/listing-status';
import type { Property } from '@/types/property';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '@/components/ui/Text';
import { Pressable, StyleSheet, View } from 'react-native';
import { PropertyCardBadges } from './PropertyCardBadges';

type Amenity = {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
};

type Props = {
  property: Property;
  compact: boolean;
  priceLabel: string;
  amenities: Amenity[];
  favorited: boolean;
  onToggleFavorite: () => void;
};

export function PropertyCardBody({
  property,
  compact,
  priceLabel,
  amenities,
  favorited,
  onToggleFavorite,
}: Props): React.JSX.Element {
  const grayscale = isGrayscaleCard(property);
  const muted = grayscale ? colors.muted : undefined;
  const hasCompactMeta =
    compact &&
    (property.isFeatured || listingStatusCardLabel(property) != null);

  if (!compact) {
    return (
      <View style={styles.body}>
        <View style={styles.topRow}>
          <View style={styles.locationRow}>
            <Ionicons name="location-outline" size={15} color={colors.muted} />
            <Text style={styles.location} numberOfLines={1}>
              {property.location?.split(',')[0] ?? 'Congo'}
            </Text>
          </View>
          <Text style={[styles.price, muted ? { color: muted } : null]}>
            {priceLabel}
          </Text>
        </View>
        <Text
          style={[styles.title, muted ? { color: muted } : null]}
          numberOfLines={1}
        >
          {property.title}
        </Text>
        <View style={styles.footer}>
          <View style={styles.amenities}>
            {amenities.map((item) => (
              <View key={item.label} style={styles.chip}>
                <Ionicons name={item.icon} size={14} color={colors.muted} />
                <Text style={styles.chipText}>{item.label}</Text>
              </View>
            ))}
          </View>
          <View style={styles.open}>
            <Ionicons
              name="arrow-forward"
              size={19}
              color={colors.onSelected}
              style={styles.openIcon}
            />
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.body, compact && styles.bodyCompact]}>
      <View style={styles.locationRow}>
        <Ionicons
          name="location"
          size={compact ? 12 : 14}
          color={colors.muted}
        />
        <Text
          style={[styles.location, compact && styles.locationCompact]}
          numberOfLines={1}
        >
          {property.location ?? 'Congo'}
        </Text>
      </View>

      <Text
        style={[
          styles.title,
          compact && styles.titleCompact,
          muted ? { color: muted } : null,
        ]}
        numberOfLines={1}
      >
        {property.title}
      </Text>

      {compact ? <PropertyCardBadges.CompactMeta property={property} /> : null}

      {compact ? (
        <View style={styles.priceRowCompact}>
          <Text
            style={[styles.priceCompact, muted ? { color: muted } : null]}
            numberOfLines={1}
          >
            {priceLabel}
          </Text>
          <Pressable
            style={styles.favoriteBtnCompact}
            onPress={(e) => {
              e.stopPropagation?.();
              onToggleFavorite();
            }}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={
              favorited ? 'Retirer des favoris' : 'Ajouter aux favoris'
            }
          >
            <Ionicons
              name={favorited ? 'heart' : 'heart-outline'}
              size={18}
              color={
                grayscale ? '#6B7280' : favorited ? colors.danger : colors.ink
              }
            />
          </Pressable>
        </View>
      ) : null}

      {!compact || !hasCompactMeta ? (
        <View style={[styles.footer, compact && styles.footerCompact]}>
          <View style={styles.amenities}>
            {amenities.slice(0, compact ? 2 : amenities.length).map((item) => (
              <View
                key={item.label}
                style={[styles.chip, compact && styles.chipCompact]}
              >
                <Ionicons
                  name={item.icon}
                  size={compact ? 11 : 12}
                  color={colors.muted}
                />
                <Text
                  style={[styles.chipText, compact && styles.chipTextCompact]}
                >
                  {item.label}
                </Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  body: {
    paddingHorizontal: 8,
    paddingTop: 12,
    paddingBottom: 6,
    gap: 4,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  open: {
    width: 46,
    height: 46,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.selected,
  },
  openIcon: { transform: [{ rotate: '-45deg' }] },
  bodyCompact: {
    flex: 1,
    paddingHorizontal: 4,
    paddingTop: 4,
    paddingBottom: 4,
    gap: 4,
    justifyContent: 'center',
    minWidth: 0,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minWidth: 0,
    flexShrink: 1,
  },
  location: {
    flexShrink: 1,
    fontSize: 14,
    color: colors.muted,
    fontWeight: '400',
  },
  locationCompact: {
    fontSize: 13,
  },
  price: {
    flexShrink: 0,
    fontSize: 19,
    fontWeight: '600',
    color: colors.primaryInk,
    letterSpacing: -0.4,
  },
  priceCompact: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.primaryInk,
    letterSpacing: -0.2,
  },
  title: {
    fontSize: 20,
    fontWeight: '600',
    color: colors.ink,
    letterSpacing: -0.2,
  },
  titleCompact: {
    fontSize: 14,
    lineHeight: 18,
  },
  priceRowCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginTop: 2,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginTop: 7,
  },
  footerCompact: {
    marginTop: 0,
  },
  amenities: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    minWidth: 0,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
  },
  chipCompact: {
    paddingHorizontal: 7,
    paddingVertical: 4,
    gap: 3,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '500',
    color: colors.muted,
  },
  chipTextCompact: {
    fontSize: 12,
  },
  favoriteBtnCompact: {
    width: 32,
    height: 32,
    borderRadius: radii.full,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    flexShrink: 0,
  },
});
