import {
  GOAL_DAY_NOTE,
  goalHistoryNote,
  journeyTrend,
  calorieDay,
  lastNDates,
  nutritionPeriodReport,
  recentMonthGoals,
  recordHighlights,
  type CalorieTargetForDate,
  type FoodLog,
  type GoalChange,
  type JourneyPeriod,
  type LocalDate,
  type NutritionPeriod,
  type PersonalRecords,
  type ProteinRange,
  type RangeForDate,
} from '@jota/domain';
import { analytics } from '../../analytics';
import { useNavigation } from '@react-navigation/native';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText, Button, ConfirmSheet, CountUpText, SegmentedControl } from '../../components';
import { colors, spacing } from '../../theme';
import { formatShortDay } from '../../utils/format';
import { MonthCalendar } from '../day/MonthCalendar';
import { InfoHint } from './InfoHint';
import { TrendChart } from './TrendChart';

const PERIODS = [
  { value: '7', label: '7D' },
  { value: '30', label: '30D' },
  { value: '90', label: '90D' },
  { value: 'all', label: 'All time' },
] as const;

interface Props {
  today: LocalDate;
  totals: Record<LocalDate, number>;
  logs: readonly FoodLog[];
  range: ProteinRange;
  rangeForDate: RangeForDate;
  calorieTargetForDate: CalorieTargetForDate;
  showCalories: boolean;
  goalChanges: readonly GoalChange[];
  records: PersonalRecords;
}

const TREND_NOTE =
  'Averages use completed logged days. Today stays in progress and is left out of the average. Unlogged days are left out. The previous period is the same length just before.';

function nutritionPeriod(period: JourneyPeriod): NutritionPeriod {
  if (period === 7) return 'last_7';
  if (period === 90) return 'last_90';
  if (period === 'all') return 'all_time';
  return 'last_30';
}

function periodValue(value: string): JourneyPeriod {
  if (value === 'all') return 'all';
  if (value === '7' || value === '90') return Number(value) as 7 | 90;
  return 30;
}

export function TrendsPanel({
  today,
  totals,
  logs,
  range,
  rangeForDate,
  calorieTargetForDate,
  showCalories,
  goalChanges,
  records,
}: Props) {
  const navigation = useNavigation();
  const [period, setPeriod] = useState<JourneyPeriod>(30);
  const [metric, setMetric] = useState<'protein' | 'calories'>('protein');
  const [selected, setSelected] = useState<LocalDate | null>(null);
  const [calendar, setCalendar] = useState(false);
  const [calendarDate, setCalendarDate] = useState(today);
  const [more, setMore] = useState(false);
  const trend = useMemo(
    () => journeyTrend(totals, today, period, range, rangeForDate),
    [totals, today, period, range, rangeForDate],
  );
  const months = useMemo(
    () => recentMonthGoals(totals, today, range, rangeForDate),
    [totals, today, range, rangeForDate],
  );
  const report = useMemo(
    () =>
      nutritionPeriodReport({
        totals,
        logs,
        today,
        range,
        rangeForDate,
        showCalories,
        calorieTargetForDate,
        period: nutritionPeriod(period),
      }),
    [totals, logs, today, range, rangeForDate, showCalories, calorieTargetForDate, period],
  );
  const chartMetric = showCalories ? metric : 'protein';
  const highlights = useMemo(
    () => recordHighlights(totals, today, range, rangeForDate),
    [totals, today, range, rangeForDate],
  );
  const caloriePoints = useMemo(() => {
    const span = period === 'all' ? 90 : period;
    return lastNDates(today, span).map(date => {
      const day = calorieDay(logs, date);
      return {
        date,
        total: day.reliable && day.kcal != null ? day.kcal : 0,
        tracked: day.reliable,
        loggedDays: day.reliable ? 1 : 0,
        goalMin: calorieTargetForDate(date) ?? 0,
        goalMax: calorieTargetForDate(date) ?? 0,
      };
    });
  }, [logs, today, period, calorieTargetForDate]);
  const chartPoints = chartMetric === 'calories' ? caloriePoints : trend.points;
  const active =
    chartPoints.find(point => point.date === selected) ?? chartPoints.filter(point => point.tracked).at(-1) ?? null;
  const maxMonth = Math.max(
    1,
    ...months.map(month => (month.loggedDays ? Math.round((month.goalDays / month.loggedDays) * 100) : 0)),
  );
  const steady =
    trend.delta.grams !== null &&
    trend.average !== null &&
    trend.previousAverage !== null &&
    trend.average >= range.min &&
    trend.previousAverage >= range.min &&
    Math.abs(trend.delta.grams) < 15;

  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.head}>
        <View style={styles.headCopy}>
          <AppText variant="eyebrow" tone="secondary">
            {chartMetric === 'calories' ? 'Your calorie journey' : 'Your protein journey'}
          </AppText>
          {showCalories ? (
            <SegmentedControl
              options={[
                { value: 'protein', label: 'Protein' },
                { value: 'calories', label: 'Calories' },
              ]}
              value={chartMetric}
              onChange={next => {
                setMetric(next);
                analytics.track('progress_metric_switched', { metric: next, surface: 'trends' });
              }}
              accessibilityLabel="Trend metric"
            />
          ) : null}
          <SegmentedControl
            options={PERIODS}
            value={period === 'all' ? 'all' : String(period)}
            onChange={next => {
              setPeriod(periodValue(next));
              setSelected(null);
            }}
            accessibilityLabel="Trend period"
          />
        </View>
        <InfoHint
          label="How trends are calculated"
          title="Your journey"
          body={`${TREND_NOTE} ${GOAL_DAY_NOTE} ${goalHistoryNote(goalChanges) ?? ''}`}
        />
      </View>

      {trend.loggedDays === 0 ? (
        <AppText variant="body" tone="secondary" style={styles.empty}>
          Your trends will take shape as you log.
        </AppText>
      ) : (
        <>
          <View style={styles.average}>
            {chartMetric === 'calories' ? (
              report.calories?.averageKcal == null ? (
                <AppText variant="display">—</AppText>
              ) : (
                <View style={styles.averageValue}>
                  <CountUpText variant="display" value={report.calories.averageKcal} from={0} />
                  <AppText variant="h2" tone="tertiary">
                    kcal
                  </AppText>
                </View>
              )
            ) : report.protein.averageG === null ? (
              <AppText variant="display">—</AppText>
            ) : (
              <View style={styles.averageValue}>
                <CountUpText variant="display" value={report.protein.averageG} from={0} />
                <AppText variant="h2" tone="tertiary">
                  g
                </AppText>
              </View>
            )}
            <AppText variant="body" tone="secondary">
              {chartMetric === 'calories'
                ? `Daily average · ${report.calories?.reliableDays ?? 0} fully logged days · today in progress`
                : `Daily average · ${report.protein.loggedDays} logged days · today in progress`}
            </AppText>
            {chartMetric === 'calories' && report.calorieDeltaKcal != null ? (
              <AppText variant="caption" tone="secondary">
                {report.calorieDeltaKcal === 0
                  ? 'Same as the previous period'
                  : `${Math.abs(report.calorieDeltaKcal)} kcal ${report.calorieDeltaKcal > 0 ? 'higher' : 'lower'} than the previous period`}
              </AppText>
            ) : null}
            {chartMetric === 'protein' && report.proteinDeltaG != null ? (
              <AppText variant="caption" tone="secondary">
                {report.proteinDeltaG === 0
                  ? 'Same as the previous period'
                  : `${Math.abs(report.proteinDeltaG)}g ${report.proteinDeltaG > 0 ? 'higher' : 'lower'} than the previous period`}
              </AppText>
            ) : null}
            {trend.aggregation === 'weekly' ? (
              <AppText variant="caption" tone="tertiary">
                The chart uses weekly averages so a long history stays readable. Empty stretches stay empty.
              </AppText>
            ) : null}
          </View>

          {(chartMetric === 'calories' ? caloriePoints.filter(point => point.tracked).length : trend.loggedDays) >= 2 ? (
            <>
              <TrendChart
                key={`${chartMetric}-${String(period)}`}
                points={chartPoints}
                selected={active?.date ?? null}
                onSelect={setSelected}
                unit={chartMetric === 'calories' ? 'kcal' : 'g'}
              />
              {active ? (
                <View style={styles.selected}>
                  <View style={styles.selectedText}>
                    <AppText variant="bodyStrong">
                      {active.date === today ? 'Today · In progress' : formatShortDay(active.date)}
                    </AppText>
                    <AppText variant="caption" tone="secondary">
                      {chartMetric === 'calories'
                        ? active.tracked
                          ? `${Math.round(active.total)} kcal${active.goalMin ? ` · Target ${Math.round(active.goalMin)} kcal` : ''}`
                          : 'Calorie info incomplete or nothing logged'
                        : active.tracked
                          ? `${Math.round(active.total)}g${trend.aggregation === 'weekly' ? ' weekly average' : ''} · Goal ${Math.round(active.goalMin)}–${Math.round(active.goalMax)}g`
                          : 'Nothing logged in this stretch'}
                    </AppText>
                  </View>
                  {chartMetric === 'calories' || trend.aggregation === 'daily' ? (
                    <Button
                      label="View day"
                      size="small"
                      variant="secondary"
                      onPress={() => navigation.navigate('Day', { date: active.date })}
                    />
                  ) : null}
                </View>
              ) : null}
            </>
          ) : null}

          {steady ? (
            <View style={styles.compare}>
              <AppText variant="eyebrow" tone="secondary">
                You're staying with it
              </AppText>
              <AppText variant="h3">Both periods landed in your goal range.</AppText>
            </View>
          ) : trend.delta.grams !== null && trend.previousAverage !== null && trend.average !== null ? (
            <View style={styles.compare}>
              <AppText variant="eyebrow" tone="secondary">
                {trend.delta.grams > 0 && trend.average <= range.max + 20 ? "Look how far you've come" : 'Compared with the previous period'}
              </AppText>
              <AppText variant="headline">
                {trend.previousAverage}g
                <AppText variant="h3" tone="tertiary">
                  {'  →  '}
                </AppText>
                {trend.average}g
              </AppText>
              <AppText variant="caption" tone="secondary">
                Daily average on logged days
                {trend.delta.percent !== null ? ` · ${trend.delta.percent > 0 ? '+' : ''}${trend.delta.percent}%` : ''}
              </AppText>
            </View>
          ) : null}
        </>
      )}

      {months.length ? (
        <View style={styles.section}>
          <AppText variant="eyebrow" tone="secondary">
            Your consistency
          </AppText>
          <View style={styles.months}>
            {months.map(month => (
              <View key={month.id} style={styles.month}>
                <View style={styles.monthTrack}>
                  <View
                    style={[
                      styles.monthFill,
                      {
                        height:
                          !month.loggedDays || month.goalDays === 0
                            ? 0
                            : `${Math.max(8, ((month.goalDays / month.loggedDays) * 100 * 100) / maxMonth)}%`,
                      },
                    ]}
                  />
                </View>
                <AppText variant="captionStrong">
                  {month.loggedDays ? `${Math.round((month.goalDays / month.loggedDays) * 100)}%` : '—'}
                </AppText>
                <AppText variant="caption" tone="tertiary">
                  {month.label}
                </AppText>
                <AppText variant="caption" tone="tertiary">
                  {month.goalDays} of {month.loggedDays}
                </AppText>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {highlights.primary.length ? (
        <View style={styles.section}>
          <AppText variant="eyebrow" tone="secondary">
            Personal records
          </AppText>
          {highlights.primary.map(line => (
            <View key={line.id} style={styles.record}>
              <AppText variant="body" tone="secondary">
                {line.label}
              </AppText>
              <AppText variant="bodyStrong">{line.value}</AppText>
            </View>
          ))}
          <AppText variant="caption" tone="tertiary">
            These records cover your whole history, not just the period above.
          </AppText>
          {highlights.extra.length ? (
            <Button label="More records" size="small" variant="ghost" onPress={() => setMore(true)} />
          ) : null}
        </View>
      ) : null}

      <Button
        label={calendar ? 'Hide calendar' : 'Browse days'}
        size="small"
        variant="secondary"
        onPress={() => setCalendar(open => !open)}
        style={styles.calendarButton}
      />
      {calendar ? (
        <View style={styles.calendar}>
          <MonthCalendar
            selected={calendarDate}
            today={today}
            totals={totals}
            goalMin={range.min}
            onSelect={setCalendarDate}
            showLegend
            records={records}
          />
          <Button label="View day" size="small" variant="secondary" onPress={() => navigation.navigate('Day', { date: calendarDate })} />
        </View>
      ) : null}

      <ConfirmSheet
        visible={more}
        title="More records"
        onDismiss={() => setMore(false)}
        actions={[{ label: 'Close', onPress: () => setMore(false), variant: 'secondary' }]}
      >
        {highlights.extra.map(line => (
          <View key={line.id} style={styles.record}>
            <AppText variant="body" tone="secondary">
              {line.label}
            </AppText>
            <AppText variant="bodyStrong">{line.value}</AppText>
          </View>
        ))}
      </ConfirmSheet>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: spacing.xl, paddingTop: spacing.lg, paddingBottom: spacing.huge },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  headCopy: { flex: 1, gap: spacing.sm },
  empty: { marginTop: spacing.xl },
  average: { marginTop: spacing.xl, gap: 2 },
  averageValue: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.xs },
  selected: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.sm },
  selectedText: { flex: 1, gap: 2 },
  compare: { marginTop: spacing.xxxl, gap: spacing.xs },
  section: { marginTop: spacing.xxxl, gap: spacing.sm },
  months: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.sm },
  month: { flex: 1, alignItems: 'center', gap: 4 },
  monthTrack: {
    height: 72,
    width: '70%',
    justifyContent: 'flex-end',
    backgroundColor: colors.surface,
    borderRadius: 8,
    overflow: 'hidden',
  },
  monthFill: { backgroundColor: colors.hero, borderRadius: 8, width: '100%' },
  record: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: spacing.md, paddingVertical: 6 },
  calendarButton: { marginTop: spacing.xl, alignSelf: 'flex-start' },
  calendar: { marginTop: spacing.md, gap: spacing.md },
});
