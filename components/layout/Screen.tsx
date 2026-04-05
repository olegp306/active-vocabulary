import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useColorScheme } from '@/components/useColorScheme';
import { palette, spacing } from '@/constants/theme';

type ScreenProps = {
  children: ReactNode;
  /** When true, content scrolls; otherwise a plain column. */
  scroll?: boolean;
  /** Extra style for the inner content wrapper. */
  contentStyle?: ViewStyle;
};

/**
 * Shared safe-area shell + horizontal padding for tab and stack screens.
 */
export function Screen({ children, scroll = false, contentStyle }: ScreenProps) {
  const scheme = useColorScheme() ?? 'light';
  const colors = palette[scheme];

  const inner = scroll ? (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={[styles.scrollContent, { backgroundColor: colors.background }, contentStyle]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}>
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.column, { backgroundColor: colors.background }, contentStyle]}>{children}</View>
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={['bottom', 'left', 'right']}>
      {inner}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  column: {
    flex: 1,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xl,
  },
});
