import { HomeAgencyCard } from '@/components/agency/HomeAgencyCard';
import PropertyCard, { PropertyCardSkeleton } from '@/components/property/card';
import { colors, radii, spacing } from '@/constants/theme';
import { useFeedback } from '@/context/FeedbackContext';
import { useUserLocation } from '@/context/LocationContext';
import { fetchAgencies, type Agency } from '@/lib/agencies';
import { fetchCatalogProperties } from '@/lib/catalog';
import { PROPERTY_CATEGORIES } from '@/lib/categories';
import {
  MARKETPLACE_CITIES,
  propertyMatchesCity,
} from '@/lib/cities';
import { getErrorMessage } from '@/lib/feedback';
import { isAuthenticated } from '@/lib/auth';
import { getUnreadMessages } from '@/lib/conversations';
import { listMyNotifications } from '@/lib/inbox-notifications';
import {
  passesAvailableOnlyFilter,
  type Property,
  type PropertyMode,
} from '@/types/property';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { Backdrop } from '@/components/ui/Backdrop';
import { CircleIconButton } from '@/components/ui/CircleIconButton';
import { useTabBarSpace } from '@/components/ui/FloatingTabBar';
import { SegmentTabs } from '@/components/ui/SegmentTabs';
import { useCallback, useMemo, useState } from 'react';
import { Text } from '@/components/ui/Text';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const HOME_INSET = 18;
const FILTERS: Array<{ key: 'ALL' | PropertyMode; label: string }> = [
  { key: 'ALL', label: 'Tous' },
  { key: 'RENT_LONG', label: 'À louer' },
  { key: 'SALE', label: 'À vendre' },
  { key: 'RENT_SHORT', label: 'Séjour' },
];

export default function HomeScreen(): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const tabBarSpace = useTabBarSpace();
  const { showFeedback } = useFeedback();
  const { label, loading, denied, refresh } = useUserLocation();
  const [properties, setProperties] = useState<Property[]>([]);
  const [agencies, setAgencies] = useState<Agency[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [mode, setMode] = useState<'ALL' | PropertyMode>('ALL');
  const [hasUnread, setHasUnread] = useState(false);
  const [unreadMessages, setUnreadMessages] = useState(0);

  const loadCatalog = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setCatalogLoading(true);
    setCatalogError(null);
    try {
      const [props, orgs] = await Promise.all([
        fetchCatalogProperties({ limit: 50 }),
        fetchAgencies(),
      ]);
      setProperties(props);
      setAgencies(orgs);
    } catch (err) {
      setCatalogError(
        getErrorMessage(err, 'Impossible de charger les biens'),
      );
    } finally {
      setCatalogLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadCatalog();
      let active = true;
      void (async () => {
        if (!(await isAuthenticated())) {
          if (active) {
            setHasUnread(false);
            setUnreadMessages(0);
          }
          return;
        }
        // Accessoire : l'accueil reste utilisable si l'appel échoue.
        const [inbox, messages] = await Promise.all([
          listMyNotifications().catch(() => []),
          getUnreadMessages().catch(() => 0),
        ]);
        if (!active) return;
        setHasUnread(inbox.some((item) => item.readAt == null));
        setUnreadMessages(messages);
      })();
      return () => {
        active = false;
      };
    }, [loadCatalog]),
  );

  const visible = useMemo(
    () =>
      mode === 'ALL' ? properties : properties.filter((p) => p.mode === mode),
    [mode, properties],
  );

  const cityStats = useMemo(() => {
    return MARKETPLACE_CITIES.map((city) => {
      const availableCount = properties.filter(
        (p) =>
          passesAvailableOnlyFilter(p) &&
          propertyMatchesCity(p.location, city.name),
      ).length;
      return { ...city, availableCount };
    });
  }, [properties]);

  const handleLocationPress = (): void => {
    if (denied) {
      showFeedback({
        type: 'warning',
        title: 'Localisation',
        message:
          'Autorisez l’accès à la position dans les réglages pour afficher les biens près de chez vous.',
        buttons: [
          { text: 'Annuler', style: 'cancel' },
          {
            text: 'Réessayer',
            onPress: () => {
              void refresh();
            },
          },
        ],
      });
      return;
    }
    void refresh();
  };

  const openCityMap = (cityName: string): void => {
    router.push({
      pathname: '/(tabs)/discover',
      params: { city: cityName },
    });
  };

  return (
    <View style={styles.screen}>
      <Backdrop />
      <View style={{ paddingTop: insets.top + 10 }}>
        <View style={styles.header}>
          <Pressable
            style={styles.locationBlock}
            onPress={handleLocationPress}
            accessibilityRole="button"
            accessibilityLabel="Actualiser la position"
          >
            <Text style={styles.locationLabel}>Votre position</Text>
            <View style={styles.locationRow}>
              {loading ? (
                <ActivityIndicator size="small" color={colors.primaryInk} />
              ) : (
                <Text style={styles.locationValue} numberOfLines={1}>
                  {label}
                </Text>
              )}
              <Ionicons name="chevron-down" size={16} color={colors.ink} />
            </View>
          </Pressable>
          <CircleIconButton
            onPress={() => router.push('/messages')}
            accessibilityLabel={
              unreadMessages > 0
                ? `Messages, ${unreadMessages} non lus`
                : 'Messages'
            }
          >
            <Ionicons
              name="chatbubble-ellipses-outline"
              size={21}
              color={colors.ink}
            />
            {unreadMessages > 0 ? (
              <View style={styles.notificationBadge} />
            ) : null}
          </CircleIconButton>
          <CircleIconButton
            onPress={() => router.push('/notifications')}
            accessibilityLabel={
              hasUnread ? 'Notifications, nouvelles non lues' : 'Notifications'
            }
          >
            <Ionicons
              name="notifications-outline"
              size={21}
              color={colors.ink}
            />
            {hasUnread ? <View style={styles.notificationBadge} /> : null}
          </CircleIconButton>
        </View>

        <View style={styles.searchRow}>
          <Pressable
            style={styles.searchField}
            onPress={() => router.push('/search')}
            accessibilityRole="search"
            accessibilityLabel="Rechercher un bien"
          >
            <Ionicons name="search-outline" size={20} color={colors.ink} />
            <Text style={styles.searchPlaceholder} numberOfLines={1}>
              Rechercher
            </Text>
          </Pressable>
          <CircleIconButton
            size={52}
            onPress={() => router.push('/filters')}
            accessibilityLabel="Filtres"
          >
            <Ionicons name="options-outline" size={21} color={colors.ink} />
          </CircleIconButton>
        </View>

        <View style={styles.filters}>
          <SegmentTabs
            tabs={FILTERS}
            value={mode}
            inset={HOME_INSET}
            onChange={(key) => setMode(key as 'ALL' | PropertyMode)}
          />
        </View>
      </View>

      <FlatList
        data={visible}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <PropertyCard
            property={item}
            onPress={() => router.push(`/property/${item.id}`)}
          />
        )}
        style={styles.list}
        contentContainerStyle={[
          styles.content,
          {
            paddingBottom: tabBarSpace,
          },
          visible.length === 0 && styles.contentEmpty,
        ]}
        showsVerticalScrollIndicator={false}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadCatalog(true)}
            tintColor={colors.primaryInk}
            colors={[colors.primaryInk]}
          />
        }
        ListEmptyComponent={
          catalogLoading ? (
            <View style={styles.skeletonList}>
              {[0, 1, 2].map((key) => (
                <PropertyCardSkeleton key={key} />
              ))}
            </View>
          ) : (
            <View style={styles.emptyCatalog}>
              <Text style={styles.emptyCatalogTitle}>
                {catalogError
                  ? 'Chargement impossible'
                  : 'Aucun bien pour le moment'}
              </Text>
              <Text style={styles.emptyCatalogSubtitle}>
                {catalogError ??
                  (mode !== 'ALL'
                    ? 'Essayez un autre filtre ou touchez « Tous » pour tout revoir.'
                    : 'Les annonces apparaîtront ici dès qu’elles seront publiées.')}
              </Text>
              {catalogError ? (
                <Pressable
                  style={styles.retryBtn}
                  onPress={() => void loadCatalog()}
                  accessibilityRole="button"
                >
                  <Text style={styles.retryBtnText}>Réessayer</Text>
                </Pressable>
              ) : null}
            </View>
          )
        }
        ListFooterComponent={
          catalogLoading ? null : (
            <View style={styles.footerBlock}>
              <View style={styles.footerSection}>
                <Text style={styles.sectionTitle}>Agences</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.agenciesRow}
                >
                  {agencies.map((agency) => (
                    <HomeAgencyCard key={agency.id} agency={agency} />
                  ))}
                </ScrollView>
              </View>

              <View style={styles.footerSection}>
                <Text style={styles.sectionTitle}>Types de biens</Text>
                <View style={styles.categories}>
                  {PROPERTY_CATEGORIES.map((item) => (
                    <Pressable
                      key={item.key}
                      style={({ pressed }) => [
                        styles.category,
                        pressed && styles.cityCardPressed,
                      ]}
                      onPress={() => router.push(`/category/${item.key}`)}
                      accessibilityRole="button"
                    >
                      <Ionicons
                        name={item.icon}
                        size={22}
                        color={colors.primaryInk}
                      />
                      <Text style={styles.categoryText}>{item.plural}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              <View style={styles.footerSection}>
                <Text style={styles.sectionTitle}>Villes</Text>
                <View style={styles.citiesColumn}>
                  {cityStats.map((city) => (
                    <Pressable
                      key={city.id}
                      style={({ pressed }) => [
                        styles.cityCard,
                        pressed && styles.cityCardPressed,
                      ]}
                      onPress={() => openCityMap(city.name)}
                      accessibilityRole="button"
                      accessibilityLabel={`Carte ${city.name}`}
                    >
                      <View style={styles.cityIcon}>
                        <Ionicons
                          name="map-outline"
                          size={20}
                          color={colors.primaryInk}
                        />
                      </View>
                      <View style={styles.cityBody}>
                        <Text style={styles.cityName}>{city.name}</Text>
                        <Text style={styles.cityCount}>
                          {city.availableCount} bien
                          {city.availableCount > 1 ? 's' : ''} disponible
                          {city.availableCount > 1 ? 's' : ''}
                        </Text>
                      </View>
                      <Ionicons
                        name="chevron-forward"
                        size={18}
                        color={colors.muted}
                      />
                    </Pressable>
                  ))}
                </View>
              </View>
            </View>
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingHorizontal: HOME_INSET,
  },
  locationBlock: { flexShrink: 1, minHeight: 48, justifyContent: 'center' },
  locationLabel: { fontSize: 14, color: colors.muted },
  locationRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  locationValue: {
    flexShrink: 1,
    fontSize: 20,
    fontWeight: '500',
    letterSpacing: -0.3,
    color: colors.ink,
  },
  notificationBadge: {
    position: 'absolute',
    top: 12,
    right: 13,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FF5A47',
  },
  searchRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
    paddingHorizontal: HOME_INSET,
  },
  searchField: {
    flex: 1,
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 18,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.search,
  },
  searchPlaceholder: { flex: 1, fontSize: 16, color: colors.muted },
  filters: { marginTop: 12, marginBottom: 12 },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '600',
    letterSpacing: -0.4,
    color: colors.ink,
  },
  categories: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  category: {
    flexGrow: 1,
    width: '46%',
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  categoryText: { fontSize: 15, fontWeight: '500', color: colors.ink },
  footerBlock: {
    gap: 28,
    marginTop: 32,
    paddingHorizontal: 4,
  },
  list: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 14,
  },
  footerSection: {
    gap: 10,
  },
  separator: {
    height: spacing.md,
  },
  agenciesRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 12,
    paddingRight: spacing.sm,
    paddingBottom: 4,
  },
  citiesColumn: {
    gap: 10,
  },
  cityCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: spacing.md,
    borderRadius: radii.xl,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cityCardPressed: {
    opacity: 0.94,
  },
  cityIcon: {
    width: 44,
    height: 44,
    borderRadius: radii.lg,
    backgroundColor: colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cityBody: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
  cityName: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.ink,
  },
  cityCount: {
    fontSize: 13,
    fontWeight: '500',
    color: colors.muted,
  },
  contentEmpty: {
    flexGrow: 1,
  },
  emptyCatalog: {
    alignItems: 'center',
    paddingVertical: 40,
    paddingHorizontal: spacing.lg,
    gap: 8,
  },
  skeletonList: {
    gap: spacing.md,
    paddingTop: 0,
  },
  emptyCatalogTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.ink,
  },
  emptyCatalogSubtitle: {
    fontSize: 14,
    fontWeight: '500',
    color: colors.muted,
    textAlign: 'center',
  },
  retryBtn: {
    marginTop: 8,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: radii.full,
    backgroundColor: colors.primary,
  },
  retryBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.onPrimary,
  },
});
