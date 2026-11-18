import { addDays, compareLocalDates, defaultMealForTime, lastNDates } from './dates';
import { readRecorded, recordedDates } from './loggedDays';
import { personalRecords } from './proteinAnalytics';
import { isWeekend, monthSummary, weeklySummary, type RangeForDate, type WeeklySummary } from './progress';
import { computeGoalStreak, longestGoalStreak, longestTrackingStreak } from './streaks';
import type { LocalDate, MealType, ProteinRange } from './types';

/**
 * Statistical definitions used by Progress:
 *
 * - Dates are local YYYY-MM-DD strings. Windows are rolling and inclusive, not calendar weeks.
 * - Averages use recorded days only. A missing day is omitted, never counted as zero.
 *   An explicit 0 (a saved total or logs that sum to 0) is a recorded day.
 * - "This week" and Trends both end on the selected day and include today when that day is today.
 *   Today may still be in progress. The previous period is the same length immediately before.
 * - A gram comparison needs at least two recorded days in each period.
 *   A percentage needs three recorded days in each period and a previous average of at least 40g.
 * - A goal day is a recorded day at or above the lower bound of the goal that applies to that day.
 *   The upper bound is not a cap.
 * - Goal changes are applied from the day they were saved. Without a saved change, the current goal is used.
 * - The goal streak counts today once the day qualifies. An unfinished today does not break yesterday's run.
 *   The logging streak counts every recorded day, including an explicit 0. Editing or deleting logs
 *   changes the totals map, and streaks are recomputed from that map.
 */

export const WEEK_STATS_NOTE =
  'This is a rolling 7 days, including today. The average uses days you logged. Blank days are left out. A comparison shows once both weeks have at least two logged days.';

export const TREND_STATS_NOTE =
  'Averages use days you logged and include today, which may still be in progress. The previous period is the same number of days just before. Percentages stay hidden when that earlier average is too small to compare fairly.';

export const GOAL_DAY_NOTE =
  'A goal day is any logged day at or above the low end of your protein range. Going above the high end still counts.';

export interface PeriodDelta {
  grams: number | null;
  percent: number | null;
}

/** Honest period comparison. Hides a percentage when it would exaggerate a tiny base. */
export function periodDelta(
  current: number | null,
  previous: number | null,
  currentDays: number,
  previousDays: number,
): PeriodDelta {
  if (current === null || previous === null || currentDays < 2 || previousDays < 2) {
    return { grams: null, percent: null };
  }
  const grams = current - previous;
  const percent =
    currentDays >= 3 && previousDays >= 3 && previous >= 40 ? Math.round((grams / previous) * 100) : null;
  return { grams, percent };
}

export type AchievementKind =
  | 'milestone'
  | 'record'
  | 'goal'
  | 'intake'
  | 'streak'
  | 'logging'
  | 'returning'
  | 'new'
  | 'momentum'
  | 'steady';

export interface Achievement {
  id: string;
  kind: AchievementKind;
  eyebrow: string;
  value: string;
  unit: string | null;
  supporting: string;
  /** Logged totals for the current 7 days. Nulls are unlogged days. Never a decorative trend. */
  sparkline: Array<number | null> | null;
}

export interface AchievementInput {
  totals: Readonly<Record<LocalDate, number>>;
  today: LocalDate;
  range: ProteinRange;
  rangeForDate?: RangeForDate;
  freshMilestone?: { id: string; value: string; supporting: string } | null;
}

function sparkline(week: WeeklySummary): Array<number | null> | null {
  const points = week.days.map(day => (day.tracked ? Math.round(day.total) : null));
  return points.filter(point => point !== null).length >= 2 ? points : null;
}

function maxGoalDaysThrough(
  totals: Readonly<Record<LocalDate, number>>,
  end: LocalDate,
  range: ProteinRange,
  rangeForDate?: RangeForDate,
): number {
  const dates = recordedDates(totals, end);
  const first = dates[0];
  if (!first) return 0;
  let best = 0;
  for (let cursor = first; cursor <= end; cursor = addDays(cursor, 1)) {
    const goalDays = weeklySummary(totals, cursor, range, 7, rangeForDate).goalDays;
    if (goalDays > best) best = goalDays;
  }
  return best;
}

function everImproved(
  totals: Readonly<Record<LocalDate, number>>,
  today: LocalDate,
  range: ProteinRange,
  rangeForDate?: RangeForDate,
): boolean {
  const first = recordedDates(totals, today)[0];
  if (!first) return false;
  for (let end = addDays(first, 7); end <= today; end = addDays(end, 7)) {
    const current = weeklySummary(totals, end, range, 7, rangeForDate);
    const previous = weeklySummary(totals, addDays(end, -7), range, 7, rangeForDate);
    if (current.goalDays > previous.goalDays && current.trackedDays >= 2 && previous.trackedDays >= 2) return true;
  }
  return false;
}

export function selectAchievement(input: AchievementInput): Achievement {
  const { totals, today, range, rangeForDate } = input;
  const fresh = input.freshMilestone;
  if (fresh) {
    return {
      id: `milestone:${fresh.id}`,
      kind: 'milestone',
      eyebrow: 'New milestone',
      value: fresh.value,
      unit: null,
      supporting: fresh.supporting,
      sparkline: null,
    };
  }

  const count = recordedDates(totals, today).length;
  if (count === 0) {
    return {
      id: 'new',
      kind: 'new',
      eyebrow: 'Your progress',
      value: 'Your journey starts here.',
      unit: null,
      supporting: 'Log your protein to start seeing your progress.',
      sparkline: null,
    };
  }

  const week = weeklySummary(totals, today, range, 7, rangeForDate);
  const previous = weeklySummary(totals, addDays(today, -7), range, 7, rangeForDate);
  const delta = periodDelta(week.average, previous.average, week.trackedDays, previous.trackedDays);
  const priorBest = maxGoalDaysThrough(totals, addDays(today, -7), range, rangeForDate);
  const line = sparkline(week);
  const rate = week.trackedDays > 0 ? week.goalDays / week.trackedDays : 0;
  const inRange = week.trackedDays >= 4 && rate >= 0.75 && (week.average ?? 0) >= range.min;

  if (week.goalDays >= 3 && priorBest >= 1 && week.goalDays > priorBest) {
    return {
      id: `record:${week.goalDays}`,
      kind: 'record',
      eyebrow: 'New personal record',
      value: 'Your strongest week yet.',
      unit: null,
      supporting: `You've reached your goal on ${week.goalDays} days — your best week so far.`,
      sparkline: line,
    };
  }

  const goalGain = week.goalDays - previous.goalDays;
  if (goalGain >= 1 && week.trackedDays >= 2 && previous.trackedDays >= 2) {
    return {
      id: `goal:${goalGain}`,
      kind: 'goal',
      eyebrow: "You're making progress",
      value: `${goalGain} more goal ${goalGain === 1 ? 'day' : 'days'}`,
      unit: null,
      supporting: "You're reaching your protein goal more consistently.",
      sparkline: line,
    };
  }

  if (!inRange && delta.grams !== null && delta.grams >= 10) {
    return {
      id: `intake:${delta.grams}`,
      kind: 'intake',
      eyebrow: "You're making progress",
      value: `+${delta.grams}g`,
      unit: '/ day',
      supporting: "You're eating more protein than last week.",
      sparkline: line,
    };
  }

  const streak = computeGoalStreak(totals, today, range.min, rangeForDate);
  if (streak >= 3) {
    return {
      id: `streak:${streak}`,
      kind: 'streak',
      eyebrow: 'Goal streak',
      value: `${streak} days strong.`,
      unit: null,
      supporting: `You've reached your protein goal ${streak} days in a row.`,
      sparkline: null,
    };
  }

  if (count === 7 || count === 15 || count === 30 || count === 50 || count === 100) {
    return {
      id: `logging:${count}`,
      kind: 'logging',
      eyebrow: 'Showing up',
      value: `${count} days of showing up.`,
      unit: null,
      supporting: `You've logged your protein on ${count} different days.`,
      sparkline: null,
    };
  }

  const lastBefore = recordedDates(totals, addDays(today, -1)).at(-1);
  if (lastBefore && compareLocalDates(lastBefore, addDays(today, -3)) <= 0 && count >= 2) {
    return {
      id: 'returning',
      kind: 'returning',
      eyebrow: 'Welcome back',
      value: "You're back.",
      unit: null,
      supporting: 'Every new day is another opportunity to build consistency.',
      sparkline: null,
    };
  }

  if (count < 3) {
    return {
      id: 'momentum',
      kind: 'momentum',
      eyebrow: 'Your progress',
      value: "You're building momentum.",
      unit: null,
      supporting: 'Keep logging to unlock your weekly trends and personalized insights.',
      sparkline: null,
    };
  }

  if (inRange) {
    return {
      id: 'steady:range',
      kind: 'steady',
      eyebrow: 'This week',
      value: "You're in a steady rhythm.",
      unit: null,
      supporting: 'Your logged days are landing in your goal range.',
      sparkline: null,
    };
  }

  return {
    id: 'steady',
    kind: 'steady',
    eyebrow: 'Keep going',
    value: "You're building consistency.",
    unit: null,
    supporting: 'Keep showing up, one day at a time.',
    sparkline: null,
  };
}

export interface Milestone {
  id: string;
  scopeLabel: string;
  title: string;
  current: number;
  target: number;
  completed: boolean;
  detail: string;
  celebrationTitle: string;
  celebrationBody: string;
  significant: boolean;
}

const LOG_TARGETS = [1, 3, 7, 15, 30, 50, 100] as const;
const MONTH_TARGETS = [1, 3, 5, 10, 15, 20] as const;
const STREAK_TARGETS = [3, 7, 14, 30] as const;

function remainingCopy(remaining: number, extra?: string): string {
  if (extra) return extra;
  if (remaining === 1) return 'Just 1 more day to go.';
  return `Just ${remaining} more days to go.`;
}

export interface MilestoneState {
  next: Milestone | null;
  completed: Milestone[];
}

export function milestoneState(
  totals: Readonly<Record<LocalDate, number>>,
  today: LocalDate,
  range: ProteinRange,
  rangeForDate?: RangeForDate,
): MilestoneState {
  const logged = recordedDates(totals, today).length;
  const [year, month] = today.split('-').map(Number) as [number, number];
  const monthGoals = monthSummary(totals, year, month - 1, range, today, rangeForDate).goalDays;
  const longest = longestGoalStreak(totals, today, range.min, rangeForDate);
  const streak = computeGoalStreak(totals, today, range.min, rangeForDate);
  const monthId = today.slice(0, 7);
  const ladder: Milestone[] = [];

  for (const target of LOG_TARGETS) {
    const completed = logged >= target;
    const current = Math.min(logged, target);
    ladder.push({
      id: `log-${target}`,
      scopeLabel: 'Lifetime',
      title: target === 1 ? 'First day logged' : `${target} days logged`,
      current,
      target,
      completed,
      detail: remainingCopy(target - logged),
      celebrationTitle: target === 1 ? 'First day logged. Look at you go.' : `${target} days logged. Look at you go.`,
      celebrationBody: "You're building a habit that adds up.",
      significant: target >= 30,
    });
  }

  for (const target of MONTH_TARGETS) {
    const completed = monthGoals >= target;
    ladder.push({
      id: `month-${monthId}-goal-${target}`,
      scopeLabel: 'This month',
      title: target === 1 ? 'First goal day' : `${target} goal days this month`,
      current: Math.min(monthGoals, target),
      target,
      completed,
      detail: remainingCopy(target - monthGoals),
      celebrationTitle: `${target} goal ${target === 1 ? 'day' : 'days'}. Look at you go.`,
      celebrationBody: "You're building a habit that adds up.",
      significant: target >= 15,
    });
  }

  for (const target of STREAK_TARGETS) {
    const completed = longest >= target;
    const extra = streak === 0 && longest > 0 ? `Your longest run is ${longest} days.` : undefined;
    ladder.push({
      id: `streak-${target}`,
      scopeLabel: 'Consecutive',
      title: `${target} goal days in a row`,
      current: completed ? target : Math.min(streak, target),
      target,
      completed,
      detail: remainingCopy(Math.max(0, target - streak), extra),
      celebrationTitle: `${target} days in a row. Look at you go.`,
      celebrationBody: "You're building a habit that adds up.",
      significant: target >= 14,
    });
  }

  const week = weeklySummary(totals, today, range, 7, rangeForDate);
  const priorBest = maxGoalDaysThrough(totals, addDays(today, -7), range, rangeForDate);
  if (everImproved(totals, today, range, rangeForDate)) {
    ladder.push({
      id: 'improve-first-week',
      scopeLabel: 'Lifetime',
      title: 'A week of better consistency',
      current: 1,
      target: 1,
      completed: true,
      detail: '',
      celebrationTitle: 'A more consistent week. Look at you go.',
      celebrationBody: "You're building a habit that adds up.",
      significant: false,
    });
  }
  if (week.goalDays >= 3 && priorBest >= 1 && week.goalDays > priorBest) {
    ladder.push({
      id: `best-week-${week.goalDays}`,
      scopeLabel: 'This week',
      title: 'Your strongest week',
      current: week.goalDays,
      target: week.goalDays,
      completed: true,
      detail: '',
      celebrationTitle: 'Your strongest week yet.',
      celebrationBody: `You reached your goal on ${week.goalDays} days.`,
      significant: week.goalDays >= 6,
    });
  }

  const completed = ladder.filter(item => item.completed);
  const open = ladder.filter(item => !item.completed && item.target > item.current);
  open.sort((a, b) => a.target - a.current - (b.target - b.current) || scopeRank(a) - scopeRank(b));
  return { next: logged === 0 ? null : (open[0] ?? null), completed };
}

function scopeRank(item: Milestone): number {
  if (item.scopeLabel === 'This month') return 0;
  if (item.scopeLabel === 'Lifetime') return 1;
  return 2;
}

export function acknowledgeMilestones(
  completedIds: readonly string[],
  seen: readonly string[] | null,
): { celebrateId: string | null; nextSeen: string[] | null } {
  if (seen === null) return { celebrateId: null, nextSeen: [...completedIds] };
  const fresh = completedIds.filter(id => !seen.includes(id));
  if (!fresh.length) return { celebrateId: null, nextSeen: null };
  const celebrateId = [...fresh].sort((a, b) => celebrationRank(b) - celebrationRank(a))[0] ?? null;
  return { celebrateId, nextSeen: [...new Set([...seen, ...completedIds])] };
}

function celebrationRank(id: string): number {
  const target = Number(id.split('-').pop());
  if (id.startsWith('streak-')) return 400 + (Number.isFinite(target) ? target : 0);
  if (id.includes('-goal-')) return 300 + (Number.isFinite(target) ? target : 0);
  if (id.startsWith('log-')) return 200 + (Number.isFinite(target) ? target : 0);
  if (id.startsWith('best-week')) return 150 + (Number.isFinite(target) ? target : 0);
  if (id.startsWith('improve')) return 100;
  return 0;
}

export type JourneyPeriod = 7 | 30 | 90 | 'all';

export interface JourneyPoint {
  date: LocalDate;
  /** Daily total, or the average of logged days in a weekly bucket. Untracked points are not intake. */
  total: number;
  tracked: boolean;
  loggedDays: number;
  goalMin: number;
  goalMax: number;
}

export interface JourneyTrend {
  period: JourneyPeriod;
  aggregation: 'daily' | 'weekly';
  start: LocalDate;
  end: LocalDate;
  points: JourneyPoint[];
  average: number | null;
  previousAverage: number | null;
  delta: PeriodDelta;
  loggedDays: number;
  includesToday: boolean;
}

function datesBetween(start: LocalDate, end: LocalDate): LocalDate[] {
  if (compareLocalDates(start, end) > 0) return [];
  const dates: LocalDate[] = [];
  for (let date = start; compareLocalDates(date, end) <= 0; date = addDays(date, 1)) dates.push(date);
  return dates;
}

function averageRecorded(
  totals: Readonly<Record<LocalDate, number>>,
  dates: readonly LocalDate[],
): { average: number | null; logged: number } {
  let sum = 0;
  let logged = 0;
  for (const date of dates) {
    const recorded = readRecorded(totals, date);
    if (!recorded.recorded) continue;
    sum += recorded.total;
    logged += 1;
  }
  return { average: logged ? Math.round(sum / logged) : null, logged };
}

function bucketWeekly(points: readonly JourneyPoint[]): JourneyPoint[] {
  const buckets: JourneyPoint[] = [];
  for (let i = 0; i < points.length; i += 7) {
    const slice = points.slice(i, i + 7);
    const last = slice[slice.length - 1];
    if (!last) continue;
    const logged = slice.filter(point => point.tracked);
    const sum = logged.reduce((total, point) => total + point.total, 0);
    buckets.push({
      date: last.date,
      total: logged.length ? sum / logged.length : 0,
      tracked: logged.length > 0,
      loggedDays: logged.length,
      goalMin: last.goalMin,
      goalMax: last.goalMax,
    });
  }
  return buckets;
}

/** Rolling window ending today, including today. All time uses every recorded day through today. */
export function journeyTrend(
  totals: Readonly<Record<LocalDate, number>>,
  today: LocalDate,
  period: JourneyPeriod,
  range: ProteinRange,
  rangeForDate?: RangeForDate,
): JourneyTrend {
  const first = recordedDates(totals, today)[0];
  const start = period === 'all' ? (first ?? today) : addDays(today, -(period - 1));
  const dates = datesBetween(start, today);
  const current = averageRecorded(totals, dates);
  let previousAverage: number | null = null;
  let previousLogged = 0;
  if (period !== 'all' && dates.length) {
    const prevEnd = addDays(start, -1);
    const prevStart = addDays(prevEnd, -(dates.length - 1));
    const previous = averageRecorded(totals, datesBetween(prevStart, prevEnd));
    previousAverage = previous.average;
    previousLogged = previous.logged;
  }
  const daily: JourneyPoint[] = dates.map(date => {
    const recorded = readRecorded(totals, date);
    const goal = rangeForDate?.(date) ?? range;
    return {
      date,
      total: recorded.recorded ? recorded.total : 0,
      tracked: recorded.recorded,
      loggedDays: recorded.recorded ? 1 : 0,
      goalMin: goal.min,
      goalMax: goal.max,
    };
  });
  const weekly = period === 90 || (period === 'all' && dates.length > 84);
  return {
    period,
    aggregation: weekly ? 'weekly' : 'daily',
    start,
    end: today,
    points: weekly ? bucketWeekly(daily) : daily,
    average: current.average,
    previousAverage,
    delta: periodDelta(current.average, previousAverage, current.logged, previousLogged),
    loggedDays: current.logged,
    includesToday: true,
  };
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export interface MonthGoalBar {
  id: string;
  label: string;
  goalDays: number;
  loggedDays: number;
}

export function recentMonthGoals(
  totals: Readonly<Record<LocalDate, number>>,
  today: LocalDate,
  range: ProteinRange,
  rangeForDate?: RangeForDate,
  count = 4,
): MonthGoalBar[] {
  const [year, month] = today.split('-').map(Number) as [number, number];
  const bars: MonthGoalBar[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const cursor = new Date(year, month - 1 - i, 1);
    const summary = monthSummary(totals, cursor.getFullYear(), cursor.getMonth(), range, today, rangeForDate);
    if (!summary.trackedDays) continue;
    bars.push({
      id: `${cursor.getFullYear()}-${cursor.getMonth()}`,
      label: MONTH_SHORT[cursor.getMonth()] ?? '',
      goalDays: summary.goalDays,
      loggedDays: summary.trackedDays,
    });
  }
  return bars;
}

export interface RecordLine {
  id: string;
  label: string;
  value: string;
}

export function recordHighlights(
  totals: Readonly<Record<LocalDate, number>>,
  today: LocalDate,
  range: ProteinRange,
  rangeForDate?: RangeForDate,
): { primary: RecordLine[]; extra: RecordLine[] } {
  const records = personalRecords(totals, today, range, rangeForDate);
  const logged = recordedDates(totals, today).length;
  const bestWeek = maxGoalDaysThrough(totals, today, range, rangeForDate);
  const loggingStreak = longestTrackingStreak(totals, today);
  const lines: RecordLine[] = [];
  if (records.longestStreak >= 2) {
    lines.push({ id: 'goal-streak', label: 'Longest goal streak', value: `${records.longestStreak} days` });
  }
  if (records.bestGoalMonth && records.bestGoalMonth.goalDays > 0) {
    const name = MONTH_LONG[records.bestGoalMonth.month] ?? 'Month';
    lines.push({
      id: 'best-month',
      label: `Best month · ${name}`,
      value: `${records.bestGoalMonth.goalDays} goal days`,
    });
  }
  if (bestWeek >= 2) lines.push({ id: 'best-week', label: 'Best week', value: `${bestWeek} goal days` });
  if (logged > 0) lines.push({ id: 'logged', label: 'Days logged', value: `${logged}` });
  const extra: RecordLine[] = [];
  if (loggingStreak >= 2 && loggingStreak !== records.longestStreak) {
    extra.push({ id: 'log-streak', label: 'Longest logging streak', value: `${loggingStreak} days` });
  }
  if (records.bestLoggedMonth && records.bestLoggedMonth.trackedDays > 0) {
    const same =
      records.bestGoalMonth &&
      records.bestGoalMonth.year === records.bestLoggedMonth.year &&
      records.bestGoalMonth.month === records.bestLoggedMonth.month;
    if (!same) {
      const name = MONTH_LONG[records.bestLoggedMonth.month] ?? 'Month';
      extra.push({
        id: 'logged-month',
        label: `Most days logged · ${name}`,
        value: `${records.bestLoggedMonth.trackedDays} days`,
      });
    }
  }
  return { primary: lines.slice(0, 4), extra };
}

export interface MealSlice {
  meal: MealType;
  label: string;
  grams: number;
  count: number;
  share: number;
}

export interface MealDistribution {
  slices: MealSlice[];
  total: number;
  leader: MealSlice | null;
  sentence: string | null;
}

const MEAL_LABEL: Record<MealType, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snacks',
};

type MealLog = {
  log_date: LocalDate;
  logged_at: string;
  protein_g: number;
  deleted_at?: string | null;
  meal_type?: MealType | null;
};

export function mealDistribution(logs: readonly MealLog[], start: LocalDate, end: LocalDate): MealDistribution | null {
  const grams: Record<MealType, number> = { breakfast: 0, lunch: 0, dinner: 0, snack: 0 };
  const counts: Record<MealType, number> = { breakfast: 0, lunch: 0, dinner: 0, snack: 0 };
  let entries = 0;
  let total = 0;
  for (const log of logs) {
    if (log.deleted_at || !(log.protein_g > 0)) continue;
    if (compareLocalDates(log.log_date, start) < 0 || compareLocalDates(log.log_date, end) > 0) continue;
    const meal = log.meal_type ?? defaultMealForTime(new Date(log.logged_at));
    grams[meal] += log.protein_g;
    counts[meal] += 1;
    entries += 1;
    total += log.protein_g;
  }
  if (entries < 3 || !(total > 0)) return null;
  const slices = (Object.keys(MEAL_LABEL) as MealType[]).map(meal => ({
    meal,
    label: MEAL_LABEL[meal],
    grams: Math.round(grams[meal]),
    count: counts[meal],
    share: grams[meal] / total,
  }));
  const leader = [...slices].sort((a, b) => b.grams - a.grams)[0] ?? null;
  const sentence =
    leader && leader.share >= 0.4
      ? `${leader.label} contributes the most protein in this period.`
      : null;
  return { slices, total: Math.round(total), leader, sentence };
}

/** One extra habit line when no single meal dominates. Does not treat blank meals as skipped. */
export function weekdayHabit(totals: Readonly<Record<LocalDate, number>>, end: LocalDate): string | null {
  const days = lastNDates(end, 7).map(date => ({ date, ...readRecorded(totals, date) }));
  const weekday = days.filter(day => day.recorded && !isWeekend(day.date));
  const weekend = days.filter(day => day.recorded && isWeekend(day.date));
  if (weekday.length < 2 || weekend.length < 2) return null;
  const weekdayAvg = Math.round(weekday.reduce((sum, day) => sum + day.total, 0) / weekday.length);
  const weekendAvg = Math.round(weekend.reduce((sum, day) => sum + day.total, 0) / weekend.length);
  const gap = weekdayAvg - weekendAvg;
  if (Math.abs(gap) < 15) return null;
  return gap > 0
    ? 'Your average protein intake is higher on weekdays you logged.'
    : 'Your average protein intake is higher on weekends you logged.';
}

export function periodStart(today: LocalDate, period: JourneyPeriod, totals: Readonly<Record<LocalDate, number>>): LocalDate {
  if (period === 'all') return recordedDates(totals, today)[0] ?? today;
  return addDays(today, -(period - 1));
}
