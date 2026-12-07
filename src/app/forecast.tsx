import { StyleSheet, Text } from 'react-native';
import Card from '../components/Card';
import ScreenContainer from '../components/ScreenContainer';
import { colors, fontSize } from '../constants/theme';

// planner.tsx  -> name PlannerScreen,  title "Plan",     phase "Phase 4"
// forecast.tsx -> name ForecastScreen, title "Forecast", phase "Phase 5"
// history.tsx  -> name HistoryScreen,  title "History",  phase "Phase 6"
export default function PlannerScreen() {
  return (
    <ScreenContainer title="Forecast" subtitle="Upcoming workload">
      <Card title="Coming next">
        <Text style={styles.body}>This screen is built in Phase 5.</Text>
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  body: { color: colors.textSecondary, fontSize: fontSize.body },
});