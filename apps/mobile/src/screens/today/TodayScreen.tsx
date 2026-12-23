import { useNavigation } from '@react-navigation/native';
import {
  adaptiveRangeCaption,
  computeGoalStreak,
  foodFitsBoth,
  logAgainShortcuts,
  sumLoggedCalories,
  type RecentFood,
} from '@jota/domain';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { analytics } from '../../analytics';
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
import { deleteFoodLog, relogRecent, removeDailyOverride, setDailyOverride, togglePinnedFood, undoLogs } from '../../features/logging/actions';
import { useDay, useRangeForDate, useRecents, useTotalsByDate } from '../../hooks/useAppData';
import { useLocalToday } from '../../hooks/useLocalToday';
import { openLog } from '../../navigation/openLog';
import { releaseFlags } from '../../releaseFlags';
import { haptic } from '../../services/haptics';
import { getState, setState, useAppStore } from '../../state/appStore';
import { colors, radii, shadows, spacing } from '../../theme';
import type { FoodLog } from '../../types/models';
import { formatShortDay, formatTodayHeader } from '../../utils/format';
import { DailyProteinProgress } from './DailyProteinProgress';
import { DayPillStrip } from './DayPillStrip';
import { LoggedFoodsCard } from './LoggedFoodsCard';
import { NotificationPromptCard } from './NotificationPromptCard';
import { OverrideBanner } from './OverrideBanner';
import { PortionSheet } from './PortionSheet';

export function TodayScreen() {
  const navigation = useNavigation();
  const today = useLocalToday();
  const [selectedDate, setSelectedDate] = useState(today);
  const prevToday = useRef(today);
  const [portionFood, setPortionFood] = useState<RecentFood | null>(null);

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
  const recents = useRecents(12);
  const pinnedKeys = useAppStore(s => s.flags.pinnedFoodKeys ?? []);
  const shortcuts = useMemo(() => logAgainShortcuts(recents, pinnedKeys, 3), [recents, pinnedKeys]);
  const offline = useIsOffline();
  const showCalories = useAppStore(s => s.profile?.show_calories === true);
  const calorieGoal = useAppStore(s => s.profile?.calorie_goal ?? null);
  const loggedCalories = useMemo(
    () => (showCalories ? sumLoggedCalories(day.logs) : null),
    [day.logs, showCalories],
  );
  const caloriesIncomplete =
    !!loggedCalories && loggedCalories.mealCount > 0 && loggedCalories.mealsWithCalories < loggedCalories.mealCount;
  const caloriesComplete = !!loggedCalories && loggedCalories.mealCount > 0 && loggedCalories.mealsWithCalories === loggedCalories.mealCount;
  const caloriesCaption = caloriesIncomplete ? 'From meals with calorie info' : null;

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

  const logAgain = (recent: RecentFood, servings = 1) => {
    const log = relogRecent(recent, selectedDate, 'app_today_recents', servings);
    if (!log) return;
    haptic('success');
    if (releaseFlags.fitsBoth) {
      const fits = foodFitsBoth({
        showCalories,
        proteinG: day.total.total,
        range: day.range,
        caloriesEaten: caloriesComplete ? loggedCalories?.total ?? null : null,
        calorieGoal,
        caloriesComplete,
        foodProteinG: recent.protein_g,
        foodCalories: recent.calories,
      });
      if (fits) analytics.track('fits_both_selected', { surface: 'app_today_recents' });
    }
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
        calories={loggedCalories && loggedCalories.mealsWithCalories > 0 ? loggedCalories.total : showCalories ? 0 : null}
        calorieGoal={calorieGoal}
        caloriesCaption={caloriesCaption}
        caloriesIncomplete={caloriesIncomplete}
        onPressCalorieGoal={() => navigation.navigate('CalorieGoal')}
        adaptiveCaption={adaptiveRangeCaption(day.adaptive)}
        dateLabel={isToday ? null : formatShortDay(selectedDate)}
      />

      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isToday ? 'Log food' : `Log food for ${formatShortDay(selectedDate)}`}
          onPress={() => openLog(navigation, 'LogHome', ctx)}
          style={({ pressed }) => [styles.primaryAction, pressed && styles.logButtonPressed]}
          testID="log-food"
        >
          <Icon name="plus" size={18} color={colors.white} strokeWidth={2.4} />
          <AppText variant="bodyStrong" tone="onAccent">
            Log food
          </AppText>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Quick add"
          onPress={() => {
            analytics.track('quick_add_opened', { surface: 'today' });
            openLog(navigation, 'QuickAdd', ctx);
          }}
          style={({ pressed }) => [styles.secondaryAction, pressed && styles.pressed]}
          testID="quick-add"
        >
          <Icon name="bolt" size={18} color={colors.accentText} strokeWidth={2.2} />
          <AppText variant="bodyStrong" tone="accent">
            Quick add
          </AppText>
        </Pressable>
      </View>
      {!isToday ? (
        <AppText variant="caption" tone="tertiary" style={styles.logDateHint}>
          Logging to {formatShortDay(selectedDate)}
        </AppText>
      ) : null}

      {shortcuts.length > 0 ? (
        <>
          <SectionLabel>Log again</SectionLabel>
          <View style={styles.recents}>
            {shortcuts.map(recent => {
              const fits =
                releaseFlags.fitsBoth &&
                foodFitsBoth({
                  showCalories,
                  proteinG: day.total.total,
                  range: day.range,
                  caloriesEaten: caloriesComplete ? loggedCalories?.total ?? null : null,
                  calorieGoal,
                  caloriesComplete,
                  foodProteinG: recent.protein_g,
                  foodCalories: recent.calories,
                });
              return (
                <View key={recent.key} style={styles.recent}>
                  <Pressable
                    onPress={() => setPortionFood(recent)}
                    onLongPress={() => togglePinnedFood(recent.key)}
                    accessibilityRole="button"
                    accessibilityLabel={`${recent.food_name}, ${Math.round(recent.protein_g)} grams${recent.pinned ? ', pinned' : ''}`}
                    style={styles.recentBody}
                  >
                    <View style={styles.recentCopy}>
                      <AppText variant="bodyStrong" numberOfLines={1}>
                        {recent.pinned ? 'Pinned · ' : ''}
                        {recent.food_name}
                      </AppText>
                      <AppText variant="caption" tone="secondary">
                        {Math.round(recent.protein_g)}g
                        {showCalories && recent.calories != null ? ` · ${Math.round(recent.calories)} kcal` : ''}
                        {fits ? ' · Fits both' : ''}
                      </AppText>
                    </View>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Add ${recent.food_name}`}
                    onPress={() => logAgain(recent)}
                    style={({ pressed }) => [styles.plus, pressed && styles.pressed]}
                    hitSlop={8}
                  >
                    <Icon name="plus" size={18} color={colors.white} />
                  </Pressable>
                </View>
              );
            })}
          </View>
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
          message={isToday ? 'Log food or use Quick add. A rough estimate still counts.' : `Add a meal for ${formatShortDay(selectedDate)}.`}
        />
      ) : !day.override ? (
        <Pressable accessibilityRole="button" onPress={() => openLog(navigation, 'SetTotal', ctx)} style={styles.setTotal}>
          <AppText variant="caption" tone="tertiary" align="center">
            {isToday ? 'Lost track? Set today’s total instead' : 'Set this day’s total instead'}
          </AppText>
        </Pressable>
      ) : null}

      <PortionSheet
        food={portionFood}
        visible={!!portionFood}
        showCalories={showCalories}
        currentProtein={day.total.total}
        currentCalories={loggedCalories?.mealsWithCalories ? loggedCalories.total : showCalories ? 0 : null}
        calorieGoal={calorieGoal}
        proteinRangeMin={day.range.min}
        pinned={!!portionFood && pinnedKeys.includes(portionFood.key)}
        onClose={() => setPortionFood(null)}
        onAdd={multiplier => {
          const food = portionFood;
          setPortionFood(null);
          if (food) logAgain(food, multiplier);
        }}
        onTogglePin={() => {
          if (portionFood) togglePinnedFood(portionFood.key);
        }}
        onCustom={() => {
          const food = portionFood;
          setPortionFood(null);
          if (!food) return;
          openLog(navigation, 'FoodDetail', {
            mode: 'add',
            food: {
              food_name: food.food_name,
              brand: food.brand,
              serving_quantity: food.serving_quantity,
              serving_unit: food.serving_unit,
              serving_description: '',
              serving_grams: null,
              protein_g: food.protein_g,
              calories: food.calories,
              carbs_g: food.carbs_g,
              fat_g: food.fat_g,
              external_provider: food.external_provider,
              external_food_id: food.external_food_id,
              custom_food_id: food.custom_food_id,
              barcode: null,
            },
            source: 'recent',
            date: selectedDate,
            src: 'today',
          });
        }}
      />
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
  actions: { marginTop: spacing.lg, flexDirection: 'row', gap: spacing.sm },
  primaryAction: {
    flex: 1.15,
    minHeight: 52,
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
    backgroundColor: colors.accent,
    ...shadows.button,
  },
  secondaryAction: {
    flex: 1,
    minHeight: 52,
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
    backgroundColor: colors.surface,
  },
  logButtonPressed: { backgroundColor: colors.accentPressed, transform: [{ scale: 0.98 }] },
  recents: { gap: spacing.sm },
  recent: {
    minHeight: 56,
    paddingLeft: spacing.md,
    paddingRight: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  recentBody: { flex: 1, paddingVertical: spacing.sm },
  recentCopy: { gap: 2 },
  plus: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
  },
  pressed: { opacity: 0.7 },
  stack: { gap: spacing.md, marginTop: spacing.lg },
  setTotal: { paddingVertical: spacing.lg },
  backToday: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radii.pill,
    backgroundColor: colors.accentTint,
  },
  logDateHint: { marginTop: spacing.sm },
});
