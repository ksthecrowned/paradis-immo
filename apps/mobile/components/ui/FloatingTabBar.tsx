import { Text } from '@/components/ui/Text';
import { colors, radii } from '@/constants/theme';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import type { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type TabBarProps = Parameters<
  NonNullable<ComponentProps<typeof Tabs>['tabBar']>
>[0];

type IconName = keyof typeof Ionicons.glyphMap;

const ICONS: Record<string, [active: IconName, idle: IconName]> = {
  index: ['home', 'home-outline'],
  discover: ['map', 'map-outline'],
  favorites: ['heart', 'heart-outline'],
  locations: ['business', 'business-outline'],
  profile: ['person', 'person-outline'],
};

const BAR_HEIGHT = 64;

function bottomGap(insetBottom: number): number {
  return Math.max(insetBottom, 12) + 6;
}

/** Hauteur à laisser libre en bas d'un écran à onglets. */
export function useTabBarSpace(): number {
  return BAR_HEIGHT + bottomGap(useSafeAreaInsets().bottom) + 16;
}

export function FloatingTabBar({
  state,
  descriptors,
  navigation,
}: TabBarProps): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const gap = bottomGap(insets.bottom);

  return (
    <View
      style={[styles.wrap, { paddingBottom: gap }]}
      pointerEvents="box-none"
    >
      <LinearGradient
        colors={[`${colors.bg}00`, colors.bg]}
        locations={[0, 0.7]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <View style={styles.bar} accessibilityRole="tablist">
        {state.routes.map((route, index) => {
          const focused = state.index === index;
          const label = descriptors[route.key]?.options.title ?? route.name;
          const icons = ICONS[route.name];
          if (!icons) return null;
          return (
            <Pressable
              key={route.key}
              style={[styles.tab, focused && styles.tabActive]}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={label}
              onPress={() => {
                const event = navigation.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!focused && !event.defaultPrevented) {
                  navigation.navigate(route.name, route.params);
                }
              }}
              onLongPress={() =>
                navigation.emit({ type: 'tabLongPress', target: route.key })
              }
            >
              <Ionicons
                name={icons[focused ? 0 : 1]}
                size={21}
                color={focused ? colors.onSelected : colors.muted}
              />
              {focused ? (
                <Text style={styles.label} numberOfLines={1}>
                  {label}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 36,
    paddingHorizontal: 20,
  },
  bar: {
    height: BAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.floating,
  },
  tab: {
    minWidth: 50,
    height: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: radii.full,
  },
  tabActive: { paddingHorizontal: 18, backgroundColor: colors.selected },
  label: { fontSize: 15, fontWeight: '600', color: colors.onSelected },
});
