import { addDays, compareLocalDates, lastNDates, parseLocalDate, toLocalDate } from './dates';
import { isGoalReached } from './goalStatus';
import { readRecorded } from './loggedDays';
import type { LocalDate, ProteinRange } from './types';

export interface ProgressDay {
  date: LocalDate;
  total: number;
  reached: boolean;
  /** A total was stored for this day, including an explicit 0. Missing days are not tracked. */
  tracked: boolean;
  /** Reached the min and not above the max. Informational only. */
  inRange: boolean;
  goalMin: number;
  goalMax: number;
}

export type RangeForDate = (date: LocalDate) => ProteinRange;

export interface WeeklySummary {
  days: ProgressDay[];
  /** Average over recorded days, including an explicit 0. Null when nothing was logged. Unlogged days are omitted. */
  average: number | null;
  goalDays: number;
  inRangeDays: number;
  trackedDays: number;
  totalDays: number;
}

function toProgressDay(date: LocalDate, totalsByDate: Readonly<Record<LocalDate, number>>, range: ProteinRange): ProgressDay {
  const { recorded, total } = readRecorded(totalsByDate, date);
  const reached = recorded && isGoalReached(total, range);
  return {
    date,
    total: recorded ? total : 0,
    reached,
    tracked: recorded,
    inRange: reached && total <= range.max,
    goalMin: range.min,
    goalMax: range.max,
  };
}

export function weeklySummary(
  totalsByDate: Readonly<Record<LocalDate, number>>,
  endDate: LocalDate,
  range: ProteinRange,
  dayCount = 7,
  rangeForDate?: RangeForDate,
): WeeklySummary {
  const days = lastNDates(endDate, dayCount).map(date =>
    toProgressDay(date, totalsByDate, rangeForDate?.(date) ?? range),
  );
  const tracked = days.filter(d => d.tracked);
  const average = tracked.length
    ? Math.round(tracked.reduce((sum, d) => sum + d.total, 0) / tracked.length)
    : null;
  return {
    days,
    average,
    goalDays: days.filter(d => d.reached).length,
    inRangeDays: days.filter(d => d.inRange).length,
    trackedDays: tracked.length,
    totalDays: dayCount,
  };
}

export interface WeekDelta {
  /** Current average minus previous; null when either week has no tracked days. */
  averageG: number | null;
}

export function weekDelta(current: WeeklySummary, previous: WeeklySummary): WeekDelta {
  if (current.average === null || previous.average === null) return { averageG: null };
  return { averageG: current.average - previous.average };
}

export interface MonthSummary {
  goalDays: number;
  average: number | null;
  trackedDays: number;
}

/** Days in `monthIndex` (0–11) up to and including `today`. Future days are omitted. */
export function monthSummary(
  totalsByDate: Readonly<Record<LocalDate, number>>,
  year: number,
  monthIndex: number,
  range: ProteinRange,
  today: LocalDate,
  rangeForDate?: RangeForDate,
): MonthSummary {
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const days: ProgressDay[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const date = toLocalDate(new Date(year, monthIndex, d));
    if (compareLocalDates(date, today) > 0) break;
    days.push(toProgressDay(date, totalsByDate, rangeForDate?.(date) ?? range));
  }
  const tracked = days.filter(day => day.tracked);
  return {
    goalDays: days.filter(day => day.reached).length,
    average: tracked.length
      ? Math.round(tracked.reduce((sum, day) => sum + day.total, 0) / tracked.length)
      : null,
    trackedDays: tracked.length,
  };
}

/** Oldest → newest goal-day counts for the four weeks ending on `endDate`. */
export function fourWeekGoalDays(
  totalsByDate: Readonly<Record<LocalDate, number>>,
  endDate: LocalDate,
  range: ProteinRange,
  rangeForDate?: RangeForDate,
): number[] {
  return [3, 2, 1, 0].map(i => weeklySummary(totalsByDate, addDays(endDate, -i * 7), range, 7, rangeForDate).goalDays);
}

export function trackedDaysInWindow(
  totalsByDate: Readonly<Record<LocalDate, number>>,
  endDate: LocalDate,
  dayCount: number,
): number {
  return lastNDates(endDate, dayCount).filter(date => readRecorded(totalsByDate, date).recorded).length;
}

export interface Insight {
  id: string;
  eyebrow: string;
  text: string;
}

/** Plain, non-judgmental summaries. Never "missed", "failed", or "bad". At most one insight. */
export function buildInsights(summary: WeeklySummary, range: ProteinRange): Insight[] {
  if (summary.average === null) {
    return [
      {
        id: 'empty',
        eyebrow: 'This week',
        text: 'Log a meal or set a daily total and your weekly summary will appear here.',
      },
    ];
  }
  const diff = summary.average - range.min;
  const relation =
    diff >= 0
      ? diff === 0
        ? `right at your ${range.min}g goal.`
        : `${diff}g above your ${range.min}g goal.`
      : `${Math.abs(diff)}g from your ${range.min}g goal.`;
  return [
    {
      id: 'average',
      eyebrow: 'This week',
      text: `You averaged ${summary.average}g of protein per day this week, ${relation}`,
    },
  ];
}

export function weekdayOf(date: LocalDate): number {
  return parseLocalDate(date).getDay();
}

export function isWeekend(date: LocalDate): boolean {
  const day = weekdayOf(date);
  return day === 0 || day === 6;
}
