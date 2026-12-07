import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { colors } from '../constants/theme';
import { PlanProvider } from '../context/PlanContext';

type IconName = keyof typeof Ionicons.glyphMap;

// Returns the function the tab bar calls to draw each icon.
// We pick the color ourselves: green when the tab is selected, grey otherwise.
function tabIcon(name: IconName) {
  // A named function gives React DevTools (and the linter) a readable component name.
  return function TabBarIcon({ focused, size }: { focused: boolean; size: number }) {
    return <Ionicons name={name} size={size} color={focused ? colors.accent : colors.textSecondary} />;
  };
}

export default function RootLayout() {
  return (
    // PlanProvider shares the workload plan between the Plan and Forecast tabs.
    <PlanProvider>
      <StatusBar style="light" />
      <Tabs
        screenOptions={{
          headerShown: false, // each screen draws its own title via ScreenContainer
          tabBarActiveTintColor: colors.accent,
          tabBarInactiveTintColor: colors.textSecondary,
          tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        }}
      >
        <Tabs.Screen name="index" options={{ title: 'Dashboard', tabBarIcon: tabIcon('battery-half') }} />
        <Tabs.Screen name="planner" options={{ title: 'Plan', tabBarIcon: tabIcon('list') }} />
        <Tabs.Screen name="forecast" options={{ title: 'Forecast', tabBarIcon: tabIcon('analytics') }} />
        <Tabs.Screen name="history" options={{ title: 'History', tabBarIcon: tabIcon('time') }} />
      </Tabs>
    </PlanProvider>
  );
}