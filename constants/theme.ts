/**
 * Minimal app theme: colors, spacing, typography.
 * Extend here as features are added.
 */

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
} as const;

export const typography = {
  title: { fontSize: 22, fontWeight: '700' as const },
  subtitle: { fontSize: 16, fontWeight: '600' as const },
  body: { fontSize: 16, fontWeight: '400' as const },
  caption: { fontSize: 13, fontWeight: '400' as const, opacity: 0.7 },
} as const;

export const palette = {
  light: {
    background: '#f8f9fb',
    surface: '#ffffff',
    text: '#111827',
    textMuted: '#6b7280',
    border: '#e5e7eb',
    tint: '#2563eb',
    tabIconDefault: '#9ca3af',
  },
  dark: {
    background: '#0f1115',
    surface: '#1a1d24',
    text: '#f3f4f6',
    textMuted: '#9ca3af',
    border: '#374151',
    tint: '#93c5fd',
    tabIconDefault: '#6b7280',
  },
} as const;

export type ColorSchemeName = keyof typeof palette;
