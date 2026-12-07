import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '../constants/theme';

// Every number in the app is labelled with where it came from.
// LIVE      = read directly from the phone right now
// MEASURED  = calculated from real readings saved over time
// ESTIMATED = produced by our model's assumptions
// SIMULATED = a "what if" scenario (used from Phase 4)
export type DataSource = 'live' | 'measured' | 'estimated' | 'simulated';

const TAG_STYLE: Record<DataSource, { label: string; color: string }> = {
  live: { label: 'LIVE', color: colors.accent },
  measured: { label: 'MEASURED', color: colors.accent },
  estimated: { label: 'ESTIMATED', color: colors.info },
  simulated: { label: 'SIMULATED', color: colors.warning },
};

export default function DataTag({ source }: { source: DataSource }) {
  const { label, color } = TAG_STYLE[source];
  return (
    <View style={[styles.tag, { borderColor: color }]}>
      <Text style={[styles.text, { color }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tag: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  text: { fontSize: 10, fontWeight: '700', letterSpacing: 0.8 },
});