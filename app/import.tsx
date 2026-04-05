import { useRouter } from 'expo-router';
import { nanoid } from '@/src/lib/id';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import * as ImagePicker from 'expo-image-picker';

import { Screen } from '@/components/layout/Screen';
import { PlaceholderBlock } from '@/components/layout/PlaceholderBlock';
import { useColorScheme } from '@/components/useColorScheme';
import { palette, spacing, typography } from '@/constants/theme';
import type { ReadingPage, ReadingSession } from '@/src/domain/readingSession';
import { saveCurrentReadingSession } from '@/src/storage/readingSessionRepository';

type PageDraft = { id: string; uri: string };

export default function ImportScreen() {
  const router = useRouter();
  const scheme = useColorScheme() ?? 'light';
  const colors = palette[scheme];

  const [pages, setPages] = useState<PageDraft[]>([]);
  const [busy, setBusy] = useState<'camera' | 'gallery' | 'start' | null>(null);

  const canStart = useMemo(() => pages.length > 0 && busy === null, [pages.length, busy]);

  const removePage = (id: string) => {
    setPages((prev) => prev.filter((p) => p.id !== id));
  };

  const pickFromGallery = async () => {
    setBusy('gallery');
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission needed', 'Please allow Photo Library access to pick images.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        selectionLimit: 16,
        quality: 0.85,
        preferredAssetRepresentationMode:
          ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
      });
      if (!res.canceled && res.assets?.length) {
        setPages((prev) => [
          ...prev,
          ...res.assets.map((a) => ({ id: nanoid(), uri: a.uri })),
        ]);
      }
    } finally {
      setBusy(null);
    }
  };

  const takePhoto = async () => {
    setBusy('camera');
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission needed', 'Please allow Camera access to take a photo.');
        return;
      }
      const res = await ImagePicker.launchCameraAsync({
        quality: 0.85,
        preferredAssetRepresentationMode:
          ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
      });
      if (!res.canceled && res.assets[0]?.uri) {
        setPages((prev) => [...prev, { id: nanoid(), uri: res.assets[0]!.uri }]);
      }
    } finally {
      setBusy(null);
    }
  };

  const startReading = async () => {
    if (pages.length === 0) return;
    setBusy('start');
    try {
      const readingPages: ReadingPage[] = pages.map((p, idx) => ({
        id: p.id,
        imageUri: p.uri,
        pageIndex: idx,
        recognizedText: '',
        extractionStatus: 'pending' as const,
      }));
      const session: ReadingSession = {
        id: nanoid(),
        createdAt: new Date().toISOString(),
        pages: readingPages,
        selectedTokenIds: [],
      };
      await saveCurrentReadingSession(session);
      router.push({ pathname: '/reading-session/[id]', params: { id: session.id } });
    } catch (e) {
      Alert.alert('Error', 'Failed to start reading session. Please try again.');
      throw e;
    } finally {
      setBusy(null);
    }
  };

  const goLegacyExtraction = async () => {
    if (pages.length === 0) return;
    setBusy('start');
    try {
      const readingPages: ReadingPage[] = pages.map((p, idx) => ({
        id: p.id,
        imageUri: p.uri,
        pageIndex: idx,
        recognizedText: '',
        extractionStatus: 'pending' as const,
      }));
      const session: ReadingSession = {
        id: nanoid(),
        createdAt: new Date().toISOString(),
        pages: readingPages,
        selectedTokenIds: [],
      };
      await saveCurrentReadingSession(session);
      router.push({ pathname: '/extraction-review', params: { sessionId: session.id } });
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen scroll>
      <Text style={[typography.title, { color: colors.text }]}>Import pages</Text>
      <Text style={[typography.body, { color: colors.textMuted, marginTop: spacing.xs }]}>
        Add one or more page photos, then open the reading view to tap unknown words and create cards.
      </Text>

      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          onPress={() => void takePhoto()}
          disabled={busy !== null}
          style={({ pressed }) => [
            styles.actionBtn,
            { borderColor: colors.border, backgroundColor: colors.surface, opacity: busy ? 0.5 : pressed ? 0.75 : 1 },
          ]}>
          <Text style={[typography.subtitle, { color: colors.tint }]}>Add photo (camera)</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => void pickFromGallery()}
          disabled={busy !== null}
          style={({ pressed }) => [
            styles.actionBtn,
            { borderColor: colors.border, backgroundColor: colors.surface, opacity: busy ? 0.5 : pressed ? 0.75 : 1 },
          ]}>
          <Text style={[typography.subtitle, { color: colors.tint }]}>Add from gallery (multi)</Text>
        </Pressable>
      </View>

      {pages.length > 0 ? (
        <ScrollView horizontal style={styles.thumbRow} showsHorizontalScrollIndicator={false}>
          {pages.map((p, idx) => (
            <View key={p.id} style={[styles.thumbWrap, { borderColor: colors.border }]}>
              <Image source={{ uri: p.uri }} style={styles.thumb} resizeMode="cover" />
              <Text style={[typography.caption, { color: colors.textMuted, marginTop: 4 }]}>#{idx + 1}</Text>
              <Pressable onPress={() => removePage(p.id)} style={styles.removeBtn}>
                <Text style={[typography.caption, { color: colors.tint }]}>Remove</Text>
              </Pressable>
            </View>
          ))}
        </ScrollView>
      ) : (
        <PlaceholderBlock label="No pages yet — add photos above" />
      )}

      <Pressable
        accessibilityRole="button"
        onPress={() => void startReading()}
        disabled={!canStart}
        style={({ pressed }) => [
          styles.primaryBtn,
          {
            backgroundColor: canStart ? colors.tint : colors.border,
            opacity: pressed && canStart ? 0.85 : 1,
          },
        ]}>
        {busy === 'start' ? (
          <View style={styles.row}>
            <ActivityIndicator color="#fff" />
            <Text style={styles.primaryBtnText}>Starting…</Text>
          </View>
        ) : (
          <Text style={styles.primaryBtnText}>Start reading</Text>
        )}
      </Pressable>

      <Pressable
        accessibilityRole="button"
        onPress={() => void goLegacyExtraction()}
        disabled={!canStart || busy !== null}
        style={({ pressed }) => [styles.secondaryBtn, { borderColor: colors.tint, opacity: pressed ? 0.85 : 1 }]}>
        <Text style={[typography.subtitle, { color: colors.tint, textAlign: 'center' }]}>
          Advanced: AI candidate extraction
        </Text>
        <Text style={[typography.caption, { color: colors.textMuted, textAlign: 'center', marginTop: 4 }]}>
          Uses the older extraction-review screen with suggested words.
        </Text>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  actions: {
    marginTop: spacing.lg,
    gap: spacing.sm,
  },
  actionBtn: {
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  thumbRow: {
    marginTop: spacing.md,
    maxHeight: 200,
  },
  thumbWrap: {
    marginRight: spacing.md,
    width: 120,
    borderWidth: 1,
    borderRadius: 12,
    padding: 8,
  },
  thumb: {
    width: '100%',
    height: 100,
    borderRadius: 8,
  },
  removeBtn: {
    marginTop: 4,
  },
  primaryBtn: {
    marginTop: spacing.lg,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  secondaryBtn: {
    marginTop: spacing.md,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderWidth: 2,
  },
});
