import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect, type ReactNode } from 'react';
import { Appearance, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useTheme } from '../hooks/useTheme';
import { useSettings } from '../state/settingsStore';

export function RootProviders({ children }: { children: ReactNode }) {
  const { colors, mode } = useTheme();
  const colorMode = useSettings((state) => state.colorMode);

  useEffect(() => {
    Appearance.setColorScheme(colorMode === 'system' ? 'auto' : colorMode);
  }, [colorMode]);

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(colors.background).catch((error: unknown) => {
      console.error('The system background could not be updated.', error);
    });
  }, [colors.background]);

  return (
    <SafeAreaProvider>
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
        {children}
      </View>
    </SafeAreaProvider>
  );
}
