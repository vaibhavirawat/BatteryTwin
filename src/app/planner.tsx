import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import ActivityPicker from '../components/ActivityPicker';
import Card from '../components/Card';
import DataTag from '../components/DataTag';
import ScreenContainer from '../components/ScreenContainer';
import SegmentedControl from '../components/SegmentedControl';
import StatRow from '../components/StatRow';
import Stepper from '../components/Stepper';
import TaskCard from '../components/TaskCard';
import { DEFAULT_CHARGE_RATE_PERCENT_PER_MINUTE } from '../constants/energyProfiles';
import { colors, fontSize, radius, spacing } from '../constants/theme';
import { usePlan, type PlanMode } from '../context/PlanContext';
import { addTask, moveTask, removeTask, totalPlanMinutes, updateTask } from '../services/planService';
import { estimateDrainPerMinute, simulateWorkload } from '../services/predictionEngine';
import { formatDuration } from '../utils/format';

const MODE_OPTIONS: { value: PlanMode; label: string }[] = [
  { value: 'live', label: 'Live battery' },
  { value: 'demo', label: 'Demo scenario' },
];

export default function PlannerScreen() {
  const { plan, mode, startSource, updatePlan, switchMode, refreshLiveBattery } = usePlan();

  // Live mode: re-read the real battery every time this screen opens (the button below still forces a re-read).
  useFocusEffect(
    useCallback(() => {
      if (mode === 'live') refreshLiveBattery();
    }, [mode, refreshLiveBattery]),
  );

  // Re-run the digital twin whenever the plan changes (useMemo avoids recomputing on unrelated renders).
  const forecast = useMemo(() => simulateWorkload(plan), [plan]);
  const totalMinutes = totalPlanMinutes(plan);
  const chargingWindow = plan.chargingWindow;

  return (
    <ScreenContainer title="Plan" subtitle="What do you need your phone for before the next charger?">
      {/* 1. Mode and starting battery */}
      <Card title="Starting point">
        <SegmentedControl options={MODE_OPTIONS} selected={mode} onSelect={(next) => switchMode(next)} />
        {mode === 'demo' ? (
          <>
            <DataTag source="simulated" />
            <Text style={styles.muted}>
              Demo mode: a fixed, reproducible scenario (navigation 45 min → camera 15 min → video 30 min, no charging).
              It uses the same prediction engine as live mode.
            </Text>
            <Stepper
              label="Demo battery level"
              value={plan.startBatteryPercent}
              onChange={(startBatteryPercent) => updatePlan((p) => ({ ...p, startBatteryPercent }))}
              step={5}
              min={0}
              max={100}
              unit="%"
            />
          </>
        ) : (
          <>
            <DataTag source={startSource === 'live' ? 'live' : 'estimated'} />
            <StatRow label="Current battery" value={`${plan.startBatteryPercent}%`} />
            {startSource === 'fallback' ? (
              <Text style={styles.warning}>
                This device does not report battery level, so a 50% placeholder is used. Switch to Demo for a full
                walkthrough.
              </Text>
            ) : null}
            <Pressable onPress={refreshLiveBattery} style={styles.linkButton}>
              <Ionicons name="refresh" size={16} color={colors.accent} />
              <Text style={styles.linkText}>Re-read battery</Text>
            </Pressable>
          </>
        )}
      </Card>

      {/* 2. Plan-wide settings */}
      <Card title="Settings">
        <Stepper
          label="Minimum reserve"
          value={plan.reservePercent}
          onChange={(reservePercent) => updatePlan((p) => ({ ...p, reservePercent }))}
          step={5}
          min={0}
          max={50}
          unit="%"
        />
        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>Low Power Mode is on</Text>
          <Switch
            value={plan.lowPowerMode}
            onValueChange={(lowPowerMode) => updatePlan((p) => ({ ...p, lowPowerMode }))}
            trackColor={{ true: colors.accent, false: colors.border }}
          />
        </View>
        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>Charging opportunity during plan</Text>
          <Switch
            value={chargingWindow !== null}
            onValueChange={(enabled) =>
              updatePlan((p) => ({
                ...p,
                chargingWindow: enabled
                  ? { startMinute: 30, durationMinutes: 15, ratePercentPerMinute: DEFAULT_CHARGE_RATE_PERCENT_PER_MINUTE }
                  : null,
              }))
            }
            trackColor={{ true: colors.accent, false: colors.border }}
          />
        </View>
        {chargingWindow ? (
          <>
            <Stepper
              label="Charger starts after"
              value={chargingWindow.startMinute}
              onChange={(startMinute) =>
                updatePlan((p) => ({ ...p, chargingWindow: p.chargingWindow && { ...p.chargingWindow, startMinute } }))
              }
              step={5}
              min={0}
              max={600}
              unit="min"
            />
            <Stepper
              label="Charging for"
              value={chargingWindow.durationMinutes}
              onChange={(durationMinutes) =>
                updatePlan((p) => ({ ...p, chargingWindow: p.chargingWindow && { ...p.chargingWindow, durationMinutes } }))
              }
              step={5}
              min={5}
              max={240}
              unit="min"
            />
            <Text style={styles.muted}>
              Assumes {DEFAULT_CHARGE_RATE_PERCENT_PER_MINUTE}%/min charging while your activities continue.
            </Text>
          </>
        ) : (
          <Text style={styles.muted}>Without a charger, the plan must last on battery alone until it ends.</Text>
        )}
      </Card>

      {/* 3. Add activities */}
      <Card title="Add activity">
        <ActivityPicker onAdd={(activityId) => updatePlan((p) => addTask(p, activityId))} />
        {plan.tasks.length > 0 ? (
          <Pressable onPress={() => updatePlan((p) => ({ ...p, tasks: [] }))} style={styles.linkButton}>
            <Ionicons name="trash-outline" size={16} color={colors.critical} />
            <Text style={[styles.linkText, { color: colors.critical }]}>Clear all activities</Text>
          </Pressable>
        ) : null}   
      </Card>

      {/* 4. The task sequence */}
      {plan.tasks.length === 0 ? (
        <Card title="Your workload">
          <Text style={styles.muted}>No activities yet. Tap one above, or switch to Demo scenario.</Text>
        </Card>
      ) : (
        plan.tasks.map((task, index) => (
          <TaskCard
            key={task.id}
            task={task}
            position={index + 1}
            isFirst={index === 0}
            isLast={index === plan.tasks.length - 1}
            drainPerMinute={estimateDrainPerMinute(task, plan).total}
            onChange={(changes) => updatePlan((p) => updateTask(p, task.id, changes))}
            onMove={(direction) => updatePlan((p) => moveTask(p, task.id, direction))}
            onRemove={() => updatePlan((p) => removeTask(p, task.id))}
          />
        ))
      )}

      {/* 5. Instant prediction summary */}
      <Card title="Quick prediction">
        <DataTag source={mode === 'demo' ? 'simulated' : 'estimated'} />
        <StatRow label="Plan length" value={totalMinutes > 0 ? formatDuration(totalMinutes / 60) : '—'} />
        <StatRow label="Predicted battery at end" value={`${forecast.finalBatteryPercent.toFixed(1)}%`} />
        <StatRow
          label="Completes all tasks"
          value={forecast.completesAllTasks ? 'Yes' : `No, dies at ${Math.round(forecast.depletedAtMinute ?? 0)} min`}
          valueColor={forecast.completesAllTasks ? colors.accent : colors.critical}
        />
        <StatRow
          label={`Stays above ${plan.reservePercent}% reserve`}
          value={forecast.meetsReserve ? 'Yes' : `No, crosses at ${Math.round(forecast.reserveCrossedAtMinute ?? 0)} min`}
          valueColor={forecast.meetsReserve ? colors.accent : colors.warning}
        />
        <Pressable
          onPress={() => router.navigate('/forecast')}
          disabled={plan.tasks.length === 0}
          style={[styles.primaryButton, plan.tasks.length === 0 && styles.disabled]}
        >
          <Text style={styles.primaryButtonText}>See forecast & optimization</Text>
          <Ionicons name="arrow-forward" size={18} color={colors.background} />
        </Pressable>
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  muted: { color: colors.textSecondary, fontSize: fontSize.body, lineHeight: 21 },
  warning: { color: colors.warning, fontSize: fontSize.body, lineHeight: 21 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 2 },
  switchLabel: { color: colors.textSecondary, fontSize: fontSize.body, flexShrink: 1 },
  linkButton: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: 4 },
  linkText: { color: colors.accent, fontSize: fontSize.body, fontWeight: '600' },
  primaryButton: {
    marginTop: spacing.sm,
    backgroundColor: colors.accent,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.sm,
  },
  primaryButtonText: { color: colors.background, fontSize: fontSize.body, fontWeight: '700' },
  disabled: { opacity: 0.4 },
});