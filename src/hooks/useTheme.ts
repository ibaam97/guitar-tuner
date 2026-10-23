import { useMemo } from 'react';
import { useColorScheme } from 'react-native';

import { useSettings } from '../state/settingsStore';
import { resolveTheme, type Theme } from '../theme';

export function useTheme(): Theme {
  const style = useSettings((state) => state.appearanceStyle);
  const mode = useSettings((state) => state.colorMode);
  const systemMode = useColorScheme();
  return resolveTheme(style, mode, systemMode);
}

export function useThemedStyles<T>(createStyles: (theme: Theme) => T) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [createStyles, theme]);
  return { ...theme, styles };
}
