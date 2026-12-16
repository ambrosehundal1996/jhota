import { deriveRecentFoods, lastNDates, reminderFirstName, sumLoggedCalories, toLocalDate } from '@jota/domain';
import { NativeModules, Platform } from 'react-native';
import { ingestWidgetQuickAdd } from '../../features/logging/actions';
import { getState } from '../../state/appStore';
import { selectDay, selectRangeForDate, selectTotalsByDate } from '../../state/selectors';

interface PendingWidgetQuickAdd {
  id: string;
  grams: number;
  date: string;
  loggedAt: string;
  name?: string | null;
  calories?: number | null;
  surface?: string | null;
  kind?: string | null;
}

export interface WidgetStatus {
  hasLockScreenActivity: boolean;
  liveActivitiesEnabled: boolean;
  hasHomeWidget: boolean;
  widgetFamilies: string[];
}

interface SharedWidgetStoreModule {
  setSnapshot(json: string): Promise<boolean>;
  takePendingQuickAdds(): Promise<PendingWidgetQuickAdd[]>;
  getWidgetStatus?(): Promise<WidgetStatus>;
}

const native: SharedWidgetStoreModule | undefined =
  Platform.OS === 'ios' ? (NativeModules.SharedWidgetStore as SharedWidgetStoreModule | undefined) : undefined;

/** Shape read by the Swift widget (keep in sync with WidgetSnapshot.swift). */
export interface WidgetSnapshot {
  version: 1;
  date: string;
  total: number;
  goalMin: number;
  goalMax: number;
  toGoal: number;
  firstName: string | null;
  reached: boolean;
  isOverride: boolean;
  week: { date: string; total: number; reached: boolean }[];
  updatedAt: string;
  showCalories: boolean;
  /** Rounded logged kcal sum, or null when none of today's meals have calorie info. */
  calories: number | null;
  /** Daily calorie target, only when Show calories is on and a goal is set. */
  calorieGoal: number | null;
  /** Three most recent named foods, shown when calories are tracked. */
  recents: { name: string; grams: number; calories: number | null }[];
}

export function buildWidgetSnapshot(now = new Date()): WidgetSnapshot {
  const state = getState();
  const today = toLocalDate(now);
  const day = selectDay(state, today);
  const totals = selectTotalsByDate(state);
  const rangeForDate = selectRangeForDate(state);
  const showCalories = state.profile?.show_calories === true;
  const calorieSum = sumLoggedCalories(day.logs);
  const calorieGoal = state.profile?.calorie_goal;
  return {
    version: 1,
    date: today,
    total: Math.round(day.total.total),
    goalMin: day.range.min,
    goalMax: day.range.max,
    toGoal: day.status.toGoal,
    firstName: reminderFirstName(state.profile?.display_name),
    reached: day.status.reached,
    isOverride: day.total.source === 'override',
    week: lastNDates(today, 7).map(date => {
      const total = Math.round(totals[date] ?? 0);
      return { date, total, reached: total >= rangeForDate(date).min };
    }),
    updatedAt: now.toISOString(),
    showCalories,
    calories: showCalories && calorieSum.mealsWithCalories > 0 ? Math.round(calorieSum.total) : null,
    calorieGoal: showCalories && calorieGoal != null ? Math.round(calorieGoal) : null,
    recents: deriveRecentFoods(Object.values(state.logs), 8)
      .map(food => ({
        name: food.food_name.trim().slice(0, 40),
        grams: Math.round(food.protein_g),
        calories: food.calories == null || !Number.isFinite(food.calories) ? null : Math.round(food.calories),
      }))
      .filter(food => food.name.length > 0 && food.grams > 0 && food.grams <= 500)
      .slice(0, 3),
  };
}

let lastJson = '';

export async function ingestPendingWidgetLogs(): Promise<number> {
  if (!native?.takePendingQuickAdds) return 0;
  try {
    const pending = await native.takePendingQuickAdds();
    if (!pending?.length) return 0;
    return pending.filter(item => !!ingestWidgetQuickAdd(item)).length;
  } catch (error) {
    if (__DEV__) console.warn('[widget] ingest failed', error);
    return 0;
  }
}

export async function getWidgetStatus(): Promise<WidgetStatus | null> {
  if (!native?.getWidgetStatus) return null;
  try {
    return await native.getWidgetStatus();
  } catch (error) {
    if (__DEV__) console.warn('[widget] status check failed', error);
    return null;
  }
}

export async function updateWidget(force = false): Promise<void> {
  if (!native || !getState().profile?.onboarding_complete) return;
  const ingested = await ingestPendingWidgetLogs();
  const snapshot = buildWidgetSnapshot();
  const { updatedAt: _ignored, ...comparable } = snapshot;
  const key = JSON.stringify(comparable);
  if (!force && !ingested && key === lastJson) return;
  lastJson = key;
  try {
    await native.setSnapshot(JSON.stringify(snapshot));
  } catch (error) {
    if (__DEV__) console.warn('[widget] update failed', error);
  }
}
