import { addDays } from './dates';
import { readRecorded } from './loggedDays';
import type { LocalDate, ProteinRange } from './types';

export type StreakKind = 'goal' | 'tracking';
export type RangeMinForDate = (date: LocalDate) => ProteinRange;

/**
 * Goal days meet the minimum. A logging day is any stored total, including 0.
 * Pass `recorded` when the total was explicitly saved as zero.
 */
export function dayQualifies(kind: StreakKind, total: number, goalMin: number, recorded = total > 0): boolean {
  return kind === 'goal' ? total >= goalMin : recorded;
}

/**
 * Consecutive qualifying days ending today. Today counts once it qualifies, but an
 * unfinished today never breaks a streak that ran through yesterday.
 */
function qualifiesOn(
  kind: StreakKind,
  totalsByDate: Readonly<Record<LocalDate, number>>,
  date: LocalDate,
  goalMin: number,
  rangeForDate?: RangeMinForDate,
): boolean {
  const { recorded, total } = readRecorded(totalsByDate, date);
  const min = rangeForDate?.(date).min ?? goalMin;
  return dayQualifies(kind, total, min, recorded);
}

export function computeStreak(
  kind: StreakKind,
  totalsByDate: Readonly<Record<LocalDate, number>>,
  today: LocalDate,
  goalMin: number,
  rangeForDate?: RangeMinForDate,
): number {
  const qualifies = (date: LocalDate) => qualifiesOn(kind, totalsByDate, date, goalMin, rangeForDate);
  let cursor = qualifies(today) ? today : addDays(today, -1);
  let streak = 0;
  // Upper bound guards against pathological input; ~10 years of days.
  while (streak < 3660 && qualifies(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export const computeGoalStreak = (
  totalsByDate: Readonly<Record<LocalDate, number>>,
  today: LocalDate,
  goalMin: number,
  rangeForDate?: RangeMinForDate,
) => computeStreak('goal', totalsByDate, today, goalMin, rangeForDate);

export const computeTrackingStreak = (
  totalsByDate: Readonly<Record<LocalDate, number>>,
  today: LocalDate,
) => computeStreak('tracking', totalsByDate, today, 0);

/**
 * Longest consecutive qualifying run on or before today. Gaps with no protein
 * break a goal streak; today not yet qualifying does not erase yesterday’s run.
 */
export function longestStreak(
  kind: StreakKind,
  totalsByDate: Readonly<Record<LocalDate, number>>,
  today: LocalDate,
  goalMin: number,
  rangeForDate?: RangeMinForDate,
): number {
  const dates = Object.keys(totalsByDate).filter(date => date <= today);
  if (!dates.length) return computeStreak(kind, totalsByDate, today, goalMin, rangeForDate);
  dates.sort();
  const qualifies = (date: LocalDate) => qualifiesOn(kind, totalsByDate, date, goalMin, rangeForDate);
  let longest = 0;
  let run = 0;
  for (let cursor = dates[0]!; cursor <= today; cursor = addDays(cursor, 1)) {
    if (qualifies(cursor)) {
      run += 1;
      longest = Math.max(longest, run);
    } else {
      run = 0;
    }
  }
  return Math.max(longest, computeStreak(kind, totalsByDate, today, goalMin, rangeForDate));
}

export const longestGoalStreak = (
  totalsByDate: Readonly<Record<LocalDate, number>>,
  today: LocalDate,
  goalMin: number,
  rangeForDate?: RangeMinForDate,
) => longestStreak('goal', totalsByDate, today, goalMin, rangeForDate);

export const longestTrackingStreak = (
  totalsByDate: Readonly<Record<LocalDate, number>>,
  today: LocalDate,
) => longestStreak('tracking', totalsByDate, today, 0);
