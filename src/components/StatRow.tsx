import { StyleSheet, Text, View } from 'react-native';
import { colors, fontSize } from '../constants/theme';

type StatRowProps = {
  label: string;
  value: string;
  valueColor?: string;
};

// One "label ............ value" line inside a card.
export default function StatRow({ label, value, valueColor = colors.textPrimary }: StatRowProps) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={[styles.value, { color: valueColor }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4 },
  label: { color: colors.textSecondary, fontSize: fontSize.body },
  value: { fontSize: fontSize.body, fontWeight: '600', flexShrink: 1, textAlign: 'right', marginLeft: 12 },
});