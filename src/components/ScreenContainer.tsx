import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, fontSize, spacing } from '../constants/theme';

type ScreenContainerProps = {
  title: string;
  subtitle?: string;
  children: ReactNode;
  // Optional pull-to-refresh support (used by the Dashboard).
  refreshing?: boolean;
  onRefresh?: () => void;
};

export default function ScreenContainer({
  title,
  subtitle,
  children,
  refreshing = false,
  onRefresh,
}: ScreenContainerProps) {
  // Insets = space taken by the notch / Dynamic Island, so content never hides under it.
  const insets = useSafeAreaInsets();

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.lg }]}
      refreshControl={
        onRefresh ? (
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />
        ) : undefined
      }
    >
      <Text style={styles.title}>{title}</Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      <View style={styles.body}>{children}</View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl },
  title: { color: colors.textPrimary, fontSize: fontSize.title, fontWeight: '700' },
  subtitle: { color: colors.textSecondary, fontSize: fontSize.body, marginTop: spacing.xs },
  body: { marginTop: spacing.xl, gap: spacing.lg },
});