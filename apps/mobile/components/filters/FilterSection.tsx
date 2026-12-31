import { colors, spacing } from '@/constants/theme';
import { Text } from '@/components/ui/Text';
import { StyleSheet, View } from 'react-native';

type Props = {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
};

export function FilterSection({
  title,
  subtitle,
  children,
}: Props): React.JSX.Element {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.ink,
  },
  sectionSubtitle: {
    marginTop: -6,
    fontSize: 13,
    fontWeight: '500',
    color: colors.muted,
  },
});
