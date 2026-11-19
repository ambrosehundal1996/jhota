import {
  addDays,
  GOAL_DAY_NOTE,
  goalHistoryNote,
  periodDelta,
  WEEK_STATS_NOTE,
  weeklySummary,
  type Achievement,
  type GoalChange,
  type LocalDate,
  type Milestone,
  type ProteinInsight,
  type ProteinRange,
  type RangeForDate,
} from '@jota/domain';
import { useNavigation } from '@react-navigation/native';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText, Button, CountUpText, EmptyState, IconButton } from '../../components';
import { openLog } from '../../navigation/openLog';
import { colors, spacing } from '../../theme';
import { formatRangeOfDates, formatShortDay } from '../../utils/format';
import { AchievementHero } from './AchievementHero';
import { InfoHint } from './InfoHint';
import { InsightCard } from './InsightCard';
import { MilestoneCard } from './MilestoneCard';
import { WeekChart } from './WeekChart';

interface Props {
  today: LocalDate;
  totals: Readonly<Record<LocalDate, number>>;
  range: ProteinRange;
  rangeForDate: RangeForDate;
  goalChanges: readonly GoalChange[];
  achievement: Achievement;
  celebrate: boolean;
  particles?: boolean;
  nextMilestone: Milestone | null;
  insight: ProteinInsight | null;
  recordedDays: number;
}

function deltaCopy(grams: number | null, hideGain: boolean): string | null {
  if (grams === null) return null;
  if (grams > 0 && hideGain) return null;
  if (grams === 0) return 'Same as the previous 7 days';
  if (grams > 0) return `↑ ${grams}g vs the previous 7 days`;
  return `${Math.abs(grams)}g less than the previous 7 days`;
}

export function OverviewPanel({
  today,
  totals,
  range,
  rangeForDate,
  goalChanges,
  achievement,
  celebrate,
  particles,
  nextMilestone,
  insight,
  recordedDays,
}: Props) {
  const navigation = useNavigation();
  const [weeksBack, setWeeksBack] = useState(0);
  const [selected, setSelected] = useState<LocalDate | null>(null);
  const endDate = weeksBack === 0 ? today : addDays(today, -weeksBack * 7);
  const summary = useMemo(
    () => weeklySummary(totals, endDate, range, 7, rangeForDate),
    [totals, endDate, range, rangeForDate],
  );
  const previous = useMemo(
    () => weeklySummary(totals, addDays(endDate, -7), range, 7, rangeForDate),
    [totals, endDate, range, rangeForDate],
  );
  const delta = periodDelta(summary.average, previous.average, summary.trackedDays, previous.trackedDays);
  const grams = delta.grams;
  const start = summary.days[0]?.date ?? endDate;
  const current = endDate === today;
  const active =
    summary.days.find(day => day.date === selected) ??
    summary.days.find(day => day.date === today) ??
    summary.days[summary.days.length - 1] ??
    null;
  const showChart = summary.trackedDays >= 2 || recordedDays >= 3;

  const shift = (weeks: number) => {
    setWeeksBack(back => Math.max(0, back - weeks));
    setSelected(null);
  };

  if (recordedDays === 0) {
    return (
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <EmptyState icon="progress" title="Your progress starts today." message="Log your first meal to start discovering your protein habits.">
          <Button label="Log protein" onPress={() => openLog(navigation, 'LogHome', { src: 'progress' })} />
        </EmptyState>
      </ScrollView>
    );
  }

  const status = !active
    ? ''
    : !active.tracked
      ? 'Nothing logged'
      : active.reached
        ? 'Goal reached'
        : `${Math.max(0, Math.ceil(active.goalMin - active.total))}g to goal`;

  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <AchievementHero key={achievement.id} achievement={achievement} celebrate={celebrate} particles={particles} />

      <View style={styles.weekHead}>
        <View style={styles.weekTitle}>
          <AppText variant="eyebrow" tone="secondary">
            This week
          </AppText>
          <AppText variant="bodyStrong">{formatRangeOfDates(start, endDate)}</AppText>
          <AppText variant="caption" tone="tertiary">
            {current ? 'Includes today · ' : ''}
            {Math.round(range.min)}–{Math.round(range.max)}g goal
          </AppText>
        </View>
        <View style={styles.weekActions}>
          <IconButton icon="chevronLeft" tone="plain" accessibilityLabel="Previous 7 days" onPress={() => shift(-1)} />
          <IconButton
            icon="chevronRight"
            tone="plain"
            accessibilityLabel="Next 7 days"
            onPress={() => shift(1)}
            disabled={current}
          />
          <InfoHint
            label="How this week is calculated"
            title="This week"
            body={`${WEEK_STATS_NOTE} ${GOAL_DAY_NOTE} ${goalHistoryNote(goalChanges) ?? ''}`}
          />
        </View>
      </View>

      <View style={styles.stats}>
        <View style={styles.stat}>
          <AppText variant="caption" tone="secondary">
            Daily average
          </AppText>
          {summary.average === null ? (
            <AppText variant="headline">—</AppText>
          ) : (
            <View style={styles.statValue}>
              <CountUpText variant="headline" tone="primary" value={summary.average} from={0} />
              <AppText variant="h3" tone="tertiary">
                g
              </AppText>
            </View>
          )}
          {deltaCopy(grams, achievement.kind === 'intake') ? (
            <AppText variant="caption" tone="secondary">
              {deltaCopy(grams, achievement.kind === 'intake')}
            </AppText>
          ) : (
            <AppText variant="caption" tone="tertiary">
              On days you logged
            </AppText>
          )}
        </View>
        <View style={styles.stat}>
          <AppText variant="caption" tone="secondary">
            Goal days
          </AppText>
          <View style={styles.statValue}>
            <CountUpText variant="headline" value={summary.goalDays} from={0} />
            <AppText variant="h3" tone="tertiary">
              of {summary.totalDays}
            </AppText>
          </View>
          <View
            accessible
            style={styles.dots}
            accessibilityLabel={summary.days
              .map(day => `${formatShortDay(day.date)} ${day.reached ? 'goal reached' : day.tracked ? 'logged' : 'not logged'}`)
              .join(', ')}
          >
            {summary.days.map(day => (
              <View
                key={day.date}
                style={[
                  styles.dot,
                  day.reached ? styles.dotHit : day.tracked ? styles.dotLogged : styles.dotEmpty,
                  day.date === today && styles.dotToday,
                ]}
              />
            ))}
          </View>
        </View>
      </View>

      {showChart ? (
        <>
          <WeekChart days={summary.days} today={today} selected={active?.date ?? null} onSelect={setSelected} />
          {active ? (
            <View style={styles.selected}>
              <View style={styles.selectedText}>
                <AppText variant="bodyStrong">{active.date === today ? 'Today' : formatShortDay(active.date)}</AppText>
                <AppText variant="caption" tone="secondary">
                  {active.tracked ? `${Math.round(active.total)}g · ` : ''}
                  {status}
                  {` · Goal ${Math.round(active.goalMin)}–${Math.round(active.goalMax)}g`}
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
          Keep logging to unlock your weekly chart.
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
  weekActions: { flexDirection: 'row', alignItems: 'center' },
  stats: { flexDirection: 'row', gap: spacing.xl, marginTop: spacing.lg },
  stat: { flex: 1, gap: 2 },
  statValue: { flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
  dots: { flexDirection: 'row', gap: 6, marginTop: spacing.sm },
  dot: { width: 9, height: 9, borderRadius: 5 },
  dotHit: { backgroundColor: colors.hero },
  dotLogged: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: colors.accentBorder },
  dotEmpty: { backgroundColor: colors.track },
  dotToday: { borderWidth: 1.5, borderColor: colors.lime },
  selected: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.md },
  selectedText: { flex: 1, gap: 2 },
  hint: { marginTop: spacing.lg },
});
