import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/layout/Screen';
import { PlaceholderBlock } from '@/components/layout/PlaceholderBlock';
import { useColorScheme } from '@/components/useColorScheme';
import { palette, spacing, typography } from '@/constants/theme';

export default function HomeScreen() {
  const router = useRouter();
  const scheme = useColorScheme() ?? 'light';
  const colors = palette[scheme];

  return (
    <Screen scroll>
      <Text style={[typography.title, { color: colors.text }]}>Home</Text>
      <Text style={[typography.body, { color: colors.textMuted, marginTop: spacing.xs }]}>
        Add cards from a photo or manually, then review on schedule.
      </Text>
      <PlaceholderBlock label="Tips: set OpenAI key in Settings for AI enrichment & images" />

      <View style={styles.links}>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/add-card')}
          style={({ pressed }) => [styles.linkBtn, { opacity: pressed ? 0.75 : 1 }]}>
          <Text style={[typography.subtitle, { color: colors.tint }]}>New vocabulary card →</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/import')}
          style={({ pressed }) => [styles.linkBtn, { opacity: pressed ? 0.75 : 1 }]}>
          <Text style={[typography.subtitle, { color: colors.tint }]}>Import from photo →</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/review-session')}
          style={({ pressed }) => [styles.linkBtn, { opacity: pressed ? 0.75 : 1 }]}>
          <Text style={[typography.subtitle, { color: colors.tint }]}>Open Review session →</Text>
        </Pressable>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  links: {
    marginTop: spacing.lg,
    gap: spacing.sm,
  },
  linkBtn: {
    paddingVertical: spacing.sm,
  },
});
