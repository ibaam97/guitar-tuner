import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Rect, Text as SvgText } from 'react-native-svg';

import { useThemedStyles } from '../hooks/useTheme';
import { spacing, type Theme } from '../theme';

export interface ChartPoint {
  label: string;
  value: number;
  highlight?: boolean;
}

interface MiniChartProps {
  points: readonly ChartPoint[];
  kind?: 'line' | 'bar';
  /** Optional dashed target line, e.g. a weekly goal or gate. */
  target?: number;
  accessibilityLabel: string;
  testID?: string;
}

const WIDTH = 320;
const HEIGHT = 120;
const PAD_X = 16;
const PAD_TOP = 14;
const PAD_BOTTOM = 22;

export function MiniChart({ points, kind = 'line', target, accessibilityLabel, testID }: MiniChartProps) {
  const { colors, styles } = useThemedStyles(createStyles);
  if (points.length === 0) {
    return <Text style={styles.empty}>No results yet.</Text>;
  }
  const values = points.map((point) => point.value);
  const max = Math.max(...values, target ?? 0, 1);
  const min = kind === 'bar' ? 0 : Math.min(...values, target ?? Infinity);
  const span = max - min || 1;
  const plotHeight = HEIGHT - PAD_TOP - PAD_BOTTOM;
  const step = points.length > 1 ? (WIDTH - PAD_X * 2) / (points.length - 1) : 0;
  const barWidth = Math.min(28, (WIDTH - PAD_X * 2) / points.length - 6);
  const x = (index: number) => kind === 'bar'
    ? PAD_X + ((WIDTH - PAD_X * 2) / points.length) * (index + 0.5)
    : points.length === 1 ? WIDTH / 2 : PAD_X + step * index;
  const y = (value: number) => PAD_TOP + plotHeight - ((value - min) / span) * plotHeight;
  const baseline = HEIGHT - PAD_BOTTOM;

  return (
    <View style={styles.container} testID={testID} accessible accessibilityLabel={accessibilityLabel}>
      <Svg width="100%" height={HEIGHT} viewBox={`0 0 ${WIDTH} ${HEIGHT}`}>
        <Line x1={PAD_X} y1={baseline} x2={WIDTH - PAD_X} y2={baseline} stroke={colors.border} strokeWidth={1} />
        {target !== undefined ? (
          <Line
            x1={PAD_X}
            y1={y(target)}
            x2={WIDTH - PAD_X}
            y2={y(target)}
            stroke={colors.textDim}
            strokeWidth={1}
            strokeDasharray="4 4"
          />
        ) : null}
        {kind === 'bar'
          ? points.map((point, index) => (
              <Rect
                key={`${point.label}-${index}`}
                x={x(index) - barWidth / 2}
                y={y(point.value)}
                width={barWidth}
                height={Math.max(0, baseline - y(point.value))}
                rx={3}
                fill={point.highlight ? colors.accent : colors.selection}
              />
            ))
          : (
              <>
                {points.length > 1 ? (
                  <Polyline
                    points={points.map((point, index) => `${x(index)},${y(point.value)}`).join(' ')}
                    fill="none"
                    stroke={colors.accent}
                    strokeWidth={2}
                  />
                ) : null}
                {points.map((point, index) => (
                  <Circle
                    key={`${point.label}-${index}`}
                    cx={x(index)}
                    cy={y(point.value)}
                    r={point.highlight ? 5 : 3.5}
                    fill={point.highlight ? colors.inTune : colors.accent}
                  />
                ))}
              </>
            )}
        {points.map((point, index) => (
          <SvgText
            key={`label-${point.label}-${index}`}
            x={x(index)}
            y={HEIGHT - 6}
            fill={colors.textDim}
            fontSize={9}
            textAnchor="middle"
          >
            {point.label}
          </SvgText>
        ))}
      </Svg>
    </View>
  );
}

const createStyles = ({ colors }: Theme) => StyleSheet.create({
  container: { width: '100%' },
  empty: { color: colors.textDim, fontSize: 12, paddingVertical: spacing.sm },
});
