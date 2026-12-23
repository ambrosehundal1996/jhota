import { isGoalReached } from './goalStatus';
import type { ProteinRange } from './types';

export interface FitsBothInput {
  showCalories: boolean;
  proteinG: number;
  range: ProteinRange;
  caloriesEaten: number | null;
  calorieGoal: number | null;
  /** Every live meal today has a calorie value. */
  caloriesComplete: boolean;
  foodProteinG: number;
  foodCalories: number | null;
}

/** A saved serving fits both targets only when today's calorie picture is complete. */
export function foodFitsBoth(input: FitsBothInput): boolean {
  if (!input.showCalories || !input.caloriesComplete) return false;
  if (input.calorieGoal == null || !(input.calorieGoal > 0)) return false;
  if (input.caloriesEaten == null || !Number.isFinite(input.caloriesEaten)) return false;
  if (input.foodCalories == null || !Number.isFinite(input.foodCalories) || input.foodCalories < 0) return false;
  if (!(input.foodProteinG > 0) || !Number.isFinite(input.foodProteinG)) return false;
  if (isGoalReached(input.proteinG, input.range)) return false;
  const nextProtein = input.proteinG + input.foodProteinG;
  const nextCalories = input.caloriesEaten + input.foodCalories;
  return nextProtein >= input.range.min && nextCalories <= input.calorieGoal;
}

export interface PortionPreview {
  proteinG: number;
  calories: number | null;
}

const round1 = (value: number) => Math.round(value * 10) / 10;

/** Scales a saved serving. Missing calories stay missing. */
export function scalePortion(proteinG: number, calories: number | null, multiplier: number): PortionPreview {
  const factor = Number.isFinite(multiplier) && multiplier > 0 ? multiplier : 1;
  return {
    proteinG: round1(proteinG * factor),
    calories: calories == null || !Number.isFinite(calories) ? null : round1(calories * factor),
  };
}

export interface LogAgainShortcut {
  key: string;
  pinned: boolean;
}

/**
 * Two pin slots, then distinct recent foods. Order stays stable: pins keep their saved order,
 * and recents keep recency order among foods that are not already pinned.
 */
export function logAgainShortcuts<T extends { key: string }>(
  recents: readonly T[],
  pinnedKeys: readonly string[],
  limit = 3,
): (T & { pinned: boolean })[] {
  const byKey = new Map(recents.map(item => [item.key, item]));
  const out: (T & { pinned: boolean })[] = [];
  const seen = new Set<string>();
  for (const key of pinnedKeys.slice(0, 2)) {
    const item = byKey.get(key);
    if (!item || seen.has(key)) continue;
    seen.add(key);
    out.push({ ...item, pinned: true });
  }
  for (const item of recents) {
    if (out.length >= limit) break;
    if (seen.has(item.key)) continue;
    seen.add(item.key);
    out.push({ ...item, pinned: false });
  }
  return out;
}
