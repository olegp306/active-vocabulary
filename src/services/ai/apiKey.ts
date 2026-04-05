import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';

const SECURE_KEY = 'active-vocabulary-openai-api-key';

/**
 * Resolution order: SecureStore (Settings) → Expo extra from app.config → empty.
 */
export async function getOpenAiApiKey(): Promise<string | undefined> {
  try {
    const fromSecure = await SecureStore.getItemAsync(SECURE_KEY);
    if (fromSecure && fromSecure.trim().length > 0) return fromSecure.trim();
  } catch {
    // SecureStore unavailable (e.g. web)
  }

  const extra = Constants.expoConfig?.extra as { openaiApiKey?: string } | undefined;
  const fromExtra = extra?.openaiApiKey;
  if (typeof fromExtra === 'string' && fromExtra.trim().length > 0) return fromExtra.trim();

  return undefined;
}

export async function hasStoredOpenAiApiKey(): Promise<boolean> {
  try {
    const k = await SecureStore.getItemAsync(SECURE_KEY);
    return k != null && k.trim().length > 0;
  } catch {
    return false;
  }
}

export async function setOpenAiApiKeyInSecureStore(apiKey: string | null): Promise<void> {
  if (!apiKey || apiKey.trim().length === 0) {
    await SecureStore.deleteItemAsync(SECURE_KEY).catch(() => undefined);
    return;
  }
  await SecureStore.setItemAsync(SECURE_KEY, apiKey.trim());
}
