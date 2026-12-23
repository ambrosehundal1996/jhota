import type { JourneyPoint, LocalDate } from '@jota/domain';
import React, { useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { AppText } from '../../components';
import { useReduceMotion } from '../../hooks/useReduceMotion';
import { haptic } from '../../services/haptics';
import { colors } from '../../theme';
import { formatShortDay } from '../../utils/format';

const HEIGHT = 148;
const PAD_X = 8;
const PAD_Y = 12;

interface Props {
  points: JourneyPoint[];
  selected: LocalDate | null;
  onSelect: (date: LocalDate) => void;
  unit?: 'g' | 'kcal';
}

function runs(xs: number[], ys: number[], tracked: boolean[], bottom: number): { line: string; area: string } {
  let line = '';
  let area = '';
  let index = 0;
  while (index < xs.length) {
    if (!tracked[index]) {
      index += 1;
      continue;
    }
    const start = index;
    let segment = `M${xs[index]!.toFixed(1)} ${ys[index]!.toFixed(1)} `;
    index += 1;
    while (index < xs.length && tracked[index]) {
      segment += `L${xs[index]!.toFixed(1)} ${ys[index]!.toFixed(1)} `;
      index += 1;
    }
    const end = index - 1;
    line += segment;
    area += `${segment}L${xs[end]!.toFixed(1)} ${bottom.toFixed(1)} L${xs[start]!.toFixed(1)} ${bottom.toFixed(1)} Z `;
  }
  return { line: line.trim(), area: area.trim() };
}

export function TrendChart({ points, selected, onSelect, unit = 'g' }: Props) {
  const reduceMotion = useReduceMotion();
  const [width, setWidth] = useState(0);
  const lastIndex = useRef<number | null>(null);
  const trackedTotals = points.filter(point => point.tracked).map(point => point.total);
  const goalCeiling = Math.max(0, ...points.map(point => point.goalMax));
  const top = Math.max(goalCeiling, ...trackedTotals, 1) * 1.12;
  const innerW = Math.max(0, width - PAD_X * 2);
  const innerH = HEIGHT - PAD_Y * 2;
  const last = Math.max(points.length - 1, 1);

  const geometry = useMemo(() => {
    if (!(innerW > 0) || !points.length) return null;
    const xs = points.map((_, index) => PAD_X + (index / last) * innerW);
    const ys = points.map(point => PAD_Y + innerH - ((point.tracked ? point.total : 0) / top) * innerH);
    const tracked = points.map(point => point.tracked);
    const bands: { x: number; width: number; y: number; height: number }[] = [];
    let index = 0;
    while (index < points.length) {
      const point = points[index]!;
      let end = index + 1;
      while (
        end < points.length &&
        points[end]?.goalMin === point.goalMin &&
        points[end]?.goalMax === point.goalMax
      ) {
        end += 1;
      }
      const minY = PAD_Y + innerH - (point.goalMin / top) * innerH;
      const maxY = PAD_Y + innerH - (point.goalMax / top) * innerH;
      const x = xs[index] ?? PAD_X;
      const endX = xs[end - 1] ?? x;
      bands.push({
        x,
        width: Math.max(4, endX - x + (end < points.length ? (xs[end]! - endX) / 2 : 8)),
        y: maxY,
        height: Math.max(4, minY - maxY),
      });
      index = end;
    }
    return { xs, ys, tracked, bands, ...runs(xs, ys, tracked, PAD_Y + innerH) };
  }, [innerH, innerW, last, points, top]);

  const selectedPoint = points.find(point => point.date === selected) ?? points.filter(point => point.tracked).at(-1) ?? null;

  const pick = (x: number) => {
    if (!points.length || !(innerW > 0)) return;
    const t = Math.min(1, Math.max(0, (x - PAD_X) / innerW));
    const index = Math.round(t * last);
    if (index === lastIndex.current) return;
    lastIndex.current = index;
    const point = points[index];
    if (!point) return;
    haptic('selection');
    onSelect(point.date);
  };

  return (
    <Animated.View
      entering={reduceMotion ? undefined : FadeIn.duration(240)}
      style={styles.wrap}
      onLayout={event => setWidth(event.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderGrant={event => pick(event.nativeEvent.locationX)}
      onResponderMove={event => pick(event.nativeEvent.locationX)}
      accessibilityRole="adjustable"
      accessibilityLabel={unit === 'kcal' ? 'Calorie trend chart. Gaps are days without complete calorie info.' : 'Protein trend chart. Gaps are days you did not log.'}
      accessibilityValue={{
        text: selectedPoint
          ? `${formatShortDay(selectedPoint.date)}, ${selectedPoint.tracked ? `${Math.round(selectedPoint.total)} ${unit === 'kcal' ? 'kcal' : 'grams'}` : 'nothing logged'}`
          : 'No logged days',
      }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={event => {
        const index = points.findIndex(point => point.date === selectedPoint?.date);
        const next = event.nativeEvent.actionName === 'increment' ? index + 1 : index - 1;
        const point = points[Math.min(points.length - 1, Math.max(0, next))];
        if (point) onSelect(point.date);
      }}
    >
      {width > 0 && geometry ? (
        <Svg width={width} height={HEIGHT}>
          {geometry.bands.map((band, index) => (
            <Rect key={index} x={band.x} y={band.y} width={band.width} height={band.height} fill={colors.accentTint} rx={4} />
          ))}
          {geometry.area ? <Path d={geometry.area} fill={colors.hero} opacity={0.12} /> : null}
          {geometry.line ? (
            <Path d={geometry.line} stroke={colors.hero} strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          ) : null}
          {selectedPoint?.tracked
            ? (() => {
                const index = points.findIndex(point => point.date === selectedPoint.date);
                const cx = geometry.xs[index];
                const cy = geometry.ys[index];
                if (cx === undefined || cy === undefined) return null;
                return <Circle cx={cx} cy={cy} r={5} fill={colors.hero} stroke={colors.background} strokeWidth={2} />;
              })()
            : null}
        </Svg>
      ) : (
        <View style={{ height: HEIGHT }} />
      )}
      <View style={styles.axis}>
        <AppText variant="caption" tone="tertiary">
          {points[0] ? formatShortDay(points[0].date) : ''}
        </AppText>
        <AppText variant="caption" tone="tertiary">
          {points.at(-1) ? formatShortDay(points.at(-1)!.date) : ''}
        </AppText>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 8 },
  axis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
});
