import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useState } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Screen } from '@/components/layout/Screen';
import { useColorScheme } from '@/components/useColorScheme';
import { palette, radii, spacing, typography, type ColorSchemeName } from '@/constants/theme';
import { REVIEW_INTERVAL_STEP_LABELS } from '@/src/domain/reviewDefaults';
import type { ReadingTooltipMode, SelectionHighlightStyle, UserSettings } from '@/src/domain/userSettings';
import { MAX_VOCABULARY_IMAGES } from '@/src/domain/vocabularyItem';
import {
  hasStoredOpenAiApiKey,
  setOpenAiApiKeyInSecureStore,
} from '@/src/services/ai/apiKey';
import {
  requestReviewNotificationPermissions,
  rescheduleReviewNotifications,
} from '@/src/services/reviewNotificationScheduler';
import { getUserSettings, saveUserSettings } from '@/src/storage/settingsRepository';

type ThemeColors = (typeof palette)[ColorSchemeName];

export default function SettingsScreen() {
  const scheme = useColorScheme() ?? 'light';
  const colors = palette[scheme];

  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [hourStr, setHourStr] = useState('9');
  const [minuteStr, setMinuteStr] = useState('0');
  const [intervalMinuteStrs, setIntervalMinuteStrs] = useState<string[]>(() =>
    REVIEW_INTERVAL_STEP_LABELS.map(() => '40')
  );
  const [openAiKeyDraft, setOpenAiKeyDraft] = useState('');
  const [hasOpenAiKey, setHasOpenAiKey] = useState(false);

  const load = useCallback(async () => {
    const s = await getUserSettings();
    setSettings(s);
    const total = s.dailyReminderMinutesFromMidnight;
    setHourStr(String(Math.floor(total / 60)));
    setMinuteStr(String(total % 60));
    setIntervalMinuteStrs(s.reviewIntervalsMs.map((ms) => String(Math.max(1, Math.round(ms / 60_000)))));
    setHasOpenAiKey(await hasStoredOpenAiApiKey());
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const onToggleNotifications = async (value: boolean) => {
    if (Platform.OS === 'web') {
      Alert.alert('Not available on web', 'Local notifications run on iOS and Android builds.');
      return;
    }
    if (value) {
      const ok = await requestReviewNotificationPermissions();
      if (!ok) {
        Alert.alert(
          'Permission required',
          'Allow notifications in system settings to receive review reminders.'
        );
        return;
      }
    }
    await saveUserSettings({ notificationsEnabled: value });
    setSettings((prev) => (prev ? { ...prev, notificationsEnabled: value } : prev));
    await rescheduleReviewNotifications();
  };

  const applyDailyTime = async () => {
    const h = parseInt(hourStr, 10);
    const m = parseInt(minuteStr, 10);
    if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) {
      Alert.alert('Invalid time', 'Use hour 0–23 and minute 0–59.');
      return;
    }
    const minutes = h * 60 + m;
    await saveUserSettings({ dailyReminderMinutesFromMidnight: minutes });
    setSettings((prev) => (prev ? { ...prev, dailyReminderMinutesFromMidnight: minutes } : prev));
    await rescheduleReviewNotifications();
  };

  const commitSpeechRate = async (value: number) => {
    await saveUserSettings({ speechRate: value });
    setSettings((prev) => (prev ? { ...prev, speechRate: value } : prev));
  };

  const saveOpenAiKey = async () => {
    await setOpenAiApiKeyInSecureStore(openAiKeyDraft.trim().length > 0 ? openAiKeyDraft : null);
    setOpenAiKeyDraft('');
    const now = await hasStoredOpenAiApiKey();
    setHasOpenAiKey(now);
    Alert.alert('OpenAI key', now ? 'Saved on this device.' : 'Key cleared.');
  };

  const commitIntervalRow = async (index: number) => {
    if (!settings) return;
    const raw = intervalMinuteStrs[index] ?? '';
    const mins = parseInt(raw, 10);
    if (!Number.isFinite(mins) || mins < 1) {
      setIntervalMinuteStrs((prev) => {
        const next = [...prev];
        next[index] = String(Math.max(1, Math.round(settings.reviewIntervalsMs[index]! / 60_000)));
        return next;
      });
      Alert.alert('Invalid interval', 'Enter a positive number of minutes.');
      return;
    }
    const nextMs = [...settings.reviewIntervalsMs];
    nextMs[index] = mins * 60 * 1000;
    await saveUserSettings({ reviewIntervalsMs: nextMs });
    setSettings((prev) => (prev ? { ...prev, reviewIntervalsMs: nextMs } : prev));
    await rescheduleReviewNotifications();
  };

  return (
    <Screen scroll>
      <Text style={[typography.title, { color: colors.text }]}>Settings</Text>
      <Text style={[typography.body, { color: colors.textMuted, marginTop: spacing.xs }]}>
        Review intervals, reminders, OpenAI (optional), pronunciation, and notifications. Vocabulary data stays
        local.
      </Text>

      {!settings ? (
        <Text style={[typography.body, { color: colors.textMuted, marginTop: spacing.lg }]}>Loading…</Text>
      ) : (
        <>
          <SectionTitle colors={colors} title="Notifications" />
          <View style={[styles.card, { borderColor: colors.border, backgroundColor: colors.surface }]}>
            <View style={styles.row}>
              <Text style={[typography.body, { color: colors.text, flex: 1 }]}>Enabled</Text>
              <Switch
                value={settings.notificationsEnabled}
                onValueChange={(v) => void onToggleNotifications(v)}
                trackColor={{ false: colors.border, true: colors.tint }}
              />
            </View>
            <Text style={[typography.caption, { color: colors.textMuted, marginTop: spacing.sm }]}>
              We schedule a daily reminder plus one alert for the next upcoming due card. This avoids
              per-card notification spam and stays within OS limits — see the note below.
            </Text>
          </View>

          <SectionTitle colors={colors} title="Daily reminder time" />
          <View style={[styles.card, { borderColor: colors.border, backgroundColor: colors.surface }]}>
            <Text style={[typography.caption, { color: colors.textMuted }]}>Local time (24h)</Text>
            <View style={styles.timeRow}>
              <TextInput
                value={hourStr}
                onChangeText={setHourStr}
                keyboardType="number-pad"
                placeholder="0–23"
                placeholderTextColor={colors.textMuted}
                style={[styles.timeInput, { color: colors.text, borderColor: colors.border }]}
              />
              <Text style={[typography.subtitle, { color: colors.textMuted }]}>:</Text>
              <TextInput
                value={minuteStr}
                onChangeText={setMinuteStr}
                keyboardType="number-pad"
                placeholder="0–59"
                placeholderTextColor={colors.textMuted}
                style={[styles.timeInput, { color: colors.text, borderColor: colors.border }]}
              />
            </View>
            <Pressable
              onPress={() => void applyDailyTime()}
              style={({ pressed }) => [
                styles.applyBtn,
                { backgroundColor: colors.tint, opacity: pressed ? 0.88 : 1 },
              ]}>
              <Text style={styles.applyBtnText}>Apply time</Text>
            </Pressable>
          </View>

          <SectionTitle colors={colors} title="Review intervals" />
          <Text style={[typography.caption, { color: colors.textMuted, marginBottom: spacing.sm }]}>
            Minutes to wait before the next review at each stage (after Know / Hard / Don’t know
            scheduling uses these values).
          </Text>
          {REVIEW_INTERVAL_STEP_LABELS.map((label, i) => (
            <View
              key={label}
              style={[styles.intervalRow, { borderColor: colors.border, backgroundColor: colors.surface }]}>
              <Text style={[typography.caption, { color: colors.textMuted, flex: 1 }]}>{label}</Text>
              <TextInput
                value={intervalMinuteStrs[i] ?? ''}
                onChangeText={(t) =>
                  setIntervalMinuteStrs((prev) => {
                    const next = [...prev];
                    next[i] = t;
                    return next;
                  })
                }
                onBlur={() => void commitIntervalRow(i)}
                keyboardType="number-pad"
                placeholder="min"
                placeholderTextColor={colors.textMuted}
                style={[styles.intervalInput, { color: colors.text, borderColor: colors.border }]}
              />
              <Text style={[typography.caption, { color: colors.textMuted, marginLeft: spacing.xs }]}>min</Text>
            </View>
          ))}

          <SectionTitle colors={colors} title="Reading" />
          <View style={[styles.card, { borderColor: colors.border, backgroundColor: colors.surface }]}>
            <Text style={[typography.body, { color: colors.text }]}>Selection highlight style</Text>
            <Text style={[typography.caption, { color: colors.textMuted, marginTop: spacing.xs }]}>
              Applies on the reading screen when you tap words.
            </Text>
            <View style={[styles.speechPresets, { marginTop: spacing.sm }]}>
              {(
                [
                  { label: 'Clean block', value: 'clean_block' as const },
                  { label: 'Pink marker', value: 'pink_marker' as const },
                ] satisfies { label: string; value: SelectionHighlightStyle }[]
              ).map((p) => {
                const selected = settings.selectionHighlightStyle === p.value;
                return (
                  <Pressable
                    key={p.value}
                    onPress={() =>
                      void saveUserSettings({ selectionHighlightStyle: p.value }).then(() => load())
                    }
                    style={({ pressed }) => [
                      styles.speechPreset,
                      {
                        borderColor: selected ? colors.tint : colors.border,
                        backgroundColor: selected ? colors.background : 'transparent',
                        opacity: pressed ? 0.85 : 1,
                      },
                    ]}>
                    <Text
                      style={[
                        typography.subtitle,
                        { color: selected ? colors.tint : colors.text, textAlign: 'center', fontSize: 14 },
                      ]}>
                      {p.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={[typography.caption, { color: colors.textMuted, marginTop: spacing.md }]}>
              Translation tooltip mode (reading screen)
            </Text>
            <View style={[styles.speechPresets, { marginTop: spacing.sm }]}>
              {(
                [
                  { label: 'Classic (word)', value: 'classic_word' as const },
                  { label: 'Phrase group', value: 'grouped_phrase' as const },
                  { label: 'Tap only', value: 'anchored_tap' as const },
                ] satisfies { label: string; value: ReadingTooltipMode }[]
              ).map((p) => {
                const selected = settings.readingTooltipMode === p.value;
                return (
                  <Pressable
                    key={p.value}
                    onPress={() => void saveUserSettings({ readingTooltipMode: p.value }).then(() => load())}
                    style={({ pressed }) => [
                      styles.speechPreset,
                      {
                        borderColor: selected ? colors.tint : colors.border,
                        backgroundColor: selected ? colors.background : 'transparent',
                        opacity: pressed ? 0.85 : 1,
                      },
                    ]}>
                    <Text
                      style={[
                        typography.subtitle,
                        { color: selected ? colors.tint : colors.text, textAlign: 'center', fontSize: 13 },
                      ]}
                      numberOfLines={2}>
                      {p.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={[typography.caption, { color: colors.textMuted, marginTop: spacing.md }]}>
              Translation popup duration (reading screen)
            </Text>
            <View style={styles.speechPresets}>
              {([2000, 3000, 5000] as const).map((ms) => {
                const selected = settings.readingTooltipVisibleMs === ms;
                return (
                  <Pressable
                    key={ms}
                    onPress={() => void saveUserSettings({ readingTooltipVisibleMs: ms }).then(() => load())}
                    style={({ pressed }) => [
                      styles.speechPreset,
                      {
                        borderColor: selected ? colors.tint : colors.border,
                        opacity: pressed ? 0.85 : 1,
                      },
                    ]}>
                    <Text
                      style={[
                        typography.subtitle,
                        { color: selected ? colors.tint : colors.text, textAlign: 'center', fontSize: 14 },
                      ]}>
                      {ms / 1000}s
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <SectionTitle colors={colors} title="Speech" />
          <View style={[styles.card, { borderColor: colors.border, backgroundColor: colors.surface }]}>
            <Text style={[typography.caption, { color: colors.textMuted, marginBottom: spacing.sm }]}>
              Reading speed for Word / Phrase / Sentence on cards (system text-to-speech).
            </Text>
            <View style={styles.speechPresets}>
              {(
                [
                  { label: 'Slower', value: 0.75 },
                  { label: 'Normal', value: 1 },
                  { label: 'Faster', value: 1.25 },
                ] as const
              ).map((p) => {
                const selected = Math.abs(settings.speechRate - p.value) < 0.01;
                return (
                  <Pressable
                    key={p.label}
                    onPress={() => void commitSpeechRate(p.value)}
                    style={({ pressed }) => [
                      styles.speechPreset,
                      {
                        borderColor: selected ? colors.tint : colors.border,
                        backgroundColor: selected ? colors.background : 'transparent',
                        opacity: pressed ? 0.85 : 1,
                      },
                    ]}>
                    <Text
                      style={[
                        typography.subtitle,
                        { color: selected ? colors.tint : colors.text, textAlign: 'center' },
                      ]}>
                      {p.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <SectionTitle colors={colors} title="OpenAI (optional)" />
          <View style={[styles.card, { borderColor: colors.border, backgroundColor: colors.surface }]}>
            <Text style={[typography.caption, { color: colors.textMuted }]}>
              Paste an API key to enable enrichment and image generation. You can also set{' '}
              <Text style={{ fontFamily: 'monospace' }}>EXPO_PUBLIC_OPENAI_API_KEY</Text> at build time (see
              app.config.js).
            </Text>
            <Text style={[typography.caption, { color: colors.textMuted, marginTop: spacing.sm }]}>
              {hasOpenAiKey ? 'A key is stored on this device.' : 'No key stored yet.'}
            </Text>
            <TextInput
              value={openAiKeyDraft}
              onChangeText={setOpenAiKeyDraft}
              placeholder="sk-…"
              placeholderTextColor={colors.textMuted}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              style={[styles.openAiInput, { color: colors.text, borderColor: colors.border, marginTop: spacing.sm }]}
            />
            <View style={styles.openAiActions}>
              <Pressable
                onPress={() => void saveOpenAiKey()}
                style={({ pressed }) => [
                  styles.applyBtn,
                  { backgroundColor: colors.tint, opacity: pressed ? 0.88 : 1, flex: 1 },
                ]}>
                <Text style={styles.applyBtnText}>Save key</Text>
              </Pressable>
              <Pressable
                onPress={() => void setOpenAiApiKeyInSecureStore(null).then(() => load())}
                style={({ pressed }) => [
                  styles.applyBtn,
                  {
                    backgroundColor: colors.border,
                    opacity: pressed ? 0.88 : 1,
                    flex: 1,
                    marginLeft: spacing.sm,
                  },
                ]}>
                <Text style={[styles.applyBtnText, { color: colors.text }]}>Clear</Text>
              </Pressable>
            </View>
            <View style={[styles.row, { marginTop: spacing.md }]}>
              <Text style={[typography.body, { color: colors.text, flex: 1 }]}>Automatic image generation</Text>
              <Switch
                value={settings.automaticImageGeneration}
                onValueChange={(v) => void saveUserSettings({ automaticImageGeneration: v }).then(() => load())}
                trackColor={{ false: colors.border, true: colors.tint }}
              />
            </View>
            <View style={[styles.row, { marginTop: spacing.sm }]}>
              <Text style={[typography.body, { color: colors.text, flex: 1 }]}>Automatic phrase / collocation</Text>
              <Switch
                value={settings.automaticPhraseGeneration}
                onValueChange={(v) => void saveUserSettings({ automaticPhraseGeneration: v }).then(() => load())}
                trackColor={{ false: colors.border, true: colors.tint }}
              />
            </View>
            <Text style={[typography.caption, { color: colors.textMuted, marginTop: spacing.sm }]}>
              Max images per card (1–{MAX_VOCABULARY_IMAGES})
            </Text>
            <View style={styles.speechPresets}>
              {([3, 5] as const).map((n) => {
                const selected = settings.maxImagesPerCard === n;
                return (
                  <Pressable
                    key={n}
                    onPress={() => void saveUserSettings({ maxImagesPerCard: n }).then(() => load())}
                    style={({ pressed }) => [
                      styles.speechPreset,
                      {
                        borderColor: selected ? colors.tint : colors.border,
                        opacity: pressed ? 0.85 : 1,
                      },
                    ]}>
                    <Text
                      style={[
                        typography.subtitle,
                        { color: selected ? colors.tint : colors.text, textAlign: 'center' },
                      ]}>
                      {n}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={[styles.note, { borderColor: colors.border }]}>
            <Text style={[typography.caption, { color: colors.textMuted }]}>
              <Text style={{ fontWeight: '600', color: colors.text }}>Scheduling note: </Text>
              Exact per-card alarms would require many pending notifications and constant churn when
              you answer cards. This build uses a daily reminder plus a single “next due” reminder
              for the earliest upcoming review; overdue cards rely on opening the app or the daily
              ping.
            </Text>
          </View>
        </>
      )}
    </Screen>
  );
}

function SectionTitle({ title, colors }: { title: string; colors: ThemeColors }) {
  return (
    <Text style={[typography.subtitle, { color: colors.text, marginTop: spacing.lg, marginBottom: spacing.sm }]}>
      {title}
    </Text>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  timeInput: {
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 10,
    fontSize: 16,
    minWidth: 64,
  },
  applyBtn: {
    marginTop: spacing.md,
    borderRadius: radii.md,
    paddingVertical: 12,
    alignItems: 'center',
  },
  applyBtnText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 16,
  },
  intervalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.sm,
  },
  intervalInput: {
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 8,
    fontSize: 16,
    width: 72,
    textAlign: 'right',
  },
  note: {
    marginTop: spacing.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderRadius: radii.md,
    borderStyle: 'dashed',
  },
  speechPresets: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  speechPreset: {
    flex: 1,
    borderWidth: 2,
    borderRadius: radii.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  openAiInput: {
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 10,
    fontSize: 15,
  },
  openAiActions: {
    flexDirection: 'row',
    marginTop: spacing.sm,
  },
});
