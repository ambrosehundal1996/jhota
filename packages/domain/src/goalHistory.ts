import type { LocalDate, ProteinRange } from './types';

/**
 * Goal changes saved on the device from the day the user updates them.
 * Dates before the first saved change use the goal they had just before that
 * change. With no saved changes, every day uses the current goal and
 * `recorded` is false — those stats must say so.
 */
export interface GoalChange {
  effectiveDate: LocalDate;
  min: number;
  max: number;
  priorMin: number;
  priorMax: number;
}

export interface ResolvedGoal {
  range: ProteinRange;
  /** True when this date is covered by a saved change, including days before the first change. */
  recorded: boolean;
}

export function appendGoalChange(
  changes: readonly GoalChange[],
  today: LocalDate,
  prior: ProteinRange,
  next: ProteinRange,
): GoalChange[] {
  if (!(prior.min > 0) || !(prior.max > 0) || !(next.min > 0) || !(next.max > 0)) return [...changes];
  if (prior.min === next.min && prior.max === next.max) return [...changes];
  const entry: GoalChange = {
    effectiveDate: today,
    min: next.min,
    max: next.max,
    priorMin: prior.min,
    priorMax: prior.max,
  };
  return [...changes.filter(change => change.effectiveDate !== today), entry].sort((a, b) =>
    a.effectiveDate < b.effectiveDate ? -1 : a.effectiveDate > b.effectiveDate ? 1 : 0,
  );
}

export function resolveGoal(date: LocalDate, changes: readonly GoalChange[], current: ProteinRange): ResolvedGoal {
  const sorted = [...changes].sort((a, b) => (a.effectiveDate < b.effectiveDate ? -1 : 1));
  for (let i = sorted.length - 1; i >= 0; i--) {
    const change = sorted[i];
    if (change && change.effectiveDate <= date) {
      return { range: { min: change.min, max: change.max }, recorded: true };
    }
  }
  const earliest = sorted[0];
  if (earliest) return { range: { min: earliest.priorMin, max: earliest.priorMax }, recorded: true };
  return { range: current, recorded: false };
}

export function goalHistoryNote(changes: readonly GoalChange[]): string | null {
  if (!changes.length) {
    return 'Past days use your current goal. When you change it, Jota keeps that update from the day you save it.';
  }
  return 'Goal updates apply from the day you save them. Earlier days use the goal you had before that change.';
}
