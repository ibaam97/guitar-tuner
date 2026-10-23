import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';
import { Appearance, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { PermissionGate } from './src/components/PermissionGate';
import { TunerScreen } from './src/components/TunerScreen';
import { useTheme } from './src/hooks/useTheme';
import { useSettings } from './src/state/settingsStore';

export default function App() {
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
        <PermissionGate>
          <TunerScreen />
        </PermissionGate>
      </View>
    </SafeAreaProvider>
  );
}
