import type { DailyOverride, FoodLog, LocalDate } from './types';
import { roundTo } from './units';

type LogLike = Pick<FoodLog, 'protein_g' | 'deleted_at'>;
type OverrideLike = Pick<DailyOverride, 'protein_total_g' | 'deleted_at'>;

export interface DailyTotal {
  total: number;
  /** Sum of individual entries, regardless of any override. */
  loggedTotal: number;
  source: 'logs' | 'override';
  entryCount: number;
}

export interface LoggedCalories {
  total: number;
  mealsWithCalories: number;
  mealCount: number;
}

type CalorieLog = Pick<FoodLog, 'calories' | 'deleted_at'>;

/** Sums kcal only from live meals that recorded a calorie value. Missing is omitted, not zero. */
export function sumLoggedCalories(logs: readonly CalorieLog[]): LoggedCalories {
  const live = logs.filter(log => !log.deleted_at);
  let total = 0;
  let mealsWithCalories = 0;
  for (const log of live) {
    const kcal = log.calories;
    if (kcal == null || !Number.isFinite(kcal) || kcal < 0) continue;
    total += kcal;
    mealsWithCalories += 1;
  }
  return { total: roundTo(total, 1), mealsWithCalories, mealCount: live.length };
}

/** Empty text means no daily target. A target is a whole number from 1 to 20,000. */
export function parseCalorieGoal(text: string): { value: number | null; valid: boolean } {
  const trimmed = text.trim().replace(/,/g, '');
  if (!trimmed) return { value: null, valid: true };
  const n = Number(trimmed);
  if (!Number.isFinite(n) || n < 1 || n > 20_000) return { value: null, valid: false };
  return { value: Math.round(n), valid: true };
}

/** Empty text is valid and means unknown (null), never 0. */
export function parseOptionalCalories(text: string): { value: number | null; valid: boolean } {
  const trimmed = text.trim();
  if (!trimmed) return { value: null, valid: true };
  const n = Number(trimmed.replace(',', '.'));
  if (!Number.isFinite(n) || n < 0 || n > 20_000) return { value: null, valid: false };
  return { value: Math.round(n), valid: true };
}

export function loggedCaloriesCopy(sum: LoggedCalories): { line: string; caption: string | null } {
  if (sum.mealsWithCalories === 0) return { line: 'No calorie info yet', caption: null };
  const line = `${Math.round(sum.total)} kcal logged`;
  if (sum.mealsWithCalories < sum.mealCount) {
    return { line, caption: 'From meals with calorie info' };
  }
  return { line, caption: null };
}

export function sumLoggedProtein(logs: readonly LogLike[]): number {
  return roundTo(
    logs.reduce((sum, log) => (log.deleted_at ? sum : sum + log.protein_g), 0),
    1,
  );
}

/** If a daily override exists it is the day's total; otherwise the sum of food logs. */
export function computeDailyTotal(
  logs: readonly LogLike[],
  override?: OverrideLike | null,
): DailyTotal {
  const live = logs.filter(log => !log.deleted_at);
  const loggedTotal = sumLoggedProtein(live);
  const activeOverride = override && !override.deleted_at ? override : null;
  return {
    total: activeOverride ? roundTo(activeOverride.protein_total_g, 1) : loggedTotal,
    loggedTotal,
    source: activeOverride ? 'override' : 'logs',
    entryCount: live.length,
  };
}

export function computeTotalsByDate(
  logs: readonly Pick<FoodLog, 'protein_g' | 'deleted_at' | 'log_date'>[],
  overrides: readonly Pick<DailyOverride, 'protein_total_g' | 'deleted_at' | 'log_date'>[],
): Record<LocalDate, number> {
  const logsByDate = new Map<LocalDate, LogLike[]>();
  for (const log of logs) {
    if (log.deleted_at) continue;
    const list = logsByDate.get(log.log_date) ?? [];
    list.push(log);
    logsByDate.set(log.log_date, list);
  }
  const overrideByDate = new Map<LocalDate, OverrideLike>();
  for (const override of overrides) {
    if (!override.deleted_at) overrideByDate.set(override.log_date, override);
  }
  const dates = new Set<LocalDate>([...logsByDate.keys(), ...overrideByDate.keys()]);
  const totals: Record<LocalDate, number> = {};
  for (const date of dates) {
    totals[date] = computeDailyTotal(logsByDate.get(date) ?? [], overrideByDate.get(date)).total;
  }
  return totals;
}
