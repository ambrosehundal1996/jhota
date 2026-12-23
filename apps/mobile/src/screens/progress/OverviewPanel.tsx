import {
  GOAL_DAY_NOTE,
  goalHistoryNote,
  nutritionPeriodReport,
  overviewChartDays,
  type CalorieTargetForDate,
  type FoodLog,
  type GoalChange,
  type InsightAction,
  type InsightPayload,
  type LocalDate,
  type ProteinRange,
  type RangeForDate,
} from '@jota/domain';
import { useNavigation } from '@react-navigation/native';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { analytics } from '../../analytics';
import { AppText, Button, CountUpText, EmptyState } from '../../components';
import { openLog } from '../../navigation/openLog';
import { colors, radii, spacing } from '../../theme';
import { formatShortDay } from '../../utils/format';
import { AchievementHero } from './AchievementHero';
import { InfoHint } from './InfoHint';
import { InsightCard } from './InsightCard';
import { MilestoneCard } from './MilestoneCard';
import { PersonalizedInsightBanner } from './PersonalizedInsightBanner';
import { WeekChart } from './WeekChart';
import type { Achievement, Milestone, ProteinInsight } from '@jota/domain';

const LAST_7_NOTE =
  'Averages use completed logged days from the last 7 days. Today stays in progress and is left out. Unlogged days are left out, never counted as zero.';

interface Props {
  today: LocalDate;
  totals: Readonly<Record<LocalDate, number>>;
  logs: readonly FoodLog[];
  range: ProteinRange;
  rangeForDate: RangeForDate;
  calorieTargetForDate: CalorieTargetForDate;
  showCalories: boolean;
  goalChanges: readonly GoalChange[];
  achievement: Achievement;
  celebrate: boolean;
  particles?: boolean;
  nextMilestone: Milestone | null;
  insight: ProteinInsight | null;
  personalized: InsightPayload | null;
  insightOnboarding: boolean;
  recordedDays: number;
  onInsightAction: (action: InsightAction) => void;
}

export function OverviewPanel({
  today,
  totals,
  logs,
  range,
  rangeForDate,
  calorieTargetForDate,
  showCalories,
  goalChanges,
  achievement,
  celebrate,
  particles,
  nextMilestone,
  insight,
  personalized,
  insightOnboarding,
  recordedDays,
  onInsightAction,
}: Props) {
  const navigation = useNavigation();
  const [metric, setMetric] = useState<'protein' | 'calories'>('protein');
  const [selected, setSelected] = useState<LocalDate | null>(null);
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
        period: 'last_7',
      }),
    [totals, logs, today, range, rangeForDate, showCalories, calorieTargetForDate],
  );
  const chart = useMemo(
    () => overviewChartDays({ today, totals, logs, rangeForDate, showCalories, calorieTargetForDate }),
    [today, totals, logs, rangeForDate, showCalories, calorieTargetForDate],
  );
  const active = chart.find(day => day.date === selected) ?? chart.find(day => day.date === today) ?? chart[chart.length - 1] ?? null;
  const showChart = report.protein.loggedDays >= 2 || recordedDays >= 3;
  const chartMetric = showCalories ? metric : 'protein';

  if (recordedDays === 0) {
    return (
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <EmptyState icon="progress" title="Your progress starts today." message="Log your first meal to start discovering your protein habits.">
          <Button label="Log protein" onPress={() => openLog(navigation, 'LogHome', { src: 'progress' })} />
        </EmptyState>
      </ScrollView>
    );
  }

  const switchMetric = (next: 'protein' | 'calories') => {
    setMetric(next);
    analytics.track('progress_metric_switched', { metric: next, surface: 'overview' });
  };

  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      {celebrate ? (
        <AchievementHero achievement={achievement} celebrate particles={particles} />
      ) : (
        <PersonalizedInsightBanner insight={personalized} onboarding={insightOnboarding} onAction={onInsightAction} />
      )}

      <View style={styles.weekHead}>
        <View style={styles.weekTitle}>
          <AppText variant="eyebrow" tone="secondary">
            Last 7 days
          </AppText>
          <AppText variant="caption" tone="tertiary">
            Completed days · today in progress · {Math.round(range.min)}–{Math.round(range.max)}g goal
          </AppText>
        </View>
        <InfoHint
          label="How the last 7 days are calculated"
          title="Last 7 days"
          body={`${LAST_7_NOTE} ${GOAL_DAY_NOTE} ${goalHistoryNote(goalChanges) ?? ''}`}
        />
      </View>

      <View style={styles.stats}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: chartMetric === 'protein' }}
          onPress={() => switchMetric('protein')}
          style={[styles.stat, chartMetric === 'protein' && styles.statOn]}
          testID="overview-protein-card"
        >
          <AppText variant="caption" tone="secondary">
            Average daily protein
          </AppText>
          {report.protein.averageG === null ? (
            <AppText variant="headline">—</AppText>
          ) : (
            <View style={styles.statValue}>
              <CountUpText variant="headline" tone="primary" value={report.protein.averageG} from={0} />
              <AppText variant="h3" tone="tertiary">
                g
              </AppText>
            </View>
          )}
          <AppText variant="caption" tone="tertiary">
            {report.protein.loggedDays} logged day{report.protein.loggedDays === 1 ? '' : 's'}
          </AppText>
        </Pressable>
        {showCalories ? (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: chartMetric === 'calories' }}
            onPress={() => switchMetric('calories')}
            style={[styles.stat, chartMetric === 'calories' && styles.statCal]}
            testID="overview-calorie-card"
          >
            <AppText variant="caption" tone="secondary">
              Average daily calories
            </AppText>
            {report.calories?.averageKcal == null ? (
              <AppText variant="headline">—</AppText>
            ) : (
              <View style={styles.statValue}>
                <CountUpText variant="headline" value={report.calories.averageKcal} from={0} />
                <AppText variant="h3" tone="tertiary">
                  kcal
                </AppText>
              </View>
            )}
            <AppText variant="caption" tone="tertiary">
              {report.calories?.reliableDays ?? 0} fully logged day{(report.calories?.reliableDays ?? 0) === 1 ? '' : 's'}
            </AppText>
          </Pressable>
        ) : (
          <View style={styles.stat}>
            <AppText variant="caption" tone="secondary">
              Protein goal days
            </AppText>
            <View style={styles.statValue}>
              <CountUpText variant="headline" value={report.protein.goalDays} from={0} />
              <AppText variant="h3" tone="tertiary">
                of {report.protein.loggedDays}
              </AppText>
            </View>
          </View>
        )}
      </View>

      {showCalories ? (
        <View style={styles.coverage}>
          <AppText variant="caption" tone="secondary">
            Protein goal days · {report.protein.goalDays} of {report.protein.loggedDays} logged
          </AppText>
          {report.combined && report.combined.bothEligibleDays > 0 ? (
            <AppText variant="caption" tone="secondary">
              Both goals · {report.combined.bothGoalDays} of {report.combined.bothEligibleDays} fully logged days
            </AppText>
          ) : null}
          <AppText variant="caption" tone="tertiary">
            Logged {report.protein.loggedDays} of {report.protein.window.dayCount} completed days
          </AppText>
          {report.todayProteinG != null ? (
            <AppText variant="caption" tone="tertiary">
              Today in progress · {report.todayProteinG}g
            </AppText>
          ) : (
            <AppText variant="caption" tone="tertiary">
              Today in progress
            </AppText>
          )}
        </View>
      ) : (
        <AppText variant="caption" tone="tertiary" style={styles.coverage}>
          Logged {report.protein.loggedDays} of {report.protein.window.dayCount} completed days
          {report.todayProteinG != null ? ` · Today in progress · ${report.todayProteinG}g` : ' · Today in progress'}
        </AppText>
      )}

      {showChart ? (
        <>
          <WeekChart
            days={chart.map(day => ({
              date: day.date,
              total: chartMetric === 'calories' ? (day.calories ?? 0) : (day.proteinG ?? 0),
              tracked: chartMetric === 'calories' ? day.caloriesReliable : day.proteinG != null,
              reached:
                chartMetric === 'calories'
                  ? day.caloriesReliable && day.calorieTarget != null && (day.calories ?? 0) <= day.calorieTarget
                  : day.proteinG != null && day.proteinG >= day.goalMin,
              inRange: false,
              goalMin: chartMetric === 'calories' ? (day.calorieTarget ?? 0) : day.goalMin,
              goalMax: chartMetric === 'calories' ? (day.calorieTarget ?? 0) : day.goalMax,
            }))}
            today={today}
            selected={active?.date ?? null}
            onSelect={setSelected}
            metric={chartMetric}
          />
          {active ? (
            <View style={styles.selected}>
              <View style={styles.selectedText}>
                <AppText variant="bodyStrong">
                  {active.date === today ? 'Today · In progress' : formatShortDay(active.date)}
                </AppText>
                <AppText variant="caption" tone="secondary">
                  {active.proteinG != null ? `${Math.round(active.proteinG)}g` : 'Nothing logged'}
                  {` · Goal ${Math.round(active.goalMin)}–${Math.round(active.goalMax)}g`}
                  {showCalories
                    ? active.caloriesReliable && active.calories != null
                      ? ` · ${Math.round(active.calories)} kcal${active.calorieTarget ? ` of ${active.calorieTarget}` : ''}`
                      : active.proteinG != null
                        ? ' · Calorie info incomplete'
                        : ''
                    : ''}
                </AppText>
              </View>
              <Button
                label="View day"
                size="small"
                variant="secondary"
                onPress={() => navigation.navigate('Day', { date: active.date })}
              />
            </View>
          ) : null}
        </>
      ) : (
        <AppText variant="body" tone="secondary" style={styles.hint}>
          Keep logging to unlock your chart.
        </AppText>
      )}

      {nextMilestone ? <MilestoneCard milestone={nextMilestone} /> : null}
      {insight && recordedDays >= 3 ? <InsightCard insight={insight} /> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: spacing.xl, paddingTop: spacing.lg, paddingBottom: spacing.huge },
  weekHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginTop: spacing.xxl, gap: spacing.md },
  weekTitle: { flex: 1, gap: 2 },
  stats: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.lg },
  stat: { flex: 1, gap: 2, padding: spacing.md, borderRadius: radii.lg, backgroundColor: colors.surface },
  statOn: { borderWidth: 1.5, borderColor: colors.hero },
  statCal: { borderWidth: 1.5, borderColor: colors.calorieHero },
  statValue: { flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
  coverage: { marginTop: spacing.md, gap: 2 },
  selected: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.md },
  selectedText: { flex: 1, gap: 2 },
  hint: { marginTop: spacing.lg },
});
