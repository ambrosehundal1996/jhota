import {
  computeAdaptiveRange,
  computeDailyTotal,
  computeTotalsByDate,
  deriveRecentFoods,
  goalStatus,
  resolveCalorieTarget,
  resolveGoal,
  type LocalDate,
  type ProteinRange,
} from '@jota/domain';
import type { DailyOverride, FoodLog } from '../types/models';
import type { AppData } from './appStore';

export const FALLBACK_RANGE: ProteinRange = { min: 120, max: 160 };

export function selectRange(state: Pick<AppData, 'profile'>): ProteinRange {
  const { profile } = state;
  if (profile?.protein_goal_min && profile.protein_goal_max) {
    return { min: profile.protein_goal_min, max: profile.protein_goal_max };
  }
  return FALLBACK_RANGE;
}

export function logsForDate(logs: Record<string, FoodLog>, date: LocalDate): FoodLog[] {
  return Object.values(logs)
    .filter(log => log.log_date === date && !log.deleted_at)
    .sort((a, b) => (a.logged_at < b.logged_at ? -1 : 1));
}

export function overrideForDate(overrides: Record<string, DailyOverride>, date: LocalDate): DailyOverride | null {
  return Object.values(overrides).find(o => o.log_date === date && !o.deleted_at) ?? null;
}

export function selectRangeForDate(
  state: Pick<AppData, 'logs' | 'overrides' | 'profile'> & Partial<Pick<AppData, 'flags'>>,
): (date: LocalDate) => ProteinRange {
  const base = selectRange(state);
  const changes = state.flags?.goalChanges ?? [];
  const baseForDate = (date: LocalDate) => (changes.length ? resolveGoal(date, changes, base).range : base);
  if (state.profile?.adaptive_range !== true) return baseForDate;
  const totals = selectTotalsByDate(state);
  return (date: LocalDate) => computeAdaptiveRange(date, baseForDate(date), totals, true, baseForDate).range;
}

export function selectDay(
  state: Pick<AppData, 'logs' | 'overrides' | 'profile'> & Partial<Pick<AppData, 'flags'>>,
  date: LocalDate,
) {
  const logs = logsForDate(state.logs, date);
  const override = overrideForDate(state.overrides, date);
  const total = computeDailyTotal(logs, override);
  const base = selectRange(state);
  const changes = state.flags?.goalChanges ?? [];
  const baseForDate = (d: LocalDate) => (changes.length ? resolveGoal(d, changes, base).range : base);
  const totals = selectTotalsByDate(state);
  const adaptive = computeAdaptiveRange(date, baseForDate(date), totals, state.profile?.adaptive_range === true, baseForDate);
  const range = adaptive.range;
  return { date, logs, override, total, range, baseRange: adaptive.baseRange, adaptive, status: goalStatus(total.total, range) };
}

export type DaySnapshot = ReturnType<typeof selectDay>;

export function selectTotalsByDate(state: Pick<AppData, 'logs' | 'overrides'>): Record<LocalDate, number> {
  return computeTotalsByDate(Object.values(state.logs), Object.values(state.overrides));
}

export function selectCalorieTargetForDate(
  state: Pick<AppData, 'profile'> & Partial<Pick<AppData, 'flags'>>,
): (date: LocalDate) => number | null {
  const current = state.profile?.calorie_goal ?? null;
  const changes = state.flags?.calorieTargetChanges ?? [];
  return (date: LocalDate) => resolveCalorieTarget(date, changes, current);
}

export function selectRecents(state: Pick<AppData, 'logs'>, limit = 12) {
  return deriveRecentFoods(Object.values(state.logs), limit);
}

export function selectFavorites(state: Pick<AppData, 'favorites'>) {
  return Object.values(state.favorites)
    .filter(f => !f.deleted_at)
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
}

export function selectCustomFoods(state: Pick<AppData, 'customFoods'>) {
  return Object.values(state.customFoods)
    .filter(f => !f.deleted_at)
    .sort((a, b) => a.food_name.localeCompare(b.food_name));
}

export function findFavorite(
  state: Pick<AppData, 'favorites'>,
  food: { external_provider: string | null; external_food_id: string | null; custom_food_id: string | null; food_name: string },
) {
  return selectFavorites(state).find(f =>
    food.external_food_id
      ? f.external_provider === food.external_provider && f.external_food_id === food.external_food_id
      : food.custom_food_id
        ? f.custom_food_id === food.custom_food_id
        : !f.external_food_id && !f.custom_food_id && f.food_name.toLowerCase() === food.food_name.toLowerCase(),
  );
}
