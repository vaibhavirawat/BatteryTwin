import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ACTIVITY_ICONS } from '../components/ActivityPicker';
import Card from '../components/Card';
import DataTag from '../components/DataTag';
import ScreenContainer from '../components/ScreenContainer';
import StatRow from '../components/StatRow';
import { ACTIVITY_PROFILES, CALIBRATION_RULES } from '../constants/energyProfiles';
import { colors, fontSize, radius, spacing } from '../constants/theme';
import { usePlan } from '../context/PlanContext';
import { calibrate, DEFAULT_CALIBRATION, runCalibrationDemo } from '../services/calibrationService';
import { mostFrequentActivities } from '../services/historyService';
import { addTask } from '../services/planService';
import { clearHistory, clearObservations, loadHistory, loadObservations } from '../services/storageService';
import type { BatteryObservation, SimulationRecord } from '../types';

export default function HistoryScreen() {
  const { calibration, updateCalibration, updatePlan, mode, switchMode } = usePlan();
  const [history, setHistory] = useState<SimulationRecord[]>([]);
  const [observations, setObservations] = useState<BatteryObservation[]>([]);
  const [calibrationMessage, setCalibrationMessage] = useState<string | null>(null);
  const demoSteps = useMemo(() => runCalibrationDemo(), []);

  // Reload saved data every time this tab is opened.
  useFocusEffect(
    useCallback(() => {
      loadHistory().then(setHistory);
      loadObservations().then(setObservations);
    }, []),
  );

  const suggestions = mostFrequentActivities(history);
  const isCalibrated = calibration.sessions > 0;

  const runCalibration = async () => {
    const outcome = calibrate(calibration, observations);
    setCalibrationMessage(outcome.message);
    if (outcome.updated) await updateCalibration(outcome.state);
  };

  const addSuggestion = async (activityId: SimulationRecord['activityIds'][number]) => {
    if (mode === 'demo') await switchMode('live'); // suggestions are for your own plans
    updatePlan((plan) => addTask(plan, activityId));
    router.navigate('/planner');
  };

  return (
    <ScreenContainer title="History" subtitle="Saved simulations, routine and model calibration">
      {/* 1. Calibration status */}
      <Card title="Model calibration">
        <DataTag source="estimated" />
        <StatRow
          label="Model is using"
          value={isCalibrated ? 'Calibrated estimates' : 'Default assumptions'}
          valueColor={isCalibrated ? colors.accent : colors.info}
        />
        <StatRow label="Calibration factor" value={`× ${calibration.factor.toFixed(2)}`} />
        <StatRow label="Sessions used" value={`${calibration.sessions}`} />
        <StatRow label="Battery readings stored" value={`${observations.length}`} />
        <Text style={styles.muted}>
          Compares your real unplugged drain with the {CALIBRATION_RULES.referencePercentPerHour}%/h the model assumes,
          then nudges every live forecast by at most {CALIBRATION_RULES.maxStepPerUpdate} per update (bounds ×
          {CALIBRATION_RULES.minFactor}–×{CALIBRATION_RULES.maxFactor}). Charging periods are ignored. Demo mode always
          uses the default model. This is a bounded rule-based heuristic, not a trained ML model.
        </Text>
        {calibrationMessage ? <Text style={styles.message}>{calibrationMessage}</Text> : null}
        <View style={styles.buttonRow}>
          <SmallButton label="Update from my readings" icon="sync" onPress={runCalibration} />
          <SmallButton
            label="Reset"
            icon="refresh"
            onPress={async () => {
              await updateCalibration(DEFAULT_CALIBRATION);
              setCalibrationMessage('Calibration reset to default assumptions.');
            }}
          />
        </View>
      </Card>

      {/* 2. How calibration behaves, on a clearly labelled synthetic dataset */}
      <Card title="Calibration demo (synthetic data)">
        <DataTag source="simulated" />
        <Text style={styles.muted}>
          Three made-up unplugged sessions draining about 13–14%/h. Not real readings; shown only to illustrate the
          bounded update rule. It does not change your calibration.
        </Text>
        {demoSteps.map((step, index) => (
          <StatRow
            key={index}
            label={`Session ${index + 1}: ${step.observedPercentPerHour?.toFixed(1) ?? '—'}%/h`}
            value={`factor × ${step.state.factor.toFixed(3)}`}
          />
        ))}
      </Card>

      {/* 3. Routine suggestions from history */}
      <Card title="Your frequent activities">
        {suggestions.length === 0 ? (
          <Text style={styles.muted}>Save a few live simulations and your most-planned activities appear here.</Text>
        ) : (
          suggestions.map(({ activityId, count }) => (
            <Pressable key={activityId} onPress={() => addSuggestion(activityId)} style={styles.suggestion}>
              <Ionicons name={ACTIVITY_ICONS[activityId]} size={18} color={colors.accent} />
              <Text style={styles.suggestionText}>{ACTIVITY_PROFILES[activityId].label}</Text>
              <Text style={styles.muted}>planned {count}×</Text>
              <Ionicons name="add-circle" size={20} color={colors.accent} />
            </Pressable>
          ))
        )}
      </Card>

      {/* 4. Saved simulations */}
      <Card title={`Saved simulations (${history.length})`}>
        {history.length === 0 ? (
          <Text style={styles.muted}>Tap “Save this simulation” on the Forecast screen to keep a record here.</Text>
        ) : (
          history.map((record) => <HistoryRow key={record.id} record={record} />)
        )}
      </Card>

      {/* 5. Data controls */}
      <Card title="Stored data">
        <Text style={styles.muted}>Everything is stored only on this phone (local guest profile, no account, no server).</Text>
        <View style={styles.buttonRow}>
          <SmallButton
            label="Clear history"
            icon="trash-outline"
            onPress={async () => {
              await clearHistory();
              setHistory([]);
            }}
          />
          <SmallButton
            label="Clear readings"
            icon="trash-outline"
            onPress={async () => {
              await clearObservations();
              setObservations([]);
            }}
          />
        </View>
      </Card>
    </ScreenContainer>
  );
}

function HistoryRow({ record }: { record: SimulationRecord }) {
  const date = new Date(record.savedAt);
  const activities = record.activityIds.map((id) => ACTIVITY_PROFILES[id].label).join(' → ');
  return (
    <View style={styles.historyRow}>
      <Text style={styles.historyTitle}>
        {date.toLocaleDateString()} {date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} ·{' '}
        {record.mode === 'demo' ? 'Demo' : 'Live'} · from {record.startBatteryPercent}%
      </Text>
      <Text style={styles.muted}>{activities}</Text>
      <Text style={styles.historyResult}>
        <Text style={{ color: record.baselineFeasible ? colors.accent : colors.critical }}>
          Baseline {record.baselineFinalPercent.toFixed(1)}%
        </Text>
        {'  →  '}
        <Text style={{ color: record.optimizedFeasible ? colors.accent : colors.critical }}>
          Optimized {record.optimizedFinalPercent.toFixed(1)}%
        </Text>
        {`  (${record.recommendationCount} changes, est. ${record.savingsPercent.toFixed(1)}% saved${
          record.chargeAddedPercent ? `, +${record.chargeAddedPercent.toFixed(1)}% from charging` : ''
        }${record.postponedCount ? `, ${record.postponedCount} postponed` : ''})`}
      </Text>
    </View>
  );
}

type SmallButtonProps = { label: string; icon: keyof typeof Ionicons.glyphMap; onPress: () => void };

function SmallButton({ label, icon, onPress }: SmallButtonProps) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.smallButton, pressed && styles.pressed]}>
      <Ionicons name={icon} size={16} color={colors.accent} />
      <Text style={styles.smallButtonText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  muted: { color: colors.textSecondary, fontSize: 14, lineHeight: 20 },
  message: { color: colors.info, fontSize: 14, lineHeight: 20 },
  buttonRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xs },
  smallButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.accent,
  },
  pressed: { backgroundColor: colors.accentMuted },
  smallButtonText: { color: colors.accent, fontSize: 13, fontWeight: '600' },
  suggestion: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 6 },
  suggestionText: { color: colors.textPrimary, fontSize: fontSize.body, flex: 1 },
  historyRow: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.sm, gap: 2 },
  historyTitle: { color: colors.textPrimary, fontSize: 14, fontWeight: '600' },
  historyResult: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
});