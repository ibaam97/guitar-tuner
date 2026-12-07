import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Line, Rect, Text as SvgText } from 'react-native-svg';

import { useThemedStyles } from '../hooks/useTheme';
import { spacing, type Theme, TOUCH } from '../theme';
import type { FretboardPosition } from '../practice/types';

export type FretboardNoteState = 'upcoming' | 'next' | 'played' | 'missed';
export type FretboardOverlay = 'scale' | 'chord' | 'caged' | 'arpeggio';

export interface FretboardMarker extends FretboardPosition {
  label?: string;
  degree?: string;
  root?: boolean;
  state?: FretboardNoteState;
}

export interface FretboardShape {
  label: string;
  notes: readonly FretboardMarker[];
}

interface FretboardProps {
  strings: number;
  frets?: number;
  shapes: readonly FretboardShape[];
  overlay?: FretboardOverlay;
  leftHanded?: boolean;
  showDegrees?: boolean;
  testID?: string;
}

const WIDTH = 360;
const HEIGHT = 156;
const NUT_X = 32;
const END_X = 344;
const TOP_Y = 19;
const BOTTOM_Y = 137;

function fretX(fret: number, fretCount: number, leftHanded: boolean): number {
  const fraction = (1 - 2 ** (-fret)) / (1 - 2 ** (-fretCount));
  const x = NUT_X + (END_X - NUT_X) * fraction;
  return leftHanded ? WIDTH - x : x;
}

function noteY(stringNumber: number, stringCount: number): number {
  const stringIndex = stringCount - stringNumber;
  return TOP_Y + ((BOTTOM_Y - TOP_Y) * stringIndex) / Math.max(1, stringCount - 1);
}

export function Fretboard({
  strings,
  frets = 12,
  shapes,
  overlay = 'scale',
  leftHanded = false,
  showDegrees = false,
  testID,
}: FretboardProps) {
  const { colors, styles } = useThemedStyles(createStyles);
  const [selectedShape, setSelectedShape] = useState(0);
  const shape = shapes[Math.min(selectedShape, shapes.length - 1)];
  if (!shape) return null;

  const markerColor = (marker: FretboardMarker) => {
    if (marker.state === 'next') return colors.accent;
    if (marker.state === 'played') return colors.inTune;
    if (marker.state === 'missed') return colors.far;
    if (overlay === 'chord') return colors.selection;
    if (overlay === 'caged') return colors.close;
    if (overlay === 'arpeggio') return colors.inTune;
    return colors.surfaceRaised;
  };
  const xForMarker = (fret: number) => fret === 0
    ? (leftHanded ? WIDTH - NUT_X + 8 : NUT_X - 8)
    : (fretX(fret - 0.5, frets, leftHanded));

  return (
    <View style={styles.container} testID={testID}>
      {shapes.length > 1 ? (
        <View style={styles.shapeRow} accessibilityRole="toolbar" accessibilityLabel="Fretboard shape">
          {shapes.map((item, index) => (
            <Pressable
              key={item.label}
              accessibilityRole="button"
              accessibilityState={{ selected: selectedShape === index }}
              onPress={() => setSelectedShape(index)}
              style={[styles.shapeButton, selectedShape === index && styles.shapeSelected]}
            >
              <Text style={[styles.shapeLabel, selectedShape === index && styles.shapeLabelSelected]}>
                {item.label}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <Svg
        width="100%"
        height={HEIGHT}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        accessibilityLabel={`${shape.label} fretboard`}
        testID={testID ? `${testID}-svg` : undefined}
      >
        <Rect x={NUT_X} y={TOP_Y} width={END_X - NUT_X} height={BOTTOM_Y - TOP_Y} fill={colors.surface} />
        {Array.from({ length: strings }, (_, index) => {
          const y = TOP_Y + ((BOTTOM_Y - TOP_Y) * index) / Math.max(1, strings - 1);
          return (
            <Line
              key={`string-${index}`}
              x1={leftHanded ? WIDTH - NUT_X : NUT_X}
              y1={y}
              x2={leftHanded ? WIDTH - END_X : END_X}
              y2={y}
              stroke={colors.textDim}
              strokeWidth={index < 2 ? 1.6 : 1}
            />
          );
        })}
        {Array.from({ length: frets + 1 }, (_, index) => {
          const x = fretX(index, frets, leftHanded);
          return (
            <Line
              key={`fret-${index}`}
              x1={x}
              y1={TOP_Y}
              x2={x}
              y2={BOTTOM_Y}
              stroke={index === 0 ? colors.text : colors.border}
              strokeWidth={index === 0 ? 4 : 1}
            />
          );
        })}
        {[3, 5, 7, 9, 12].filter((fret) => fret <= frets).map((fret) => (
          <Circle
            key={`inlay-${fret}`}
            cx={fretX(fret - 0.5, frets, leftHanded)}
            cy={(TOP_Y + BOTTOM_Y) / 2}
            r={fret === 12 ? 3 : 2}
            fill={colors.border}
          />
        ))}
        {shape.notes.map((marker, index) => {
          if (marker.string < 1 || marker.string > strings || marker.fret < 0 || marker.fret > frets) return null;
          const x = xForMarker(marker.fret);
          const y = noteY(marker.string, strings);
          const fill = markerColor(marker);
          const label = showDegrees ? marker.degree ?? marker.label : marker.label;
          return (
            <G key={`${marker.string}-${marker.fret}-${index}`}>
              <Circle
                cx={x}
                cy={y}
                r={marker.root ? 10 : 8}
                fill={fill}
                stroke={marker.root ? colors.text : colors.background}
                strokeWidth={marker.root ? 2 : 1}
              />
              {label ? (
                <SvgText
                  x={x}
                  y={y + 3}
                  fill={marker.state === 'next' ? colors.onAccent : colors.text}
                  fontSize={8}
                  fontWeight="bold"
                  textAnchor="middle"
                >
                  {label}
                </SvgText>
              ) : null}
            </G>
          );
        })}
      </Svg>
    </View>
  );
}

const createStyles = ({ colors, radius }: Theme) => StyleSheet.create({
  container: { width: '100%', gap: spacing.sm },
  shapeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  shapeButton: {
    minWidth: TOUCH,
    minHeight: TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  shapeSelected: { backgroundColor: colors.selection, borderColor: colors.accent },
  shapeLabel: { color: colors.textDim, fontSize: 12, fontWeight: '600' },
  shapeLabelSelected: { color: colors.accent },
});
