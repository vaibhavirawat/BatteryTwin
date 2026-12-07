import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ACTIVITY_PROFILES } from '../constants/energyProfiles';
import { colors, fontSize, radius, spacing } from '../constants/theme';
import type { BrightnessLevel, NetworkCondition, PlannedTask, TaskPriority } from '../types';
import { ACTIVITY_ICONS } from './ActivityPicker';
import SegmentedControl from './SegmentedControl';
import Stepper from './Stepper';

type TaskCardProps = {
  task: PlannedTask;
  position: number; // 1-based order in the sequence
  isFirst: boolean;
  isLast: boolean;
  drainPerMinute: number; // estimated by the prediction engine
  onChange: (changes: Partial<PlannedTask>) => void;
  onMove: (direction: -1 | 1) => void;
  onRemove: () => void;
};

const PRIORITY_OPTIONS: { value: TaskPriority; label: string }[] = [
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
];
const BRIGHTNESS_OPTIONS: { value: BrightnessLevel; label: string }[] = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
];
const NETWORK_OPTIONS: { value: NetworkCondition; label: string }[] = [
  { value: 'wifi', label: 'Wi-Fi' },
  { value: 'cellular_good', label: 'Good' },
  { value: 'cellular_weak', label: 'Weak' },
  { value: 'offline', label: 'Offline' },
];

export default function TaskCard({
  task,
  position,
  isFirst,
  isLast,
  drainPerMinute,
  onChange,
  onMove,
  onRemove,
}: TaskCardProps) {
  const label = ACTIVITY_PROFILES[task.activityId].label;
  const taskEnergy = drainPerMinute * task.durationMinutes;

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.position}>{position}</Text>
        <Ionicons name={ACTIVITY_ICONS[task.activityId]} size={20} color={colors.accent} />
        <Text style={styles.title}>{label}</Text>
        <IconButton icon="chevron-up" onPress={() => onMove(-1)} disabled={isFirst} label="Move earlier" />
        <IconButton icon="chevron-down" onPress={() => onMove(1)} disabled={isLast} label="Move later" />
        <IconButton icon="trash-outline" onPress={onRemove} label="Remove" color={colors.critical} />
      </View>

      <Text style={styles.estimate}>
        Estimated {drainPerMinute.toFixed(2)}%/min · ≈{taskEnergy.toFixed(1)}% for this task
      </Text>

      <Stepper
        label="Duration"
        value={task.durationMinutes}
        onChange={(durationMinutes) => onChange({ durationMinutes })}
        step={5}
        min={5}
        max={600}
        unit="min"
      />
      <Text style={styles.fieldLabel}>Priority</Text>
      <SegmentedControl options={PRIORITY_OPTIONS} selected={task.priority} onSelect={(priority) => onChange({ priority })} />
      <Text style={styles.fieldLabel}>Screen brightness</Text>
      <SegmentedControl
        options={BRIGHTNESS_OPTIONS}
        selected={task.brightness}
        onSelect={(brightness) => onChange({ brightness })}
      />
      <Text style={styles.fieldLabel}>Network</Text>
      <SegmentedControl options={NETWORK_OPTIONS} selected={task.network} onSelect={(network) => onChange({ network })} />
    </View>
  );
}

type IconButtonProps = {
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  label: string;
  disabled?: boolean;
  color?: string;
};

function IconButton({ icon, onPress, label, disabled = false, color = colors.textSecondary }: IconButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={8}
      style={[styles.iconButton, disabled && styles.disabled]}
      accessibilityLabel={label}
    >
      <Ionicons name={icon} size={20} color={color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  position: {
    color: colors.background,
    backgroundColor: colors.accent,
    fontWeight: '700',
    fontSize: 12,
    width: 22,
    height: 22,
    borderRadius: 11,
    textAlign: 'center',
    lineHeight: 22,
    overflow: 'hidden',
  },
  title: { color: colors.textPrimary, fontSize: fontSize.subtitle, fontWeight: '600', flex: 1 },
  iconButton: { padding: 4 },
  disabled: { opacity: 0.3 },
  estimate: { color: colors.info, fontSize: fontSize.caption },
  fieldLabel: { color: colors.textSecondary, fontSize: fontSize.caption, marginTop: spacing.xs },
});