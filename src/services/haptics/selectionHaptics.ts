import * as Haptics from 'expo-haptics';

/** First-time selection of a word. */
export function hapticSelectWord(): void {
  try {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  } catch {
    // Unavailable on web / some simulators
  }
}

/** Tapping an already selected word (show tooltip again). */
export function hapticReselectWord(): void {
  try {
    void Haptics.selectionAsync();
  } catch {
    /* noop */
  }
}

/** Double-tap to remove selection. */
export function hapticDeselectWord(): void {
  try {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  } catch {
    /* noop */
  }
}
