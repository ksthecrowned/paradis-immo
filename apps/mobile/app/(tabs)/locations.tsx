import { PortfolioPropertyCard } from '@/components/tenant/PortfolioPropertyCard';
import { TenantRentCard } from '@/components/tenant/TenantRentCard';
import { Backdrop } from '@/components/ui/Backdrop';
import { useTabBarSpace } from '@/components/ui/FloatingTabBar';
import { colors, radii, spacing } from '@/constants/theme';
import { ensureAuthenticated } from '@/lib/auth-guard';
import { fetchCatalogProperty } from '@/lib/catalog';
import { getErrorMessage } from '@/lib/feedback';
import {
  fetchPortfolioProperties,
  type PortfolioItem,
} from '@/lib/portfolio';
import { canPayRentLine } from '@/lib/leases';
import type { Property } from '@/types/property';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text } from '@/components/ui/Text';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const SHORTCUTS = [
  { href: '/cahier-loyer', label: 'Cahier de loyer', icon: 'book-outline' },
  { href: '/achats', label: 'Mes achats', icon: 'home-outline' },
] as const;

export default function LocationsScreen(): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const tabBarSpace = useTabBarSpace();
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<PortfolioItem[]>([]);
  const [properties, setProperties] = useState<Record<string, Property>>({});

  const load = useCallback(async (opts?: { soft?: boolean }) => {
    if (!opts?.soft) setLoading(true);
    setError(null);
    try {
      const portfolio = await fetchPortfolioProperties();
      setItems(portfolio);
      const entries = await Promise.all(
        portfolio.map(async (item) => {
          try {
            const property = await fetchCatalogProperty(item.propertyId);
            return [item.propertyId, property] as const;
          } catch {
            return null;
          }
        }),
      );
      const map: Record<string, Property> = {};
      for (const entry of entries) {
        if (entry) map[entry[0]] = entry[1];
      }
      setProperties(map);
    } catch (err) {
      setError(getErrorMessage(err, 'Impossible de charger vos biens'));
      setItems([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void (async () => {
        const ok = await ensureAuthenticated(router, '/(tabs)/locations');
        if (!active) return;
        setReady(ok);
        if (ok) await load();
      })();
      return () => {
        active = false;
      };
    }, [load]),
  );

  const handleRefresh = (): void => {
    setRefreshing(true);
    void load({ soft: true });
  };

  if (!ready) {
    return <View style={styles.screen} />;
  }

  // Le loyer le plus urgent passe en tête, quel que soit le logement.
  const due = items
    .filter((item) => item.nextDue)
    .sort((a, b) => a.nextDue!.dueDate.localeCompare(b.nextDue!.dueDate))[0];

  const subtitle = loading
    ? 'Chargement…'
    : error
      ? 'Erreur de chargement'
      : items.length === 0
        ? 'Aucun bien pour l’instant'
        : `${items.length} bien${items.length > 1 ? 's' : ''} suivi${items.length > 1 ? 's' : ''}`;

  return (
    <View style={styles.screen}>
      <Backdrop />
      <View style={[styles.header, { paddingTop: insets.top + spacing.md }]}>
        <Text style={styles.title}>Mes biens</Text>
        <Text style={styles.subtitle}>{subtitle}</Text>
        <View style={styles.shortcuts}>
          {SHORTCUTS.map((item) => (
            <Pressable
              key={item.href}
              style={({ pressed }) => [
                styles.shortcut,
                pressed && styles.shortcutPressed,
              ]}
              onPress={() => router.push(item.href)}
              accessibilityRole="button"
            >
              <Ionicons name={item.icon} size={19} color={colors.primaryInk} />
              <Text style={styles.shortcutText} numberOfLines={1}>
                {item.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      {loading && items.length === 0 ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.primaryInk} />
        </View>
      ) : (
        <FlatList
          data={error ? [] : items}
          keyExtractor={(item) => item.propertyId}
          style={styles.list}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: tabBarSpace },
            (error || items.length === 0) && styles.listEmptyContent,
          ]}
          showsVerticalScrollIndicator={false}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={colors.primaryInk}
              colors={[colors.primaryInk]}
            />
          }
          ListHeaderComponent={
            due?.nextDue && !error ? (
              <View style={styles.rent}>
                <TenantRentCard
                  line={due.nextDue}
                  canPay={canPayRentLine(due.nextDue.status)}
                  onPay={() => router.push(`/portfolio/${due.propertyId}/rent`)}
                />
              </View>
            ) : null
          }
          ListEmptyComponent={
            error ? (
              <View style={styles.empty}>
                <View style={styles.emptyIcon}>
                  <Ionicons
                    name="alert-circle-outline"
                    size={32}
                    color={colors.primaryInk}
                  />
                </View>
                <Text style={styles.emptyTitle}>Impossible de charger</Text>
                <Text style={styles.emptySubtitle}>{error}</Text>
                <Pressable
                  style={({ pressed }) => [
                    styles.emptyCta,
                    pressed && styles.emptyCtaPressed,
                  ]}
                  onPress={() => void load()}
                  accessibilityRole="button"
                  accessibilityLabel="Réessayer"
                >
                  <Text style={styles.emptyCtaText}>Réessayer</Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.empty}>
                <View style={styles.emptyIcon}>
                  <Ionicons
                    name="business-outline"
                    size={32}
                    color={colors.primaryInk}
                  />
                </View>
                <Text style={styles.emptyTitle}>Pas encore de biens</Text>
                <Text style={styles.emptySubtitle}>
                  Réservez une visite, un séjour ou démarrez un achat pour les
                  retrouver ici.
                </Text>
                <Pressable
                  style={({ pressed }) => [
                    styles.emptyCta,
                    pressed && styles.emptyCtaPressed,
                  ]}
                  onPress={() => router.push('/search')}
                  accessibilityRole="button"
                  accessibilityLabel="Explorer les biens"
                >
                  <Text style={styles.emptyCtaText}>Explorer les biens</Text>
                </Pressable>
              </View>
            )
          }
          renderItem={({ item }) => (
            <PortfolioPropertyCard
              item={item}
              property={properties[item.propertyId]}
              onPress={() => {
                if (item.activeLease) {
                  router.push(`/portfolio/${item.propertyId}/rent`);
                } else {
                  router.push(`/portfolio/${item.propertyId}`);
                }
              }}
            />
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  header: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
    gap: 4,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: colors.ink,
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 14,
    fontWeight: '500',
    color: colors.muted,
  },
  shortcuts: { flexDirection: 'row', gap: 8, marginTop: 14 },
  shortcut: {
    flex: 1,
    height: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    paddingHorizontal: 12,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  shortcutPressed: { opacity: 0.8 },
  shortcutText: { fontSize: 15, fontWeight: '500', color: colors.ink },
  rent: { marginBottom: 12 },
  list: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: spacing.md,
  },
  listEmptyContent: {
    flexGrow: 1,
  },
  separator: {
    height: 12,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    gap: 8,
  },
  emptyIcon: {
    width: 72,
    height: 72,
    borderRadius: radii.full,
    backgroundColor: colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.ink,
  },
  emptySubtitle: {
    fontSize: 14,
    lineHeight: 21,
    color: colors.muted,
    textAlign: 'center',
    maxWidth: 280,
  },
  emptyCta: {
    marginTop: 16,
    minHeight: 48,
    paddingHorizontal: 22,
    borderRadius: radii.full,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCtaPressed: {
    backgroundColor: colors.primaryHover,
  },
  emptyCtaText: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.onPrimary,
  },
});
