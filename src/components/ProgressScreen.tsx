import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { useThemedStyles } from '../hooks/useTheme';
import { spacing, type Theme } from '../theme';

export function ProgressScreen() {
  const { styles } = useThemedStyles(createStyles);
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      testID="progress-screen"
    >
      <Text style={styles.title}>Progress</Text>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Your practice history is coming soon</Text>
        <Text style={styles.body}>
          Session logs, weekly minutes, streaks and personal-best charts arrive in Phase 3.
          Your practice sessions are not saved yet.
        </Text>
      </View>
      <Text style={styles.caption}>No practice data has been collected.</Text>
    </ScrollView>
  );
}

const createStyles = ({ colors, radius, style }: Theme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, padding: spacing.xl, gap: spacing.lg },
  title: { color: colors.text, fontSize: 28, fontWeight: style === 'paper' ? '400' : '700' },
  card: {
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: style === 'paper' ? 0 : 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  cardTitle: { color: colors.text, fontSize: 17, fontWeight: '600' },
  body: { color: colors.textDim, fontSize: 14, lineHeight: 21 },
  caption: { color: colors.textDim, fontSize: 12 },
});
