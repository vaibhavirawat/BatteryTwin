import { StyleSheet, Text, View } from 'react-native';
// The default export of react-native-svg is the drawing canvas; we call it RingCanvas here.
import RingCanvas, { Circle } from 'react-native-svg';
import { colors, fontSize, spacing } from '../constants/theme';
import type { ChargingStatus, RiskLevel } from '../types';
import Card from './Card';
import DataTag from './DataTag';
import StatRow from './StatRow';

type BatteryCardProps = {
  batteryAvailable: boolean;
  batteryPercent: number | null;
  chargingStatus: ChargingStatus;
  lowPowerMode: boolean | null;
  risk: RiskLevel;
};

const RISK_DISPLAY: Record<RiskLevel, { label: string; color: string }> = {
  charging: { label: 'Charging', color: colors.accent },
  healthy: { label: 'Healthy', color: colors.accent },
  watch: { label: 'Watch', color: colors.warning },
  critical: { label: 'Critical', color: colors.critical },
  unknown: { label: 'Unknown', color: colors.textSecondary },
};

const CHARGING_LABEL: Record<ChargingStatus, string> = {
  charging: 'Charging',
  full: 'Full (plugged in)',
  discharging: 'On battery',
  not_charging: 'Plugged in, not charging',
  unknown: 'Unknown',
};

// Ring gauge geometry
const RING_SIZE = 168;
const STROKE_WIDTH = 14;
const RADIUS = (RING_SIZE - STROKE_WIDTH) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export default function BatteryCard({
  batteryAvailable,
  batteryPercent,
  chargingStatus,
  lowPowerMode,
  risk,
}: BatteryCardProps) {
  const riskDisplay = RISK_DISPLAY[risk];

  if (!batteryAvailable || batteryPercent === null) {
    return (
      <Card title="Battery">
        <DataTag source="live" />
        <Text style={styles.unavailableTitle}>Battery data unavailable</Text>
        <Text style={styles.unavailableBody}>
          This device or simulator does not report battery information (the iOS Simulator never does). Use a
          physical phone, or the Demo scenario in the Plan tab.
        </Text>
      </Card>
    );
  }

  // strokeDashoffset hides the part of the ring that represents the missing charge.
  const filledFraction = Math.min(Math.max(batteryPercent / 100, 0), 1);
  const dashOffset = CIRCUMFERENCE * (1 - filledFraction);

  return (
    <Card title="Battery">
      <DataTag source="live" />
      <View style={styles.ringWrapper}>
        <RingCanvas width={RING_SIZE} height={RING_SIZE}>
          <Circle
            cx={RING_SIZE / 2}
            cy={RING_SIZE / 2}
            r={RADIUS}
            stroke={colors.border}
            strokeWidth={STROKE_WIDTH}
            fill="none"
          />
          <Circle
            cx={RING_SIZE / 2}
            cy={RING_SIZE / 2}
            r={RADIUS}
            stroke={riskDisplay.color}
            strokeWidth={STROKE_WIDTH}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${CIRCUMFERENCE} ${CIRCUMFERENCE}`}
            strokeDashoffset={dashOffset}
            // Start the ring at 12 o'clock instead of 3 o'clock.
            rotation={-90}
            origin={`${RING_SIZE / 2}, ${RING_SIZE / 2}`}
          />
        </RingCanvas>
        <View style={styles.ringCenter}>
          <Text style={styles.percent}>{batteryPercent}%</Text>
          <Text style={[styles.riskLabel, { color: riskDisplay.color }]}>{riskDisplay.label}</Text>
        </View>
      </View>
      <StatRow label="Power source" value={CHARGING_LABEL[chargingStatus]} />
      <StatRow
        label="Low Power Mode"
        value={lowPowerMode === null ? 'Unknown' : lowPowerMode ? 'On' : 'Off'}
        valueColor={lowPowerMode ? colors.warning : colors.textPrimary}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  ringWrapper: { alignItems: 'center', justifyContent: 'center', marginVertical: spacing.md },
  ringCenter: { position: 'absolute', alignItems: 'center' },
  percent: { color: colors.textPrimary, fontSize: fontSize.display, fontWeight: '700' },
  riskLabel: { fontSize: fontSize.body, fontWeight: '600', marginTop: 2 },
  unavailableTitle: { color: colors.textPrimary, fontSize: fontSize.subtitle, fontWeight: '600' },
  unavailableBody: { color: colors.textSecondary, fontSize: fontSize.body, lineHeight: 21 },
});