import FontAwesome from '@expo/vector-icons/FontAwesome';
import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import 'react-native-reanimated';

import { useColorScheme } from '@/components/useColorScheme';
import { palette } from '@/constants/theme';
import { resumePendingPostCreateJobs } from '@/src/features/vocabulary/postCreateQueue';
import {
  ensureReviewNotificationHandler,
  rescheduleReviewNotifications,
} from '@/src/services/reviewNotificationScheduler';

export { ErrorBoundary } from 'expo-router';

export const unstable_settings = {
  initialRouteName: '(tabs)',
};

SplashScreen.preventAutoHideAsync();

const navigationLight = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: palette.light.tint,
    background: palette.light.background,
    card: palette.light.surface,
    text: palette.light.text,
    border: palette.light.border,
  },
};

const navigationDark = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: palette.dark.tint,
    background: palette.dark.background,
    card: palette.dark.surface,
    text: palette.dark.text,
    border: palette.dark.border,
  },
};

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
    ...FontAwesome.font,
  });

  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
    }
  }, [loaded]);

  if (!loaded) {
    return null;
  }

  return <RootLayoutNav />;
}

function RootLayoutNav() {
  const colorScheme = useColorScheme();

  useEffect(() => {
    ensureReviewNotificationHandler();
    void rescheduleReviewNotifications();
    void resumePendingPostCreateJobs();
  }, []);

  return (
    <SafeAreaProvider>
      <ThemeProvider value={colorScheme === 'dark' ? navigationDark : navigationLight}>
        <Stack>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="import" options={{ title: 'Import page' }} />
          <Stack.Screen name="add-card" options={{ title: 'New card' }} />
          <Stack.Screen name="manual-entry" options={{ title: 'Add manually' }} />
          <Stack.Screen name="extraction-review" options={{ title: 'Extraction review' }} />
          <Stack.Screen name="reading-session/[id]" options={{ title: 'Reading' }} />
          <Stack.Screen name="review-session" options={{ title: 'Review session' }} />
          <Stack.Screen name="card/[id]" options={{ title: 'Card details' }} />
        </Stack>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
