import { useNavigation } from '@react-navigation/native';
import { adaptiveRangeCaption, computeGoalStreak, sumLoggedCalories, type RecentFood } from '@jota/domain';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import {
  AppText,
  Chip,
  EmptyState,
  Icon,
  OfflineBanner,
  Screen,
  SectionLabel,
  showToast,
  useIsOffline,
} from '../../components';
import { deleteFoodLog, relogRecent, removeDailyOverride, setDailyOverride, undoLogs } from '../../features/logging/actions';
import { useDay, useRangeForDate, useRecents, useTotalsByDate } from '../../hooks/useAppData';
import { useLocalToday } from '../../hooks/useLocalToday';
import { openLog } from '../../navigation/openLog';
import { getState, setState, useAppStore } from '../../state/appStore';
import { colors, radii, shadows, spacing } from '../../theme';
import type { FoodLog } from '../../types/models';
import { formatShortDay, formatTodayHeader } from '../../utils/format';
import { DailyProteinProgress } from './DailyProteinProgress';
import { DayPillStrip } from './DayPillStrip';
import { LoggedFoodsCard } from './LoggedFoodsCard';
import { NotificationPromptCard } from './NotificationPromptCard';
import { OverrideBanner } from './OverrideBanner';

export function TodayScreen() {
  const navigation = useNavigation();
  const today = useLocalToday();
  const [selectedDate, setSelectedDate] = useState(today);
  const prevToday = useRef(today);

  useEffect(() => {
    if (prevToday.current !== today) {
      if (selectedDate === prevToday.current) setSelectedDate(today);
      prevToday.current = today;
    }
  }, [today, selectedDate]);

  const isToday = selectedDate === today;
  const day = useDay(selectedDate);
  const totals = useTotalsByDate();
  const rangeForDate = useRangeForDate();
  const recents = useRecents(10);
  const offline = useIsOffline();
  const showCalories = useAppStore(s => s.profile?.show_calories === true);
  const calorieGoal = useAppStore(s => s.profile?.calorie_goal ?? null);
  const loggedCalories = useMemo(
    () => (showCalories ? sumLoggedCalories(day.logs) : null),
    [day.logs, showCalories],
  );
  const caloriesCaption =
    loggedCalories && loggedCalories.mealsWithCalories > 0 && loggedCalories.mealsWithCalories < loggedCalories.mealCount
      ? 'From meals with calorie info'
      : null;

  useEffect(() => {
    if (!getState().flags.openLogAfterOnboarding) return;
    setState(s => ({ flags: { ...s.flags, openLogAfterOnboarding: false } }));
    openLog(navigation, 'LogHome', { date: today, src: 'onboarding' });
  }, [navigation, today]);

  const streak = useMemo(
    () => computeGoalStreak(totals, today, rangeForDate(today).min, rangeForDate),
    [totals, today, rangeForDate],
  );
  const hasAnything = day.logs.length > 0 || !!day.override;
  const total = Math.round(day.total.total);
  const ctx = { date: selectedDate, src: 'today' as const };

  const logAgain = (recent: RecentFood) => {
    const log = relogRecent(recent, selectedDate, 'app_today_recents');
    if (!log) return;
    showToast(`Added ${recent.food_name} · ${Math.round(log.protein_g)}g`, { label: 'Undo', onPress: () => undoLogs([log.id]) });
  };

  const removeLog = (log: FoodLog) => {
    const undo = deleteFoodLog(log.id);
    showToast(`Removed ${log.food_name}`, { label: 'Undo', onPress: undo });
  };

  const removeOverride = () => {
    const previous = day.override?.protein_total_g;
    removeDailyOverride(selectedDate);
    showToast('Back to your logged total', {
      label: 'Undo',
      onPress: () => previous !== undefined && setDailyOverride(selectedDate, previous),
    });
  };

  return (
    <Screen edges={['top']} testID="today-screen">
      <View style={styles.header}>
        <View>
          <AppText variant="eyebrow" tone="tertiary">
            {formatTodayHeader(selectedDate)}
          </AppText>
          <AppText variant="title" accessibilityRole="header">
            {isToday ? 'Today' : formatShortDay(selectedDate)}
          </AppText>
        </View>
        {isToday ? (
          streak > 0 ? <Chip icon="flame" label={`${streak} day${streak === 1 ? '' : 's'}`} /> : null
        ) : (
          <Pressable accessibilityRole="button" onPress={() => setSelectedDate(today)} style={styles.backToday}>
            <AppText variant="captionStrong" tone="accent">
              Back to Today
            </AppText>
          </Pressable>
        )}
      </View>

      <DayPillStrip
        today={today}
        selectedDate={selectedDate}
        totals={totals}
        rangeForDate={rangeForDate}
        onSelect={setSelectedDate}
      />

      {offline ? <OfflineBanner /> : null}

      <DailyProteinProgress
        total={total}
        range={day.range}
        status={day.status}
        source={day.total.source === 'override' ? 'override' : 'logged'}
        showCalories={showCalories}
        calories={loggedCalories?.total ?? 0}
        calorieGoal={calorieGoal}
        caloriesCaption={caloriesCaption}
        onPressCalorieGoal={() => navigation.navigate('CalorieGoal')}
        adaptiveCaption={adaptiveRangeCaption(day.adaptive)}
        dateLabel={isToday ? null : formatShortDay(selectedDate)}
      />

      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isToday ? 'Log protein' : `Log protein for ${formatShortDay(selectedDate)}`}
          onPress={() => openLog(navigation, 'LogHome', ctx)}
          style={({ pressed }) => [styles.logButton, pressed && styles.logButtonPressed]}
          testID="log-food"
        >
          <Icon name="plus" size={40} color={colors.white} strokeWidth={2.4} />
        </Pressable>
        {!isToday ? (
          <AppText variant="caption" tone="tertiary" style={styles.logDateHint}>
            Logging to {formatShortDay(selectedDate)}
          </AppText>
        ) : null}
      </View>

      {recents.length > 0 ? (
        <>
          <SectionLabel>Log again</SectionLabel>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.recents} style={styles.recentsScroll}>
            {recents.map(recent => (
              <Pressable
                key={recent.key}
                onPress={() => logAgain(recent)}
                accessibilityRole="button"
                accessibilityLabel={`Log ${recent.food_name} again, ${Math.round(recent.protein_g)} grams`}
                style={({ pressed }) => [styles.recent, pressed && styles.pressed]}
              >
                <AppText variant="captionStrong" numberOfLines={1} style={styles.recentName}>
                  {recent.food_name}
                </AppText>
                <View style={styles.recentBottom}>
                  <AppText variant="caption" tone="accent">
                    +{Math.round(recent.protein_g)}g
                  </AppText>
                  <Icon name="plus" size={14} color={colors.accentText} />
                </View>
              </Pressable>
            ))}
          </ScrollView>
        </>
      ) : null}

      <View style={styles.stack}>
        {isToday ? <NotificationPromptCard hasLogged={hasAnything} /> : null}

        {day.override ? (
          <OverrideBanner
            total={day.total.total}
            loggedTotal={day.total.loggedTotal}
            entryCount={day.total.entryCount}
            onEdit={() => openLog(navigation, 'SetTotal', ctx)}
            onRemove={removeOverride}
          />
        ) : null}

        <LoggedFoodsCard
          logs={day.logs}
          showCalories={showCalories}
          muted={!!day.override}
          onPressLog={log => openLog(navigation, 'FoodDetail', { mode: 'edit', logId: log.id })}
          onDeleteLog={removeLog}
        />
      </View>

      {!hasAnything ? (
        <EmptyState
          title="Nothing logged yet"
          message={isToday ? 'Tap + to log. A rough estimate still counts.' : `Tap + to add a meal for ${formatShortDay(selectedDate)}.`}
        />
      ) : !day.override ? (
        <Pressable accessibilityRole="button" onPress={() => openLog(navigation, 'SetTotal', ctx)} style={styles.setTotal}>
          <AppText variant="caption" tone="tertiary" align="center">
            {isToday ? 'Lost track? Set today’s total instead' : 'Set this day’s total instead'}
          </AppText>
        </Pressable>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginTop: spacing.lg,
    marginBottom: spacing.md,
  },
  actions: { marginTop: spacing.xl, alignItems: 'center' },
  logButton: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
    ...shadows.button,
  },
  logButtonPressed: { backgroundColor: colors.accentPressed, transform: [{ scale: 0.96 }] },
  recentsScroll: { marginHorizontal: -spacing.xl },
  recents: { gap: spacing.sm, paddingHorizontal: spacing.xl },
  recent: {
    width: 132,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    gap: spacing.xs,
  },
  recentName: { color: colors.text },
  recentBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pressed: { opacity: 0.7 },
  stack: { gap: spacing.md, marginTop: spacing.xl },
  setTotal: { paddingVertical: spacing.lg },
  backToday: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radii.pill,
    backgroundColor: colors.accentTint,
  },
  logDateHint: { marginTop: spacing.sm },
});
