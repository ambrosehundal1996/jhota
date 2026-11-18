import type { LocalDate } from './types';

/**
 * A day is recorded when the totals map has a finite, non-negative value.
 * That includes an explicit 0. A missing key is an unlogged day and is never
 * treated as zero protein.
 */
export function readRecorded(
  totalsByDate: Readonly<Record<LocalDate, number>>,
  date: LocalDate,
): { recorded: boolean; total: number } {
  if (!Object.prototype.hasOwnProperty.call(totalsByDate, date)) return { recorded: false, total: 0 };
  const raw = totalsByDate[date];
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) return { recorded: false, total: 0 };
  return { recorded: true, total: raw };
}

/** Recorded days on or before `today`, oldest first. */
export function recordedDates(totalsByDate: Readonly<Record<LocalDate, number>>, today: LocalDate): LocalDate[] {
  return Object.keys(totalsByDate)
    .filter(date => date <= today && readRecorded(totalsByDate, date).recorded)
    .sort();
}
