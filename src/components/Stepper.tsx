import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fontSize, radius, spacing } from '../constants/theme';

type StepperProps = {
  label: string;
  value: number;
  onChange: (value: number) => void;
  step: number;
  min: number;
  max: number;
  unit: string; // e.g. "min" or "%"
};

// "Label   [ − ]  30 min  [ + ]" — avoids keyboard input, so values are always valid numbers.
export default function Stepper({ label, value, onChange, step, min, max, unit }: StepperProps) {
  const change = (delta: number) => onChange(Math.min(max, Math.max(min, value + delta)));

  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.controls}>
        <Pressable
          onPress={() => change(-step)}
          disabled={value <= min}
          style={[styles.button, value <= min && styles.disabled]}
          accessibilityLabel={`Decrease ${label}`}
        >
          <Ionicons name="remove" size={18} color={colors.textPrimary} />
        </Pressable>
        <Text style={styles.value}>
          {value} {unit}
        </Text>
        <Pressable
          onPress={() => change(step)}
          disabled={value >= max}
          style={[styles.button, value >= max && styles.disabled]}
          accessibilityLabel={`Increase ${label}`}
        >
          <Ionicons name="add" size={18} color={colors.textPrimary} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 2 },
  label: { color: colors.textSecondary, fontSize: fontSize.body, flexShrink: 1 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  button: {
    width: 34,
    height: 34,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.35 },
  value: { color: colors.textPrimary, fontSize: fontSize.body, fontWeight: '700', minWidth: 64, textAlign: 'center' },
});