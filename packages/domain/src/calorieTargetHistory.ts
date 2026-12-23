import type { LocalDate } from './types';

/**
 * Calorie target changes saved on the device from the day the user updates them,
 * mirroring protein `GoalChange`. Days before the first change use the target that
 * was set just before it. With no saved changes every day uses the current target.
 */
export interface CalorieTargetChange {
  effectiveDate: LocalDate;
  target: number | null;
  priorTarget: number | null;
}

const validTarget = (value: number | null | undefined): number | null =>
  value != null && Number.isFinite(value) && value > 0 ? Math.round(value) : null;

export function appendCalorieTargetChange(
  changes: readonly CalorieTargetChange[],
  today: LocalDate,
  prior: number | null | undefined,
  next: number | null | undefined,
): CalorieTargetChange[] {
  const priorTarget = validTarget(prior);
  const target = validTarget(next);
  if (priorTarget === target) return [...changes];
  const sameDay = changes.find(change => change.effectiveDate === today);
  const entry: CalorieTargetChange = {
    effectiveDate: today,
    target,
    // Several edits on one day keep the target that applied before the first edit.
    priorTarget: sameDay ? sameDay.priorTarget : priorTarget,
  };
  return [...changes.filter(change => change.effectiveDate !== today), entry].sort((a, b) =>
    a.effectiveDate < b.effectiveDate ? -1 : a.effectiveDate > b.effectiveDate ? 1 : 0,
  );
}

export function resolveCalorieTarget(
  date: LocalDate,
  changes: readonly CalorieTargetChange[],
  current: number | null | undefined,
): number | null {
  const sorted = [...changes].sort((a, b) => (a.effectiveDate < b.effectiveDate ? -1 : 1));
  for (let i = sorted.length - 1; i >= 0; i--) {
    const change = sorted[i];
    if (change && change.effectiveDate <= date) return validTarget(change.target);
  }
  const earliest = sorted[0];
  if (earliest) return validTarget(earliest.priorTarget);
  return validTarget(current);
}
