/* eslint-env node */
/**
 * Env: set EXPO_PUBLIC_OPENAI_API_KEY for optional build-time OpenAI key.
 * User can override via Settings (SecureStore) on device.
 */
const appJson = require('./app.json');

module.exports = {
  expo: {
    ...appJson.expo,
    extra: {
      ...(appJson.expo.extra || {}),
      openaiApiKey: process.env.EXPO_PUBLIC_OPENAI_API_KEY || '',
    },
  },
};
