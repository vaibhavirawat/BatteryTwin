import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Card from '../components/Card';
import DataTag from '../components/DataTag';
import ForecastChart from '../components/ForecastChart';
import RecommendationCard from '../components/RecommendationCard';
import ScreenContainer from '../components/ScreenContainer';
import { ACTIVITY_PROFILES } from '../constants/energyProfiles';
import { colors, fontSize, radius, spacing } from '../constants/theme';
import { usePlan } from '../context/PlanContext';
import { optimizePlan } from '../services/optimizationEngine';
import { buildSimulationRecord } from '../services/historyService';
import { addHistoryRecord } from '../services/storageService';
import type { Forecast, WorkloadPlan } from '../types';

const percent = (value: number) => `${value.toFixed(1)}%`;
const minutes = (value: number | null) => (value === null ? 'Never' : `${Math.round(value)} min`);

export default function ForecastScreen() {
  const { plan, mode, refreshLiveBattery } = usePlan();

  // Live mode: re-read the real battery every time this screen opens, so the forecast never starts from a stale level.
  useFocusEffect(
    useCallback(() => {
      if (mode === 'live') refreshLiveBattery();
    }, [mode, refreshLiveBattery]),
  );

  // Baseline AND optimized forecasts come from the same engine and the same assumptions.
  const result = useMemo(() => optimizePlan(plan), [plan]);
  const { baseline, optimized } = result;
  const postponedCount = result.postponedTaskIds.length;
  const originalTaskCount = baseline.taskResults.length;

  // Phase 6: save this run to History. "Saved" resets automatically when the plan changes.
  const [savedPlan, setSavedPlan] = useState<WorkloadPlan | null>(null);
  const isSaved = savedPlan === plan;
  const saveSimulation = async () => {
    await addHistoryRecord(buildSimulationRecord(plan, mode, result));
    setSavedPlan(plan);
  };

  if (plan.tasks.length === 0) {
    return (
      <ScreenContainer title="Forecast" subtitle="Baseline vs BatteryTwin">
        <Card title="Nothing to forecast yet">
          <Text style={styles.muted}>Add activities in the Plan tab, or load the Demo scenario.</Text>
          <Pressable onPress={() => router.navigate('/planner')} style={styles.button}>
            <Text style={styles.buttonText}>Go to Plan</Text>
          </Pressable>
        </Card>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer
      title="Forecast"
      subtitle={`${mode === 'demo' ? 'Demo scenario' : 'Live plan'} · starts at ${percent(plan.startBatteryPercent)}`}
    >
      {/* 1. The answer to "can I finish before the next charger?" */}
      <Card title="Can your battery handle this plan?">
        <Verdict
          label="Without changes"
          feasible={result.baselineFeasible}
          detail={describeOutcome(baseline, plan.reservePercent)}
        />
        <Verdict
          label="With BatteryTwin"
          feasible={result.optimizedFeasible}
          detail={
            result.recommendations.length === 0
              ? 'No changes needed. Your plan already fits.'
              : `${describeOutcome(optimized, plan.reservePercent)} after ${result.recommendations.length} change${result.recommendations.length > 1 ? 's' : ''}.${
                  postponedCount > 0
                    ? ` ${postponedCount} low-priority task${postponedCount > 1 ? 's are' : ' is'} postponed, not completed.`
                    : ''
                }`
          }
        />
      </Card>

      {/* 2. Chart */}
      <Card title="Battery forecast">
        <DataTag source={mode === 'demo' ? 'simulated' : 'estimated'} />
        <ForecastChart baseline={baseline.points} optimized={optimized.points} reservePercent={plan.reservePercent} />
      </Card>

      {/* 3. Side-by-side comparison */}
      <Card title="Baseline vs optimized">
        <ComparisonRow label="" baseline="Baseline" optimized="BatteryTwin" header />
        <ComparisonRow
          label="Energy needed"
          baseline={percent(result.baselineEnergyNeedPercent)}
          optimized={percent(result.optimizedEnergyNeedPercent)}
        />
        <ComparisonRow
          label="Battery at end"
          baseline={percent(baseline.finalBatteryPercent)}
          optimized={percent(optimized.finalBatteryPercent)}
        />
        <ComparisonRow
          label="Lowest point"
          baseline={percent(baseline.minimumBatteryPercent)}
          optimized={percent(optimized.minimumBatteryPercent)}
        />
        <ComparisonRow
          label="Battery runs out"
          baseline={minutes(baseline.depletedAtMinute)}
          optimized={minutes(optimized.depletedAtMinute)}
        />
        <ComparisonRow
          label={`Below ${plan.reservePercent}% reserve`}
          baseline={minutes(baseline.reserveCrossedAtMinute)}
          optimized={minutes(optimized.reserveCrossedAtMinute)}
        />
        <ComparisonRow
          label="Planned tasks completed"
          baseline={`${baseline.taskResults.filter((t) => t.completed).length}/${originalTaskCount}`}
          optimized={`${optimized.taskResults.filter((t) => t.completed).length}/${originalTaskCount}`}
        />
        {postponedCount > 0 ? (
          <ComparisonRow label="Tasks postponed" baseline="0" optimized={`${postponedCount}`} />
        ) : null}
        <View style={styles.savingsBox}>
          <Text style={styles.savingsValue}>{percent(result.energySavedPercent)}</Text>
          <Text style={styles.muted}>estimated energy saved by BatteryTwin’s recommendations (model estimate)</Text>
          {result.chargeAddedPercent > 0 ? (
            <Text style={styles.muted}>
              + {percent(result.chargeAddedPercent)} estimated battery added by charging (not counted as a saving)
            </Text>
          ) : null}
        </View>
      </Card>

      {/* 4. Recommendations, in the order they were applied */}
      <Card title="Recommendations">
        {result.recommendations.length === 0 ? (
          <Text style={styles.muted}>Your plan fits within your battery and reserve. No changes needed.</Text>
        ) : (
          result.recommendations.map((recommendation, index) => (
            <RecommendationCard key={recommendation.id} recommendation={recommendation} step={index + 1} />
          ))
        )}
        {!result.optimizedFeasible ? (
          <Text style={styles.warning}>
            Even with these changes the plan does not fully fit. Consider shortening tasks or planning a charger.
          </Text>
        ) : null}
      </Card>

      {/* 5. Per-task outcome for the baseline */}
      <Card title="Task outcomes (baseline)">
        {baseline.taskResults.map((task, index) => (
          <View key={task.taskId} style={styles.taskRow}>
            <Text style={[styles.taskStatus, { color: task.completed ? colors.accent : colors.critical }]}>
              {task.completed ? '✓' : '✗'}
            </Text>
            <Text style={styles.taskLabel}>
              {index + 1}. {ACTIVITY_PROFILES[task.activityId].label} ({task.endMinute - task.startMinute} min)
            </Text>
            <Text style={styles.taskValue}>
              {percent(task.startPercent)} → {percent(task.endPercent)}
            </Text>
          </View>
        ))}
      </Card>
      <Pressable onPress={saveSimulation} disabled={isSaved} style={[styles.button, isSaved && styles.buttonDone]}>
        <Text style={styles.buttonText}>{isSaved ? 'Saved to History ✓' : 'Save this simulation'}</Text>
      </Pressable>

      <Text style={styles.footnote}>
        Baseline = the same workload without BatteryTwin’s recommendations. It is not a measurement of iOS or Android
        battery management. All values are estimates from the documented model in energyProfiles.ts.
      </Text>
    </ScreenContainer>
  );
}

function describeOutcome(forecast: Forecast, reservePercent: number): string {
  if (!forecast.completesAllTasks) return `Battery runs out at ${minutes(forecast.depletedAtMinute)}`;
  if (!forecast.meetsReserve) {
    return `Finishes, but drops below your ${reservePercent}% reserve at ${minutes(forecast.reserveCrossedAtMinute)}`;
  }
  return `Finishes with ${percent(forecast.finalBatteryPercent)} left`;
}

function Verdict({ label, feasible, detail }: { label: string; feasible: boolean; detail: string }) {
  const color = feasible ? colors.accent : colors.critical;
  return (
    <View style={[styles.verdict, { borderColor: color }]}>
      <Text style={[styles.verdictLabel, { color }]}>
        {feasible ? '✓' : '✗'} {label}
      </Text>
      <Text style={styles.verdictDetail}>{detail}</Text>
    </View>
  );
}

type ComparisonRowProps = { label: string; baseline: string; optimized: string; header?: boolean };

function ComparisonRow({ label, baseline, optimized, header = false }: ComparisonRowProps) {
  const cellStyle = header ? styles.headerCell : styles.cell;
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={[cellStyle, header ? { color: colors.critical } : null]}>{baseline}</Text>
      <Text style={[cellStyle, header ? { color: colors.accent } : null]}>{optimized}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  muted: { color: colors.textSecondary, fontSize: fontSize.body, lineHeight: 21 },
  warning: { color: colors.warning, fontSize: fontSize.body, lineHeight: 21 },
  button: {
    backgroundColor: colors.accent,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  buttonText: { color: colors.background, fontWeight: '700', fontSize: fontSize.body },
  buttonDone: { opacity: 0.6 },
  verdict: { borderLeftWidth: 3, paddingLeft: spacing.md, paddingVertical: spacing.xs },
  verdictLabel: { fontSize: fontSize.subtitle, fontWeight: '700' },
  verdictDetail: { color: colors.textPrimary, fontSize: fontSize.body, marginTop: 2 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 5 },
  rowLabel: { color: colors.textSecondary, fontSize: 14, flex: 1.3 },
  cell: { color: colors.textPrimary, fontSize: 14, fontWeight: '600', flex: 1, textAlign: 'right' },
  headerCell: { fontSize: fontSize.caption, fontWeight: '700', flex: 1, textAlign: 'right' },
  savingsBox: {
    marginTop: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.accentMuted,
    alignItems: 'center',
  },
  savingsValue: { color: colors.accent, fontSize: fontSize.title, fontWeight: '700' },
  taskRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 4 },
  taskStatus: { fontSize: fontSize.subtitle, fontWeight: '700', width: 18 },
  taskLabel: { color: colors.textPrimary, fontSize: 14, flex: 1 },
  taskValue: { color: colors.textSecondary, fontSize: 13 },
  footnote: { color: colors.textSecondary, fontSize: fontSize.caption, lineHeight: 17, textAlign: 'center' },
});