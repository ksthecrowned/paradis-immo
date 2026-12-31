import { colors, radii } from '@/constants/theme';
import { Text } from '@/components/ui/Text';
import { useRef } from 'react';
import { Pressable, ScrollView, StyleSheet } from 'react-native';

export type SegmentTab = {
  key: string;
  label: string;
};

export function SegmentTabs({
  tabs,
  value,
  onChange,
  inset = 0,
}: {
  tabs: SegmentTab[];
  value: string;
  onChange: (key: string) => void;
  /** Marge latérale à l'intérieur du défilement, pour un bord à bord. */
  inset?: number;
}): React.JSX.Element {
  const scroll = useRef<ScrollView>(null);

  return (
    <ScrollView
      ref={scroll}
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={[styles.row, { paddingHorizontal: inset }]}
    >
      {tabs.map((tab) => {
        const active = tab.key === value;
        return (
          <Pressable
            key={tab.key}
            onLayout={
              // L'onglet ouvert au départ peut être hors de l'écran.
              active
                ? (event) =>
                    scroll.current?.scrollTo({
                      x: Math.max(0, event.nativeEvent.layout.x - 60),
                      animated: false,
                    })
                : undefined
            }
            style={[styles.chip, active && styles.chipActive]}
            onPress={() => onChange(tab.key)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={tab.label}
          >
            <Text style={[styles.text, active && styles.textActive]}>
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 2,
  },
  chip: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: radii.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipActive: {
    backgroundColor: colors.selected,
    borderColor: colors.selected,
  },
  text: {
    fontSize: 15,
    fontWeight: '500',
    color: colors.ink,
  },
  textActive: {
    color: colors.onSelected,
  },
});
