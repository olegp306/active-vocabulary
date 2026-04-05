import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/layout/Screen';
import { useColorScheme } from '@/components/useColorScheme';
import { palette, spacing, typography } from '@/constants/theme';

export default function AddCardScreen() {
  const router = useRouter();
  const scheme = useColorScheme() ?? 'light';
  const colors = palette[scheme];

  return (
    <Screen scroll>
      <Text style={[typography.title, { color: colors.text }]}>New vocabulary card</Text>
      <Text style={[typography.body, { color: colors.textMuted, marginTop: spacing.xs }]}>
        Choose how you want to add words. Everything stays on your device until you opt in to AI in
        Settings.
      </Text>

      <View style={styles.links}>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/import')}
          style={({ pressed }) => [styles.card, { borderColor: colors.border, opacity: pressed ? 0.85 : 1 }]}>
          <Text style={[typography.subtitle, { color: colors.text }]}>Import from photo</Text>
          <Text style={[typography.caption, { color: colors.textMuted, marginTop: spacing.xs }]}>
            Photograph a book page, then review extracted candidates (mock or partial OCR later).
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/manual-entry')}
          style={({ pressed }) => [styles.card, { borderColor: colors.border, opacity: pressed ? 0.85 : 1 }]}>
          <Text style={[typography.subtitle, { color: colors.text }]}>Add manually</Text>
          <Text style={[typography.caption, { color: colors.textMuted, marginTop: spacing.xs }]}>
            Type the word, optional context and translation. AI enrichment is optional.
          </Text>
        </Pressable>
      </View>

      <Pressable onPress={() => router.back()} style={({ pressed }) => [{ marginTop: spacing.lg, opacity: pressed ? 0.75 : 1 }]}>
        <Text style={[typography.subtitle, { color: colors.textMuted }]}>← Back</Text>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  links: {
    marginTop: spacing.lg,
    gap: spacing.md,
  },
  card: {
    borderWidth: 1,
    borderRadius: 12,
    padding: spacing.md,
  },
});
