import { palette } from '@/constants/theme';

/** Navigation / tab bar colors (aligned with `constants/theme.ts`). */
const Colors = {
  light: {
    text: palette.light.text,
    background: palette.light.background,
    tint: palette.light.tint,
    tabIconDefault: palette.light.tabIconDefault,
    tabIconSelected: palette.light.tint,
  },
  dark: {
    text: palette.dark.text,
    background: palette.dark.background,
    tint: palette.dark.tint,
    tabIconDefault: palette.dark.tabIconDefault,
    tabIconSelected: palette.dark.tint,
  },
};

export default Colors;
