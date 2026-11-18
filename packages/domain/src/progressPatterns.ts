import { addDays, compareLocalDates, defaultMealForTime } from './dates';
import type { Insight } from './progress';
import { isWeekend, weeklySummary } from './progress';
import { recentFoodKey } from './recents';
import type { FoodLog, LocalDate, MealType, ProteinRange } from './types';

export interface MealStaple {
  name: string;
  times: number;
  protein_g: number;
}

export interface WeeklyMealsSummary {
  count: number;
  averageG: number | null;
  staples: MealStaple[];
}

type LiveLog = Pick<
  FoodLog,
  | 'log_date'
  | 'logged_at'
  | 'food_name'
  | 'brand'
  | 'protein_g'
  | 'source'
  | 'deleted_at'
  | 'external_provider'
  | 'external_food_id'
  | 'custom_food_id'
>;

function inWindow(date: LocalDate, start: LocalDate, end: LocalDate): boolean {
  return compareLocalDates(date, start) >= 0 && compareLocalDates(date, end) <= 0;
}

function liveLogs(logs: readonly LiveLog[], start: LocalDate, end: LocalDate): LiveLog[] {
  return logs.filter(log => !log.deleted_at && inWindow(log.log_date, start, end));
}

function isGenericQuickAdd(log: Pick<LiveLog, 'source' | 'food_name'>): boolean {
  if (log.source !== 'quick_add') return false;
  const name = log.food_name.trim().toLowerCase();
  return name.length === 0 || name === 'quick add';
}

export function weeklyMealsSummary(
  logs: readonly LiveLog[],
  start: LocalDate,
  end: LocalDate,
): WeeklyMealsSummary {
  const entries = liveLogs(logs, start, end);
  if (!entries.length) return { count: 0, averageG: null, staples: [] };

  const named = entries.filter(log => !isGenericQuickAdd(log));
  const forStaples = named.length ? named : entries;
  const byKey = new Map<string, MealStaple>();
  for (const log of forStaples) {
    const key = recentFoodKey(log);
    const existing = byKey.get(key);
    if (existing) {
      existing.times += 1;
      existing.protein_g += log.protein_g;
    } else {
      byKey.set(key, { name: log.food_name.trim() || 'Quick add', times: 1, protein_g: log.protein_g });
    }
  }
  const staples = [...byKey.values()]
    .sort((a, b) => b.protein_g - a.protein_g || b.times - a.times)
    .slice(0, 3)
    .map(s => ({ ...s, protein_g: Math.round(s.protein_g) }));

  const total = entries.reduce((sum, log) => sum + log.protein_g, 0);
  return {
    count: entries.length,
    averageG: Math.round(total / entries.length),
    staples,
  };
}

type MethodBucket = 'ai' | 'quick_add' | 'search' | 'manual';

function methodBucket(source: string): MethodBucket {
  if (source === 'ai_photo') return 'ai';
  if (source === 'quick_add') return 'quick_add';
  if (source === 'search') return 'search';
  return 'manual';
}

const METHOD_COPY: Record<MethodBucket, string> = {
  ai: 'Photos',
  quick_add: 'Quick add',
  search: 'Search',
  manual: 'Saved foods',
};

const MEAL_COPY: Record<MealType, string> = {
  breakfast: 'at breakfast',
  lunch: 'at lunch',
  dinner: 'at dinner',
  snack: 'in snacks',
};

function timeInsight(entries: readonly LiveLog[]): Insight | null {
  if (entries.length < 5) return null;
  const grams: Record<MealType, number> = { breakfast: 0, lunch: 0, dinner: 0, snack: 0 };
  let total = 0;
  for (const log of entries) {
    const meal = defaultMealForTime(new Date(log.logged_at));
    grams[meal] += log.protein_g;
    total += log.protein_g;
  }
  if (!(total > 0)) return null;
  const winner = (Object.keys(grams) as MealType[]).sort((a, b) => grams[b] - grams[a])[0];
  if (!winner || grams[winner] / total < 0.4) return null;
  return {
    id: 'time_of_day',
    eyebrow: 'This week',
    text: `Most of your protein landed ${MEAL_COPY[winner]}.`,
  };
}

function weekdayInsight(
  totalsByDate: Readonly<Record<LocalDate, number>>,
  start: LocalDate,
  end: LocalDate,
  range: ProteinRange,
): Insight | null {
  const summary = weeklySummary(totalsByDate, end, range, dateSpan(start, end));
  const weekdays = summary.days.filter(d => d.tracked && !isWeekend(d.date));
  const weekends = summary.days.filter(d => d.tracked && isWeekend(d.date));
  if (weekdays.length < 2 || weekends.length < 2) return null;
  const weekdayAvg = Math.round(weekdays.reduce((s, d) => s + d.total, 0) / weekdays.length);
  const weekendAvg = Math.round(weekends.reduce((s, d) => s + d.total, 0) / weekends.length);
  const gap = weekdayAvg - weekendAvg;
  if (Math.abs(gap) < 15) return null;
  return {
    id: 'weekday_weekend',
    eyebrow: 'This week',
    text:
      gap > 0
        ? `Weekdays averaged ${gap}g more than weekends.`
        : `Weekends averaged ${Math.abs(gap)}g more than weekdays.`,
  };
}

function dateSpan(start: LocalDate, end: LocalDate): number {
  let n = 0;
  for (let date = start; compareLocalDates(date, end) <= 0; date = addDays(date, 1)) n += 1;
  return n;
}

function methodInsight(entries: readonly LiveLog[], windowDays: number): Insight | null {
  if (entries.length < 5) return null;
  const grams: Record<MethodBucket, number> = { ai: 0, quick_add: 0, search: 0, manual: 0 };
  let total = 0;
  for (const log of entries) {
    grams[methodBucket(log.source)] += log.protein_g;
    total += log.protein_g;
  }
  if (!(total > 0)) return null;
  const winner = (Object.keys(grams) as MethodBucket[]).sort((a, b) => grams[b] - grams[a])[0];
  if (!winner || grams[winner] / total < 0.4) return null;
  const pct = Math.round((grams[winner] / total) * 100);
  const when = windowDays <= 7 ? 'this week' : 'this month';
  return {
    id: 'method',
    eyebrow: 'How you logged',
    text: `${METHOD_COPY[winner]} logged ${pct}% of your protein ${when}.`,
  };
}

/**
 * Ranked pattern: time of day, then weekday vs weekend, then logging method.
 * Null when there isn’t enough data. Override-only days have no logs, so they skip this.
 */
export function buildPatternInsight(
  logs: readonly LiveLog[],
  totalsByDate: Readonly<Record<LocalDate, number>>,
  range: ProteinRange,
  window: { start: LocalDate; end: LocalDate },
): Insight | null {
  const entries = liveLogs(logs, window.start, window.end);
  return (
    timeInsight(entries) ??
    weekdayInsight(totalsByDate, window.start, window.end, range) ??
    methodInsight(entries, dateSpan(window.start, window.end))
  );
}
