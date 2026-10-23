import { Feather } from '@react-native-vector-icons/feather';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import {
  checkMicPermission,
  type MicPermission,
  openAppSettings,
  requestMicPermission,
} from '../audio/permissions';
import { useThemedStyles } from '../hooks/useTheme';
import { spacing, type Theme, TOUCH } from '../theme';

type GateState = MicPermission | 'checking';

/** Renders children only once microphone access is granted; otherwise explains what to do. */
export function PermissionGate({ children }: { children: ReactNode }) {
  const { colors, styles } = useThemedStyles(createStyles);
  const [state, setState] = useState<GateState>('checking');

  const refresh = useCallback(() => {
    checkMicPermission().then(setState, () => setState('undetermined'));
  }, []);

  useEffect(() => {
    refresh();
    // Re-check when returning from the Settings app.
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  const request = useCallback(() => {
    requestMicPermission().then(setState, () => setState('denied'));
  }, []);

  if (state === 'granted') return <>{children}</>;

  if (state === 'checking') {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.textDim} />
      </View>
    );
  }

  if (state === 'undetermined') {
    return (
      <View style={styles.center} testID="permission-request">
        <Feather name="mic" size={48} color={colors.accent} accessible={false} importantForAccessibility="no" />
        <Text style={styles.title}>Microphone needed</Text>
        <Text style={styles.body}>
          The tuner listens to your guitar through the microphone. Audio is analysed on-device and never
          recorded or sent anywhere.
        </Text>
        <Button testID="permission-allow" label="Allow microphone" onPress={request} />
      </View>
    );
  }

  return (
    <View style={styles.center} testID="permission-denied">
      <Feather name="mic-off" size={48} color={colors.textDim} accessible={false} importantForAccessibility="no" />
      <Text style={styles.title}>Microphone access is off</Text>
      <Text style={styles.body}>
        {Platform.OS === 'ios'
          ? 'Enable Microphone for Guitar Tuner in Settings to start tuning.'
          : 'Allow the Microphone permission in App info › Permissions to start tuning.'}
      </Text>
      <Button testID="open-settings" label="Open Settings" onPress={() => openAppSettings()} />
      {Platform.OS === 'android' ? (
        <Button testID="permission-retry" label="Try again" variant="secondary" onPress={request} />
      ) : null}
    </View>
  );
}

function Button(props: { testID: string; label: string; onPress: () => void; variant?: 'primary' | 'secondary' }) {
  const { colors, styles } = useThemedStyles(createStyles);
  const secondary = props.variant === 'secondary';
  return (
    <Pressable
      testID={props.testID}
      accessibilityRole="button"
      onPress={props.onPress}
      style={({ pressed }) => [styles.button, secondary && styles.buttonSecondary, pressed && { opacity: 0.7 }]}
    >
      <Text style={[styles.buttonText, secondary && { color: colors.text }]}>{props.label}</Text>
    </Pressable>
  );
}

const createStyles = ({ colors, radius }: Theme) => StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xxl, gap: spacing.lg },
  title: { color: colors.text, fontSize: 24, fontWeight: '700', textAlign: 'center' },
  body: { color: colors.textDim, fontSize: 16, lineHeight: 22, textAlign: 'center' },
  button: {
    alignSelf: 'stretch',
    minHeight: TOUCH + 4,
    borderRadius: radius.md,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonSecondary: { backgroundColor: colors.surfaceRaised },
  buttonText: { color: colors.onAccent, fontSize: 17, fontWeight: '700' },
});
