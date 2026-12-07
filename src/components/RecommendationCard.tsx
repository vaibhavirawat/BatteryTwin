import { StyleSheet, Text, View } from 'react-native';
import { colors, fontSize, radius, spacing } from '../constants/theme';
import type { Recommendation } from '../services/optimizationEngine';

const KIND_LABEL: Record<Recommendation['kind'], { text: string; color: string }> = {
  manual: { text: 'RECOMMENDATION · YOU CHANGE THIS', color: colors.info },
  simulated: { text: 'PLAN CHANGE · SIMULATED', color: colors.warning },
};

type RecommendationCardProps = {
  recommendation: Recommendation;
  step: number;
};

export default function RecommendationCard({ recommendation, step }: RecommendationCardProps) {
  const kind = KIND_LABEL[recommendation.kind];
  const isCharging = recommendation.effect === 'adds_charge';

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.step}>{step}</Text>
        <Text style={styles.title}>{recommendation.title}</Text>
        <Text style={styles.savings}>
          {isCharging ? '+' : '−'}
          {recommendation.estimatedPercent.toFixed(1)}% est.
        </Text>
      </View>
      <Text style={[styles.kind, { color: kind.color }]}>{kind.text}</Text>
      <Detail label="Why" value={recommendation.why} />
      <Detail label="Affects" value={recommendation.affects} />
      <Detail label="Trade-off" value={recommendation.tradeOff} />
      <Detail
        label="Estimated effect"
        value={
          isCharging
            ? `Adds about ${recommendation.estimatedPercent.toFixed(1)}% battery from charging (model estimate, not an energy saving)`
            : `Saves about ${recommendation.estimatedPercent.toFixed(1)}% battery over the plan (model estimate, not measured)`
        }
      />
    </View>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <Text style={styles.detail}>
      <Text style={styles.detailLabel}>{label}: </Text>
      {value}
    </Text>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.xs,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  step: {
    color: colors.background,
    backgroundColor: colors.accent,
    width: 22,
    height: 22,
    borderRadius: 11,
    textAlign: 'center',
    lineHeight: 22,
    fontWeight: '700',
    fontSize: 12,
    overflow: 'hidden',
  },
  title: { color: colors.textPrimary, fontSize: fontSize.body, fontWeight: '700', flex: 1 },
  savings: { color: colors.accent, fontSize: fontSize.subtitle, fontWeight: '700' },
  kind: { fontSize: 10, fontWeight: '700', letterSpacing: 0.6 },
  detail: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  detailLabel: { color: colors.textPrimary, fontWeight: '600' },
});