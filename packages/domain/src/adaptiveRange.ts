import { addDays, parseLocalDate } from './dates';
import { readRecorded } from './loggedDays';
import type { LocalDate, ProteinRange } from './types';

export const ADAPTIVE_MAX_UP_RATIO = 0.25;
export const ADAPTIVE_MAX_UP_GRAMS = 35;
export const ADAPTIVE_MAX_DOWN_RATIO = 0.2;
export const ADAPTIVE_MAX_DOWN_GRAMS = 30;
export const ADAPTIVE_MIN_FLOOR_GRAMS = 30;

export interface AdaptiveRangeResult {
  /** Effective daily range for `date`. Equals `baseRange` when disabled or delta is 0. */
  range: ProteinRange;
  baseRange: ProteinRange;
  /** Integer grams shifted today (+ = bumped up, - = eased down, 0 = unchanged). */
  delta: number;
  /** Integer grams ahead (+) or behind (-) across logged completed days in this Mon-Sun week. */
  weeklyBalance: number;
  /** Days remaining in the Mon-Sun week, including `date` (1..7). */
  daysRemaining: number;
  /** Prior days in the current Mon-Sun week that had a recorded entry (log or manual total). */
  loggedDays: number;
  /** True when the safety cap or floor clamped the daily adjustment. */
  capped: boolean;
}

/**
 * 0 for Monday through 6 for Sunday.
 */
export function mondayWeekIndex(date: LocalDate): number {
  return (parseLocalDate(date).getDay() + 6) % 7;
}

/**
 * Computes today's adaptive protein range based on completed logged days in the
 * current Monday-Sunday week.
 *
 * - Behind on the week -> bumps today's range up (spread across remaining days, capped).
 * - Ahead on the week -> eases today's range down (spread across remaining days, floored).
 * - Unlogged prior days are skipped so a missed day does not dump a full-day deficit.
 * - Resets cleanly every Monday.
 */
export function computeAdaptiveRange(
  date: LocalDate,
  baseRange: ProteinRange,
  totalsByDate: Readonly<Record<LocalDate, number>>,
  enabled: boolean,
  baseRangeForDate?: (d: LocalDate) => ProteinRange,
): AdaptiveRangeResult {
  const dayIndex = mondayWeekIndex(date);
  const daysRemaining = 7 - dayIndex;
  const weekStart = addDays(date, -dayIndex);

  let balance = 0;
  let loggedDays = 0;
  for (let i = 0; i < dayIndex; i++) {
    const priorDate = addDays(weekStart, i);
    const { recorded, total } = readRecorded(totalsByDate, priorDate);
    if (!recorded) continue;
    loggedDays += 1;
    const priorBase = baseRangeForDate ? baseRangeForDate(priorDate) : baseRange;
    balance += total - priorBase.min;
  }

  const weeklyBalance = Math.round(balance) === 0 ? 0 : Math.round(balance);

  if (!enabled || dayIndex === 0 || loggedDays === 0) {
    return {
      range: baseRange,
      baseRange,
      delta: 0,
      weeklyBalance,
      daysRemaining,
      loggedDays,
      capped: false,
    };
  }

  const rawRatio = -balance / daysRemaining;
  const rawRounded = Math.sign(rawRatio) * Math.round(Math.abs(rawRatio));
  const rawDelta = rawRounded === 0 ? 0 : rawRounded;

  const maxUp = Math.min(Math.round(baseRange.min * ADAPTIVE_MAX_UP_RATIO), ADAPTIVE_MAX_UP_GRAMS);
  const maxDownByCap = Math.min(Math.round(baseRange.min * ADAPTIVE_MAX_DOWN_RATIO), ADAPTIVE_MAX_DOWN_GRAMS);
  const maxDownByFloor = Math.max(0, Math.round(baseRange.min) - ADAPTIVE_MIN_FLOOR_GRAMS);
  const maxDown = Math.min(maxDownByCap, maxDownByFloor);

  const clamped = Math.max(-maxDown, Math.min(maxUp, rawDelta));
  const delta = clamped === 0 ? 0 : clamped;
  const capped = delta !== rawDelta;

  const bandWidth = Math.max(0, Math.round(baseRange.max - baseRange.min));
  const min = Math.round(baseRange.min) + delta;
  const max = min + bandWidth;

  return {
    range: { min, max },
    baseRange,
    delta,
    weeklyBalance,
    daysRemaining,
    loggedDays,
    capped,
  };
}

/**
 * Short subtitle explaining why today's range shifted. Returns null when unchanged.
 */
export function adaptiveRangeCaption(result: AdaptiveRangeResult): string | null {
  if (result.delta === 0) return null;
  const amount = Math.abs(result.weeklyBalance);
  if (result.delta > 0) {
    return `Adjusted +${result.delta}g · ${amount}g behind this week`;
  }
  return `Adjusted −${Math.abs(result.delta)}g · ${amount}g ahead this week`;
}
