import { addDays, compareLocalDates, lastNDates } from './dates';
import { displayFoodName, normalizedFoodKey } from './foodDisplay';
import { isGoalReached } from './goalStatus';
import { readRecorded } from './loggedDays';
import { recentFoodKey } from './recents';
import type { RangeForDate } from './progress';
import { longestGoalStreak } from './streaks';
import type { FoodLog, LocalDate, ProteinRange } from './types';

/**
 * Fallback: the app stores only the current protein range on the profile.
 * Historical days use today’s range. Do not treat that as a recorded history.
 */
export type TrendRange = 7 | 30 | 90;
export type MvpSort = 'frequent' | 'contributors';

export type AnalyticsLog = Pick<
  FoodLog,
  | 'log_date'
  | 'logged_at'
  | 'food_name'
  | 'brand'
  | 'protein_g'
  | 'source'
  | 'notes'
  | 'deleted_at'
  | 'external_provider'
  | 'external_food_id'
  | 'custom_food_id'
>;

/** Days with any recorded protein before today. Unlogged days are omitted, not treated as zero. */
export function eligibleDates(
  totalsByDate: Readonly<Record<LocalDate, number>>,
  today: LocalDate,
): LocalDate[] {
  return Object.keys(totalsByDate)
    .filter(date => date < today && Number.isFinite(totalsByDate[date]) && (totalsByDate[date] ?? 0) > 0)
    .sort();
}

export function dailyScore(total: number, goalMin: number): number {
  if (!(goalMin > 0) || !Number.isFinite(total) || total < 0) return 0;
  return Math.min(total / goalMin, 1) * 100;
}

export interface ConsistencyScoreSummary {
  score: number;
  previousScore: number | null;
  delta: number | null;
  eligibleDays: number;
  goalDays: number;
  windowDays: number;
  /** Logged-protein consistency, not confirmed complete intake. */
  provisional: true;
}

/** Most recent eligible logged days used for the score. */
export const SCORE_WINDOW = 14;
/** Unlock once the user has this many completed logged days. */
export const SCORE_MIN_DAYS = 7;

export function consistencyScore(
  totalsByDate: Readonly<Record<LocalDate, number>>,
  today: LocalDate,
  range: ProteinRange,
  window = SCORE_WINDOW,
  minDays = SCORE_MIN_DAYS,
): ConsistencyScoreSummary | null {
  const eligible = eligibleDates(totalsByDate, today);
  if (eligible.length < minDays || !(range.min > 0)) return null;
  const currentDates = eligible.slice(-window);
  const score = Math.round(
    currentDates.reduce((sum, date) => sum + dailyScore(totalsByDate[date] ?? 0, range.min), 0) / currentDates.length,
  );
  const priorDates = eligible.slice(0, -currentDates.length).slice(-window);
  const previousScore =
    priorDates.length >= minDays
      ? Math.round(
          priorDates.reduce((sum, date) => sum + dailyScore(totalsByDate[date] ?? 0, range.min), 0) / priorDates.length,
        )
      : null;
  return {
    score,
    previousScore,
    delta: previousScore === null ? null : score - previousScore,
    eligibleDays: currentDates.length,
    goalDays: currentDates.filter(date => isGoalReached(totalsByDate[date] ?? 0, range)).length,
    windowDays: window,
    provisional: true,
  };
}

export interface TrendPoint {
  date: LocalDate;
  total: number;
  tracked: boolean;
}

export interface ProteinTrendSummary {
  days: TrendRange;
  points: TrendPoint[];
  average: number | null;
  previousAverage: number | null;
  deltaG: number | null;
  percentChange: number | null;
  loggedDays: number;
}

export function proteinTrend(
  totalsByDate: Readonly<Record<LocalDate, number>>,
  today: LocalDate,
  days: TrendRange,
): ProteinTrendSummary {
  const end = addDays(today, -1);
  const dates = lastNDates(end, days);
  const points = dates.map(date => {
    const total = Number.isFinite(totalsByDate[date]) ? Math.max(0, totalsByDate[date] ?? 0) : 0;
    return { date, total, tracked: total > 0 };
  });
  const logged = points.filter(p => p.tracked);
  const average = logged.length ? Math.round(logged.reduce((sum, p) => sum + p.total, 0) / logged.length) : null;
  const prevDates = lastNDates(addDays(end, -days), days);
  const prevLogged = prevDates
    .map(date => totalsByDate[date] ?? 0)
    .filter(total => Number.isFinite(total) && total > 0);
  const previousAverage = prevLogged.length
    ? Math.round(prevLogged.reduce((sum, total) => sum + total, 0) / prevLogged.length)
    : null;
  const deltaG = average !== null && previousAverage !== null ? average - previousAverage : null;
  const percentChange =
    deltaG !== null && previousAverage !== null && previousAverage > 0
      ? Math.round((deltaG / previousAverage) * 100)
      : null;
  return { days, points, average, previousAverage, deltaG, percentChange, loggedDays: logged.length };
}

export interface ProteinMvp {
  key: string;
  /** Normalized name shown in the UI. */
  name: string;
  /** First stored name that grouped into this row. Protein grams are never rewritten. */
  rawName: string;
  times: number;
  averageG: number;
  totalG: number;
}

function isGenericName(log: AnalyticsLog): boolean {
  const name = log.food_name.trim().toLowerCase();
  if (log.source === 'quick_add' && (name.length === 0 || name === 'quick add')) return true;
  if (name === 'meal' && log.source === 'ai_photo' && !log.notes?.trim()) return true;
  return false;
}

export function proteinMvpKey(log: AnalyticsLog): string | null {
  if (isGenericName(log)) return null;
  if (log.source === 'ai_photo' && log.food_name.trim().toLowerCase() === 'meal' && log.notes?.trim()) {
    return `ai:${log.notes.trim().toLowerCase()}`;
  }
  return recentFoodKey(log);
}

function liveInWindow(logs: readonly AnalyticsLog[], start: LocalDate, end: LocalDate): AnalyticsLog[] {
  return logs.filter(
    log =>
      !log.deleted_at &&
      Number.isFinite(log.protein_g) &&
      log.protein_g > 0 &&
      compareLocalDates(log.log_date, start) >= 0 &&
      compareLocalDates(log.log_date, end) <= 0,
  );
}

export function proteinMvps(
  logs: readonly AnalyticsLog[],
  start: LocalDate,
  end: LocalDate,
  sort: MvpSort = 'contributors',
): ProteinMvp[] {
  const grouped = new Map<string, { name: string; rawName: string; times: number; totalG: number }>();
  for (const log of liveInWindow(logs, start, end)) {
    const identity = proteinMvpKey(log);
    if (!identity) continue;
    const rawName =
      log.food_name.trim().toLowerCase() === 'meal' && log.notes?.trim()
        ? log.notes.trim().split('\n')[0]!.slice(0, 80)
        : log.food_name.trim() || 'Meal';
    const name = displayFoodName(rawName);
    // Name-only logs can share a display name. Catalog and custom foods stay separate.
    const key = identity.startsWith('name:') || identity.startsWith('ai:') ? `norm:${normalizedFoodKey(rawName)}` : identity;
    const existing = grouped.get(key);
    if (existing) {
      existing.times += 1;
      existing.totalG += log.protein_g;
      if (rawName.length < existing.rawName.length) existing.rawName = rawName;
    } else {
      grouped.set(key, { name, rawName, times: 1, totalG: log.protein_g });
    }
  }
  const rows: ProteinMvp[] = [...grouped.entries()].map(([key, row]) => ({
    key,
    name: row.name,
    rawName: row.rawName,
    times: row.times,
    totalG: Math.round(row.totalG),
    averageG: Math.round(row.totalG / row.times),
  }));
  rows.sort((a, b) =>
    sort === 'frequent' ? b.times - a.times || b.totalG - a.totalG : b.totalG - a.totalG || b.times - a.times,
  );
  return rows;
}

export interface MonthRecord {
  year: number;
  month: number;
  goalDays: number;
  trackedDays: number;
  average: number | null;
}

export interface PersonalRecords {
  bestGoalMonth: MonthRecord | null;
  bestLoggedMonth: MonthRecord | null;
  bestAverageMonth: MonthRecord | null;
  longestStreak: number;
}

const AVERAGE_COVERAGE = 10;

function monthKey(date: LocalDate): string {
  return date.slice(0, 7);
}

export function personalRecords(
  totalsByDate: Readonly<Record<LocalDate, number>>,
  today: LocalDate,
  range: ProteinRange,
  rangeForDate?: RangeForDate,
): PersonalRecords {
  const buckets = new Map<string, MonthRecord & { sum: number }>();
  for (const date of Object.keys(totalsByDate)) {
    if (date > today) continue;
    const recorded = readRecorded(totalsByDate, date);
    if (!recorded.recorded) continue;
    const total = recorded.total;
    const key = monthKey(date);
    const [year, month] = key.split('-').map(Number) as [number, number];
    const current = buckets.get(key) ?? { year, month: month - 1, goalDays: 0, trackedDays: 0, average: null, sum: 0 };
    current.trackedDays += 1;
    current.sum += total;
    if (isGoalReached(total, rangeForDate?.(date) ?? range)) current.goalDays += 1;
    buckets.set(key, current);
  }
  const months = [...buckets.values()].map(month => ({
    year: month.year,
    month: month.month,
    goalDays: month.goalDays,
    trackedDays: month.trackedDays,
    average: Math.round(month.sum / month.trackedDays),
  }));
  const bestGoalMonth = months.reduce<MonthRecord | null>(
    (best, month) => (!best || month.goalDays > best.goalDays ? month : best),
    null,
  );
  const bestLoggedMonth = months.reduce<MonthRecord | null>(
    (best, month) => (!best || month.trackedDays > best.trackedDays ? month : best),
    null,
  );
  const covered = months.filter(month => month.trackedDays >= AVERAGE_COVERAGE && month.average !== null);
  const bestAverageMonth = covered.reduce<MonthRecord | null>(
    (best, month) => (!best || (month.average ?? 0) > (best.average ?? 0) ? month : best),
    null,
  );
  return {
    bestGoalMonth: bestGoalMonth && bestGoalMonth.goalDays > 0 ? bestGoalMonth : null,
    bestLoggedMonth: bestLoggedMonth && bestLoggedMonth.trackedDays > 0 ? bestLoggedMonth : null,
    bestAverageMonth,
    longestStreak: longestGoalStreak(totalsByDate, today, range.min, rangeForDate),
  };
}
