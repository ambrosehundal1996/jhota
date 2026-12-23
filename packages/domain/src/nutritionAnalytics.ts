import { addDays, compareLocalDates, lastNDates, parseLocalDate } from './dates';
import { displayFoodName, normalizedFoodKey } from './foodDisplay';
import { isGoalReached } from './goalStatus';
import { readRecorded } from './loggedDays';
import { isWeekend, type RangeForDate } from './progress';
import { recentFoodKey } from './recents';
import { computeGoalStreak, longestGoalStreak } from './streaks';
import type { DailyOverride, FoodLog, LocalDate, ProteinRange } from './types';
import { roundTo } from './units';

/** Completed-day windows. Today is excluded from averages unless a caller asks for chart points. */
export type NutritionPeriod =
  | 'last_7'
  | 'last_30'
  | 'last_90'
  | 'all_time'
  | 'current_week'
  | 'previous_week'
  | 'current_month'
  | 'previous_month';

export type CalorieTargetForDate = (date: LocalDate) => number | null;

export interface NutritionLog {
  log_date: LocalDate;
  logged_at: string;
  food_name: string;
  brand: string | null;
  serving_quantity: number | null;
  serving_unit: string | null;
  protein_g: number;
  calories: number | null;
  source: FoodLog['source'];
  deleted_at: string | null;
  external_provider: FoodLog['external_provider'];
  external_food_id: string | null;
  custom_food_id: string | null;
  notes?: string | null;
}

export interface PeriodWindow {
  start: LocalDate;
  end: LocalDate;
  /** Calendar days in the window, including unlogged days. */
  dayCount: number;
}

export interface ProteinPeriodMetrics {
  window: PeriodWindow;
  loggedDays: number;
  averageG: number | null;
  goalDays: number;
  inRangeDays: number;
  belowDays: number;
  aboveDays: number;
  /** Mean grams below that day's minimum, across logged days that missed it. Null when none missed. */
  averageShortfallG: number | null;
  goalRate: number | null;
  loggingRate: number | null;
}

export interface CaloriePeriodMetrics {
  window: PeriodWindow;
  reliableDays: number;
  averageKcal: number | null;
  averageDeltaKcal: number | null;
  withinBudgetDays: number;
  overBudgetDays: number;
  coverage: number | null;
}

export interface CombinedPeriodMetrics {
  proteinGoalDays: number;
  bothGoalDays: number;
  bothEligibleDays: number;
  averageKcalOnProteinGoalDays: number | null;
  kcalOnProteinGoalDays: number;
  averageProteinOnBudgetDays: number | null;
  proteinOnBudgetDays: number;
}

export interface FoodContribution {
  key: string;
  name: string;
  times: number;
  totalG: number;
  averageG: number;
  share: number;
  averageKcal: number | null;
  proteinPer100Kcal: number | null;
  calorieCoverage: number;
  usualServing: string | null;
}

export interface DayPartSplit {
  morningG: number;
  afternoonG: number;
  eveningG: number;
  days: number;
}

export interface EarlyProteinLink {
  thresholdG: number;
  earlyDays: number;
  earlyGoalDays: number;
  otherDays: number;
  otherGoalDays: number;
  earlyGoalRate: number;
  otherGoalRate: number;
}

export interface NutritionPeriodReport {
  period: NutritionPeriod;
  protein: ProteinPeriodMetrics;
  previousProtein: ProteinPeriodMetrics | null;
  proteinDeltaG: number | null;
  goalDaysDelta: number | null;
  calories: CaloriePeriodMetrics | null;
  previousCalories: CaloriePeriodMetrics | null;
  calorieDeltaKcal: number | null;
  combined: CombinedPeriodMetrics | null;
  foods: FoodContribution[];
  dayParts: DayPartSplit | null;
  earlyProtein: EarlyProteinLink | null;
  weekdayAverageG: number | null;
  weekendAverageG: number | null;
  weekdayDays: number;
  weekendDays: number;
  proteinByWeekday: (number | null)[];
  currentStreak: number;
  longestStreak: number;
  todayProteinG: number | null;
  todayInProgress: boolean;
}

const MIN_COMPARE_DAYS = 2;

function mondayOf(date: LocalDate): LocalDate {
  const day = parseLocalDate(date).getDay();
  const back = day === 0 ? 6 : day - 1;
  return addDays(date, -back);
}

function monthStart(date: LocalDate): LocalDate {
  return `${date.slice(0, 7)}-01`;
}

function datesBetween(start: LocalDate, end: LocalDate): LocalDate[] {
  if (compareLocalDates(start, end) > 0) return [];
  const dates: LocalDate[] = [];
  for (let date = start; compareLocalDates(date, end) <= 0; date = addDays(date, 1)) dates.push(date);
  return dates;
}

function windowOf(start: LocalDate, end: LocalDate): PeriodWindow {
  const dayCount = datesBetween(start, end).length;
  return { start, end, dayCount };
}

/** Completed windows end yesterday. Current week/month also end yesterday so today stays "in progress". */
export function periodWindow(
  period: NutritionPeriod,
  today: LocalDate,
  firstRecorded: LocalDate | null,
): PeriodWindow {
  const yesterday = addDays(today, -1);
  if (period === 'last_7') return windowOf(addDays(yesterday, -6), yesterday);
  if (period === 'last_30') return windowOf(addDays(yesterday, -29), yesterday);
  if (period === 'last_90') return windowOf(addDays(yesterday, -89), yesterday);
  if (period === 'all_time') return windowOf(firstRecorded && firstRecorded <= yesterday ? firstRecorded : yesterday, yesterday);
  if (period === 'current_week') {
    const start = mondayOf(today);
    const end = compareLocalDates(yesterday, start) < 0 ? start : yesterday;
    return windowOf(start, compareLocalDates(end, start) < 0 ? start : end);
  }
  if (period === 'previous_week') {
    const thisMonday = mondayOf(today);
    return windowOf(addDays(thisMonday, -7), addDays(thisMonday, -1));
  }
  if (period === 'current_month') {
    const start = monthStart(today);
    const end = compareLocalDates(yesterday, start) < 0 ? start : yesterday;
    return windowOf(start, end);
  }
  const prevMonthEnd = addDays(monthStart(today), -1);
  return windowOf(monthStart(prevMonthEnd), prevMonthEnd);
}

export function previousWindow(period: NutritionPeriod, current: PeriodWindow): PeriodWindow | null {
  if (period === 'all_time' || current.dayCount <= 0) return null;
  if (period === 'current_week') return windowOf(addDays(current.start, -7), addDays(current.start, -1));
  if (period === 'current_month') {
    const end = addDays(current.start, -1);
    return windowOf(monthStart(end), end);
  }
  const end = addDays(current.start, -1);
  return windowOf(addDays(end, -(current.dayCount - 1)), end);
}

function liveLogs(logs: readonly NutritionLog[]): NutritionLog[] {
  return logs.filter(log => !log.deleted_at && Number.isFinite(log.protein_g));
}

function logsOn(logs: readonly NutritionLog[], date: LocalDate): NutritionLog[] {
  return logs.filter(log => log.log_date === date);
}

/** A calorie day is reliable only when every live meal recorded calories, or the day has no meals. */
export function calorieDay(
  logs: readonly NutritionLog[],
  date: LocalDate,
): { reliable: boolean; kcal: number | null; mealCount: number; withCalories: number } {
  const day = logsOn(liveLogs(logs), date);
  if (!day.length) return { reliable: false, kcal: null, mealCount: 0, withCalories: 0 };
  let kcal = 0;
  let withCalories = 0;
  for (const log of day) {
    if (log.calories == null || !Number.isFinite(log.calories) || log.calories < 0) continue;
    kcal += log.calories;
    withCalories += 1;
  }
  const reliable = withCalories === day.length;
  return { reliable, kcal: reliable ? roundTo(kcal, 1) : null, mealCount: day.length, withCalories };
}

export function caloriesByDate(logs: readonly NutritionLog[]): Record<LocalDate, number> {
  const dates = new Set(liveLogs(logs).map(log => log.log_date));
  const out: Record<LocalDate, number> = {};
  for (const date of dates) {
    const day = calorieDay(logs, date);
    if (day.reliable && day.kcal != null) out[date] = day.kcal;
  }
  return out;
}

function proteinMetrics(
  totals: Readonly<Record<LocalDate, number>>,
  window: PeriodWindow,
  range: ProteinRange,
  rangeForDate?: RangeForDate,
): ProteinPeriodMetrics {
  const dates = datesBetween(window.start, window.end);
  let loggedDays = 0;
  let sum = 0;
  let goalDays = 0;
  let inRangeDays = 0;
  let belowDays = 0;
  let aboveDays = 0;
  let shortfall = 0;
  let shortfallDays = 0;
  for (const date of dates) {
    const recorded = readRecorded(totals, date);
    if (!recorded.recorded) continue;
    const goal = rangeForDate?.(date) ?? range;
    loggedDays += 1;
    sum += recorded.total;
    if (isGoalReached(recorded.total, goal)) goalDays += 1;
    if (recorded.total < goal.min) {
      belowDays += 1;
      shortfall += goal.min - recorded.total;
      shortfallDays += 1;
    } else if (recorded.total > goal.max) {
      aboveDays += 1;
    } else {
      inRangeDays += 1;
    }
  }
  return {
    window,
    loggedDays,
    averageG: loggedDays ? Math.round(sum / loggedDays) : null,
    goalDays,
    inRangeDays,
    belowDays,
    aboveDays,
    averageShortfallG: shortfallDays ? Math.round(shortfall / shortfallDays) : null,
    goalRate: loggedDays ? goalDays / loggedDays : null,
    loggingRate: window.dayCount ? loggedDays / window.dayCount : null,
  };
}

function calorieMetrics(
  logs: readonly NutritionLog[],
  proteinLogged: ReadonlySet<LocalDate>,
  window: PeriodWindow,
  targetForDate?: CalorieTargetForDate,
): CaloriePeriodMetrics {
  const dates = datesBetween(window.start, window.end);
  let reliableDays = 0;
  let sum = 0;
  let deltaSum = 0;
  let targeted = 0;
  let within = 0;
  let over = 0;
  for (const date of dates) {
    const day = calorieDay(logs, date);
    if (!day.reliable || day.kcal == null) continue;
    reliableDays += 1;
    sum += day.kcal;
    const target = targetForDate?.(date) ?? null;
    if (target != null && target > 0) {
      deltaSum += day.kcal - target;
      targeted += 1;
      if (day.kcal <= target) within += 1;
      else over += 1;
    }
  }
  return {
    window,
    reliableDays,
    averageKcal: reliableDays ? Math.round(sum / reliableDays) : null,
    averageDeltaKcal: targeted ? Math.round(deltaSum / targeted) : null,
    withinBudgetDays: within,
    overBudgetDays: over,
    coverage: proteinLogged.size ? reliableDays / proteinLogged.size : null,
  };
}

function loggedDates(totals: Readonly<Record<LocalDate, number>>, window: PeriodWindow): Set<LocalDate> {
  const set = new Set<LocalDate>();
  for (const date of datesBetween(window.start, window.end)) {
    if (readRecorded(totals, date).recorded) set.add(date);
  }
  return set;
}

function combinedMetrics(
  totals: Readonly<Record<LocalDate, number>>,
  logs: readonly NutritionLog[],
  window: PeriodWindow,
  range: ProteinRange,
  rangeForDate: RangeForDate | undefined,
  targetForDate: CalorieTargetForDate | undefined,
): CombinedPeriodMetrics {
  let proteinGoalDays = 0;
  let bothGoalDays = 0;
  let bothEligibleDays = 0;
  let kcalOnGoal = 0;
  let kcalOnGoalDays = 0;
  let proteinOnBudget = 0;
  let proteinOnBudgetDays = 0;
  for (const date of datesBetween(window.start, window.end)) {
    const recorded = readRecorded(totals, date);
    if (!recorded.recorded) continue;
    const goal = rangeForDate?.(date) ?? range;
    const reached = isGoalReached(recorded.total, goal);
    if (reached) proteinGoalDays += 1;
    const day = calorieDay(logs, date);
    const target = targetForDate?.(date) ?? null;
    if (!day.reliable || day.kcal == null || target == null || target <= 0) continue;
    bothEligibleDays += 1;
    if (day.kcal <= target) {
      proteinOnBudget += recorded.total;
      proteinOnBudgetDays += 1;
    }
    if (reached) {
      kcalOnGoal += day.kcal;
      kcalOnGoalDays += 1;
      if (day.kcal <= target) bothGoalDays += 1;
    }
  }
  return {
    proteinGoalDays,
    bothGoalDays,
    bothEligibleDays,
    averageKcalOnProteinGoalDays: kcalOnGoalDays ? Math.round(kcalOnGoal / kcalOnGoalDays) : null,
    kcalOnProteinGoalDays: kcalOnGoalDays,
    averageProteinOnBudgetDays: proteinOnBudgetDays ? Math.round(proteinOnBudget / proteinOnBudgetDays) : null,
    proteinOnBudgetDays,
  };
}

function foodKey(log: NutritionLog): string | null {
  const name = log.food_name.trim().toLowerCase();
  if (log.source === 'quick_add' && (name.length === 0 || name === 'quick add')) return null;
  if (name === 'meal' && log.source === 'ai_photo' && log.notes?.trim()) {
    return `ai:${normalizedFoodKey(log.notes.trim().split('\n')[0] ?? '')}`;
  }
  const identity = recentFoodKey(log);
  return identity.startsWith('name:') ? `norm:${normalizedFoodKey(log.food_name)}` : identity;
}

export function foodContributions(
  logs: readonly NutritionLog[],
  window: PeriodWindow,
  sort: 'frequent' | 'protein' | 'serving' | 'density' = 'protein',
): FoodContribution[] {
  const grouped = new Map<
    string,
    {
      name: string;
      times: number;
      totalG: number;
      kcalSum: number;
      kcalTimes: number;
      servings: Map<string, number>;
    }
  >();
  let proteinAll = 0;
  for (const log of liveLogs(logs)) {
    if (compareLocalDates(log.log_date, window.start) < 0 || compareLocalDates(log.log_date, window.end) > 0) continue;
    if (!(log.protein_g > 0)) continue;
    const key = foodKey(log);
    if (!key) continue;
    proteinAll += log.protein_g;
    const raw =
      log.food_name.trim().toLowerCase() === 'meal' && log.notes?.trim()
        ? log.notes.trim().split('\n')[0]!.slice(0, 80)
        : log.food_name.trim() || 'Meal';
    const serving =
      log.serving_quantity != null && log.serving_unit
        ? `${roundTo(log.serving_quantity, 2)} ${log.serving_unit}`
        : null;
    const existing = grouped.get(key);
    const kcal = log.calories != null && Number.isFinite(log.calories) && log.calories >= 0 ? log.calories : null;
    if (existing) {
      existing.times += 1;
      existing.totalG += log.protein_g;
      if (kcal != null) {
        existing.kcalSum += kcal;
        existing.kcalTimes += 1;
      }
      if (serving) existing.servings.set(serving, (existing.servings.get(serving) ?? 0) + 1);
    } else {
      grouped.set(key, {
        name: displayFoodName(raw),
        times: 1,
        totalG: log.protein_g,
        kcalSum: kcal ?? 0,
        kcalTimes: kcal != null ? 1 : 0,
        servings: new Map(serving ? [[serving, 1]] : []),
      });
    }
  }
  const rows: FoodContribution[] = [...grouped.entries()].map(([key, row]) => {
    const coverage = row.times ? row.kcalTimes / row.times : 0;
    const averageKcal = row.kcalTimes ? Math.round(row.kcalSum / row.kcalTimes) : null;
    const densityReady = coverage >= 0.8 && row.kcalTimes >= 2 && row.kcalSum > 0;
    const usual = [...row.servings.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    return {
      key,
      name: row.name,
      times: row.times,
      totalG: Math.round(row.totalG),
      averageG: Math.round(row.totalG / row.times),
      share: proteinAll > 0 ? row.totalG / proteinAll : 0,
      averageKcal,
      proteinPer100Kcal: densityReady ? Math.round((row.totalG / row.kcalSum) * 1000) / 10 : null,
      calorieCoverage: coverage,
      usualServing: usual,
    };
  });
  rows.sort((a, b) => {
    if (sort === 'frequent') return b.times - a.times || b.totalG - a.totalG;
    if (sort === 'serving') return b.averageG - a.averageG || b.times - a.times;
    if (sort === 'density') {
      const ad = a.proteinPer100Kcal ?? -1;
      const bd = b.proteinPer100Kcal ?? -1;
      return bd - ad || b.totalG - a.totalG;
    }
    return b.totalG - a.totalG || b.times - a.times;
  });
  return rows;
}

function dayPart(loggedAt: string): 'morning' | 'afternoon' | 'evening' {
  const hour = new Date(loggedAt).getHours();
  if (hour < 12) return 'morning';
  if (hour < 17) return 'afternoon';
  return 'evening';
}

function dayParts(logs: readonly NutritionLog[], window: PeriodWindow): DayPartSplit | null {
  const days = new Set<LocalDate>();
  const split = { morningG: 0, afternoonG: 0, eveningG: 0, days: 0 };
  for (const log of liveLogs(logs)) {
    if (compareLocalDates(log.log_date, window.start) < 0 || compareLocalDates(log.log_date, window.end) > 0) continue;
    if (!(log.protein_g > 0)) continue;
    days.add(log.log_date);
    const part = dayPart(log.logged_at);
    if (part === 'morning') split.morningG += log.protein_g;
    else if (part === 'afternoon') split.afternoonG += log.protein_g;
    else split.eveningG += log.protein_g;
  }
  if (days.size < 3) return null;
  return {
    morningG: Math.round(split.morningG),
    afternoonG: Math.round(split.afternoonG),
    eveningG: Math.round(split.eveningG),
    days: days.size,
  };
}

function earlyProtein(
  logs: readonly NutritionLog[],
  totals: Readonly<Record<LocalDate, number>>,
  window: PeriodWindow,
  range: ProteinRange,
  rangeForDate?: RangeForDate,
): EarlyProteinLink | null {
  const thresholdG = 40;
  let earlyDays = 0;
  let earlyGoalDays = 0;
  let otherDays = 0;
  let otherGoalDays = 0;
  for (const date of datesBetween(window.start, window.end)) {
    const recorded = readRecorded(totals, date);
    if (!recorded.recorded) continue;
    const morning = liveLogs(logs)
      .filter(log => log.log_date === date && dayPart(log.logged_at) === 'morning')
      .reduce((sum, log) => sum + log.protein_g, 0);
    const reached = isGoalReached(recorded.total, rangeForDate?.(date) ?? range);
    if (morning >= thresholdG) {
      earlyDays += 1;
      if (reached) earlyGoalDays += 1;
    } else {
      otherDays += 1;
      if (reached) otherGoalDays += 1;
    }
  }
  if (earlyDays < 3 || otherDays < 3) return null;
  return {
    thresholdG,
    earlyDays,
    earlyGoalDays,
    otherDays,
    otherGoalDays,
    earlyGoalRate: earlyGoalDays / earlyDays,
    otherGoalRate: otherGoalDays / otherDays,
  };
}

function weekdaySplit(
  totals: Readonly<Record<LocalDate, number>>,
  window: PeriodWindow,
): { weekdayAverageG: number | null; weekendAverageG: number | null; weekdayDays: number; weekendDays: number; byWeekday: (number | null)[] } {
  const sums = Array.from({ length: 7 }, () => 0);
  const counts = Array.from({ length: 7 }, () => 0);
  let weekdaySum = 0;
  let weekdayDays = 0;
  let weekendSum = 0;
  let weekendDays = 0;
  for (const date of datesBetween(window.start, window.end)) {
    const recorded = readRecorded(totals, date);
    if (!recorded.recorded) continue;
    const dow = parseLocalDate(date).getDay();
    sums[dow] = (sums[dow] ?? 0) + recorded.total;
    counts[dow] = (counts[dow] ?? 0) + 1;
    if (isWeekend(date)) {
      weekendSum += recorded.total;
      weekendDays += 1;
    } else {
      weekdaySum += recorded.total;
      weekdayDays += 1;
    }
  }
  return {
    weekdayAverageG: weekdayDays ? Math.round(weekdaySum / weekdayDays) : null,
    weekendAverageG: weekendDays ? Math.round(weekendSum / weekendDays) : null,
    weekdayDays,
    weekendDays,
    byWeekday: sums.map((sum, i) => ((counts[i] ?? 0) > 0 ? Math.round(sum / (counts[i] ?? 1)) : null)),
  };
}

function firstRecorded(totals: Readonly<Record<LocalDate, number>>, today: LocalDate): LocalDate | null {
  const dates = Object.keys(totals)
    .filter(date => date < today && readRecorded(totals, date).recorded)
    .sort();
  return dates[0] ?? null;
}

export interface NutritionAnalyticsInput {
  totals: Readonly<Record<LocalDate, number>>;
  logs: readonly NutritionLog[];
  today: LocalDate;
  range: ProteinRange;
  rangeForDate?: RangeForDate;
  showCalories: boolean;
  calorieTargetForDate?: CalorieTargetForDate;
  period: NutritionPeriod;
  foodSort?: 'frequent' | 'protein' | 'serving' | 'density';
}

export function nutritionPeriodReport(input: NutritionAnalyticsInput): NutritionPeriodReport {
  const window = periodWindow(input.period, input.today, firstRecorded(input.totals, input.today));
  const protein = proteinMetrics(input.totals, window, input.range, input.rangeForDate);
  const prev = previousWindow(input.period, window);
  const previousProtein = prev ? proteinMetrics(input.totals, prev, input.range, input.rangeForDate) : null;
  const proteinDeltaG =
    protein.averageG !== null &&
    previousProtein?.averageG != null &&
    protein.loggedDays >= MIN_COMPARE_DAYS &&
    previousProtein.loggedDays >= MIN_COMPARE_DAYS
      ? protein.averageG - previousProtein.averageG
      : null;
  const goalDaysDelta =
    previousProtein && protein.loggedDays >= MIN_COMPARE_DAYS && previousProtein.loggedDays >= MIN_COMPARE_DAYS
      ? protein.goalDays - previousProtein.goalDays
      : null;

  const showCalories = input.showCalories;
  const calories = showCalories
    ? calorieMetrics(input.logs, loggedDates(input.totals, window), window, input.calorieTargetForDate)
    : null;
  const previousCalories =
    showCalories && prev
      ? calorieMetrics(input.logs, loggedDates(input.totals, prev), prev, input.calorieTargetForDate)
      : null;
  const calorieDeltaKcal =
    calories?.averageKcal != null &&
    previousCalories?.averageKcal != null &&
    calories.reliableDays >= MIN_COMPARE_DAYS &&
    previousCalories.reliableDays >= MIN_COMPARE_DAYS
      ? calories.averageKcal - previousCalories.averageKcal
      : null;

  const split = weekdaySplit(input.totals, window);
  const todayRecorded = readRecorded(input.totals, input.today);
  return {
    period: input.period,
    protein,
    previousProtein,
    proteinDeltaG,
    goalDaysDelta,
    calories,
    previousCalories,
    calorieDeltaKcal,
    combined: showCalories
      ? combinedMetrics(input.totals, input.logs, window, input.range, input.rangeForDate, input.calorieTargetForDate)
      : null,
    foods: foodContributions(input.logs, window, input.foodSort ?? 'protein'),
    dayParts: dayParts(input.logs, window),
    earlyProtein: earlyProtein(input.logs, input.totals, window, input.range, input.rangeForDate),
    weekdayAverageG: split.weekdayAverageG,
    weekendAverageG: split.weekendAverageG,
    weekdayDays: split.weekdayDays,
    weekendDays: split.weekendDays,
    proteinByWeekday: split.byWeekday,
    currentStreak: computeGoalStreak(input.totals, input.today, input.range.min, input.rangeForDate),
    longestStreak: longestGoalStreak(input.totals, input.today, input.range.min, input.rangeForDate),
    todayProteinG: todayRecorded.recorded ? Math.round(todayRecorded.total) : null,
    todayInProgress: true,
  };
}

/** Chart points for a rolling window that still shows today, marked in progress by the caller. */
export function rollingChartDates(today: LocalDate, days: number): LocalDate[] {
  return lastNDates(today, days);
}

/** Logged completed days in the last `days` calendar days ending yesterday. */
export function completedLoggingDays(
  totals: Readonly<Record<LocalDate, number>>,
  today: LocalDate,
  days: number,
): number {
  const yesterday = addDays(today, -1);
  return lastNDates(yesterday, days).filter(date => readRecorded(totals, date).recorded).length;
}

export interface OverviewChartDay {
  date: LocalDate;
  proteinG: number | null;
  calories: number | null;
  caloriesReliable: boolean;
  inProgress: boolean;
  goalMin: number;
  goalMax: number;
  calorieTarget: number | null;
}

/** Last 7 calendar days including today. Unlogged days stay null. */
export function overviewChartDays(input: {
  today: LocalDate;
  totals: Readonly<Record<LocalDate, number>>;
  logs: readonly NutritionLog[];
  rangeForDate: RangeForDate;
  showCalories: boolean;
  calorieTargetForDate?: CalorieTargetForDate;
}): OverviewChartDay[] {
  return lastNDates(input.today, 7).map(date => {
    const recorded = readRecorded(input.totals, date);
    const day = input.showCalories ? calorieDay(input.logs, date) : null;
    const range = input.rangeForDate(date);
    return {
      date,
      proteinG: recorded.recorded ? recorded.total : null,
      calories: day?.reliable ? day.kcal : null,
      caloriesReliable: day?.reliable === true,
      inProgress: date === input.today,
      goalMin: range.min,
      goalMax: range.max,
      calorieTarget: input.showCalories ? (input.calorieTargetForDate?.(date) ?? null) : null,
    };
  });
}

export function overrideProteinTotals(
  logs: readonly Pick<FoodLog, 'protein_g' | 'deleted_at' | 'log_date'>[],
  overrides: readonly Pick<DailyOverride, 'protein_total_g' | 'deleted_at' | 'log_date'>[],
): Record<LocalDate, number> {
  const byDate = new Map<LocalDate, number>();
  for (const log of logs) {
    if (log.deleted_at) continue;
    byDate.set(log.log_date, (byDate.get(log.log_date) ?? 0) + log.protein_g);
  }
  for (const override of overrides) {
    if (!override.deleted_at) byDate.set(override.log_date, override.protein_total_g);
  }
  return Object.fromEntries(byDate);
}
