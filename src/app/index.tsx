import { useCallback, useEffect, useState } from 'react';
import { AppState, StyleSheet, Text } from 'react-native';
import BatteryCard from '../components/BatteryCard';
import Card from '../components/Card';
import DataTag from '../components/DataTag';
import ScreenContainer from '../components/ScreenContainer';
import StatRow from '../components/StatRow';
import { DEFAULT_ACTIVE_USE_PERCENT_PER_HOUR } from '../constants/energyProfiles';
import { colors, fontSize } from '../constants/theme';
import {
  assessRisk,
  computeDischargeTrend,
  isPluggedIn,
  readTelemetry,
  subscribeToDeviceChanges,
} from '../services/batteryService';
import { appendObservation, loadObservations } from '../services/storageService';
import type { BatteryObservation, DeviceTelemetry, NetworkKind } from '../types';
import { formatClock, formatDuration } from '../utils/format';

const REFRESH_INTERVAL_MS = 60 * 1000; // re-read telemetry every minute while open

const NETWORK_LABEL: Record<NetworkKind, string> = {
  wifi: 'Wi-Fi',
  cellular: 'Cellular',
  none: 'No connection',
  other: 'Other',
  unknown: 'Unknown',
};

export default function DashboardScreen() {
  const [telemetry, setTelemetry] = useState<DeviceTelemetry | null>(null);
  const [observations, setObservations] = useState<BatteryObservation[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  // Read the phone, then save the reading so the drain trend can be measured over time.
  const refresh = useCallback(async () => {
    const latest = await readTelemetry();
    setTelemetry(latest);
    if (latest.batteryPercent !== null) {
      const updated = await appendObservation({
        timestamp: latest.readAt,
        batteryPercent: latest.batteryPercent,
        isCharging: isPluggedIn(latest.chargingStatus),
      });
      setObservations(updated);
    }
  }, []);

  useEffect(() => {
        // Load saved readings first, then take a fresh one.
        loadObservations().then(setObservations).then(refresh);

    const unsubscribeDevice = subscribeToDeviceChanges(refresh); // instant updates on change
    const timer = setInterval(refresh, REFRESH_INTERVAL_MS); // periodic readings
    const appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh(); // new reading when the app returns to the foreground
    });

    // Cleanup when the screen unmounts, to avoid duplicate listeners.
    return () => {
      unsubscribeDevice();
      clearInterval(timer);
      appStateSub.remove();
    };
  }, [refresh]);

  const onPullToRefresh = async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  };

  if (!telemetry) {
    return (
      <ScreenContainer title="BatteryTwin" subtitle="Your Battery's Future, Predicted.">
        <Text style={styles.muted}>Reading device telemetry…</Text>
      </ScreenContainer>
    );
  }

  const risk = assessRisk(telemetry.batteryPercent, telemetry.chargingStatus);
  const trend = computeDischargeTrend(observations);
  const pluggedIn = isPluggedIn(telemetry.chargingStatus);

  // Endurance: prefer the MEASURED trend; otherwise fall back to the documented default assumption.
  const drainPerHour = trend.status === 'ready' ? trend.percentPerHour : DEFAULT_ACTIVE_USE_PERCENT_PER_HOUR;
  const enduranceHours = telemetry.batteryPercent !== null ? telemetry.batteryPercent / drainPerHour : null;

  return (
    <ScreenContainer
      title="BatteryTwin"
      subtitle="Your Battery's Future, Predicted."
      refreshing={refreshing}
      onRefresh={onPullToRefresh}
    >
      <BatteryCard
        batteryAvailable={telemetry.batteryAvailable}
        batteryPercent={telemetry.batteryPercent}
        chargingStatus={telemetry.chargingStatus}
        lowPowerMode={telemetry.lowPowerMode}
        risk={risk}
      />

      <Card title="Estimated endurance">
        <DataTag source="estimated" />
        {enduranceHours === null ? (
          <Text style={styles.muted}>Needs a battery reading.</Text>
        ) : pluggedIn ? (
          <Text style={styles.muted}>Plugged in: endurance is estimated once you unplug.</Text>
        ) : (
          <>
            <Text style={styles.bigValue}>≈ {formatDuration(enduranceHours)}</Text>
            <Text style={styles.muted}>
              {trend.status === 'ready'
                ? `Based on your measured drain of ${trend.percentPerHour.toFixed(1)}%/h.`
                : `Based on the default assumption of ${DEFAULT_ACTIVE_USE_PERCENT_PER_HOUR}%/h for active use. Updates when enough real readings exist.`}
            </Text>
          </>
        )}
      </Card>

      <Card title="Drain trend">
        <DataTag source="measured" />
        {trend.status === 'ready' ? (
          <>
            <Text style={styles.bigValue}>−{trend.percentPerHour.toFixed(1)}%/h</Text>
            <Text style={styles.muted}>
              From {trend.sampleCount} unplugged readings over {Math.round(trend.windowMinutes)} min.
            </Text>
          </>
        ) : (
          <Text style={styles.muted}>{trend.reason}. Readings are saved every few minutes while the app is open.</Text>
        )}
      </Card>

      <Card title="Network">
        <DataTag source="live" />
        <StatRow label="Connection" value={NETWORK_LABEL[telemetry.network.kind]} />
        <StatRow
          label="Connected"
          value={telemetry.network.isConnected === null ? 'Unknown' : telemetry.network.isConnected ? 'Yes' : 'No'}
        />
      </Card>

      <Card title="Device">
        <DataTag source="live" />
        <StatRow label="Model" value={telemetry.device.modelName} />
        <StatRow label="OS" value={`${telemetry.device.osName} ${telemetry.device.osVersion}`.trim()} />
        <StatRow label="Type" value={telemetry.device.isPhysicalDevice ? 'Physical device' : 'Simulator / emulator'} />
      </Card>

      <Text style={styles.footer}>
        Last updated {formatClock(telemetry.readAt)} · {observations.length} readings stored · Pull down to refresh
      </Text>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  bigValue: { color: colors.textPrimary, fontSize: fontSize.title, fontWeight: '700' },
  muted: { color: colors.textSecondary, fontSize: fontSize.body, lineHeight: 21 },
  footer: { color: colors.textSecondary, fontSize: fontSize.caption, textAlign: 'center' },
});