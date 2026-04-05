/**
 * URL-safe IDs without Web Crypto — Hermes/React Native may not expose `global.crypto`.
 * Uses nanoid/non-secure; sufficient for local entity and file ids.
 */
export { nanoid } from 'nanoid/non-secure';
