import { compareLocalDates, monthSummary, toLocalDate, type LocalDate, type PersonalRecords } from '@jota/domain';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText, Chip, IconButton } from '../../components';
import { colors, radii, spacing } from '../../theme';
import { formatMonthYear } from '../../utils/format';

interface Props {
  selected: LocalDate;
  today: LocalDate;
  totals: Record<LocalDate, number>;
  goalMin: number;
  onSelect: (date: LocalDate) => void;
  showMonthStats?: boolean;
  showLegend?: boolean;
  records?: PersonalRecords | null;
}

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function monthGrid(year: number, month: number): (LocalDate | null)[] {
  const first = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (LocalDate | null)[] = Array.from({ length: first.getDay() }, () => null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(toLocalDate(new Date(year, month, d)));
  while (cells.length % 7) cells.push(null);
  return cells;
}

function Legend() {
  return (
    <View style={styles.legend} accessibilityLabel="Calendar legend. Forest fill is goal reached. Soft fill is protein logged. Neutral is no protein recorded.">
      <View style={styles.legendItem}>
        <View style={[styles.swatch, styles.reached]} />
        <AppText variant="caption" tone="secondary">
          Goal reached
        </AppText>
      </View>
      <View style={styles.legendItem}>
        <View style={[styles.swatch, styles.logged]} />
        <AppText variant="caption" tone="secondary">
          Protein logged
        </AppText>
      </View>
      <View style={styles.legendItem}>
        <View style={[styles.swatch, styles.none]} />
        <AppText variant="caption" tone="secondary">
          No protein recorded
        </AppText>
      </View>
    </View>
  );
}

export function MonthCalendar({ selected, today, totals, goalMin, onSelect, showMonthStats, showLegend, records }: Props) {
  const [cursor, setCursor] = useState(() => {
    const [y, m] = selected.split('-').map(Number);
    return { year: y!, month: m! - 1 };
  });
  const cells = useMemo(() => monthGrid(cursor.year, cursor.month), [cursor]);
  const stats = useMemo(
    () =>
      showMonthStats
        ? monthSummary(totals, cursor.year, cursor.month, { min: goalMin, max: goalMin }, today)
        : null,
    [showMonthStats, totals, cursor, goalMin, today],
  );
  const title = formatMonthYear(cursor.year, cursor.month);
  const [ty, tm] = today.split('-').map(Number);
  const atCurrentMonth = cursor.year === ty && cursor.month === tm! - 1;
  const isBestMonth =
    !!records?.bestGoalMonth &&
    records.bestGoalMonth.year === cursor.year &&
    records.bestGoalMonth.month === cursor.month &&
    (stats?.goalDays ?? 0) > 0 &&
    stats?.goalDays === records.bestGoalMonth.goalDays;

  const shift = (delta: number) =>
    setCursor(c => {
      const d = new Date(c.year, c.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });

  return (
    <View>
      <View style={styles.header}>
        <IconButton icon="chevronLeft" tone="plain" accessibilityLabel="Previous month" onPress={() => shift(-1)} />
        <View style={styles.title}>
          <AppText variant="bodyStrong">{title}</AppText>
          {isBestMonth ? <Chip label="Best month" /> : null}
        </View>
        <IconButton icon="chevronRight" tone="plain" accessibilityLabel="Next month" onPress={() => shift(1)} disabled={atCurrentMonth} />
      </View>
      <View style={styles.grid}>
        {WEEKDAYS.map((d, i) => (
          <View key={`h${i}`} style={styles.cell}>
            <AppText variant="caption" tone="tertiary">
              {d}
            </AppText>
          </View>
        ))}
        {cells.map((date, i) => {
          if (!date) return <View key={`e${i}`} style={styles.cell} />;
          const future = compareLocalDates(date, today) > 0;
          const total = totals[date] ?? 0;
          const tracked = total > 0;
          const reached = tracked && total >= goalMin;
          const isSelected = date === selected;
          const isToday = date === today;
          const status = future ? 'upcoming' : reached ? 'goal reached' : tracked ? 'protein logged' : 'no protein recorded';
          return (
            <Pressable
              key={date}
              style={styles.cell}
              disabled={future}
              onPress={() => onSelect(date)}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected, disabled: future }}
              accessibilityLabel={`${date}, ${Math.round(total)} grams, ${status}`}
            >
              <View
                style={[
                  styles.day,
                  reached && styles.reached,
                  tracked && !reached && styles.logged,
                  isToday && styles.today,
                  isSelected && styles.selected,
                ]}
              >
                <AppText
                  variant="caption"
                  tone={future ? 'tertiary' : reached ? 'onAccent' : 'primary'}
                >
                  {Number(date.slice(8))}
                </AppText>
              </View>
            </Pressable>
          );
        })}
      </View>
      {showLegend ? <Legend /> : null}
      {stats && stats.trackedDays > 0 ? (
        <View style={styles.stats}>
          <View style={styles.stat}>
            <AppText variant="caption" tone="secondary">
              Goal days this month
            </AppText>
            <AppText variant="h2">{stats.goalDays}</AppText>
          </View>
          <View style={styles.stat}>
            <AppText variant="caption" tone="secondary">
              Days with protein logs
            </AppText>
            <AppText variant="h2">{stats.trackedDays}</AppText>
          </View>
        </View>
      ) : showMonthStats ? (
        <AppText variant="caption" tone="secondary" style={styles.caption}>
          Your protein calendar will fill in as you log meals.
        </AppText>
      ) : null}
      {records?.bestGoalMonth ? (
        <AppText variant="caption" tone="secondary" style={styles.caption}>
          Your best month · {records.bestGoalMonth.goalDays} goal days
          {` in ${formatMonthYear(records.bestGoalMonth.year, records.bestGoalMonth.month)}`}
          {records.longestStreak > 1 ? ` · Longest run ${records.longestStreak} days` : ''}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { alignItems: 'center', gap: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: spacing.sm },
  cell: { width: `${100 / 7}%`, height: 44, alignItems: 'center', justifyContent: 'center' },
  day: {
    width: 34,
    height: 34,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reached: { backgroundColor: colors.accent },
  logged: { backgroundColor: colors.accentTint },
  none: { backgroundColor: colors.track },
  today: { borderWidth: 1.5, borderColor: colors.accent },
  selected: { borderWidth: 2, borderColor: colors.text },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, marginTop: spacing.md, justifyContent: 'center' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 10, height: 10, borderRadius: 5 },
  caption: { marginTop: spacing.sm, textAlign: 'center' },
  stats: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.md },
  stat: { flex: 1, gap: 2 },
});
