import { StyleSheet, Text, View } from 'react-native';

import { useColorScheme } from '@/components/useColorScheme';
import { palette, radii, spacing, typography } from '@/constants/theme';

type Props = {
  label: string;
};

/** Simple bordered placeholder for skeleton screens. */
export function PlaceholderBlock({ label }: Props) {
  const scheme = useColorScheme() ?? 'light';
  const colors = palette[scheme];

  return (
    <View style={[styles.box, { borderColor: colors.border, backgroundColor: colors.surface }]}>
      <Text style={[typography.caption, { color: colors.textMuted }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
  },
});
