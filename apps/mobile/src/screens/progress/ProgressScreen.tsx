import {
  acknowledgeMilestones,
  buildProteinInsights,
  computeGoalStreak,
  insightWeekStart,
  milestoneState,
  personalRecords,
  pickPrimaryInsight,
  recordedDates,
  selectAchievement,
  type InsightAction,
  type InsightPayload,
} from '@jota/domain';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { analytics } from '../../analytics';
import { AppText, Chip, Screen, SegmentedControl } from '../../components';
import { cachedOverviewInsight, localOverviewFacts, refreshOverviewInsight } from '../../features/insights/overviewInsight';
import { useCalorieTargetForDate, useLogs, useRange, useRangeForDate, useRecents, useTotalsByDate } from '../../hooks/useAppData';
import { useLocalToday } from '../../hooks/useLocalToday';
import { useReduceMotion } from '../../hooks/useReduceMotion';
import { openLog } from '../../navigation/openLog';
import { releaseFlags } from '../../releaseFlags';
import { haptic } from '../../services/haptics';
import { setState, useAppStore } from '../../state/appStore';
import { spacing } from '../../theme';
import { FoodsPanel } from './FoodsPanel';
import { OverviewPanel } from './OverviewPanel';
import { TrendsPanel } from './TrendsPanel';

const TABS = [
  { value: 'overview', label: 'Overview' },
  { value: 'trends', label: 'Trends' },
  { value: 'foods', label: 'Foods' },
] as const;

type ProgressTab = (typeof TABS)[number]['value'];

export function ProgressScreen() {
  const navigation = useNavigation();
  const today = useLocalToday();
  const totals = useTotalsByDate();
  const logsById = useLogs();
  const range = useRange();
  const recents = useRecents(30);
  const reduceMotion = useReduceMotion();
  const goalChanges = useAppStore(s => s.flags.goalChanges);
  const celebrated = useAppStore(s => s.flags.celebratedMilestoneIds);
  const persistedInsightId = useAppStore(s => s.flags.progressInsightId);
  const persistedInsightWeek = useAppStore(s => s.flags.progressInsightWeek);
  const showCalories = useAppStore(s => s.profile?.show_calories === true);
  const calorieTargetForDate = useCalorieTargetForDate();
  const [tab, setTab] = useState<ProgressTab>('overview');
  const [celebrationId, setCelebrationId] = useState<string | null>(null);
  const [personalized, setPersonalized] = useState<InsightPayload | null>(() => cachedOverviewInsight(today));
  const handled = useRef<string | null>(null);
  const displayed = useRef<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      analytics.track('progress_viewed', {});
    }, []),
  );

  const logs = useMemo(() => Object.values(logsById), [logsById]);
  const rangeForDate = useRangeForDate();
  const recorded = useMemo(() => recordedDates(totals, today).length, [totals, today]);
  const streak = useMemo(
    () => computeGoalStreak(totals, today, range.min, rangeForDate),
    [totals, today, range.min, rangeForDate],
  );
  const board = useMemo(() => milestoneState(totals, today, range, rangeForDate), [totals, today, range, rangeForDate]);
  const records = useMemo(() => personalRecords(totals, today, range, rangeForDate), [totals, today, range, rangeForDate]);
  const weekStart = insightWeekStart(today);
  const insights = useMemo(() => buildProteinInsights(logs, totals, range, today), [logs, totals, range, today]);
  const facts = localOverviewFacts(today).facts;

  const celebration = board.completed.find(item => item.id === celebrationId) ?? null;
  const achievement = useMemo(
    () =>
      selectAchievement({
        totals,
        today,
        range,
        rangeForDate,
        freshMilestone: celebration
          ? { id: celebration.id, value: celebration.celebrationTitle, supporting: celebration.celebrationBody }
          : null,
      }),
    [totals, today, range, rangeForDate, celebration],
  );

  const filteredInsights = insights.filter(insight => {
    if (achievement.kind === 'intake' && insight.category === 'improvement') return false;
    if ((achievement.kind === 'goal' || achievement.kind === 'record') && insight.category === 'goal_completion') return false;
    return true;
  });
  const primaryInsight = pickPrimaryInsight(
    filteredInsights,
    { id: persistedInsightId, weekStart: persistedInsightWeek },
    weekStart,
  );

  useEffect(() => {
    const ids = board.completed.map(item => item.id);
    if (celebrated === null) {
      setState(s => ({
        flags: { ...s.flags, celebratedMilestoneIds: recorded >= 3 ? ids : [] },
      }));
      return;
    }
    const { celebrateId, nextSeen } = acknowledgeMilestones(ids, celebrated);
    if (nextSeen && nextSeen.join('|') !== celebrated.join('|')) {
      setState(s => ({ flags: { ...s.flags, celebratedMilestoneIds: nextSeen } }));
    }
    if (celebrateId && handled.current !== celebrateId) {
      handled.current = celebrateId;
      setCelebrationId(celebrateId);
      haptic('success');
    }
  }, [board, celebrated, recorded]);

  useEffect(() => {
    if (!celebrationId) return;
    const timer = setTimeout(() => setCelebrationId(null), reduceMotion ? 1600 : 3400);
    return () => clearTimeout(timer);
  }, [celebrationId, reduceMotion]);

  useEffect(() => {
    if (!primaryInsight) return;
    if (primaryInsight.id === persistedInsightId && weekStart === persistedInsightWeek) return;
    setState(s => ({
      flags: { ...s.flags, progressInsightId: primaryInsight.id, progressInsightWeek: weekStart },
    }));
  }, [primaryInsight, persistedInsightId, persistedInsightWeek, weekStart]);

  useEffect(() => {
    if (!releaseFlags.overviewInsights) return;
    const cached = cachedOverviewInsight(today);
    if (cached) setPersonalized(cached);
    let alive = true;
    void refreshOverviewInsight(today).then(insight => {
      if (alive && insight) setPersonalized(insight);
    });
    return () => {
      alive = false;
    };
  }, [today, showCalories, totals, logsById]);

  useEffect(() => {
    if (!personalized || personalized.status !== 'success') return;
    const key = `${today}:${personalized.message}`;
    if (displayed.current === key) return;
    displayed.current = key;
    analytics.track('ai_insight_displayed', { surface: 'overview', category: personalized.category });
  }, [personalized, today]);

  const onInsightAction = (action: InsightAction) => {
    analytics.track('ai_insight_action_selected', { action, surface: 'overview' });
    if (action === 'view_trends') setTab('trends');
    else if (action === 'view_foods') setTab('foods');
    else if (action === 'view_day') navigation.navigate('Day', { date: today });
    else if (action === 'log_recent_food') openLog(navigation, 'LogHome', { src: 'progress' });
  };

  return (
    <Screen scroll={false} edges={['top']} contentStyle={styles.screen}>
      <View style={styles.top}>
        <View style={styles.header}>
          <AppText variant="title" accessibilityRole="header">
            Progress
          </AppText>
          {streak > 0 ? <Chip icon="flame" label={`${streak}-day goal streak`} /> : null}
        </View>
        <SegmentedControl options={TABS} value={tab} onChange={setTab} accessibilityLabel="Progress sections" />
      </View>
      <View style={styles.panes}>
        <View style={[styles.pane, tab !== 'overview' && styles.hidden]}>
          <OverviewPanel
            today={today}
            totals={totals}
            logs={logs}
            range={range}
            rangeForDate={rangeForDate}
            calorieTargetForDate={calorieTargetForDate}
            showCalories={showCalories}
            goalChanges={goalChanges ?? []}
            achievement={achievement}
            celebrate={achievement.kind === 'milestone'}
            particles={celebration?.significant === true}
            nextMilestone={board.next}
            insight={primaryInsight}
            personalized={personalized}
            insightOnboarding={facts.length === 0}
            recordedDays={recorded}
            onInsightAction={onInsightAction}
          />
        </View>
        <View style={[styles.pane, tab !== 'trends' && styles.hidden]}>
          <TrendsPanel
            today={today}
            totals={totals}
            logs={logs}
            range={range}
            rangeForDate={rangeForDate}
            calorieTargetForDate={calorieTargetForDate}
            showCalories={showCalories}
            goalChanges={goalChanges ?? []}
            records={records}
          />
        </View>
        <View style={[styles.pane, tab !== 'foods' && styles.hidden]}>
          <FoodsPanel today={today} totals={totals} logs={logs} recents={recents} showCalories={showCalories} />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { paddingHorizontal: 0, paddingBottom: 0 },
  top: { paddingHorizontal: spacing.xl, paddingTop: spacing.lg, gap: spacing.lg },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md },
  panes: { flex: 1, marginTop: spacing.sm },
  pane: { flex: 1 },
  hidden: { display: 'none' },
});
