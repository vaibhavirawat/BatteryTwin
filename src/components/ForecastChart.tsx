import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
// The default export of react-native-svg is the drawing canvas; we call it ChartCanvas here.
import ChartCanvas, { Line, Polyline, Text as ChartLabel } from 'react-native-svg';
import { colors, fontSize, spacing } from '../constants/theme';
import type { ForecastPoint } from '../types';

type ForecastChartProps = {
  baseline: ForecastPoint[];
  optimized: ForecastPoint[];
  reservePercent: number;
};

const CHART_HEIGHT = 200;
const PADDING = { top: 10, right: 10, bottom: 24, left: 34 }; // room for axis labels

// Line chart: battery % (y) over plan minutes (x). Red = baseline, green = BatteryTwin optimized.
export default function ForecastChart({ baseline, optimized, reservePercent }: ForecastChartProps) {
  const { width: screenWidth } = useWindowDimensions();
  const chartWidth = screenWidth - spacing.lg * 4; // screen padding + card padding
  const plotWidth = chartWidth - PADDING.left - PADDING.right;
  const plotHeight = CHART_HEIGHT - PADDING.top - PADDING.bottom;

  const maxMinute = Math.max(1, baseline[baseline.length - 1]?.minute ?? 0, optimized[optimized.length - 1]?.minute ?? 0);

  // Convert data values into pixel positions.
  const x = (minute: number) => PADDING.left + (minute / maxMinute) * plotWidth;
  const y = (percent: number) => PADDING.top + (1 - percent / 100) * plotHeight;
  const toPolyline = (points: ForecastPoint[]) => points.map((p) => `${x(p.minute)},${y(p.batteryPercent)}`).join(' ');

  const gridPercents = [0, 25, 50, 75, 100];

  return (
    <View>
      <ChartCanvas width={chartWidth} height={CHART_HEIGHT}>
        {/* Horizontal grid lines with % labels */}
        {gridPercents.map((percent) => (
          <Line
            key={`grid-${percent}`}
            x1={PADDING.left}
            x2={PADDING.left + plotWidth}
            y1={y(percent)}
            y2={y(percent)}
            stroke={colors.border}
            strokeWidth={1}
          />
        ))}
        {gridPercents.map((percent) => (
          <ChartLabel
            key={`label-${percent}`}
            x={PADDING.left - 6}
            y={y(percent) + 4}
            fontSize={10}
            fill={colors.textSecondary}
            textAnchor="end"
          >
            {`${percent}%`}
          </ChartLabel>
        ))}

        {/* Dashed reserve threshold */}
        <Line
          x1={PADDING.left}
          x2={PADDING.left + plotWidth}
          y1={y(reservePercent)}
          y2={y(reservePercent)}
          stroke={colors.warning}
          strokeWidth={1.5}
          strokeDasharray="6 4"
        />

        {/* Forecast lines */}
        <Polyline points={toPolyline(baseline)} fill="none" stroke={colors.critical} strokeWidth={2.5} />
        <Polyline points={toPolyline(optimized)} fill="none" stroke={colors.accent} strokeWidth={2.5} />

        {/* X axis labels: start and end of plan */}
        <ChartLabel x={PADDING.left} y={CHART_HEIGHT - 6} fontSize={10} fill={colors.textSecondary}>
          0 min
        </ChartLabel>
        <ChartLabel
          x={PADDING.left + plotWidth}
          y={CHART_HEIGHT - 6}
          fontSize={10}
          fill={colors.textSecondary}
          textAnchor="end"
        >
          {`${maxMinute} min`}
        </ChartLabel>
      </ChartCanvas>

      <View style={styles.legend}>
        <LegendItem color={colors.critical} label="Baseline (no changes)" />
        <LegendItem color={colors.accent} label="BatteryTwin optimized" />
        <LegendItem color={colors.warning} label={`Reserve ${reservePercent}%`} dashed />
      </View>
    </View>
  );
}

function LegendItem({ color, label, dashed = false }: { color: string; label: string; dashed?: boolean }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendSwatch, { backgroundColor: dashed ? 'transparent' : color, borderColor: color }]} />
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, marginTop: spacing.sm },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendSwatch: { width: 14, height: 4, borderRadius: 2, borderWidth: 1, borderStyle: 'dashed' },
  legendText: { color: colors.textSecondary, fontSize: fontSize.caption },
});