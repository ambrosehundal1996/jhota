import type { LocalDate, ProgressDay } from '@jota/domain';
import { compareLocalDates } from '@jota/domain';
import React, { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { AppText } from '../../components';
import { useReduceMotion } from '../../hooks/useReduceMotion';
import { haptic } from '../../services/haptics';
import { colors, radii, spacing } from '../../theme';
import { formatShortDay, weekdayInitial } from '../../utils/format';

const VALUE_H = 16;
const LABEL_H = 24;

interface Props {
  days: ProgressDay[];
  today: LocalDate;
  selected: LocalDate | null;
  onSelect: (date: LocalDate) => void;
  height?: number;
  metric?: 'protein' | 'calories';
}

function Bar({
  height,
  reached,
  tracked,
  today,
  future,
  calorie,
}: {
  height: number;
  reached: boolean;
  tracked: boolean;
  today: boolean;
  future: boolean;
  calorie?: boolean;
}) {
  const reduceMotion = useReduceMotion();
  const grow = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    grow.value = reduceMotion ? 1 : 0;
    grow.value = withTiming(1, { duration: reduceMotion ? 0 : 480, easing: Easing.out(Easing.cubic) });
  }, [height, reduceMotion, grow]);

  const style = useAnimatedStyle(() => ({ height: Math.max(future || !tracked ? 4 : 2, height * grow.value) }));

  return (
    <Animated.View
      style={[
        styles.bar,
        style,
        future ? styles.barFuture : reached ? (calorie ? styles.barCalorie : styles.barReached) : tracked ? (calorie ? styles.barCalorieSoft : styles.barTracked) : styles.barEmpty,
        today && styles.barToday,
      ]}
    />
  );
}

export function WeekChart({ days, today, selected, onSelect, height = 168, metric = 'protein' }: Props) {
  const width = useRef(0);
  const lastIndex = useRef<number | null>(null);
  const trackedMax = Math.max(0, ...days.filter(day => day.tracked).map(day => day.total));
  const range = days[days.length - 1];
  const uniform = days.every(day => day.goalMin === days[0]?.goalMin && day.goalMax === days[0]?.goalMax);
  const goalMin = range?.goalMin ?? 0;
  const goalMax = range?.goalMax ?? goalMin;
  const top = Math.max(goalMax, trackedMax, 1) * 1.15;
  const minY = (goalMin / top) * height;
  const maxY = (goalMax / top) * height;
  const zoneHeight = Math.max(4, maxY - minY);

  const pick = (x: number) => {
    const usable = Math.max(1, width.current - 36);
    const index = Math.min(days.length - 1, Math.max(0, Math.floor((x / usable) * days.length)));
    const day = days[index];
    if (!day || index === lastIndex.current) return;
    lastIndex.current = index;
    haptic('selection');
    onSelect(day.date);
  };

  return (
    <View
      style={[styles.wrap, { height: height + LABEL_H + VALUE_H }]}
      onLayout={event => {
        width.current = event.nativeEvent.layout.width;
      }}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderGrant={event => pick(event.nativeEvent.locationX)}
      onResponderMove={event => pick(event.nativeEvent.locationX)}
      accessibilityRole="adjustable"
      accessibilityLabel={metric === 'calories' ? 'Last 7 days calorie chart' : 'Last 7 days protein chart'}
      accessibilityValue={{
        text: (() => {
          const day = days.find(item => item.date === selected) ?? days[days.length - 1];
          if (!day) return 'No days';
          const unit = metric === 'calories' ? 'kcal' : 'grams';
          const status = day.date === today ? 'in progress' : day.reached ? 'goal reached' : day.tracked ? 'logged' : 'nothing logged';
          return `${formatShortDay(day.date)}, ${day.tracked ? `${Math.round(day.total)} ${unit}` : 'nothing logged'}, ${status}`;
        })(),
      }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={event => {
        const index = Math.max(0, days.findIndex(day => day.date === selected));
        const next = event.nativeEvent.actionName === 'increment' ? index + 1 : index - 1;
        const day = days[Math.min(days.length - 1, Math.max(0, next))];
        if (day) onSelect(day.date);
      }}
    >
      {uniform && goalMin > 0 ? (
        <View pointerEvents="none" style={[styles.zone, { bottom: minY + LABEL_H, height: zoneHeight }]} />
      ) : null}
      {uniform && goalMin > 0 ? (
        <View style={[styles.goalLine, { bottom: minY + LABEL_H }]} pointerEvents="none">
          <View style={styles.dash} />
          <AppText variant="caption" tone="tertiary" style={styles.goalLabel}>
            {Math.round(goalMin)}
            {metric === 'calories' ? ' kcal' : 'g'}
          </AppText>
        </View>
      ) : null}
      <View style={styles.bars}>
        {days.map(day => {
          const future = compareLocalDates(day.date, today) > 0;
          const barHeight = day.tracked ? Math.max(8, (day.total / top) * height) : 4;
          const isSelected = day.date === selected;
          const isToday = day.date === today;
          return (
            <View key={day.date} style={styles.column} accessibilityElementsHidden>
              <View style={[styles.barArea, { height: height + VALUE_H }]}>
                {day.tracked ? (
                  <AppText variant="captionStrong" tone={day.reached ? 'accent' : 'primary'} style={styles.barValue}>
                    {Math.round(day.total)}
                  </AppText>
                ) : (
                  <View style={styles.barValue} />
                )}
                <Bar height={barHeight} reached={day.reached} tracked={day.tracked} today={isToday} future={future} calorie={metric === 'calories'} />
              </View>
              <AppText
                variant={isToday || isSelected ? 'captionStrong' : 'caption'}
                tone={isSelected ? 'primary' : 'tertiary'}
                style={styles.dayLabel}
              >
                {weekdayInitial(day.date)}
              </AppText>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'relative', marginTop: spacing.lg },
  zone: {
    position: 'absolute',
    left: 0,
    right: 36,
    backgroundColor: colors.accentTint,
    borderRadius: 6,
    opacity: 0.85,
  },
  goalLine: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', alignItems: 'center', zIndex: 1 },
  dash: { flex: 1, borderTopWidth: 1, borderStyle: 'dashed', borderColor: colors.accentBorder },
  goalLabel: { marginLeft: spacing.xs },
  bars: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', paddingRight: 36 },
  column: { flex: 1, alignItems: 'center', minWidth: 28 },
  barArea: { justifyContent: 'flex-end', alignItems: 'center', width: '100%' },
  bar: { width: '54%', maxWidth: 28, borderRadius: radii.sm },
  barReached: { backgroundColor: colors.hero },
  barTracked: { backgroundColor: colors.neutralBar },
  barCalorie: { backgroundColor: colors.calorieHero },
  barCalorieSoft: { backgroundColor: '#E7D3A4' },
  barEmpty: { backgroundColor: colors.track, width: '40%' },
  barFuture: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.borderStrong },
  barToday: { borderWidth: 2, borderColor: colors.lime },
  barValue: { fontSize: 11, lineHeight: 14, marginBottom: 2, minHeight: 14 },
  dayLabel: { marginTop: spacing.sm, height: 18 },
});
