import { StyleSheet, Text } from 'react-native';
import Card from '../components/Card';
import ScreenContainer from '../components/ScreenContainer';
import { colors, fontSize } from '../constants/theme';

export default function DashboardScreen() {
  return (
    <ScreenContainer title="BatteryTwin" subtitle="Your Battery's Future, Predicted.">
      <Card title="Setup check">
        <Text style={styles.ok}>Navigation and theme are working.</Text>
        <Text style={styles.body}>Live battery telemetry is added in Phase 2.</Text>
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  ok: { color: colors.accent, fontSize: fontSize.subtitle, fontWeight: '600' },
  body: { color: colors.textSecondary, fontSize: fontSize.body },
});