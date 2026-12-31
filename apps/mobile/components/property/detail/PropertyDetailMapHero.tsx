import { APP_MAP_USER_INTERFACE_STYLE } from '@/constants/maps';
import { colors, radii, spacing } from '@/constants/theme';
import type { Property, PropertyMapView } from '@/types/property';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Text } from '@/components/ui/Text';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import MapView from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  MAP_HEIGHT,
  MAP_VIEW_META,
  type PropertyAmenity,
} from './constants';

type Props = {
  property: Property;
  priceLabel: string;
  statusLabel: string;
  statusBadge: string | null;
  amenities: PropertyAmenity[];
  mapViews: PropertyMapView[];
  activeMapView: PropertyMapView;
  onMapViewPress: (view: PropertyMapView) => void;
};

export function PropertyDetailMapHero({
  property,
  priceLabel,
  statusLabel,
  statusBadge,
  amenities,
  mapViews,
  activeMapView,
  onMapViewPress,
}: Props): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const activeMapMeta = MAP_VIEW_META[activeMapView];

  return (
    <View style={styles.mapHero}>
      <View style={[styles.mapFrame, { height: MAP_HEIGHT + insets.top }]}>
        <MapView
          style={StyleSheet.absoluteFill}
          initialRegion={{
            latitude: property.lat,
            longitude: property.lng,
            latitudeDelta: 0.012,
            longitudeDelta: 0.012,
          }}
          userInterfaceStyle={APP_MAP_USER_INTERFACE_STYLE}
          scrollEnabled={false}
          zoomEnabled={false}
          pitchEnabled={false}
          rotateEnabled={false}
          pointerEvents="none"
        />

        <LinearGradient
          colors={[`${colors.bg}59`, `${colors.bg}26`, colors.bg]}
          locations={[0, 0.4, 0.86]}
          style={styles.mapGradient}
          pointerEvents="none"
        />

        <View style={styles.mapCenterChrome} pointerEvents="box-none">
          <View style={styles.mapPinOuter}>
            <View style={styles.mapPinInner}>
              <Ionicons
                name={activeMapMeta.pinIcon}
                size={20}
                color={colors.onPrimary}
              />
            </View>
          </View>
          {mapViews.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.mapViewScroll}
              contentContainerStyle={styles.mapViewRow}
            >
              {mapViews.map((view) => {
                const meta = MAP_VIEW_META[view];
                const active = activeMapView === view;
                return (
                  <Pressable
                    key={view}
                    onPress={() => onMapViewPress(view)}
                    style={[
                      styles.mapViewChip,
                      active && styles.mapViewChipActive,
                    ]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={meta.label}
                  >
                    <Ionicons
                      name={meta.icon}
                      size={15}
                      color={colors.ink}
                    />
                    <Text
                      style={[
                        styles.mapViewChipText,
                        active && styles.mapViewChipTextActive,
                      ]}
                    >
                      {meta.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}
        </View>
      </View>

      <View style={styles.overlayContent}>
        <View style={styles.heroHeader}>
          <View style={styles.locationRow}>
            <Ionicons name="location-outline" size={16} color={colors.muted} />
            <Text style={styles.location} numberOfLines={1}>
              {property.location ?? 'Congo'}
            </Text>
          </View>
          <Text style={styles.title} numberOfLines={2}>
            {property.title}
          </Text>
          <Text style={styles.price}>{priceLabel}</Text>
        </View>

        <View style={styles.trustRow}>
          <View style={styles.statusBadge}>
            <Text style={styles.statusBadgeText}>{statusLabel}</Text>
          </View>
          {statusBadge ? (
            <View style={styles.indispoBadge}>
              <Text style={styles.indispoBadgeText}>{statusBadge}</Text>
            </View>
          ) : null}
          {property.favoriteCount != null ? (
            <View style={styles.favoriteBadge}>
              <Ionicons name="heart" size={13} color={colors.danger} />
              <Text style={styles.favoriteBadgeText}>
                {property.favoriteCount}{' '}
                {property.favoriteCount === 1 ? 'favori' : 'favoris'}
              </Text>
            </View>
          ) : null}
          {property.viewCount != null ? (
            <View style={styles.favoriteBadge}>
              <Ionicons name="eye-outline" size={13} color={colors.muted} />
              <Text style={styles.favoriteBadgeText}>
                {property.viewCount}{' '}
                {property.viewCount === 1 ? 'vue' : 'vues'}
              </Text>
            </View>
          ) : null}
        </View>

        {amenities.length > 0 ? (
          <View style={styles.featureRow}>
            {amenities.map((item) => (
              <View key={item.label} style={styles.featureCard}>
                <Ionicons name={item.icon} size={20} color={colors.primaryInk} />
                <Text style={styles.featureLabel}>{item.label}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  mapHero: {
    backgroundColor: colors.bg,
  },
  mapFrame: {
    position: 'relative',
    backgroundColor: colors.primarySoft,
  },
  mapGradient: {
    ...StyleSheet.absoluteFill,
  },
  mapCenterChrome: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '30%',
    zIndex: 10,
    alignItems: 'center',
    gap: 14,
  },
  mapPinOuter: {
    width: 64,
    height: 64,
    borderRadius: radii.full,
    backgroundColor: 'rgba(255, 182, 39, 0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapPinInner: {
    width: 44,
    height: 44,
    borderRadius: radii.full,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapViewScroll: {
    flexGrow: 0,
    maxWidth: '100%',
  },
  mapViewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: spacing.md,
  },
  mapViewChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.floating,
  },
  mapViewChipActive: {
    borderColor: colors.muted,
  },
  mapViewChipText: {
    fontSize: 15,
    fontWeight: '500',
    color: colors.ink,
  },
  mapViewChipTextActive: {
    color: colors.ink,
  },
  overlayContent: {
    marginTop: -76,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
    gap: spacing.md,
    zIndex: 5,
  },
  heroHeader: {
    gap: 4,
  },
  price: {
    fontSize: 24,
    fontWeight: '600',
    color: colors.primaryInk,
    letterSpacing: -0.5,
  },
  title: {
    fontSize: 28,
    fontWeight: '600',
    color: colors.ink,
    letterSpacing: -0.7,
    lineHeight: 33,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minWidth: 0,
    marginTop: 2,
  },
  location: {
    flexShrink: 1,
    fontSize: 15,
    color: colors.muted,
  },
  trustRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  statusBadge: {
    backgroundColor: colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: radii.full,
  },
  statusBadgeText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.onPrimary,
  },
  indispoBadge: {
    backgroundColor: colors.dangerSoft,
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: radii.full,
  },
  indispoBadgeText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.danger,
  },
  favoriteBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.border,
  },
  favoriteBadgeText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.ink,
  },
  featureRow: {
    flexDirection: 'row',
    gap: 10,
  },
  featureCard: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 14,
    borderRadius: radii.xl,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  featureLabel: {
    fontSize: 15,
    fontWeight: '500',
    color: colors.ink,
    textAlign: 'center',
  },
});
